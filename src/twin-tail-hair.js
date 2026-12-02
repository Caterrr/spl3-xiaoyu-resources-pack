import {BufferAttribute, BufferGeometry, Matrix3, Matrix4, Vector3} from './vendor/three/build/three.module.min.js';
import {gearStyles, profiles} from './twin-tail-presets.js?v=3e3a28eb774b';

function arrangeMesh(mesh, profile) {
  const original = mesh.geometry;
  const {position, normal, skinIndex, skinWeight} = original.attributes;
  const hidden = new Set();
  const joints = mesh.skeleton.bones.map((bone, i) => {
    if (profile.hide.includes(bone.name.split('_')[0])) hidden.add(i);
    const rows = profile.bones[bone.name];
    if (!rows) return null;
    const toJoint = mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix);
    const delta = new Matrix4().set(...rows, 0, 0, 0, 1);
    const transform = toJoint.clone().invert().multiply(delta).multiply(toJoint);
    return {transform, normalMatrix:new Matrix3().getNormalMatrix(transform)};
  });

  // Side and Back are disjoint islands in both SQD004 meshes. Drop the
  // unused vertices too so camera bounds and Blender imports see the same hair.
  const remap = new Int32Array(position.count).fill(-1);
  const vertices = [];
  for (let v = 0; v < position.count; v++) {
    for (let slot = 0; slot < 4; slot++) {
      if (skinWeight.getComponent(v, slot) && !hidden.has(skinIndex.getComponent(v, slot))) {
        remap[v] = vertices.length;
        vertices.push(v);
        break;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.name = original.name;
  const index = original.index.array;
  const triangles = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = remap[index[i]], b = remap[index[i + 1]], c = remap[index[i + 2]];
    if (a >= 0 && b >= 0 && c >= 0) triangles.push(a, b, c);
  }
  geometry.setIndex(triangles);
  for (const [name, attribute] of Object.entries(original.attributes)) {
    const ArrayType = attribute.array.constructor;
    const copy = new BufferAttribute(new ArrayType(vertices.length * attribute.itemSize), attribute.itemSize, attribute.normalized);
    vertices.forEach((v, i) => {
      for (let k = 0; k < attribute.itemSize; k++) copy.setComponent(i, k, attribute.getComponent(v, k));
    });
    geometry.setAttribute(name, copy);
  }

  const point = new Vector3(), direction = new Vector3(), value = new Vector3();
  const moved = new Vector3(), rotated = new Vector3();
  vertices.forEach((v, i) => {
    point.fromBufferAttribute(position, v);
    direction.fromBufferAttribute(normal, v);
    moved.set(0, 0, 0);
    rotated.set(0, 0, 0);
    for (let slot = 0; slot < 4; slot++) {
      const weight = skinWeight.getComponent(v, slot);
      if (!weight) continue;
      const joint = joints[skinIndex.getComponent(v, slot)];
      moved.addScaledVector(joint ? value.copy(point).applyMatrix4(joint.transform) : point, weight);
      rotated.addScaledVector(joint ? value.copy(direction).applyMatrix3(joint.normalMatrix) : direction, weight);
    }
    rotated.normalize();
    geometry.attributes.position.setXYZ(i, moved.x, moved.y, moved.z);
    geometry.attributes.normal.setXYZ(i, rotated.x, rotated.y, rotated.z);
  });
  mesh.geometry = geometry;
}

export function arrangeTwinTails(hair, source, headgear, alternate) {
  if (source !== 'Har_SQD004_F' && source !== 'Har_SQD004_M') return;
  const styles = gearStyles.get(headgear) ?? gearStyles.get(headgear?.replace(/_[FM]$/, ''));
  const profile = profiles[styles?.[alternate ? 1 : 0] ?? 'Blitz_SQD004_0'];
  const originals = new Set();
  hair.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    originals.add(mesh.geometry);
    arrangeMesh(mesh, profile);
  });
  for (const geometry of originals) geometry.dispose();
}
