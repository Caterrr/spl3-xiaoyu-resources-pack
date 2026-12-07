import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

const directory = 'assets/order-gear/';
const origin = 'https://caterrr.github.io/spl3-xiaoyu-resources-pack/';
const headgear = [
  ['Hed_HAP004', '派对装饰三角帽'],
  ['Hed_SDODR000', '秩序耳饰'],
  ['Hed_SDODR100', '异界之主面具'],
  ['Hed_SDODR101', '异界之仆面具'],
];

export function addOrderGear(dist, library, customizer) {
  function asset(source, extension) {
    const path = directory + source + '.' + extension;
    const data = readFileSync(new URL(path, dist));
    const bytes = extension.endsWith('.gz') ? gunzipSync(data) : data;
    return {url:origin + path, bytes:bytes.length, sha256:createHash('sha256').update(bytes).digest('hex')};
  }
  function download(source, section, name) {
    const item = {id:'spl3-' + source, source, name, section, previewCamera:{orbit:'23deg 73deg 104%'}};
    for (const [key, extension] of [['blend','blend'], ['glb','glb'], ['poster','webp']]) {
      const file = asset(source, extension);
      item[key] = file.url;
      item[key + 'Bytes'] = file.bytes;
      item[key + 'Sha256'] = file.sha256;
    }
    return item;
  }
  function wearable(source, extension, options) {
    return {id:'spl3:' + source, game:'spl3', source, ...asset(source, extension), ...options};
  }
  for (const [source, name] of headgear) {
    const item = download(source, 'headgear', name);
    library.headgear.items.push(item);
    const model = wearable(source, 'glb', {headMount:[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,1.2523,0,1]});
    const entry = {id:model.id, name, poster:item.poster, variants:{female:model, male:model}};
    if (source === 'Hed_SDODR101') {
      entry.fitByAvatar = Object.fromEntries(customizer.avatars.map(a => [a.id, {hideEars:true}]));
    }
    customizer.headgear.push(entry);
  }
  const outfit = 'Clt_SDODR000';
  const styles = [['female','F','女款'], ['male','M','男款']];
  const downloads = [], variants = {};
  for (const [gender, suffix, label] of styles) {
    const source = outfit + '_' + suffix;
    const item = download(source, 'clothes', '秩序装');
    downloads.push({label,item});
    variants[gender] = wearable(source, 'wear.glb.gz', {
      poster:item.poster, maskTexture:'Clt_SDODR000_Opa', flags:{hidePants:true, integratedShoes:false}
    });
  }
  const defaultItem = downloads[1].item;
  library.clothes.items.push({...defaultItem, mapVariants:downloads, mapDefaultVariantId:defaultItem.id});
  customizer.clothes.push({id:'spl3:' + outfit, name:'秩序装', poster:defaultItem.poster, variants});
  const shoe = wearable('Shs_SDODR000', 'wear.glb.gz', {maskTexture:'Shs_03_Opa'});
  customizer.shoes.push({id:shoe.id, name:'秩序鞋', poster:asset(shoe.source,'webp').url, variants:{female:shoe, male:shoe}});
  library.shoes.items.push(download(shoe.source, 'shoes', '秩序鞋'));
}
