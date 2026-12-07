import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

const metadata = new URL('./extra-equipment.json', import.meta.url);
const origin = 'https://caterrr.github.io/spl3-xiaoyu-resources-pack/';
const directory = 'assets/extra-equipment/';

export function addExtraEquipment(dist, library, customizer) {
  const catalogue = JSON.parse(readFileSync(metadata, 'utf8'));
  const paths = new Map();

  function asset(source, extension) {
    const file = directory + source + '.' + extension;
    if (!paths.has(file)) {
      const bytes = readFileSync(new URL(file, dist));
      const raw = extension.endsWith('.gz') ? gunzipSync(bytes) : bytes;
      const sha256 = createHash('sha256').update(raw).digest('hex');
      paths.set(file, {url:origin + file + '?v=' + sha256.slice(0,12), bytes:raw.length, sha256});
    }
    return paths.get(file);
  }

  function download(gear, variant) {
    const {source} = variant;
    const item = {
      id:'spl3-' + source, source, name:gear.name, section:gear.kind,
      previewCamera:{orbit:'23deg 73deg 104%'},
    };
    for (const [field, extension] of [['poster','webp'], ['glb','glb'], ['blend','blend']]) {
      const file = asset(source, extension);
      item[field] = file.url;
      item[field+'Sha256'] = file.sha256;
      item[field+'Bytes'] = file.bytes;
    }
    return {label:variant.label, item};
  }

  function wearable(source, model, attributes) {
    return {
      id:'spl3:' + source, game:'spl3', source,
      ...asset(source, model), poster:asset(source, 'webp').url, ...attributes,
    };
  }

  for (const gear of catalogue) {
    const downloads = gear.variants.map(variant => download(gear, variant));
    const primary = downloads.find(v => v.item.source === gear.defaultSource)?.item;
    if (!primary) throw Error('Equipment catalog variant missing: ' + gear.id);
    const item = downloads.length > 1 ? {...primary, mapVariants:downloads, mapDefaultVariantId:primary.id} : primary;
    if (library[gear.kind].items.some(existing => existing.id === item.id)) throw Error('Duplicate equipment: ' + item.id);
    library[gear.kind].items.push(item);

    if (gear.kind === 'headgear') {
      const variant = gear.variants[0];
      const head = wearable(variant.source, 'glb', {headMount:variant.headMount, coversHair:gear.coversHair});
      customizer.headgear.push({id:head.id, name:gear.name, poster:head.poster, variants:{female:head, male:head}});
      continue;
    }

    if (gear.kind === 'shoes') {
      if (!customizer.masks[gear.maskTexture]) throw Error('Shoe body mask missing: ' + gear.maskTexture);
      const shoe = wearable(primary.source, 'wear.glb.gz', {maskTexture:gear.maskTexture});
      customizer.shoes.push({id:shoe.id, name:gear.name, poster:shoe.poster, variants:{female:shoe, male:shoe}});
      continue;
    }

    for (const style of ['', 'V1']) {
      const variants = {};
      for (const [gender, key] of [['female','F'], ['male','M']]) {
        const variant = gear.variants.find(v => v.key === (style || key)) ||
          (!style ? gear.variants.find(v => v.key === 'base') : null);
        if (!variant) continue;
        const maskTexture = gear.masks[style || key];
        for (const mask of [maskTexture, gear.extraMaskTexture]) {
          if (mask && !customizer.masks[mask]) throw Error('Equipment body mask missing: ' + mask);
        }
        variants[gender] = wearable(variant.source, 'wear.glb.gz', {
          maskTexture, extraMaskTexture:gear.extraMaskTexture, flags:variant.flags,
        });
      }
      if (!Object.keys(variants).length) continue;
      const entry = {
        id:'spl3:'+gear.id+(style?':'+style:''),
        name:gear.name+(style?' · 穿法 2':''),
        poster:(variants.male||variants.female).poster,
        variants,
      };
      if (gear.pairedHeadgear) entry.pairedHeadgear = 'spl3:'+gear.pairedHeadgear;
      customizer.clothes.push(entry);
    }
  }
}
