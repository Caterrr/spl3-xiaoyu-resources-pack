import {arrangeMesh} from './hair-arrange-mesh.js';
import {arrangeTwinTails} from './twin-tail-hair.js';

// The original afro has five mutually exclusive shells on the same rig.
// Cache the complete asset separately from the single-shell, bare hairstyle.
const shells = {
  Har_OCT003_F: {
    url:new URL('./assets/headgear/hair-oct003-f-23baf95469c0.glb.gz', import.meta.url).href,
    bytes:543580, sha256:'23baf95469c079761ed39d4393c1a3af8ebf1b973345fbe180fec984d8074731'
  },
  Har_OCT003_M: {
    url:new URL('./assets/headgear/hair-oct003-m-4cf50af0c49c.glb.gz', import.meta.url).href,
    bytes:544412, sha256:'4cf50af0c49c5d892d09f003fb05b0c9175e43a21327ca55dab0b73194487df0'
  }
};

// Controls are rendered synchronously, before the joint table is requested.
// These two masks fully enclose only the listed styles. Keep this in sync with
// the covered presets (checked for both avatars in headgear-hair.test.mjs).
const enclosed = new Set(['OCT003','OCT006','SQD000','SQD002','SQD003']);
export function coveredHair(source, gear, alternate) {
  return !alternate && (gear === 'Hed_AMB004' || gear === 'Hed_AMB016') &&
    enclosed.has(source.split('_')[1]);
}

export async function hairProfile(source, gear, alternate) {
  if (!gear) return;
  const match = /^Har_((?:SQD|OCT)\d{3})_([FM])$/.exec(source);
  if (!match || match[1] === 'SQD004') return;
  const {styles, profiles} = await import('./spl3-hair-profiles.js');
  const index = styles.get(gear + (alternate ? '!' : ''))?.[match[1]];
  return profiles[Array.isArray(index) ? index[Number(match[2] === 'M')] : index];
}

export function hairAsset(entry, profile) {
  return profile?.shell && !profile.covered ? {...entry, ...shells[entry.source], id:entry.id+'-shells'} : entry;
}

export function fitHair(scene, entry, gear, alternate, profile) {
  if (!profile) return arrangeTwinTails(scene, entry.source, gear, alternate);
  const parts = [];
  scene.traverse(node => { if (node.isSkinnedMesh) parts.push(node); });
  // A fully enclosed hairstyle has no visible locks under this headgear.
  if (profile.covered) {
    for (const mesh of parts) mesh.visible = false;
    return;
  }
  if (profile.shell) {
    if (!parts.some(mesh => mesh.name.startsWith(profile.shell+'__'))) throw Error('发型与头饰不匹配');
    for (const mesh of parts) {
      if (!mesh.name.startsWith(profile.shell+'__')) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
    }
  }
  const originals = new Set();
  for (const mesh of parts) {
    if (!mesh.parent) continue;
    originals.add(mesh.geometry);
    arrangeMesh(mesh, profile);
  }
  for (const geometry of originals) geometry.dispose();
}
