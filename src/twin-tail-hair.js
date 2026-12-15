import {arrangeMesh} from './hair-arrange-mesh.js?v=b398f52e6362';
import {gearStyles, profiles} from './twin-tail-presets.js?v=3e3a28eb774b';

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
