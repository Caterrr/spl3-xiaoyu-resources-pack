import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {addOrderGear} from './order-gear.mjs';
import {addExtraEquipment} from './extra-equipment.mjs';

export function applyGearMaterials(dist) {
  const read = path => readFileSync(new URL(path, dist));
  const write = (path, value) => writeFileSync(new URL(path, dist), value);
  const catalogPath = section => 'catalog/spl3/' + section + '.json';
  const customizer = JSON.parse(read(catalogPath('customizer')));
  // Story-only bottoms use the local game meshes and the original body masks.
  const storyBottoms = JSON.parse(readFileSync(new URL('./story-bottoms.json', import.meta.url)));
  const bottomIds = new Set(customizer.bottoms.map(item => item.id));
  for (const item of storyBottoms) {
    if (bottomIds.has(item.id) || Object.keys(item.variants).length !== 2) {
      throw Error('Duplicate or incomplete story bottom: ' + item.id);
    }
    bottomIds.add(item.id);
    for (const asset of Object.values(item.variants)) {
      if (asset.game !== 'spl3' || !customizer.masks[asset.maskTexture]) throw Error('Story bottom mask or game mismatch: ' + item.id);
      for (const [path, size, sum, compressed] of [[asset.url, asset.bytes, asset.sha256, true],
        [asset.poster, asset.posterBytes, asset.posterSha256, false]]) {
        if (!path?.startsWith('./assets/story-bottoms/')) throw Error('Story bottom asset path mismatch: ' + item.id);
        const raw = compressed ? gunzipSync(read(path)) : read(path);
        if (raw.length !== size || createHash('sha256').update(raw).digest('hex') !== sum) {
          throw Error('Story bottom asset hash mismatch: ' + path);
        }
      }
    }
    customizer.bottoms.push(item);
  }
  const fitPath = 'customizer-spl3-headgear-fit-data.js';
  let fits = read(fitPath).toString();
  const library = {};
  for (const group of ['shoes', 'headgear', 'clothes']) {
    library[group] = JSON.parse(read(catalogPath(group)));
  }
  addOrderGear(dist, library, customizer);
  addExtraEquipment(dist, library, customizer);
  const base = 'https://caterrr.github.io/spl3-xiaoyu-resources-pack/';
  for (const source of readdirSync(new URL('gear-materials/', dist))) {
    const group = {Shs:'shoes', Hed:'headgear', Clt:'clothes'}[source.slice(0,3)];
    const folder = 'gear-materials/' + source + '/';
    const assets = {};
    for (const name of readdirSync(new URL(folder, dist))) {
      const extension = name.slice(name.indexOf('.') + 1);
      const path = folder + name;
      const bytes = extension === 'glb.gz' ? gunzipSync(read(path)) : read(path);
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      if (!name.startsWith(sha256.slice(0,16) + '.')) throw Error('Gear file hash mismatch: ' + path);
      assets[extension] = {url: base + path, sha256, bytes: bytes.length};
    }
    const worn = assets['glb.gz'];
    let matched = false;
    for (const entry of customizer[group]) {
      for (const variant of Object.values(entry.variants || {})) {
        if (variant.source !== source) continue;
        if (group === 'headgear') {
          fits = fits.replaceAll('"' + variant.sha256.slice(0,16) + '":', '"' + worn.sha256.slice(0,16) + '":');
        }
        Object.assign(variant, worn);
        if (assets.webp) entry.poster = variant.poster = assets.webp.url;
        matched = true;
      }
    }
    if (!matched) throw Error('Gear missing from customizer: ' + source);
    if (!assets.glb) continue;
    const items = library[group].items.filter(item => item.source === source);
    if (!items.length) throw Error('Gear missing from model library: ' + source);
    for (const item of items) {
      for (const [field, asset] of Object.entries({glb:assets.glb, blend:assets.blend, poster:assets.webp})) {
        item[field] = asset.url;
        item[field + 'Sha256'] = asset.sha256;
        item[field + 'Bytes'] = asset.bytes;
      }
    }
  }
  for (const [section, data] of Object.entries({...library, customizer})) {
    write(catalogPath(section), JSON.stringify(data));
  }
  write(fitPath, fits);

  // Update only existing cache keys in the built site. The source pages stay authoritative.
  function version(page, dependency, reference = dependency) {
    const content = read(page).toString();
    const token = createHash('sha256').update(read(dependency)).digest('hex').slice(0,12);
    const escaped = reference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp('(' + escaped + ')(?:\\?v=[0-9a-f]+)?(?=[\'"])', 'g');
    if (!pattern.test(content)) throw Error('Missing asset reference: ' + page + ' -> ' + reference);
    write(page, content.replace(pattern, '$1?v=' + token));
  }
  version('model-file-worker.js', 'model-transport.mjs');
  version('model-files.js', 'model-transport.mjs');
  version('model-files.js', 'model-file-worker.js');
  version('app.js', 'model-files.js');
  version('app.js', 'vendor/model-viewer.min.js');
  version('pose-weapons.js', 'model-files.js');
  version('weapon-ink/character.mjs', 'model-files.js');
  // Refresh the browser entry points when the weapon tint profiles change.
  for (const module of ['character.mjs', 'picker.mjs']) {
    version('weapon-ink/' + module, 'weapon-ink/materials.json', './materials.json');
  }
  version('pose-weapons.js', 'weapon-ink/character.mjs');
  version('app.js', 'weapon-ink/picker.mjs');
  version('library.html', 'app.js');
  version('scene-builder/render.mjs', 'pose-weapons.js');
  version('scene-builder/weapons.mjs', 'pose-weapons.js');
  version('scene-builder/weapons.mjs', 'scene-builder/render.mjs', './render.mjs');
  version('scene-builder/studio.mjs', 'scene-builder/render.mjs', './render.mjs');
  version('scene-builder/studio.mjs', 'scene-builder/weapons.mjs', './weapons.mjs');
  version('scene-builder.html', 'scene-builder/studio.mjs');

  version('customizer-spl3-headgear.js', fitPath);
  version('customizer-spl3-core.js', 'customizer-spl3-headgear.js');
  version('customizer-blend.js', 'rig/character-v1.blend.gz');
  version('look-profiles.js', catalogPath('customizer'));
  version('look-profiles.js', 'customizer-spl3-core.js');
  version('saved-looks.js', 'look-profiles.js');
  version('shared-look.js', 'look-profiles.js');
  version('shared-look.html', 'shared-look.js');
  for (const dir of ['', 'studio-preview/']) {
    const script = dir + 'customizer.js';
    if (dir) {
      const profile = dir + 'customizer-profiles.js';
      version(profile, catalogPath('customizer'));
      version(profile, 'customizer-spl3-core.js');
      version(script, profile, 'customizer-profiles.js');
    } else {
      version(script, 'look-profiles.js');
    }
    version(script, 'pose-weapons.js');
    version(script, 'customizer-blend.js');
    version(script, 'saved-looks.js');
    version(dir + 'customizer.html', script, 'customizer.js');
  }
  version('avatar-studio.js', 'look-profiles.js');
  version('avatar-studio.js', 'saved-looks.js');
  version('avatar-studio.html', 'avatar-studio.js');
  version('account-looks.js', 'look-profiles.js');
  version('account-ui.js', 'account-looks.js');
  for (const page of ['index', 'about', 'library', 'guestbook', 'customizer', 'avatar-studio', 'studio-preview/index', 'studio-preview/customizer']) {
    version(page + '.html', 'account-ui.js');
  }
  for (const section of Object.keys(library)) version('library.html', catalogPath(section));
}
