import {
  ClampToEdgeWrapping, LinearMipmapNearestFilter, NoColorSpace, SRGBColorSpace, Vector3
} from './vendor/three/build/three.module.min.js';
import {applyLayoutBlend} from './layout-materials.mjs';
import {readEmbeddedTexture, sceneEyeMaterials, viewerEyeMaterials} from './npc-eyes.mjs';

function backlight(shader, transmission, definitions, after, gel = false) {
  const {tint, rate, scatter, edge: falloff} = transmission;
  definitions.push('uniform vec3 backTint, backParams;');
  shader.uniforms.backTint = {value: new Vector3(...tint)};
  shader.uniforms.backParams = {value: new Vector3(rate, scatter, falloff)};
  after.push(
    gel ? 'float backWeight = gearSample.a * backParams.x;' :
      'float backWeight = gearSample.a * backParams.x * (1.0 - metalnessFactor);',
    'vec3 backLight = irradiance;',
    '#ifdef USE_ENVMAP',
    '  backLight += getIBLIrradiance(-normal);',
    '#endif',
    'if (backParams.z > 0.0) backLight *= pow(1.0 - gearFacing, backParams.z);',
    '#if NUM_DIR_LIGHTS > 0',
    '  for (int i = 0; i < NUM_DIR_LIGHTS; ++i) {',
    '    vec3 L = directionalLights[i].direction;',
    '    float back = saturate(dot(-normal, L));',
    '    float lobe = exp2((saturate(dot(-L, geometryViewDir)) - 1.0) / backParams.y);',
    '    float rim = backParams.z > 0.0 ? pow(1.0 - back * gearFacing, backParams.z) : 1.0;',
    '    backLight += directionalLights[i].color * back * rim * (0.2 + lobe);',
    '  }',
    '#endif',
    'reflectedLight.directDiffuse *= 1.0 - backWeight;',
    'reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, gearSample.rgb * backTint * backLight * RECIPROCAL_PI, backWeight);'
  );
}

// The standard GLB keeps a fixed view of the material. Re-project just the masks
// that use the camera in the original materials, preserving ordinary UV maps.
// Original gear masks use RGB for grain or backlight tint and linear alpha for coverage.
function textile(shader, surface, textures) {
  const {edge, fabric, film, transmission} = surface;
  const definitions = [];
  const before = [
    'float gearFacing = saturate(dot(normal, isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition)));'
  ];
  const diffuse = [];
  const indirect = [];
  const after = [];
  if (textures.light) {
    definitions.push('uniform sampler2D gearLight;');
    shader.uniforms.gearLight = {value: textures.light};
    before.push('vec4 gearSample = texture2D(gearLight, vMapUv);');
  }
  if (textures.viewRamp) {
    definitions.push('uniform sampler2D viewRamp;');
    shader.uniforms.viewRamp = {value: textures.viewRamp};
    if (surface.polish) {
      // The tank's reflective foil slides horizontally with the reflected view.
      definitions.push('uniform vec2 foilParams;');
      shader.uniforms.foilParams = {value: new Float32Array(surface.polish)};
      diffuse.push(
        'float foilView = saturate(2.0 * gearFacing * gearFacing - 1.0);',
        'vec3 foil = texture2D(viewRamp, vMapUv + vec2(foilView * foilParams.x, 0.0)).rgb;',
        'float foilFresnel = exp2((-5.55473 * foilView - 6.98316) * foilView);',
        'foil *= mix(material.specularColor, vec3(1.0), foilFresnel);',
        'totalEmissiveRadiance = diffuseColor.rgb * foil * gearSample.a * foilParams.y;'
      );
    } else {
      if (textures.rampMask) {
        definitions.push('uniform sampler2D rampMask;');
        shader.uniforms.rampMask = {value: textures.rampMask};
      }
      const weight = textures.rampMask ? ' * texture2D(rampMask, vMapUv).r' : '';
      before.push('diffuseColor.rgb += texture2D(viewRamp, vec2(gearFacing)).rgb' + weight + ';');
    }
  }
  if (textures.direct) {
    definitions.push('uniform sampler2D directLightMask;');
    shader.uniforms.directLightMask = {value: textures.direct};
    after.push('float lit = texture2D(directLightMask, vMapUv).r;',
      'reflectedLight.directDiffuse *= lit;', 'reflectedLight.directSpecular *= lit;');
  }
  if ((film && !film.paintable) || fabric) {
    definitions.push('uniform sampler2D gearBase;');
    shader.uniforms.gearBase = {value: textures.original};
    // The stored base color contains the front-on view for ordinary GLB readers.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(gearBase, vMapUv);');
  }
  if (surface.inkLayer) {
    // The moving ink mask shares the normal map's UVs, independent of the face and its glow.
    definitions.push('uniform sampler2D inkMask, inkCap;', 'uniform vec3 inkTint;');
    shader.uniforms.inkMask = {value: textures.rampMask};
    shader.uniforms.inkCap = {value: textures.matcap};
    shader.uniforms.inkTint = {value: new Vector3(...surface.inkLayer)};
    before.push(
      'diffuseColor.rgb = mix(diffuseColor.rgb, inkTint, texture2D(inkMask, vNormalMapUv).r);',
      'vec3 inkView = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);',
      'vec3 inkRight = normalize(vec3(inkView.z, 0., -inkView.x));',
      'vec2 inkUV = vec2(dot(inkRight, normal), -dot(cross(inkView, inkRight), normal)) * 0.5 + 0.5;'
    );
  }
  if (surface.fronds) {
    // Restore the original albedo at the cutout, then apply the backlight once.
    before.push('diffuseColor.rgb = diffuse * gearSample.rgb;', 'gearSample.rgb = vec3(1.0);');
    diffuse.push('material.specularColor = vec3(0.04);', 'material.specularF90 = 1.0;');
  }
  if (fabric) {
    const {tint, inverse, tone, noise, gain, bias, peak} = fabric;
    definitions.push('uniform vec3 clothTint, clothPeak;', 'uniform vec4 clothParams;', 'uniform bool clothInverse;');
    shader.uniforms.clothTint = {value: new Vector3(...tint)};
    shader.uniforms.clothPeak = {value: new Vector3(...peak)};
    shader.uniforms.clothInverse = {value: inverse};
    shader.uniforms.clothParams = {value: new Float32Array([tone, gain, bias, noise])};
    before.push(
      'float clothView = clothInverse ? 1.0 - gearFacing : gearFacing;',
      'float clothLight = pow(clothView, clothParams.x) * clothParams.y + clothParams.z;',
      'clothLight += exp(-clothPeak.y * pow2(clothView - clothPeak.x)) * clothPeak.z;',
      'clothLight += (gearSample.r - 0.5) * clothParams.w;',
      'diffuseColor.rgb *= mix(vec3(1.0), clothTint, gearSample.a * (1.0 - saturate(clothLight)));'
    );
    // The folded cloth changes the reflection lookup, leaving the light direction intact.
    indirect.push('vec3 savedView = geometryViewDir;',
      'geometryViewDir += geometryNormal * gearSample.a * (saturate(clothLight) - gearFacing);');
    after.push('geometryViewDir = savedView;');
  }
  if (film) {
    definitions.push('uniform vec3 filmTint;', 'uniform vec2 filmParams;');
    shader.uniforms.filmTint = {value: new Vector3(...film.tint)};
    shader.uniforms.filmParams = {value: new Float32Array([film.rate, film.power])};
    // The brush keeps its base map editable. Its red transmission channel
    // controls backlighting independently of the viewing-angle tint.
    const mask = film.paintable ? '' : 'gearSample.a * ';
    before.push('float filmWeight = ' + mask + 'saturate(filmParams.x * pow(gearFacing, filmParams.y));');
    if (film.smooth) {
      // A thicker film softens the normal map on the inflated surface.
      diffuse.push('normal = normalize(mix(normal, nonPerturbedNormal, filmWeight));');
    }
    if (film.paintable) before.push('gearSample.a *= 1.0 - filmWeight;');
    if (film.surfaceOnly) {
      // The undercoat affects diffuse color without changing the Fresnel or rim masks.
      diffuse.push('material.diffuseColor = mix(material.diffuseColor, filmTint, filmWeight);');
    } else if (film.diffuse) {
      // Gel tints the diffuse layer without tinting the reflection.
      diffuse.push(
        'material.diffuseColor = mix(material.diffuseColor, diffuseColor.rgb * filmTint, filmWeight);',
        'gearSample.a *= 1.0 - filmWeight;'
      );
    } else {
      before.push(film.multiply ? 'diffuseColor.rgb *= mix(vec3(1.0), filmTint, filmWeight);' :
        'diffuseColor.rgb = mix(diffuseColor.rgb, filmTint, filmWeight);');
    }
  }
  if (surface.scatterTint) {
    shader.uniforms.scatterTint = {value: new Vector3(...surface.scatterTint)};
    definitions.push('uniform vec3 scatterTint;');
    // The skin mask tints the diffuse part of each direct light at grazing angles.
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', [
      '#undef RE_Direct',
      '#define RE_Direct(l,p,n,v,c,m,r) RE_Direct_Physical(l,p,n,v,c,m,r); r.directDiffuse -= gearSample.a * saturate(dot(l.direction,n)) * l.color * BRDF_Lambert(m.diffuseColor) * (1.0 - saturate(dot(l.direction,n) + scatterTint))',
      '#include <lights_fragment_begin>',
      '#undef RE_Direct',
      '#define RE_Direct RE_Direct_Physical'
    ].join('\n'));
  }
  if (edge) {
    definitions.push('uniform vec3 gearEdge;', 'uniform float gearPower;');
    shader.uniforms.gearEdge = {value: new Vector3(...edge.tint).multiplyScalar(edge.rate)};
    shader.uniforms.gearPower = {value: edge.power};
    const mask = edge.backTint ? 'gearSample.rgb' : 'gearSample.a';
    after.push('totalEmissiveRadiance += ' + mask + ' * pow(1.0 - gearFacing, gearPower) * gearEdge * (irradiance + iblIrradiance) * RECIPROCAL_PI;');
  }
  if (transmission) {
    if (surface.inkLayer) after.push('gearSample.a = texture2D(inkCap, inkUV).r * (1.0 - filmWeight);');
    if (transmission.pigment) {
      // This material binds the same mask to pigment and transmission.
      after.push('gearSample.rgb = diffuseColor.rgb * gearSample.a;',
        'gearSample.a *= 1.0 - filmWeight;');
    }
    if (transmission.inkSample) {
      // Sample a fully painted texel at full resolution, including after live ink edits.
      definitions.push('uniform vec2 inkSample;');
      shader.uniforms.inkSample = {value: new Float32Array(transmission.inkSample)};
      after.push('gearSample.rgb = textureLod(map, inkSample, 0.0).rgb;');
    }
    if (textures.back) {
      definitions.push('uniform sampler2D gearBack;');
      shader.uniforms.gearBack = {value: textures.back};
      // On coated straps the tint and the coverage come from separate maps.
      after.push('gearSample.rgb = texture2D(gearBack, vMapUv).rgb;',
        transmission.covered ? 'gearSample.a *= 1.0 - filmWeight;' :
          'gearSample.a = gearSample.r * (1.0 - filmWeight);');
    }
    after.push(
      '#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)',
      '  gearSample.rgb *= vColor.rgb;',
      '#endif',
    );
    // Some materials mask only the rim. Light passes through the whole shell.
    if (transmission.unmasked) after.push('gearSample.a = 1.0;');
    backlight(shader, transmission, definitions, after, film?.diffuse || transmission.unmasked);
  }
  shader.fragmentShader = definitions.join('\n') + '\n' + shader.fragmentShader
    .replace('#include <lights_physical_fragment>', before.concat('#include <lights_physical_fragment>', diffuse).join('\n'))
    .replace('#include <lights_fragment_end>', [...indirect, '#include <lights_fragment_end>', ...after].join('\n'));
}


// The salt crust and the crystals both project through a textured surface.
// Evaluate their depth in tangent space, with a finite limit at grazing angles.
function mineral(shader, surface, textures) {
  const coat = surface.kind === 'saltCoat';
  const uniforms = [];
  const bind = (name, type, value) => {
    uniforms.push('uniform ' + type + ' ' + name + ';');
    shader.uniforms[name] = {value: Array.isArray(value) ? new Float32Array(value) : value};
  };
  const setup = [
    'vec3 saltView = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);',
    'vec3 saltT = normalize(tbn[0]);',
    'float saltCos = dot(normal, saltView);',
    'vec2 saltRay = vec2(dot(saltT, saltView), dot(cross(normal, saltT), saltView));',
    'saltRay *= saltCos / max(saltCos * saltCos, 1e-8);'
  ];
  let normal, lighting;
  if (coat) {
    bind('saltGround', 'sampler2D', textures.ground);
    bind('saltCrust', 'sampler2D', textures.frost);
    bind('saltSlope', 'sampler2D', textures.slope);
    bind('saltTint', 'vec3', surface.tint);
    bind('saltParams', 'vec3', surface.coat);
    bind('saltRim', 'vec3', surface.edge.tint.map(v => v * surface.edge.rate));
    bind('saltPower', 'float', surface.edge.power);
    bind('saltF0', 'float', surface.f0);
    uniforms.push('vec3 saltNormal(vec2 p) {',
      '  vec2 xy = p * 2.0 - 1.0;',
      '  return normalize(vec3(xy, sqrt(max(0.0, 1.0 - dot(xy, xy)))));',
      '}');
    normal = [
      'normal = normalize(tbn * saltNormal(texture2D(saltSlope, vMapUv).rg));',
      ...setup,
      'vec4 saltBase = texture2D(saltGround, vMapUv);',
      'vec4 grain = texture2D(saltCrust, vMapUv);',
      'float coverageSalt = grain.g;',
      'vec2 saltUV = vMapUv;',
      'for (int i = 0; i < 3; ++i) {',
      '  saltUV += saltRay * saltParams.z * grain.a;',
      '  grain = texture2D(saltCrust, saltUV);',
      '}',
      'vec3 saltN = normalize(tbn * saltNormal(texture2D(saltSlope, saltUV).ba));',
      'normal = normalize(mix(normal, saltN, coverageSalt));',
      'vec3 substrate = max(saltBase.rgb, vec3(grain.r + coverageSalt * saltParams.y));',
      'diffuseColor.rgb = saturate(substrate * mix(vec3(1.), saltTint, coverageSalt));',
      'roughnessFactor = mix(saltBase.a, pow(grain.b, saltParams.x), coverageSalt);'
    ];
    lighting = [
      '#ifdef USE_SPECULAR_INTENSITYMAP',
      '  float amount = texture2D(specularIntensityMap, vSpecularIntensityMapUv).a;',
      '  float gloss = saturate((amount * saltF0 - 0.04) / (saltF0 - 0.04));',
      '  material.specularColor = mix(mix(vec3(.04), diffuseColor.rgb, metalnessFactor), vec3(saltF0), gloss);',
      '  material.specularF90 = 1.0;',
      '#endif'
    ];
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', [
      '#include <lights_fragment_end>',
      'float saltEdge = pow(saturate(1.0 - dot(normal, saltView)), saltPower) * (1.0 - coverageSalt);',
      'totalEmissiveRadiance += saltRim * saltEdge * (irradiance + iblIrradiance) * RECIPROCAL_PI;'
    ].join('\n'));
  } else {
    // UV1 keeps the two original vertex masks separate from glTF color multiplication.
    shader.vertexShader = '#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec2 saltMasks;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nsaltMasks = uv1;');
    uniforms.push('varying vec2 saltMasks;');
    bind('saltHeight', 'sampler2D', textures.height);
    bind('saltSpark', 'sampler2D', textures.spark);
    bind('saltBase', 'vec3', surface.base);
    bind('saltGlow', 'float', surface.glow);
    bind('saltHeightParams', 'vec2', surface.height);
    bind('saltLayer', 'vec3', surface.layer);
    bind('saltFilm', 'vec2', surface.film);
    bind('saltPower', 'vec2', surface.power);
    surface.light.forEach((v, i) => bind('saltLight' + i, 'vec3', v));
    surface.spark.forEach((v, i) => bind('saltVein' + i, 'vec3', v));
    normal = [
      '#include <normal_fragment_maps>',
      ...setup,
      'vec2 lightUV = vMapUv * saltHeightParams.x;',
      'lightUV -= saltRay * texture2D(saltHeight, lightUV).r * saltHeightParams.y;',
      'vec2 veinUV = vMapUv * saltLayer.x - saltRay * texture2D(saltHeight, vMapUv).r * saltLayer.y;',
      'vec3 c = mix(saltLight0, saltLight1, smoothstep(0., .5, saltMasks.x));',
      'c = mix(c, saltLight2, smoothstep(.5, 1., saltMasks.x));',
      'vec3 crystalGlow = c * texture2D(saltHeight, lightUV).r * abs(saltCos) * saltGlow;',
      'float pitch = -inverseTransformDirection(saltView, viewMatrix).y;',
      'float phase = pow(acos(clamp(pitch, -1., 1.)), saltPower.x);',
      'vec3 veins = saltVein0 * (0.5 + 0.5 * sin(phase)) * texture2D(saltSpark, veinUV).r;',
      'veins += saltVein1 * (0.5 + 0.5 * cos(phase)) * texture2D(saltSpark, veinUV + vec2(0., .25)).r;',
      'veins *= abs(saltCos) * saltLayer.z * pow(saturate(saltMasks.y), saltPower.y);',
      'float film = saturate(saltFilm.x * pow(clamp(saltCos, .001, 1.), saltFilm.y));',
      'diffuseColor.rgb = mix(saltBase, veins, film);',
      'normal = normalize(mix(normal, nonPerturbedNormal, film));'
    ];
    lighting = ['totalEmissiveRadiance = crystalGlow;'];
  }
  shader.fragmentShader = uniforms.join('\n') + '\n' + shader.fragmentShader
    .replace('#include <normal_fragment_maps>', normal.join('\n'))
    .replace('#include <lights_physical_fragment>', ['#include <lights_physical_fragment>', ...lighting].join('\n'));
}


function salt(shader, surface, textures) {
  const definitions = ['uniform sampler2D saltGrain, saltCrystal;', 'uniform vec2 saltParams;'];
  const after = [];
  shader.uniforms.saltGrain = {value: textures.grain};
  shader.uniforms.saltCrystal = {value: textures.crystal};
  shader.uniforms.saltParams = {value: new Float32Array([surface.repeat, surface.depth])};
  backlight(shader, surface.transmission, definitions, after);
  shader.fragmentShader = definitions.join('\n') + '\n' + shader.fragmentShader
    .replace('#include <normal_fragment_maps>', [
      '#include <normal_fragment_maps>',
      'vec3 saltGrainSample = texture2D(saltGrain, vMapUv * saltParams.x).rgb;',
      'vec3 saltView = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);',
      'vec3 saltT = normalize(tbn[0]);',
      'vec2 saltShift = vec2(-dot(saltT, saltView), dot(cross(normal, saltT), saltView));',
      'float saltCos = dot(normal, saltView);',
      'saltShift *= (saltCos / max(saltCos * saltCos, 1e-8)) * saltGrainSample.b * saltParams.y;',
      'vec3 saltColor = texture2D(saltCrystal, vMapUv).rgb * texture2D(saltCrystal, vMapUv + saltShift).rgb;',
      'vec4 gearSample = vec4(saltColor, 1.0);',
      'normal = normalize(normal + mat3(viewMatrix) * vec3(saltGrainSample.rg * 2.0 - 1.0, 0.0));',
      'float gearFacing = saturate(dot(normal, saltView));'
    ].join('\n'))
    .replace('#include <lights_fragment_end>', ['#include <lights_fragment_end>', ...after].join('\n'));
}

// An inward-facing enamel layer reads the opaque scene beneath it.
// Keep the transmission tint independent of the angular coat and metal mask.
function enamel(shader, {film, fabric, edge, height, f0, transmission}, metal) {
  const declarations = [
    'uniform sampler2D enamelMetal;',
    'uniform vec3 enamelF0, enamelFilm, enamelFabric, enamelPeak, enamelEdge;',
    'uniform vec2 enamelSlope, enamelUnder;',
    'uniform float enamelHeight, enamelPower;'
  ];
  const color = values => ({value: new Vector3(...values)});
  Object.assign(shader.uniforms, {
    enamelMetal: {value: metal}, enamelF0: color(f0), enamelHeight: {value: height},
    enamelFilm: color(film.tint), enamelUnder: {value: new Float32Array([film.rate, film.power])},
    enamelFabric: color(fabric.tint), enamelPeak: color(fabric.peak),
    enamelSlope: {value: new Float32Array([fabric.gain, fabric.bias])},
    enamelEdge: color(edge.tint.map(c => c * edge.rate)), enamelPower: {value: edge.power}
  });
  const after = [];
  backlight(shader, transmission, declarations, after, true);
  // Green stores the share of environment light visible through the outer shell.
  after.push('reflectedLight.indirectSpecular *= coating.g;', 'reflectedLight.indirectDiffuse *= coating.g;');
  shader.fragmentShader = declarations.join('\n') + '\n' + shader.fragmentShader
    .replace('#include <normal_fragment_maps>', [
      '#ifdef USE_NORMALMAP_TANGENTSPACE',
      '  vec3 sight = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);',
      '  vec2 ray = vec2(dot(tbn[0], sight), dot(tbn[1], sight));',
      '  vec3 mapped = texture2D(normalMap, vNormalMapUv - enamelHeight * ray).xyz * 2.0 - 1.0;',
      '  normal = normalize(tbn * vec3(mapped.xy * normalScale, mapped.z));',
      '#endif'
    ].join('\n'))
    .replace('#include <lights_physical_fragment>', [
      '#include <lights_physical_fragment>',
      'float gearFacing = saturate(dot(normal, isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition)));',
      'float under = saturate(enamelUnder.x * pow(max(0.001, gearFacing), enamelUnder.y));',
      'float side = 1.0 - gearFacing;',
      'float facingCoat = saturate(enamelSlope.y + side * enamelSlope.x +',
      '    enamelPeak.z * exp(-enamelPeak.y * pow2(side - enamelPeak.x)));',
      'vec2 coating = texture2D(enamelMetal, vMapUv).rg;',
      'vec3 paint = diffuseColor.rgb * (1.0 - coating.r);',
      'material.diffuseColor = mix(paint, enamelFilm, under) * mix(enamelFabric, vec3(1.0), facingCoat);',
      'material.diffuseColor += enamelEdge * pow(1.0 - facingCoat, enamelPower);',
      'material.specularColor = enamelF0;',
      'vec4 gearSample = vec4(1.0, 1.0, 1.0, 1.0 - under);'
    ].join('\n'))
    .replace('#include <lights_fragment_end>', ['#include <lights_fragment_end>', ...after].join('\n'));
}

function glass(shader, surface, textures) {
  if (surface.enamel) enamel(shader, surface.enamel, textures.metal);
  // Thin glass uses the underlying scene color. Only the thick rim offsets that sample.
  if (textures.lens) {
    // The GLB fallback combines reflected and transmitted tints in one base map.
    shader.uniforms.lensColor = {value: textures.lens};
    shader.fragmentShader = 'uniform sampler2D lensColor;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(lensColor, vMapUv);');
  }
  shader.uniforms.paneDensity = {value: surface.densityScale ?? 1};
  shader.uniforms.paneRefraction = {value: surface.refraction || 0};
  shader.uniforms.paneOpacity = {value: textures.density};
  shader.uniforms.glassProfile = {value: new Vector3(surface.limit, surface.boost, surface.shift)};
  shader.fragmentShader = 'uniform sampler2D paneOpacity; uniform vec3 glassProfile; uniform float paneRefraction, paneDensity;\n' + shader.fragmentShader.replace('#include <transmission_fragment>', [
    '#ifdef USE_TRANSMISSION',
    '  float facing = saturate(dot(normal, geometryViewDir));',
    '  float rim = 1.0 - step(glassProfile.x, facing);',
    '  float through = 1.0 - texture2D(paneOpacity, vMapUv).r * paneDensity;',
    '  material.transmission = saturate(through - rim * glassProfile.y);',
    '  vec4 pane = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);',
    '  vec2 screenUV = pane.xy / pane.w * 0.5 + 0.5;',
    '  vec2 offset = vec2(1.0, transmissionSamplerSize.x / transmissionSamplerSize.y) * (rim * glassProfile.z);',
    '  #ifdef USE_NORMALMAP',
    '    offset += (normal.xy - nonPerturbedNormal.xy) * paneRefraction;',
    '  #endif',
    '  vec4 behind = texture2D(transmissionSamplerMap, clamp(screenUV + offset, 0.0, 1.0));',
    '  material.transmissionAlpha = mix(1.0, behind.a, material.transmission);',
    '  totalDiffuse = mix(totalDiffuse, behind.rgb * sqrt(diffuseColor.rgb), material.transmission);',
    '#endif'
  ].join('\n'));
}

function project(shader, surface, textures, mask) {
  if (surface.kind === 'flakes') {
    // Reuse the portable coat mask and the independent, tiled flake normals.
    shader.uniforms.baseNormal = {value: textures.baseNormal};
    shader.uniforms.flakeTint = {value: new Vector3(...surface.tint)};
    shader.uniforms.flakeParams = {value: new Vector3(surface.specular, surface.epsilon, surface.gain)};
    shader.fragmentShader = 'uniform sampler2D baseNormal;\nuniform vec3 flakeTint, flakeParams;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', [
        '#define normalMap baseNormal',
        '#include <normal_fragment_maps>',
        '#undef normalMap'
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>',
        'float roughnessFactor = roughness * texture2D(roughnessMap, vRoughnessMapUv).r;')
      .replace('#include <clearcoat_normal_fragment_maps>', [
        '#include <clearcoat_normal_fragment_maps>',
        '#ifdef USE_CLEARCOAT_NORMALMAP',
        'normal = normalize(mix(normal, clearcoatNormal, flakeParams.x));',
        '#endif'
      ].join('\n'))
      .replace('#include <lights_physical_fragment>', [
        '#include <lights_physical_fragment>',
        '#ifdef USE_CLEARCOAT_NORMALMAP',
        'float facingFlake = saturate(dot(clearcoatNormal, normalize(vViewPosition)));',
        'float flake = step(flakeParams.y, max(abs(clearcoatMapN.x), abs(clearcoatMapN.y)));',
        'material.clearcoat *= flake * pow(facingFlake, flakeParams.z);',
        'material.clearcoatF0 = flakeTint;',
        'material.ior = 1.5;',
        'material.specularColor = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);',
        '#endif'
      ].join('\n'));
    return;
  }
  if (surface.kind === 'lamp') {
    shader.uniforms.lampDepth = {value: surface.depth};
    shader.fragmentShader = 'uniform float lampDepth;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', [
      'vec3 lampView = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);',
      'vec2 lampOffset = vec2(-dot(normalize(tbn[0]), lampView), dot(normalize(tbn[1]), lampView));',
      'totalEmissiveRadiance *= texture2D(emissiveMap, vEmissiveMapUv + lampDepth * lampOffset).rgb;'
    ].join('\n'));
    return;
  }
  if (surface.kind === 'glass') return glass(shader, surface, textures);
  if (surface.kind === 'saltCoat' || surface.kind === 'saltLight') return mineral(shader, surface, textures);
  if (surface.kind === 'salt') return salt(shader, surface, textures);
  if (surface.kind === 'textile') return textile(shader, surface, textures);
  const uniforms = shader.uniforms;
  if (surface.kind === 'edge') {
    uniforms.edgeTint = {value: new Vector3(...surface.color).multiplyScalar(surface.strength)};
    uniforms.edgePower = {value: surface.power};
    if (surface.reflector) uniforms.shellReflector = {value: new Vector3(...surface.reflector)};
    if (mask) uniforms.edgeMask = {value: mask};
    shader.fragmentShader = 'uniform vec3 edgeTint; uniform float edgePower;\n' +
      (surface.reflector ? 'uniform vec3 shellReflector;\n' : '') +
      (mask ? 'uniform sampler2D edgeMask;\n' : '') +
      shader.fragmentShader.replace('#include <lights_fragment_end>', [
        '#include <lights_fragment_end>',
        // Restore the view-dependent reflection in place of the GLB's fixed average.
        surface.reflector ? 'totalEmissiveRadiance = diffuseColor.rgb * shellReflector.z * pow(saturate(0.5 + 0.5 * sin(normal.z * shellReflector.x)), shellReflector.y);' : '',
        'float edgeWeight = pow(saturate(1.0 - dot(normal, geometryViewDir)), edgePower);',
        mask ? 'edgeWeight *= texture2D(edgeMask, vMapUv).r;' : '',
        'totalEmissiveRadiance += edgeTint * edgeWeight * (irradiance + iblIrradiance) * RECIPROCAL_PI;'
      ].join('\n'));
    return;
  }
  if (surface.kind === 'jelly' || surface.kind === 'jelly-light') {
    uniforms.jellyCoat = {value: textures.coat};
    const varying = 'varying vec2 jellyUV, jellyProjection;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', [
      '#include <project_vertex>',
      'jellyUV = uv;',
      'vec3 sight = normalize(-mvPosition.xyz);',
      'vec3 right = cross(vec3(0.0, 1.0, 0.0), sight);',
      'right = dot(right, right) < 1e-8 ? vec3(1.0, 0.0, 0.0) : normalize(right);',
      'vec3 jellyNormal = normalize(transformedNormal);',
      'jellyProjection = vec2(0.5) + vec2(0.5, -0.5) * vec2(dot(jellyNormal, right), dot(jellyNormal, cross(sight, right)));'
    ].join('\n'));
    if (surface.kind === 'jelly-light') {
      uniforms.jellyDots = {value: textures.dots};
      uniforms.jellyShift = {value: surface.shift};
      uniforms.jellyStrength = {value: surface.brightness};
      shader.fragmentShader = varying +
        'uniform sampler2D jellyCoat, jellyDots; uniform float jellyShift, jellyStrength;\n' +
        shader.fragmentShader.replace('#include <emissivemap_fragment>', [
          'vec3 jellyLight = texture2D(jellyCoat, jellyProjection + vec2(jellyShift, 0.0)).rgb;',
          'totalEmissiveRadiance = jellyStrength * jellyLight * texture2D(jellyDots, jellyUV).rgb;'
        ].join('\n'));
      return;
    }
    uniforms.jellyBase = {value: textures.base};
    if (textures.thickness) uniforms.jellyThickness = {value: textures.thickness};
    uniforms.jellyTint = {value: new Vector3(...surface.tint)};
    uniforms.jellySurface = {value: new Vector3(surface.power, surface.strength, surface.opacity)};
    if (surface.transmission) {
      const definitions = [];
      const after = [
        'float gearFacing = facing;',
        'vec4 gearSample = vec4(jellyLayer, 1.0 - film);'
      ];
      backlight(shader, surface.transmission, definitions, after);
      shader.fragmentShader = definitions.join('\n') + '\n' + shader.fragmentShader.replace(
        '#include <lights_fragment_end>', ['#include <lights_fragment_end>', ...after].join('\n'));
    }
    if (textures.glow) {
      uniforms.jellyGlow = {value: textures.glow};
      uniforms.jellyEmission = {value: new Vector3(...surface.emit)};
    }
    // Recompute the film after normal mapping. Approximate the color buffer
    // filter with its luminance so a transparent canvas still composites.
    shader.fragmentShader = varying +
      'uniform sampler2D jellyBase, jellyCoat; uniform vec3 jellyTint, jellySurface;\n' +
      (textures.thickness ? 'uniform sampler2D jellyThickness;\n' : '') +
      (textures.glow ? 'uniform sampler2D jellyGlow; uniform vec3 jellyEmission;\n' : '') +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', [
        'vec4 jellyTexel = texture2D(jellyBase, jellyUV);',
        'vec3 jellyColor = jellyTexel.rgb;',
        'vec3 jellyLayer = texture2D(jellyCoat, jellyProjection).rgb;',
        'float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.001, 1.0);',
        'float film = clamp(pow(facing, jellySurface.x) * jellySurface.y, 0.0, 1.0);',
        textures.thickness ? 'film *= 1.0 - texture2D(jellyThickness, jellyUV).r;' :
          surface.transmission ? 'film *= jellyTexel.a;' : '',
        'float filterLight = dot(sqrt(jellyColor), vec3(0.298912, 0.586611, 0.114477));',
        'diffuseColor.a = 1.0 - (1.0 - jellySurface.z) * filterLight;',
        'diffuseColor.rgb = mix(jellyColor, jellyLayer * jellyTint, film) * jellySurface.z / max(1e-5, diffuseColor.a);',
        textures.glow ? 'totalEmissiveRadiance = (jellyLayer + texture2D(jellyGlow, jellyUV).rgb) * jellyEmission;' : ''
      ].join('\n'));
    return;
  }
  if (surface.kind === 'film') {
    uniforms.filmBase = {value: new Vector3(...surface.base)};
    uniforms.filmUnder = {value: new Vector3(...surface.under)};
    uniforms.filmStrength = {value: surface.strength};
    uniforms.filmPower = {value: surface.power};
    shader.fragmentShader = 'uniform vec3 filmBase, filmUnder;\nuniform float filmStrength, filmPower;\n' +
      shader.fragmentShader.replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        'float facingFilm = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);',
        surface.textured ? 'vec3 filmColor = diffuseColor.rgb * filmBase;' : 'vec3 filmColor = filmBase;',
        'diffuseColor.rgb = mix(filmColor, filmUnder, clamp(filmStrength * pow(facingFilm, filmPower), 0.0, 1.0));'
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
  const clothMaps = new Map();
  const materials = target.isObject3D ? sceneEyeMaterials(target) : viewerEyeMaterials(target);
  // The shell writes depth. Draw it after the inner gel, even when their
  // bounding sphere centers switch order as the camera orbits the case.
  const scene = target.isObject3D ? target :
    target[Object.getOwnPropertySymbols(target).find(key => key.description === 'scene')];
  if (signal?.aborted) return clothMaps;
  // The preview may have remapped the geometry. Surface views refer to the
  // verified GLB. Only read its header, JSON and the requested texture slices.
  const blob = data instanceof Blob;
  const size = new DataView(blob ? await data.slice(0, 20).arrayBuffer() : data).getUint32(12, true);
  if (size > (blob ? data.size : data.byteLength) - 28) throw Error('Invalid surface header');
  const {bufferViews} = JSON.parse(blob ? await data.slice(20, 20 + size).text() :
    new TextDecoder().decode(new Uint8Array(data, 20, size)));
  const shared = new Map();
  for (const material of materials) {
    if (signal?.aborted) break;
    if (material.userData?.spl2SourceRaster) applyLayoutBlend(material);
    const surface = material.userData?.spl3Surface;
    if (!surface) continue;
    const textures = {}, handles = [];
    const original = material.onBeforeCompile;
    const depthWrite = material.depthWrite;
    const pane = surface.kind === 'glass' && material.isMeshPhysicalMaterial;
    const transparent = material.transparent;
    const transmission = material.transmission;
    // GLB viewers use the sheen fallback. Reuse its mask and avoid adding both effects.
    const gear = surface.kind === 'textile';
    const edge = surface.kind === 'edge' || surface.kind === 'saltCoat' || (gear && !!surface.edge) ||
      (surface.kind === 'jelly' && !!material.sheenColorMap);
    const sheen = material.sheen;
    const mask = surface.kind === 'edge' && material.sheenColorMap;
    const order = new Map();
    const cacheKey = material.customProgramCacheKey;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      for (const handle of handles) {
        if (--handle.users) continue;
        if (handle.key) shared.delete(handle.key);
        handle.texture.dispose();
      }
      handles.length = 0;
      material.removeEventListener('dispose', release);
      signal?.removeEventListener('abort', release);
      material.onBeforeCompile = original;
      material.depthWrite = depthWrite;
      if (pane) {
        material.transparent = transparent;
        material.transmission = transmission;
      }
      if (edge) material.sheen = sheen;
      for (const [mesh, value] of order) mesh.renderOrder = value;
      material.needsUpdate = true;
      material.customProgramCacheKey = cacheKey;
    };
    material.addEventListener('dispose', release);
    signal?.addEventListener('abort', release, {once: true});
    try {
      for (const [name, index] of Object.entries(surface.views || {})) {
        const jelly = surface.kind === 'jelly' || surface.kind === 'jelly-light';
        const color = (surface.kind === 'saltCoat' && name !== 'slope') ||
          (gear && name !== 'direct' && name !== 'rampMask') || name === 'crystal' || name === 'lens' ||
          (jelly ? name !== 'dots' && name !== 'thickness' : name === 'print');
        const sampler = surface.samplers?.[name];
        // Instances may share pixels but have different wrap or mip settings.
        const key = sampler && [index, color, ...sampler].join('/');
        let handle = shared.get(key);
        if (!handle) {
          const texture = await readEmbeddedTexture(data, 28 + size, bufferViews, index, color ? SRGBColorSpace : NoColorSpace);
          if (released) { texture.dispose(); return; }
          if (sampler) {
            if (sampler[0] === 33071) texture.wrapS = ClampToEdgeWrapping;
            if (sampler[1] === 33071) texture.wrapT = ClampToEdgeWrapping;
          } else if (name === 'viewRamp' || (name === 'light' && surface.clampLight) || (!surface.wrap && (jelly || !color)) || (name === 'original' && surface.film?.multiply)) {
            texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
          }
          if (sampler?.[2] !== 9987) texture.minFilter = LinearMipmapNearestFilter;
          handle = {texture, key, users: 0};
          if (key) shared.set(key, handle);
        }
        handle.users++;
        handles.push(handle);
        textures[name] = handle.texture;
      }
      if (pane) {
        material.transparent = false;
        material.transmission = 1;
        material.depthWrite = true;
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
      if (edge) material.sheen = 0;
      const variant = gear ? ['transmission', 'edge', 'film', 'fabric', 'scatterTint', 'polish', 'inkLayer', 'fronds'].filter(k => surface[k]).join('-') :
        textures.lens ? 'lens' : surface.transmission ? 'backlight' : textures.glow ? 'glow' : mask ? 'mask' : '';
      const key = cacheKey.call(material) + '|showcase-' + surface.kind + (variant ? '-' + variant : '') +
        (textures.thickness ? '-thickness' : '') + (textures.direct ? '-direct' : '') + (surface.film?.surfaceOnly ? '-surface' : surface.film?.diffuse ? '-gel' : surface.film?.paintable ? '-brush' : surface.film?.multiply ? '-multiply' : '') + (textures.back ? (surface.transmission?.covered ? '-covered' : '-back') : '') +
        (surface.transmission?.inkSample ? '-ink' : '') + (surface.transmission?.unmasked ? '-full' : '') +
        (surface.film?.smooth ? '-smooth' : '') + (surface.transmission?.pigment ? '-pigment' : '') +
        (surface.enamel ? '-enamel' : '') +
        (surface.reflector ? '-reflector' : '') + (surface.textured ? '-textured' : '') +
        (textures.viewRamp ? '-ramp' : '') + (textures.rampMask ? '-masked' : '') + (surface.edge?.backTint ? '-tinted' : '');
      material.onBeforeCompile = function(shader, renderer) {
        original.call(this, shader, renderer);
        project(shader, surface, textures, mask);
        // model-viewer separates the diffuse term from the metallic reflection.
        // The editor's Three.js still uses diffuseColor for this term.
        if (!target.isObject3D && (surface.film || surface.enamel)) {
          shader.fragmentShader = shader.fragmentShader.replaceAll('material.diffuseColor', 'material.diffuseContribution');
        }
      };
      material.customProgramCacheKey = () => key;
      if (textures.original && material.userData.spl2Ink) clothMaps.set(material, textures.original);
      material.needsUpdate = true;
    } catch (error) {
      release();
      throw error;
    }
  }
  return clothMaps;
}
