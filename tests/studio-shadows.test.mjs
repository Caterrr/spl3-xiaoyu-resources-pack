import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studioShadows} from '../src/studio-shadows.mjs';

test('switching models cannot leave a bitmap on the shared opaque shadow pass', () => {
  const mesh = {isMesh:true};
  studioShadows(mesh, true, true);
  const shadow = {map:{}, alphaMap:{}, alphaTest:0};
  mesh.onBeforeShadow(null, mesh, null, null, null, shadow);
  assert.equal(shadow.map, null);
  assert.equal(shadow.alphaMap, null);
  assert.ok(mesh.castShadow && mesh.receiveShadow);
});

test('cutout masks, custom depth materials and ground receivers are preserved', () => {
  const mesh = {isMesh:true};
  studioShadows(mesh, true, false);
  const cutout = {map:{}, alphaMap:{}, alphaTest:0.5};
  const saved = {...cutout};
  mesh.onBeforeShadow(null, mesh, null, null, null, cutout);
  assert.deepEqual(cutout, saved);
  const custom = {isMesh:true, customDepthMaterial:{}, onBeforeShadow:()=>{}};
  const before = custom.onBeforeShadow;
  studioShadows(custom, true, false);
  assert.equal(custom.onBeforeShadow, before);
  const ground = {isMesh:true};
  studioShadows(ground, false, true);
  assert.deepEqual(ground, {isMesh:true, castShadow:false, receiveShadow:true});
});
