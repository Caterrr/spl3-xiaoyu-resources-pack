import {Euler,MathUtils,Matrix4,Quaternion,Vector3} from './vendor/three/build/three.module.min.js';
import alternatePlacements, {basePlacements} from './customizer-spl3-headgear-styles.js?v=2e7dd1b98640';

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
