import {CanvasTexture, Source, SRGBColorSpace} from 'three';
import {loadModelFile} from '../model-files.js?v=a8179dcb47a1';

let profiles;
function getProfiles() {
  if (!profiles) profiles = fetch(new URL('./materials.json?v=e67a294bc2df', import.meta.url)).then(response => {
    if (!response.ok) throw Error('武器墨水遮罩目录加载失败');
    return response.json();
  }).catch(error => { profiles = undefined; throw error; });
  return profiles;
}

export async function loadWeaponSurfaces(item, glb, signal) {
  const profile = item.inkProfile === undefined ? (await getProfiles())[item.id] : item.inkProfile;
  signal.throwIfAborted();
  if (!profile || profile.glb !== item.glbSha256 || profile.blend !== item.blendSha256) return [];
  const blend = await loadModelFile(item, 'blend', {signal});
  signal.throwIfAborted();
  const worker = new Worker(new URL('./character-worker.mjs?v=4b4def273953', import.meta.url), {type:'module'});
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
      const original = material.map;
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
      bindings.push({material, original, ctx, pixels, black, white});
    }
  }
  return bindings;
}
