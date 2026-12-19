import {EquirectangularReflectionMapping} from 'three';
import {HDRLoader} from './vendor/three/examples/jsm/loaders/HDRLoader.js';

// Match the library's environment on dark metal without relighting the rest of the scene.
export async function studioReflection(root, intensity, signal, environment) {
  const materials = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    for (const mat of [].concat(node.material)) {
      if (mat?.isMeshStandardMaterial && !mat.envMap) materials.add(mat);
    }
  });
  if (!materials.size || signal.aborted) return;
  const url = new URL(environment === 'diffuse' ? './assets/sky-diffuse.hdr' : './assets/studio-neutral.hdr', import.meta.url);
  const map = await new HDRLoader().loadAsync(url.href);
  if (signal.aborted) { map.dispose(); return; }
  map.mapping = EquirectangularReflectionMapping;
  for (const mat of materials) {
    mat.envMap = map;
    mat.envMapIntensity = intensity;
    mat.needsUpdate = true;
  }
}
