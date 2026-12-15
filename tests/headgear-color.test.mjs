import assert from 'node:assert/strict';
import test from 'node:test';
import headgear from '../src/customizer-spl3-extra-headgear.js';
import {registerHooks} from 'node:module';
import {Group, Mesh, MeshBasicMaterial, Texture} from '../src/vendor/three/build/three.module.min.js';
import {headgearComplementMaterials, headgearInkMasks} from '../src/customizer-spl3-headgear-ink.js';

// Match the website's import map without installing a second copy of Three.js.
const hooks = registerHooks({resolve(specifier, context, next) {
  return specifier === 'three'
    ? {url:new URL('../src/vendor/three/build/three.module.min.js', import.meta.url).href, shortCircuit:true}
    : next(specifier, context);
}});
const {prepareTints, tintCharacter} = await import('../src/customizer-core.js');
hooks.deregister();

// Tiny endpoint textures exercise the production canvas/tint path. The second
// texel is fixed trim, including alpha; these are not copies of the game assets.
const black = [0,0,0,255, 41,36,28,123];
const white = [255,255,255,255, 41,36,28,123];
const images = new Map([['black', black], ['white', white]]);
globalThis.Image = class {
  set src(value) {
    this.width = 2; this.height = 1;
    this.rgba = new Uint8ClampedArray(images.get(value));
  }
  async decode() {}
};
globalThis.document = {createElement(name) {
  assert.equal(name, 'canvas');
  const canvas = {width:0, height:0};
  const ctx = {
    drawImage(image) {canvas.rgba = image.rgba.slice();},
    getImageData() {return {data:canvas.rgba.slice()};},
    putImageData(pixels) {canvas.rgba = pixels.data.slice();},
  };
  canvas.getContext = () => ctx;
  return canvas;
}};

const entry = {source:'Hed_EYE030', sha256:'0c1cccfe617951039393641a3e03cec6b6df54403eb1e5a3a7f098f6b228b920'};
function material(name, tinted = true) {
  const result = new MeshBasicMaterial({name, map:new Texture({width:2, height:1, rgba:new Uint8ClampedArray(black)})});
  if (tinted) result.userData = {tintBlack:'black', tintWhite:'white'};
  return result;
}

test('Sea-Me-Nots frame follows the linear hue complement through prepareTints and tintCharacter', async () => {
  const frame = material('0852_M_EYE030');
  const lens = material('0852_M_EYE030_Lens', false);
  lens.map.image.rgba.set([18,18,18,255, 18,18,18,255]);
  const lensMap = lens.map, lensPixels = lens.map.image.rgba.slice();
  const ordinary = material('ordinary-team-color');
  const headgear = new Group();
  headgear.add(new Mesh(undefined, frame), new Mesh(undefined, lens));
  const character = new Group();
  character.add(headgear, new Mesh(undefined, ordinary));
  const tints = await prepareTints(character, headgearInkMasks(headgear, entry), null, headgearComplementMaterials(headgear, entry));
  assert.equal(tints.length, 2);
  for (const [color, own, complement] of [
    ['#ff5d1c', [255,93,28], [28,244,255]],
    ['#3587ed', [53,135,237], [237,209,53]],
  ]) {
    tintCharacter(tints, {color, hairTipColor:'#ef68ae'});
    assert.deepEqual([...frame.map.image.rgba], [...complement,255, ...black.slice(4)]);
    assert.deepEqual([...ordinary.map.image.rgba], [...own,255, ...black.slice(4)]);
    assert.equal(lens.map, lensMap);
    assert.deepEqual(lens.map.image.rgba, lensPixels);
  }
  for (const [color, value] of [['#eeeeee',238], ['#222222',34]]) {
    tintCharacter(tints, {color});
    assert.deepEqual([...frame.map.image.rgba.slice(0,3)], [value,value,value]);
  }
});

test('complement binding requires the exact source, asset digest and frame material', () => {
  const frame = material('0852_M_EYE030'), lens = material('0852_M_EYE030_Lens');
  const other = material('0852_M_EYE030_other'), uncolored = material('0852_M_EYE030', false);
  const scene = new Group();
  scene.add(new Mesh(undefined, [frame, lens, other, uncolored]));
  assert.deepEqual([...headgearComplementMaterials(scene, entry)], [frame]);
  assert.equal(headgearComplementMaterials(scene, {...entry, source:'Hed_EYE031'}).size, 0);
  assert.equal(headgearComplementMaterials(scene, {...entry, sha256:'different-asset'}).size, 0);
  assert.equal(headgearComplementMaterials(undefined, undefined).size, 0);
});

test('ordinary prepareTints callers keep the existing player-color path', async () => {
  const frame = material('0852_M_EYE030');
  const root = new Group(); root.add(new Mesh(undefined, frame));
  const tints = await prepareTints(root);
  tintCharacter(tints, {color:'#3587ed'});
  assert.deepEqual([...frame.map.image.rgba], [53,135,237,255, ...black.slice(4)]);
});

test('shared headgear keeps independent mounts and distinct fits keep both original assets',()=>{
  for(const item of headgear){
    const {female,male}=item.variants;
    assert.notEqual(female.headMount,male.headMount);
    for(const shape of [female,male]){
      assert.equal(shape.headMount.length,16);
      assert.ok(shape.headMount.every(Number.isFinite));
      assert.equal(shape.id,'spl3:'+shape.source);
      assert.ok(shape.url.endsWith('/'+shape.sha256+'.glb.gz'));
    }
    assert.equal(item.poster,male.poster);
  }
  const pair=headgear.find(item=>item.id==='spl3:Hed_EYE016').variants;
  assert.equal(pair.female.source,'Hed_EYE016_F');
  assert.equal(pair.male.source,'Hed_EYE016_M');
  assert.notEqual(pair.female.sha256,pair.male.sha256);
});
