import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh, MeshPhysicalMaterial, Texture, TextureLoader, ShaderLib, SRGBColorSpace, ClampToEdgeWrapping} from '../src/vendor/three/build/three.module.min.js';
import {applyShowcase} from '../src/showcase.mjs';

const bytes = new TextEncoder().encode(JSON.stringify({bufferViews: [{buffer: 0, byteLength: 1}]}));
const data = new ArrayBuffer(bytes.length + 29);
new DataView(data).setUint32(12, bytes.length, true);
new Uint8Array(data, 20, bytes.length).set(bytes);

function gear(t, props, afterLoad) {
  const material = new MeshPhysicalMaterial({sheen: .6});
  const views = {light: 0};
  if (props.film || props.fabric) views.original = 0;
  material.userData.spl3Surface = {kind: 'textile', views, ...props};
  const released = [];
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => {
    const texture = new Texture();
    texture.addEventListener('dispose', () => released.push(texture));
    afterLoad?.(material);
    return texture;
  });
  return {material, released, scene: new Mesh(undefined, material)};
}

const edge = {tint: [.4, .8, 1], rate: .25, power: 3};

test('garment edge lighting replaces GLB sheen and releases its own textures once', async (t) => {
  const {material, released, scene} = gear(t, {edge, film: edge});
  const controller = new AbortController();
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  await applyShowcase(scene, data, controller.signal);
  assert.equal(material.sheen, 0);
  assert.equal(material.customProgramCacheKey(), key + '|showcase-textile-edge-film');
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /texture2D\(gearBase/);
  assert.deepEqual(shader.uniforms.gearEdge.value.toArray(), [.1, .2, .25]);
  assert.equal(shader.uniforms.gearLight.value.colorSpace, SRGBColorSpace);
  controller.abort();
  material.dispose();
  assert.equal(material.sheen, .6);
  assert.equal(material.onBeforeCompile, compile);
  assert.equal(material.customProgramCacheKey(), key);
  assert.equal(released.length, 2);
  assert.equal(new Set(released).size, 2);
});

test('backlight and edge variants do not share a shader and materials stay opaque', async (t) => {
  const {material, scene, released} = gear(t, {transmission: {...edge, edge: 2, scatter: .125}});
  await applyShowcase(scene, data);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /textile-transmission$/);
  assert.deepEqual(shader.uniforms.backParams.value.toArray(), [.25, .125, 2]);
  assert.equal(material.transparent, false);
  assert.equal(material.depthWrite, true);
  assert.equal(material.sheen, .6);
  material.dispose();
  assert.equal(released.length, 1);
});

test('a model removed during texture loading cannot reinstall the old material', async (t) => {
  const {material, scene, released} = gear(t, {edge}, m => m.dispose());
  const key = material.customProgramCacheKey();
  await applyShowcase(scene, data);
  assert.equal(material.customProgramCacheKey(), key);
  assert.equal(material.sheen, .6);
  assert.equal(released.length, 1);
});


test('fabric keeps the printed base and coverage separate from the directional tint', async (t) => {
  const fabric = {tint: [.5, .5, .5], inverse: true, gain: .5, tone: 7, bias: .125, noise: .25, peak: [0, 10, -.5]};
  const {material, scene, released} = gear(t, {fabric});
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  await applyShowcase(scene, data);
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /textile-fabric$/);
  assert.deepEqual([...shader.uniforms.clothParams.value], [7, .5, .125, .25]);
  assert.deepEqual(shader.uniforms.clothPeak.value.toArray(), fabric.peak);
  assert.equal(shader.uniforms.clothInverse.value, true);
  assert.match(shader.fragmentShader, /geometryViewDir = savedView/);
  assert.match(shader.fragmentShader, /#include <alphatest_fragment>/);
  material.dispose();
  assert.equal(released.length, 2);
});

test('passenger film uses the thickness mask and preserves residual light', async t => {
  const {material, released, scene} = gear(t, {});
  material.userData.spl3Surface = {
    kind: 'jelly', views: {base: 0, coat: 0}, tint: [1,1,1],
    power: .5, strength: .64, opacity: 1,
    transmission: {tint: [1,1,1], rate: .6, scatter: .85, edge: .1}
  };
  await applyShowcase(scene, data);
  const {fragmentShader, vertexShader} = ShaderLib.physical;
  const shader = {fragmentShader, vertexShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /jelly-backlight$/);
  assert.match(shader.fragmentShader, /film \*= jellyTexel.a/);
  assert.match(shader.fragmentShader, /vec4\(jellyLayer, 1.0 - film\)/);
  assert.equal(shader.fragmentShader.split('float backWeight =').length, 2);
  assert.deepEqual(shader.uniforms.backParams.value.toArray(), [.6,.85,.1]);
  material.dispose();
  assert.equal(released.length, 2);
});


test('view-dependent colour uses clamped sRGB and keeps the thickness mask separate', async t => {
  const {material, scene, released} = gear(t, {
    views: {light: 0, viewRamp: 0},
    edge: {...edge, backTint: true},
    transmission: {...edge, edge: 1, scatter: .25}
  });
  await applyShowcase(scene, data);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  const ramp = shader.uniforms.viewRamp.value;
  assert.equal(ramp.colorSpace, SRGBColorSpace);
  assert.equal(ramp.wrapS, ClampToEdgeWrapping);
  assert.equal(ramp.wrapT, ClampToEdgeWrapping);
  assert.match(material.customProgramCacheKey(), /-ramp-tinted$/);
  assert.ok(shader.fragmentShader.includes('texture2D(viewRamp, vec2(gearFacing))'));
  assert.ok(shader.fragmentShader.includes('gearSample.rgb * pow(1.0 - gearFacing'));
  assert.ok(shader.fragmentShader.includes('backWeight = gearSample.a * backParams.x'));
  material.dispose();
  assert.equal(released.length, 2);
  assert.equal(material.sheen, .6);
});

test('masked reflection keeps its linear mask independent of the sRGB ramp', async t => {
  const {material, scene, released} = gear(t, {views: {viewRamp: 0, rampMask: 0}});
  await applyShowcase(scene, data);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /-ramp-masked$/);
  assert.equal(shader.uniforms.viewRamp.value.colorSpace, SRGBColorSpace);
  assert.notEqual(shader.uniforms.rampMask.value.colorSpace, SRGBColorSpace);
  assert.equal(shader.uniforms.rampMask.value.wrapS, ClampToEdgeWrapping);
  assert.ok(shader.fragmentShader.includes('texture2D(rampMask, vMapUv).r'));
  assert.ok(!shader.fragmentShader.includes('gearSample'));
  material.dispose();
  assert.equal(released.length, 2);
});

test('a transparent shell and a reflective surface can share a model', async t => {
  const {scene, material} = gear(t, {views: {viewRamp: 0}});
  const shell = new MeshPhysicalMaterial({transmission: 1});
  shell.userData.spl2SourceRaster = {mode: 'custom', src: 'src_alpha', dst: 'one',
    opacity: 1, depthWrite: true, additiveTint: [.03, .02, .01]};
  scene.add(new Mesh(undefined, shell));
  await applyShowcase(scene, data);
  assert.equal(shell.transmission, 0);
  assert.deepEqual(shell.color.toArray(), [.03, .02, .01]);
  assert.equal(shell.transparent, true);
  assert.equal(shell.depthWrite, true);
  assert.match(material.customProgramCacheKey(), /-ramp$/);
  material.dispose();
  shell.dispose();
});

test('metal flakes keep the source normals separate from the GLB material', async t => {
  const {material, scene, released} = gear(t, {
    kind: 'flakes', views: {baseNormal: 0}, tint: [.6, .5, 0], specular: .65, gain: 6, epsilon: .1
  });
  const controller = new AbortController();
  const compile = material.onBeforeCompile;
  await applyShowcase(scene, data, controller.signal);
  assert.match(material.customProgramCacheKey(), /-flakes$/);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.deepEqual(shader.uniforms.flakeParams.value.toArray(), [.65, .1, 6]);
  assert.deepEqual(shader.uniforms.flakeTint.value.toArray(), [.6, .5, 0]);
  assert.notEqual(shader.uniforms.baseNormal.value.colorSpace, SRGBColorSpace);
  assert.equal(shader.uniforms.baseNormal.value.wrapS, ClampToEdgeWrapping);
  assert.match(shader.fragmentShader, /material.clearcoatF0 = flakeTint/);
  controller.abort();
  material.dispose();
  assert.equal(material.onBeforeCompile, compile);
  assert.equal(released.length, 1);
});

test('the tank uses its reflection once and keeps the ink mask under the film', async () => {
  const shell = new MeshPhysicalMaterial({sheen: .6});
  shell.userData.spl3Surface = {kind: 'edge', color: [1, 1, 1], strength: .2, power: 3.8, reflector: [3.99, 1.1, .2]};
  const ink = new MeshPhysicalMaterial();
  ink.userData.spl3Surface = {kind: 'film', base: [1.2, 1.2, 1.2], under: [0, 0, 0], textured: true, strength: 1, power: 10};
  const cover = new MeshPhysicalMaterial({transparent: true, opacity: .148, depthWrite: false});
  cover.userData.spl2SourceRaster = {mode: 'custom', src: 'src_alpha', dst: 'one_minus_src_alpha', depthWrite: true};
  const scene = new Mesh(undefined, shell);
  scene.add(new Mesh(undefined, ink), new Mesh(undefined, cover));
  await applyShowcase(scene, data);
  const compile = material => {
    const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
    material.onBeforeCompile(shader);
    return shader;
  };
  assert.equal(shell.sheen, 0);
  assert.match(shell.customProgramCacheKey(), /edge-reflector$/);
  assert.deepEqual(compile(shell).uniforms.shellReflector.value.toArray(), [3.99, 1.1, .2]);
  assert.match(ink.customProgramCacheKey(), /film-textured$/);
  assert.ok(compile(ink).fragmentShader.includes('diffuseColor.rgb * filmBase'));
  assert.equal(cover.depthWrite, true);
  assert.equal(cover.opacity, .148);
  for (const mat of [shell, ink, cover]) mat.dispose();
  assert.equal(shell.sheen, .6);
});

test('gel leaves reflections untinted and transmits only the uncoated fraction', async t => {
  const {scene, material, released} = gear(t, {
    film: {...edge, diffuse: true},
    transmission: {tint: [1, 1, 1], rate: .6, scatter: .6, edge: 0}
  });
  await applyShowcase(scene, data);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  const code = shader.fragmentShader;
  assert.match(material.customProgramCacheKey(), /-transmission-film-gel$/);
  assert.match(code, /#include <lights_physical_fragment>\s+material.diffuseColor = mix/);
  assert.match(code, /gearSample.a \*= 1.0 - filmWeight;/);
  assert.match(code, /float backWeight = gearSample.a \* backParams.x;/);
  assert.doesNotMatch(code, /diffuseColor.rgb = mix/);
  material.dispose();
  assert.equal(released.length, 2);
});


test('paintable bristles keep the live ink map separate from transmitted light', async t => {
  const {scene,material,released} = gear(t,{
    views: {light:0},clampLight:true,
    film: {...edge, paintable:true},
    transmission: {tint:[1,1,1], rate:.51, scatter:.75, edge:0}
  });
  await applyShowcase(scene,data);
  const shader = {fragmentShader:ShaderLib.physical.fragmentShader, uniforms:{}};
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /-transmission-film-brush$/);
  assert.match(shader.fragmentShader, /#include <map_fragment>/);
  assert.doesNotMatch(shader.fragmentShader, /gearBase/);
  assert.match(shader.fragmentShader, /gearSample.a \*= 1.0 - filmWeight;/);
  assert.equal(shader.uniforms.gearLight.value.wrapS, ClampToEdgeWrapping);
  material.dispose();
  assert.equal(released.length, 1);
});


test('map instances share only matching samplers and retain them until the final owner closes',async t=>{
  const loaded=[],disposed=[];
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>{
    const tex=new Texture();
    tex.addEventListener('dispose',()=>disposed.push(tex));
    loaded.push(tex);
    return tex;
  });
  const ctrl=new AbortController();
  const materials=[0,1].map(()=>{
    const m=new MeshPhysicalMaterial();
    m.userData.spl3Surface={
      kind:'jelly',views:{base:0,coat:0,thickness:0},tint:[1,1,1],
      samplers:{base:[10497,10497,9987],coat:[33071,10497,9985],thickness:[10497,10497,9987]},
      power:.5,strength:.64,opacity:1,transmission:{tint:[1,1,1],rate:.6,scatter:.85,edge:.1}
    };
    return m;
  });
  const blob=new Blob([data]);
  t.mock.method(blob,'arrayBuffer',()=>assert.fail('read the entire download'));
  await applyShowcase(new Mesh(undefined,materials),blob,ctrl.signal);
  assert.equal(loaded.length,3);
  assert.equal(loaded[1].wrapS,ClampToEdgeWrapping);
  assert.notEqual(loaded[0].colorSpace,loaded[2].colorSpace);
  const {fragmentShader,vertexShader}=ShaderLib.physical;
  for(const material of materials){
    const shader={fragmentShader,vertexShader,uniforms:{}};
    material.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/texture2D\(jellyThickness, jellyUV\)/);
    assert.equal(shader.uniforms.jellyThickness.value,loaded[2]);
    assert.match(material.customProgramCacheKey(),/backlight-thickness/);
  }
  materials[0].dispose();
  assert.equal(disposed.length,0);
  ctrl.abort();
  materials[1].dispose();
  assert.deepEqual(disposed,loaded);
});

test('closing a projected preview during texture loading releases late results exactly once',async t=>{
  const ctrl=new AbortController();
  const {scene,released}=gear(t,{},()=>ctrl.abort());
  await applyShowcase(scene,new Blob([data]),ctrl.signal);
  scene.material.dispose();
  assert.equal(released.length,1);
});

test('thin tinted lenses use the source opacity and restore GLB transmission on close', async t => {
  const clamp = [33071, 33071, 9985];
  const {material, scene, released} = gear(t, {
    kind: 'glass', limit: 0, boost: 0, shift: 0, densityScale: .6,
    views: {lens: 0, density: 0}, samplers: {lens: clamp, density: clamp}
  });
  material.transmission = .4;
  await applyShowcase(scene, data);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  const {paneDensity, paneOpacity, lensColor} = shader.uniforms;
  assert.equal(paneDensity.value, .6);
  assert.equal(lensColor.value.wrapS, ClampToEdgeWrapping);
  assert.equal(lensColor.value.colorSpace, SRGBColorSpace);
  assert.notEqual(paneOpacity.value.colorSpace, SRGBColorSpace);
  assert.match(shader.fragmentShader, /texture2D\(paneOpacity, vMapUv\).r \* paneDensity/);
  assert.equal(material.transmission, 1);
  material.dispose();
  assert.equal(material.transmission, .4);
  assert.equal(released.length, 2);
});

test('the undercoat changes diffuse lighting and retains the independent edge mask', async t => {
  const scatterTint = [.1, .08, .55];
  const {material, scene, released} = gear(t, {
    edge, film: {...edge, surfaceOnly: true}, scatterTint,
    views: {light: 0, original: 0, direct: 0}, samplers: {direct: [33071,33071,9985]}
  });
  await applyShowcase(scene, data);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.deepEqual(shader.uniforms.scatterTint.value.toArray(), scatterTint);
  assert.equal(shader.uniforms.directLightMask.value.wrapT, ClampToEdgeWrapping);
  assert.match(shader.fragmentShader, /mix\(material.diffuseColor, filmTint, filmWeight\)/);
  assert.doesNotMatch(shader.fragmentShader, /gearSample.a \*=/);
  assert.match(material.customProgramCacheKey(), /scatterTint-direct-surface/);
  material.dispose();
  assert.equal(released.length, 3);
});

test('painted trim takes its transmitted tint from the editable map', async (t) => {
  const transmission = {rate: .3, scatter: .5, tint: [1, 1, 1], edge: 0, inkSample: [.25, .5]};
  const {material, scene, released} = gear(t, {edge, transmission});
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  await applyShowcase(scene, data);
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /-ink$/);
  assert.deepEqual([...shader.uniforms.inkSample.value], transmission.inkSample);
  assert.match(shader.fragmentShader, /gearSample.rgb = textureLod\(map, inkSample, 0.0\)/);
  material.dispose();
  assert.equal(released.length, 1);
});

test('an inward lens keeps its metal mask linear and restores the portable alpha material', async t => {
  const {material, scene, released} = gear(t, {
    kind: 'glass', limit: 0, boost: 0, shift: 0, densityScale: .24,
    views: {lens: 0, density: 0, metal: 0},
    enamel: {
      film: edge, fabric: {tint: [.24, 0, 0], gain: .4, bias: .5, peak: [.97, 100, -1]},
      edge, height: -.02, f0: [.43, .34, 0], transmission: {...edge, scatter: .23, edge: 0}
    }
  });
  material.transparent = true;
  material.opacity = .24;
  material.depthWrite = false;
  const controller = new AbortController();
  await applyShowcase(scene, data, controller.signal);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.lensColor.value.colorSpace, SRGBColorSpace);
  assert.notEqual(shader.uniforms.enamelMetal.value.colorSpace, SRGBColorSpace);
  assert.equal(shader.uniforms.enamelHeight.value, -.02);
  assert.match(shader.fragmentShader, /indirectSpecular \*= coating\.g/);
  assert.match(shader.fragmentShader, /material.specularColor = enamelF0/);
  assert.match(shader.fragmentShader, /behind.rgb \* sqrt\(diffuseColor.rgb\)/);
  assert.equal(material.transparent, false);
  assert.equal(material.transmission, 1);
  controller.abort();
  material.dispose();
  assert.equal(material.transmission, 0);
  assert.equal(material.transparent, true);
  assert.equal(material.depthWrite, false);
  assert.equal(material.opacity, .24);
  assert.equal(released.length, 3);
});

test('the outer shell masks the rim independently of its backlight', async t => {
  const {material, scene} = gear(t, {
    edge, transmission: {...edge, scatter: .5, edge: 0, unmasked: true}
  });
  await applyShowcase(scene, data);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /gearSample\.a \* pow\(1\.0 - gearFacing, gearPower\)/);
  assert.match(shader.fragmentShader, /gearSample\.a = 1\.0;[\s\S]*float backWeight = gearSample\.a \* backParams\.x;/);
  material.dispose();
});

test('inflated layer softens normals before lighting and uses the pigment mask twice', async t => {
  const {material, scene, released} = gear(t, {
    edge: {...edge, backTint: true}, film: {...edge, surfaceOnly: true, smooth: true},
    transmission: {...edge, scatter: 1, edge: 0, pigment: true}
  });
  const controller = new AbortController();
  await applyShowcase(scene, data, controller.signal);
  assert.match(material.customProgramCacheKey(), /-surface-smooth-pigment-tinted$/);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /normal = normalize\(mix\(normal, nonPerturbedNormal, filmWeight\)\);[\s\S]*#include <lights_fragment_begin>/);
  assert.match(shader.fragmentShader, /gearSample\.rgb = diffuseColor\.rgb \* gearSample\.a;[\s\S]*gearSample\.a \*= 1\.0 - filmWeight;[\s\S]*float backWeight/);
  assert.equal(material.sheen, 0);
  controller.abort();
  material.dispose();
  assert.equal(released.length, 2);
  assert.equal(material.sheen, .6);
});

test('an opaque film can soften normals independently of backlighting', async t => {
  const {material, scene} = gear(t, {
    edge: {...edge, backTint: true}, film: {...edge, surfaceOnly: true, smooth: true}
  });
  material.alphaTest = .5;
  await applyShowcase(scene, data);
  assert.match(material.customProgramCacheKey(), /-surface-smooth-tinted$/);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /material\.diffuseColor = mix\(material\.diffuseColor, filmTint, filmWeight\);/);
  assert.doesNotMatch(shader.fragmentShader, /backWeight/);
  assert.equal(material.alphaTest, .5);
  material.dispose();
});

test('salt crust preserves alpha testing, samples both relief layers and releases textures', async t => {
  const {material, scene, released} = gear(t, {
    kind: 'saltCoat', edge, tint: [.83, .75, .61], coat: [.5, .4, .002], f0: .3,
    views: {ground: 0, frost: 0, slope: 0}
  });
  material.alphaTest = .5;
  const controller = new AbortController();
  await applyShowcase(scene, data, controller.signal);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.equal(material.sheen, 0);
  assert.equal(material.alphaTest, .5);
  assert.equal(shader.uniforms.saltGround.value.colorSpace, SRGBColorSpace);
  assert.equal(shader.uniforms.saltCrust.value.colorSpace, SRGBColorSpace);
  assert.notEqual(shader.uniforms.saltSlope.value.colorSpace, SRGBColorSpace);
  assert.match(shader.fragmentShader, /texture2D\(saltSlope, vMapUv\)\.rg/);
  assert.match(shader.fragmentShader, /texture2D\(saltSlope, saltUV\)\.ba/);
  assert.match(shader.fragmentShader, /#include <alphatest_fragment>/);
  controller.abort();
  material.dispose();
  assert.equal(released.length, 3);
  assert.equal(material.sheen, .6);
});

test('salt crystals use both source vertex masks without multiplying the fallback diffuse map', async t => {
  const {material, scene, released} = gear(t, {
    kind: 'saltLight', views: {height: 0, spark: 0}, base: [0, 0, .08],
    glow: .3, height: [1.5, .05], layer: [1.45, .1, 3.85], power: [.2, .7],
    film: [.7, .5], light: [[3.9, .75, 0], [8, 4.5, 0], [2, .1, 0]],
    spark: [[0, 1.1, .4], [2, .03, .1]]
  });
  await applyShowcase(scene, data);
  const shader = {...ShaderLib.physical, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /saltMasks = uv1;/);
  assert.match(shader.fragmentShader, /smoothstep\(0\., \.5, saltMasks\.x\)/);
  assert.match(shader.fragmentShader, /pow\(saturate\(saltMasks\.y\), saltPower\.y\)/);
  assert.match(shader.fragmentShader, /saltCos \/ max\(saltCos \* saltCos, 1e-8\)/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance = crystalGlow;/);
  material.dispose();
  assert.equal(released.length, 2);
});

for (const covered of [true, false]) {
  test('backlight coverage follows the ' + (covered ? 'film mask' : 'backlight texture'), async t => {
    const {material, scene, released} = gear(t, {
      film: {tint: [0, 0, 0], rate: .82, power: .5, surfaceOnly: true, smooth: true},
      transmission: {tint: [1, 1, 1], rate: .543, scatter: .4, edge: 0, covered},
      views: {original: 0, light: 0, back: 0}
    });
    material.alphaTest = .5;
    const stop = new AbortController();
    await applyShowcase(scene, data, stop.signal);
    const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
    material.onBeforeCompile(shader);
    assert.ok(material.customProgramCacheKey().includes(covered ? '-covered' : '-back'));
    assert.ok(shader.fragmentShader.includes(covered ? 'gearSample.a *= 1.0 - filmWeight;' :
      'gearSample.a = gearSample.r * (1.0 - filmWeight);'));
    assert.equal(shader.uniforms.gearBack.value.colorSpace, SRGBColorSpace);
    assert.equal(material.alphaTest, .5);
    stop.abort();
    material.dispose();
    assert.equal(released.length, 3);
  });
}

test('tank foil follows the original UVs and replaces the static GLB contribution', async t => {
  const {material, scene, released} = gear(t, {
    views: {light: 0, viewRamp: 0}, samplers: {light: [10497, 10497], viewRamp: [33071, 33071]},
    polish: [.1, 5.2]
  });
  const controller = new AbortController();
  const key = material.customProgramCacheKey();
  await applyShowcase(scene, data, controller.signal);
  const shader = {uniforms: {}, fragmentShader: ShaderLib.physical.fragmentShader};
  material.onBeforeCompile(shader);
  assert.equal(material.customProgramCacheKey(), key + '|showcase-textile-polish-ramp');
  assert.deepEqual(shader.uniforms.foilParams.value, new Float32Array([.1, 5.2]));
  assert.equal(shader.uniforms.viewRamp.value.wrapS, ClampToEdgeWrapping);
  assert.equal(shader.uniforms.viewRamp.value.colorSpace, SRGBColorSpace);
  assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance = diffuseColor.rgb * foil * gearSample.a'));
  assert.ok(!shader.fragmentShader.includes('texture2D(viewRamp, vec2(gearFacing))'));
  controller.abort();
  material.dispose();
  assert.equal(material.customProgramCacheKey(), key);
  assert.equal(new Set(released).size, 2);
  assert.equal(released.length, 2);
});

test('jelly backlighting replaces the portable sheen only while the original coat is active', async t => {
  const tint = [.3, .92, .81];
  const {material, scene, released} = gear(t, {
    kind: 'jelly', tint, power: .3, strength: 1, opacity: .8,
    views: {base: 0, coat: 0},
    transmission: {tint, rate: .6, scatter: .85, edge: .1}
  });
  const fallback = material.sheenColorMap = new Texture();
  const controller = new AbortController();
  const key = material.customProgramCacheKey();
  await applyShowcase(scene, data, controller.signal);
  assert.equal(material.sheen, 0);
  const shader = {uniforms: {}, fragmentShader: ShaderLib.physical.fragmentShader, vertexShader: ShaderLib.physical.vertexShader};
  material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('texture2D(jellyCoat, jellyProjection)'));
  assert.equal(material.customProgramCacheKey(), key + '|showcase-jelly-backlight');
  controller.abort();
  assert.equal(material.sheen, .6);
  assert.equal(material.sheenColorMap, fallback);
  assert.equal(material.customProgramCacheKey(), key);
  assert.equal(released.length, 2);
  material.dispose();
  fallback.dispose();
});

test('ink masks follow the moving normal UV, keeping the face and rim separate', async t => {
  const views = {light: 0, original: 0, matcap: 0, rampMask: 0};
  const inkLayer = [.001, .13, .07];
  const {material, released, scene} = gear(t, {
    edge, inkLayer, views, film: {...edge, surfaceOnly: true, smooth: true},
    transmission: {tint: edge.tint, rate: .115, scatter: .1, edge: .01}
  });
  const controller = new AbortController();
  await applyShowcase(scene, data, controller.signal);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /-inkLayer/);
  assert.deepEqual(shader.uniforms.inkTint.value.toArray(), inkLayer);
  assert.notEqual(shader.uniforms.inkMask.value.colorSpace, SRGBColorSpace);
  assert.equal(shader.uniforms.inkCap.value.colorSpace, SRGBColorSpace);
  assert.match(shader.fragmentShader, /texture2D\(inkMask, vNormalMapUv\)/);
  assert.match(shader.fragmentShader, /texture2D\(inkCap, inkUV\).r \* \(1.0 - filmWeight\)/);
  assert.ok(shader.fragmentShader.indexOf('gearPower) * gearEdge') < shader.fragmentShader.indexOf('texture2D(inkCap'));
  controller.abort();
  material.dispose();
  assert.equal(new Set(released).size, 4);
  assert.equal(released.length, 4);
});


test('fin cutouts keep the texture alpha and use their own backlight mask', async t => {
  const {material, released, scene} = gear(t, {
    edge: {...edge, backTint: true}, fronds: true,
    transmission: {tint: [.83, .05, .06], rate: .7, scatter: 1, edge: 1.5}
  });
  material.alphaTest = .5;
  const controller = new AbortController();
  await applyShowcase(scene, data, controller.signal);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
  material.onBeforeCompile(shader);
  assert.match(material.customProgramCacheKey(), /-fronds/);
  assert.match(shader.fragmentShader, /diffuseColor.rgb = diffuse \* gearSample.rgb;/);
  assert.match(shader.fragmentShader, /#include <alphatest_fragment>/);
  assert.equal(material.alphaTest, .5);
  material.dispose();
  controller.abort();
  assert.equal(released.length, 1);
});

test('viewer and editor send the same coating to their respective lighting inputs', async t => {
  const {readFile} = await import('node:fs/promises');
  const viewer = await readFile(new URL('../src/vendor/model-viewer.min.js', import.meta.url), 'utf8');
  const {ShaderChunk} = await import('../src/vendor/three/build/three.module.min.js');
  assert.match(viewer, /material\.diffuseContribution = diffuseColor\.rgb/);
  assert.match(ShaderChunk.lights_physical_fragment, /material\.diffuseColor = diffuseColor\.rgb/);

  const film = {rate: .5, power: 6, tint: [.47, .71, .47], surfaceOnly: true};
  const {material, released, scene} = gear(t, {film});
  const facade = {model: {materials: [{[Symbol('correlatedObjects')]: new Set([material])}]}};
  for (const target of [facade, scene]) {
    const ac = new AbortController();
    await applyShowcase(target, data, ac.signal);
    const shader = {fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {}};
    material.onBeforeCompile(shader);
    const input = target === facade ? 'diffuseContribution' : 'diffuseColor';
    assert.ok(shader.fragmentShader.includes('material.' + input + ' = mix(material.' + input + ', filmTint, filmWeight)'));
    ac.abort();
  }
  material.dispose();
  assert.equal(new Set(released).size, 4);
});

