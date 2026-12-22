import { TextureLoader, RepeatWrapping, SRGBColorSpace, NoColorSpace } from './vendor/three/build/three.module.min.js';

export function sceneEyeMaterials(scene) {
  const materials = new Set();
  scene.traverse(node => {
    if (node.isMesh) for (const material of [].concat(node.material)) materials.add(material);
  });
  return materials;
}

export function viewerEyeMaterials(viewer) {
  const materials = new Set();
  for (const facade of viewer.model.materials) {
    const key = Object.getOwnPropertySymbols(facade).find(symbol => symbol.description === 'correlatedObjects');
    if (key) for (const material of facade[key]) materials.add(material);
  }
  return materials;
}

export async function readEmbeddedTexture(data, binaryStart, views, index, colorSpace) {
  const view = views[index];
  const offset = view?.byteOffset ?? 0;
  if (!view || view.buffer !== 0 || !Number.isSafeInteger(offset) || offset < 0 ||
      !Number.isSafeInteger(view.byteLength) || view.byteLength <= 0 || binaryStart + offset + view.byteLength > (data instanceof Blob ? data.size : data.byteLength)) {
    throw new Error('Invalid embedded texture');
  }
  const start = binaryStart + offset;
  const image = data instanceof Blob ? data.slice(start, start + view.byteLength, 'image/png') :
    new Blob([new Uint8Array(data, start, view.byteLength)], {type: 'image/png'});
  const url = URL.createObjectURL(image);
  try {
    const texture = await new TextureLoader().loadAsync(url);
    texture.flipY = false;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.colorSpace = colorSpace;
    return texture;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function applyNpcEyes(materials, data, signal) {
  const eyes = [...materials].filter(material => material.userData?.spl2EyeHighlight?.surfaceTexCoord === 0);
  if (!eyes.length || signal?.aborted) return;
  const size = new DataView(data).getUint32(12, true);
  const {bufferViews} = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, size)));
  for (const material of eyes) {
    const settings = material.userData.spl2EyeHighlight;
    const lookup = await readEmbeddedTexture(data, 28 + size, bufferViews, settings.normalViewLookup, NoColorSpace);
    let mask;
    const release = () => {
      lookup.dispose();
      mask?.dispose();
      material.removeEventListener('dispose', release);
      signal?.removeEventListener('abort', release);
    };
    try {
      mask = await readEmbeddedTexture(data, 28 + size, bufferViews, settings.surfaceColorMask, SRGBColorSpace);
      if (signal?.aborted) { release(); return; }
      const original = material.onBeforeCompile;
      const cacheKey = material.customProgramCacheKey();
      material.onBeforeCompile = function(shader, renderer) {
        original.call(this, shader, renderer);
        shader.uniforms.spl2EyeLookup = { value: lookup };
        shader.uniforms.spl2EyeMask = { value: mask };
        shader.vertexShader = 'varying vec2 spl2EyeUV;\n' + shader.vertexShader.replace(
          '#include <uv_vertex>', '#include <uv_vertex>\nspl2EyeUV = uv;');
        shader.fragmentShader = 'uniform sampler2D spl2EyeLookup, spl2EyeMask;\nvarying vec2 spl2EyeUV;\n' +
          shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec2 eyeLookupUV = vec2(.5 + .5 * normal.x, .5 - .5 * normal.y);
            diffuseColor.rgb += texture2D(spl2EyeLookup, eyeLookupUV).rgb * texture2D(spl2EyeMask, spl2EyeUV).rgb;`);
      };
      material.customProgramCacheKey = () => cacheKey + '|spl2-eye-highlight-v1';
      material.addEventListener('dispose', release);
      signal?.addEventListener('abort', release, {once: true});
      material.needsUpdate = true;
    } catch (error) {
      release();
      throw error;
    }
  }
}
