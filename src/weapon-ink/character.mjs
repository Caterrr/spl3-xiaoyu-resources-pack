import {CanvasTexture, Source, SRGBColorSpace} from 'three';
import {loadModelFile} from '../model-files.js';
import {inkProfile} from './profile.mjs';
import {tint} from '../customizer-core.js';

export async function loadWeaponSurfaces(item, glb, signal) {
  const profile = await inkProfile(item);
  signal.throwIfAborted();
  if (!profile) return [];
  const blend = await loadModelFile(item, 'blend', {signal});
  signal.throwIfAborted();
  const worker = new Worker(new URL('./character-worker.mjs', import.meta.url), {type:'module'});
  let cancel;
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, {once:true});
      worker.onmessage = ({data}) => data.error ? reject(Error(data.error)) : resolve(data.surfaces);
      worker.onerror = event => reject(Error(event.message || '武器墨水遮罩加载失败'));
      worker.postMessage({profile, blend, glb});
    });
  } finally {
    signal.removeEventListener('abort', cancel);
    worker.terminate();
  }
}

export function attachWeaponTints({scene, parser}, surfaces) {
  const bindings = [];
  const used = new Set();
  scene.traverse(object => {
    if (object.material) for (const material of [object.material].flat()) used.add(material);
  });
  for (const surface of surfaces) {
    const {materials, width, height, black, white, paint} = surface;
    for (const material of used) {
      if (!materials.includes(parser.associations.get(material)?.materials)) continue;
      if (surface.emissive) {
        bindings.push({material, originalEmission:material.emissive.clone()});
        continue;
      }
      const original = material.map, originalColor = paint && material.color.clone();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      const pixels = ctx.createImageData(width, height);
      pixels.data.set(black); // tint() writes RGB and preserves the original alpha.
      const map = original ? original.clone() : new CanvasTexture(canvas);
      map.source = new Source(canvas);
      map.colorSpace = SRGBColorSpace;
      map.flipY = false;
      if (paint) {
        map.offset.set(0,0);
        map.repeat.set(1,1);
        map.rotation = 0;
        map.channel = 0;
        material.color.setRGB(1,1,1);
      }
      material.map = map;
      material.needsUpdate = true;
      bindings.push({material, original, originalColor, ctx, pixels, black, white});
    }
  }
  return bindings;
}

export function restoreWeaponTints(bindings) {
  for (const {material, original, originalColor, originalEmission} of bindings) {
    if (originalEmission) {
      material.emissive.copy(originalEmission);
    } else {
      material.map.dispose();
      material.map = original;
      if (originalColor) material.color.copy(originalColor);
      material.needsUpdate = true;
    }
  }
}

// Untouched scene props need only the GLB. Fetch the mask once on the first color edit.
export function propInk({scene, parser:{associations}}, {asset, blob}, signal) {
  let pending, bindings, latest = 0;
  function reset() {
    if (bindings) restoreWeaponTints(bindings);
    bindings = undefined;
  }
  signal.addEventListener('abort', reset, {once:true});
  return async color => {
    const ticket = ++latest;
    if (!color) { reset(); return; }
    if (!bindings) {
      pending ??= loadWeaponSurfaces(asset, blob, signal).catch(error => {
        pending = undefined;
        throw error;
      });
      const surfaces = await pending;
      if (signal.aborted || ticket !== latest) return;
      bindings = attachWeaponTints({scene, parser:{associations}}, surfaces);
    }
    tint(bindings, color);
  };
}
