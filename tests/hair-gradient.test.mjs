import assert from 'node:assert/strict';
import test from 'node:test';
import {Group, Mesh, MeshBasicMaterial, BufferGeometry, Float32BufferAttribute} from '../src/vendor/three/build/three.module.min.js';
import {DEFAULT_HAIR_GRADIENT, hairGradientMaps, hairGradientWeights, normalizeHairGradient} from '../src/hair-gradient.js';

function strand(name, low, high) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0,low,0, 1,low,0, 0,high,0, 1,high,0],3));
  // In this fixture the upper vertices sample the bottom of the texture.
  geometry.setAttribute('uv', new Float32BufferAttribute([0,0, 1,0, 0,1, 1,1],2));
  geometry.setIndex([0,1,2, 2,1,3]);
  const material = new MeshBasicMaterial({name});
  material.userData.tintBlack = 'asset';
  return new Mesh(geometry,material);
}

test('hair weights follow rest height across material boundaries and exclude attached accessories', () => {
  const root = new Group();
  const top = strand('0710_M_TeamColorSub', .5, 1);
  const bottom = strand('0710_M_TeamColor', 0, .5);
  const accessory = strand('0710_M_Accessory', -10, 10);
  root.add(top, bottom, accessory);
  const maps = hairGradientMaps(root);
  assert.equal(maps.size,2);
  assert.ok(!maps.has(accessory.material));
  root.rotation.z = Math.PI;
  root.updateMatrixWorld(true);
  const upper = hairGradientWeights(maps.get(top.material)(16,16),18,68);
  const lower = hairGradientWeights(maps.get(bottom.material)(16,16),18,68);
  assert.equal(upper.at(-1),0);
  assert.equal(lower[0],255);
  assert.ok(Math.abs(upper[0]-lower.at(-1)) < 24);
  assert.ok(upper[0] > 80 && upper[0] < 180);
});

test('repositions and resizes the transition on one rest-depth map, including hard edges', () => {
  const depths = [0, .125, .25, .375, .5, .625, .75, .875, 1];
  const weights = hairGradientWeights(depths, 25, 50);
  assert.deepEqual([...weights], [0,0,0,40,128,215,255,255,255]);
  assert.equal(hairGradientWeights(depths, 50, 25, weights), weights);
  assert.deepEqual([...weights], [0,0,0,0,0,128,255,255,255]);
  assert.deepEqual([...hairGradientWeights(depths, 50, 0)], [0,0,0,0,255,255,255,255,255]);
  assert.deepEqual([...hairGradientWeights(depths, 100, 0)], [0,0,0,0,0,0,0,0,255]);
});

test('legacy ranges retain their appearance and values stay within the full hair length', () => {
  assert.deepEqual(normalizeHairGradient({}), DEFAULT_HAIR_GRADIENT);
  assert.deepEqual(normalizeHairGradient({hairGradientStart:null, hairGradientLength:NaN}), DEFAULT_HAIR_GRADIENT);
  assert.deepEqual(normalizeHairGradient({hairGradientStart:83.8, hairGradientLength:68}), {hairGradientStart:84,hairGradientLength:16});
  assert.deepEqual(normalizeHairGradient({hairGradientStart:-5, hairGradientLength:125}), {hairGradientStart:0,hairGradientLength:100});
});
