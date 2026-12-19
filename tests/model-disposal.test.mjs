import {test} from 'node:test';
import assert from 'node:assert/strict';
import {disposeModel} from '../src/model-disposal.mjs';

for (const closeImages of [true, false]) {
  test('shared stage resources are released once with closeImages = ' + closeImages, () => {
    const resource = () => ({calls: 0, dispose() { this.calls++; }});
    const image = {calls: 0, close() { this.calls++; }};
    const map = {...resource(), isTexture: true, image};
    const envMap = {...resource(), isTexture: true, image};
    const a = {...resource(), map, alphaMap: map, envMap};
    const b = {...resource(), envMap};
    const geometry = resource(), skeleton = resource();
    const root = {traverse(fn) {
      fn({geometry, skeleton, material: [a, b]});
      fn({geometry, skeleton, material: b});
      fn({});
    }};
    disposeModel(root, closeImages);
    for (const value of [map, envMap, a, b, geometry, skeleton]) assert.equal(value.calls, 1);
    assert.equal(image.calls, Number(closeImages));
  });
}

