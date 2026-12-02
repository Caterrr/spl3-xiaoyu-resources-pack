import {Box3,Euler,MathUtils,Matrix4,Quaternion,Vector3} from './vendor/three/build/three.module.min.js';
import alternatePlacements, {basePlacements} from './customizer-spl3-headgear-styles.js?v=39fcb9331a56';

// Fitting changes the accessory's placement only. The original hair always stays visible.
export async function loadHeadgearFit(headgear, hair) {
  const {default: fits} = await import('./customizer-spl3-headgear-fit-data.js?v=4a4d8ed1aa9b');
  return fits[headgear.sha256.slice(0, 16)]?.[hair.sha256.slice(0, 16)];
}

export function applyHeadgearFit(fit, headgear) {
  if (!fit) return;
  headgear.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (fit.width) mesh.geometry.scale(fit.width, 1, fit.width);
    if (fit.offset) mesh.geometry.translate(...fit.offset);
  });
}

export function hasAlternateHeadgear(entry) {
  return Object.hasOwn(alternatePlacements, entry?.source);
}

function placementForHair(style, hair) {
  const hairstyle = /(?:SQD|OCT)\d{3}/.exec(hair.source)?.[0];
  return style.byHair[hairstyle] ?? style.defaultPlacement;
}

export function standardHeadgearPlacement(entry, hair) {
  const style = basePlacements[entry.source];
  return style ? placementForHair(style, hair) : null;
}

export function alternateHeadgearStyle(entry, hair) {
  const style = alternatePlacements[entry.source];
  return {
    placement: placementForHair(style, hair),
    hideEars: style.hideEars,
  };
}

export function headgearPlacementMatrix(rig, transform) {
  if (!transform) return null;
  const [rotation, translation, scale] = transform;
  if (rotation.every(value => value === 0) && translation.every(value => value === 0) && scale.every(value => value === 1)) return null;
  const pivot = rig.getObjectByName('Head').getWorldPosition(new Vector3());
  const [x, y, z] = rotation.map(MathUtils.degToRad);
  const angle = new Quaternion().setFromEuler(new Euler(x, y, z, 'ZYX'));
  // The source transforms use the same Y-up axes as the character at rest.
  const placement = new Matrix4().compose(new Vector3(...translation), angle, new Vector3(...scale));
  return new Matrix4().makeTranslation(pivot)
    .multiply(placement)
    .multiply(new Matrix4().makeTranslation(pivot.negate()));
}

export function applyHeadgearPlacement(scene, placement) {
  scene.updateMatrixWorld(true);
  const sourceGeometries = new Set();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const bindSpace = mesh.isSkinnedMesh ? mesh.bindMatrix : mesh.matrixWorld;
    const local = bindSpace.clone().invert().multiply(placement).multiply(bindSpace);
    // GLTFLoader can share geometry between nodes with different bind transforms.
    sourceGeometries.add(mesh.geometry);
    mesh.geometry = mesh.geometry.clone().applyMatrix4(local);
  });
  for (const geometry of sourceGeometries) geometry.dispose();
}

export function mountLibraryHeadgear(character, rig, scene, entry, fit, style) {
  const head = rig.getObjectByName('Head');
  if (!head?.isBone) throw Error('发饰缺少头部挂点');

  // Move the complete library asset into character bind space, then parent it to the head.
  // Its original materials, geometry and accessory bones travel together.
  const [x, y, z] = fit?.offset ?? [0, 0, 0];
  const width = fit?.width ?? 1;
  const placement = new Matrix4().makeTranslation(x, y, z)
    .multiply(new Matrix4().makeScale(width, 1, width))
    .multiply(new Matrix4().fromArray(entry.headMount));
  if (style) placement.premultiply(style);
  scene.name = entry.source;
  scene.userData = {game: 'spl3', kind: 'headgear', source: entry.source};
  scene.applyMatrix4(placement);
  character.add(scene);
  character.updateMatrixWorld(true);
  head.attach(scene);
}

export function createHeadgearAdjustment(meshes, mountedScene) {
  const bounds = new Box3();
  for (const mesh of meshes) bounds.expandByObject(mesh, true);
  const pivot = bounds.getCenter(new Vector3());
  if (mountedScene) {
    const base = mountedScene.matrix.clone();
    const position = mountedScene.position.clone();
    const rotation = mountedScene.quaternion.clone();
    const scale = mountedScene.scale.clone();
    const headFrame = mountedScene.parent.matrixWorld.clone();
    const inverseHeadFrame = headFrame.clone().invert();
    return transform => {
      if (!transform) {
        mountedScene.position.copy(position);
        mountedScene.quaternion.copy(rotation);
        mountedScene.scale.copy(scale);
        return;
      }
      const local = inverseHeadFrame.clone().multiply(adjustmentMatrix(pivot, transform)).multiply(headFrame).multiply(base);
      local.decompose(mountedScene.position, mountedScene.quaternion, mountedScene.scale);
    };
  }

  // Keep the original bind-space vertices so every update is relative to the default fit.
  // Leave the joints themselves untouched so the rest of the character animates normally.
  const binds = meshes.map(mesh => (mesh.isSkinnedMesh ? mesh.bindMatrix : mesh.matrixWorld).clone());
  let parts;
  return transform => {
    if (!parts) parts = prepareAdjustableMeshes(meshes, binds);
    const adjustment = transform && adjustmentMatrix(pivot, transform);
    for (const {mesh, bind, inverseBind, attributes} of parts) {
      for (const [attribute, base] of attributes) {
        attribute.array.set(base);
        attribute.needsUpdate = true;
      }
      if (adjustment) mesh.geometry.applyMatrix4(inverseBind.clone().multiply(adjustment).multiply(bind));
      else {
        if (mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      }
      if (mesh.isSkinnedMesh) mesh.boundingBox = mesh.boundingSphere = null;
    }
  };
}

function adjustmentMatrix(pivot, [x, y, z, rx, ry, rz, scale]) {
  const move = new Vector3(x / 100, y / 100, z / 100).add(pivot);
  const angles = new Euler(MathUtils.degToRad(rx), MathUtils.degToRad(ry), MathUtils.degToRad(rz), 'ZYX');
  return new Matrix4().compose(move, new Quaternion().setFromEuler(angles), new Vector3().setScalar(scale / 100))
    .multiply(new Matrix4().makeTranslation(pivot.clone().negate()));
}

function prepareAdjustableMeshes(meshes, binds) {
  const originals = new Set();
  const parts = meshes.map((mesh, index) => {
    originals.add(mesh.geometry);
    mesh.geometry = mesh.geometry.clone();
    const attributes = ['position','normal','tangent'].flatMap(name => {
      let attribute = mesh.geometry.getAttribute(name);
      if (!attribute) return [];
      if (attribute.isInterleavedBufferAttribute) {
        attribute = attribute.clone();
        mesh.geometry.setAttribute(name, attribute);
      }
      return [[attribute, attribute.array.slice()]];
    });
    const bind = binds[index];
    return {mesh, bind, inverseBind:bind.clone().invert(), attributes};
  });
  for (const geometry of originals) geometry.dispose();
  return parts;
}
