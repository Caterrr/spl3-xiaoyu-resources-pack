import test from 'node:test';
import assert from 'node:assert/strict';
import {Bone, BufferAttribute, BufferGeometry, Group, Skeleton, SkinnedMesh} from '../src/vendor/three/build/three.module.min.js';
import {arrangeTwinTails} from '../src/twin-tail-hair.js';

function hairFixture() {
  const bones = ['Head_Root', 'Side_1_L', 'Back_1'].map(name => Object.assign(new Bone(), {name}));
  const geometry = new BufferGeometry();
  const indices = [], vertices = [], weights = [], joints = [];
  for (let bone = 0; bone < bones.length; bone++) {
    for (const xyz of [[0,0,0], [1,0,0], [0,1,0]]) {
      indices.push(indices.length);
      vertices.push(...xyz);
      joints.push(bone,0,0,0);
      weights.push(1,0,0,0);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(vertices), 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(Uint16Array.from(joints), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(Float32Array.from(weights), 4));
  geometry.computeVertexNormals();
  const mesh = new SkinnedMesh(geometry);
  mesh.bind(new Skeleton(bones));
  return new Group().add(mesh);
}

test('twin tails select one game arrangement for the active headgear and wear style', () => {
  for (const sex of ['F', 'M']) {
    for (const [gear, alternate, expectedBones] of [
      [undefined, false, [0,1]], ['Hed_CAP001', false, [0,2]],
      ['Hed_CAP002', false, [0,2]], ['Hed_CAP002', true, [0]],
      ['Hed_EYE001', false, [0,1]], [undefined, false, [0,1]]
    ]) {
      const scene = hairFixture();
      arrangeTwinTails(scene, 'Har_SQD004_'+sex, gear, alternate);
      const {index, attributes} = scene.children[0].geometry;
      assert.equal(index.count, expectedBones.length * 3);
      assert.deepEqual([...new Set(Array.from(index.array, v => attributes.skinIndex.getX(v)))], expectedBones);
      assert.equal(attributes.position.count, index.count);
    }
  }
});

test('other hairstyles keep their geometry', () => {
  const hair = hairFixture();
  const geometry = hair.children[0].geometry;
  arrangeTwinTails(hair, 'Har_SQD014_F', 'Hed_CAP001', false);
  assert.equal(hair.children[0].geometry, geometry);
});
