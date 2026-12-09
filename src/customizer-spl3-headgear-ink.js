import inkMasks from './customizer-spl3-headgear-ink-data.js?v=d59b3bb07878';

// Sea-Me-Nots use the player's hue complement on the frame, not the dark lenses.
export function headgearComplementMaterials(scene, entry) {
  const materials = new Set();
  if (entry?.source !== 'Hed_EYE030' || entry.sha256 !== '0c1cccfe617951039393641a3e03cec6b6df54403eb1e5a3a7f098f6b228b920') return materials;
  scene.traverse(node => {
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (material?.name === '0852_M_EYE030' && material.userData.tintBlack && material.userData.tintWhite) materials.add(material);
    }
  });
  return materials;
}

export function headgearInkMasks(scene, entry) {
  const masks = inkMasks[entry?.source];
  if (!masks || masks.asset !== entry.sha256) return;

  const bindings = new Map();
  scene.traverse(node => {
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      const mask = masks.materials[material?.name];
      if (!material?.map || !mask) continue;
      bindings.set(material, {
        url: new URL('./assets/headgear/ink/' + mask, import.meta.url).href,
        usesOriginalAlbedo: masks.usesOriginalAlbedo,
      });
    }
  });
  return bindings;
}
