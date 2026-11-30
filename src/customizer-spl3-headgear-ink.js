import inkMasks from './customizer-spl3-headgear-ink-data.js?v=75ecaae2010a';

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
