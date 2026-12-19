import {
  ClampToEdgeWrapping, LinearMipmapNearestFilter, NoColorSpace, SRGBColorSpace, Vector3
} from './vendor/three/build/three.module.min.js';
import {readEmbeddedTexture, sceneEyeMaterials, viewerEyeMaterials} from './npc-eyes.mjs';

// The standard GLB keeps a fixed view of the print. Re-project just the masks
// that use the camera in the original materials, preserving ordinary UV maps.
function project(shader, surface, textures) {
  const uniforms = shader.uniforms;
  if (surface.kind === 'film') {
    uniforms.filmBase = {value: new Vector3(...surface.base)};
    uniforms.filmUnder = {value: new Vector3(...surface.under)};
    uniforms.filmStrength = {value: surface.strength};
    uniforms.filmPower = {value: surface.power};
    shader.fragmentShader = 'uniform vec3 filmBase, filmUnder;\nuniform float filmStrength, filmPower;\n' +
      shader.fragmentShader.replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        'float facingFilm = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);',
        'diffuseColor.rgb = mix(filmBase, filmUnder, clamp(filmStrength * pow(facingFilm, filmPower), 0.0, 1.0));'
      ].join('\n'));
    return;
  }
  const box = surface.kind === 'case';
  const varyings = 'varying vec2 projectedUV, printedUV;\n';
  const vertex = box ? [
    'projectedUV = vec2(0.5) + vec2(0.5, -0.5) * normalize(transformedNormal).xy;'
  ] : [
    'vec3 caseView = normalize(-mvPosition.xyz);',
    'vec3 caseRight = cross(vec3(0.0, 1.0, 0.0), caseView);',
    'caseRight = dot(caseRight, caseRight) < 1e-8 ? vec3(1.0, 0.0, 0.0) : normalize(caseRight);',
    'vec3 caseUp = cross(caseView, caseRight);',
    'vec3 local = mat3(modelViewMatrix) * (position - caseOffset) / max(1e-6, length(modelViewMatrix[0].xyz));',
    'projectedUV = vec2(0.5) + vec2(0.5, -0.5) * vec2(dot(local, caseRight), dot(local, caseUp));'
  ];
  if (box) {
    uniforms.caseOpacity = {value: textures.opacity};
    uniforms.caseMask = {value: textures.mask};
    uniforms.casePrint = {value: textures.print};
  } else {
    uniforms.caseOffset = {value: new Vector3(...surface.offset)};
  }
  shader.vertexShader = varyings + (box ? '' : 'uniform vec3 caseOffset;\n') +
    shader.vertexShader.replace('#include <project_vertex>',
      ['#include <project_vertex>', 'printedUV = uv;', ...vertex].join('\n'));
  shader.fragmentShader = varyings + (box ? 'uniform sampler2D caseOpacity, caseMask, casePrint;\n' : '') +
    shader.fragmentShader.replace('#include <map_fragment>', box ? [
      'diffuseColor.rgb *= texture2D(casePrint, printedUV).rgb;',
      'diffuseColor.a *= min(1.0, texture2D(caseOpacity, projectedUV).r + texture2D(caseMask, printedUV).r);'
    ].join('\n') : 'diffuseColor.a *= texture2D(map, projectedUV).a;');
}

export async function applyShowcase(target, data, signal) {
  const materials = target.isObject3D ? sceneEyeMaterials(target) : viewerEyeMaterials(target);
  // The shell writes depth. Draw it after the inner gel, even when their
  // bounding sphere centers switch order as the camera orbits the case.
  const scene = target.isObject3D ? target :
    target[Object.getOwnPropertySymbols(target).find(key => key.description === 'scene')];
  const size = new DataView(data).getUint32(12, true);
  const {bufferViews} = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, size)));
  for (const material of materials) {
    const surface = material.userData?.spl3Surface;
    if (!surface || signal?.aborted) continue;
    const textures = {};
    const original = material.onBeforeCompile;
    const depthWrite = material.depthWrite;
    const order = new Map();
    const cacheKey = material.customProgramCacheKey;
    const release = () => {
      for (const texture of Object.values(textures)) texture.dispose();
      material.removeEventListener('dispose', release);
      signal?.removeEventListener('abort', release);
      material.onBeforeCompile = original;
      material.depthWrite = depthWrite;
      for (const [mesh, value] of order) mesh.renderOrder = value;
      material.needsUpdate = true;
      material.customProgramCacheKey = cacheKey;
    };
    try {
      for (const [name, index] of Object.entries(surface.views || {})) {
        const print = name === 'print';
        const texture = await readEmbeddedTexture(data, 28 + size, bufferViews, index, print ? SRGBColorSpace : NoColorSpace);
        textures[name] = texture;
        if (signal?.aborted) { release(); return; }
        if (!print) texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
        texture.minFilter = LinearMipmapNearestFilter;
      }
      if (surface.kind === 'case') {
        scene?.traverse(node => {
          if (node.isMesh && node.material === material) {
            order.set(node, node.renderOrder);
            node.renderOrder++;
          }
        });
        material.depthWrite = order.size > 0;
      }
      const key = cacheKey.call(material) + '|showcase-' + surface.kind;
      material.onBeforeCompile = function(shader, renderer) {
        original.call(this, shader, renderer);
        project(shader, surface, textures);
      };
      material.customProgramCacheKey = () => key;
      material.addEventListener('dispose', release);
      signal?.addEventListener('abort', release, {once: true});
      material.needsUpdate = true;
    } catch (error) {
      release();
      throw error;
    }
  }
}
