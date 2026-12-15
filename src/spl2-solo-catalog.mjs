// Single-character fittings use the verified Splatoon 2 library transport. No
// asset, default or in-progress selection is borrowed from another edition.
export const sections = ['characters', 'accessories', 'clothes', 'headgear', 'shoes'];
const sexes = ['female', 'male'];
const id = source => 'spl2:' + source;
const person = state => Number(state.species === 'octopus') * 2 + Number(state.gender === 'male');
export const avatarId = state => 'Player0' + person(state);
export const supports = (entry, gender) => !!(entry?.empty || entry?.variants?.[gender]);
export const headgearAvailable = (entry, state) => supports(entry, state.gender)
  && (entry.empty || entry.hair.includes(state.hair));

export function buildCatalog(data, catalogs) {
  if (data.game !== 'spl2' || data.avatars.length !== 4) throw Error('喷2搭配目录不匹配');
  const files = new Map(catalogs.flatMap(c => c.items.map(item => [item.source, item])));
  function file(source) {
    const item = files.get(source);
    if (!item?.id?.startsWith('spl2-') || !item.glbManifest || !item.glbSha256 || !item.glbBytes)
      throw Error('喷2搭配资源缺失 ' + source);
    return item;
  }
  function single(source, gender, mask) {
    const item = file(source);
    return {...item, id:id(source), variants:{[gender]:{...item, mask}}};
  }
  function fitTable(fits) {
    const table = new Map();
    fits.forEach((fit, i) => {
      if (!fit) return;
      const [index, placement] = fit;
      const source = data.hair[i];
      const profile = data.profiles[source + '_' + index];
      if (!profile && (index >= 0 || source === 'Hair03_01')) throw Error('喷2发型配置不完整');
      table.set(id(source), {profile, placement});
    });
    return {fits:table, hair:[...table.keys()]};
  }
  function gear([source, brand, unisex, f, m]) {
    const variants = {};
    for (const gender of sexes) {
      const suffix = gender === 'female' ? '_F' : '_M';
      const item = file(unisex ? source : source + suffix);
      variants[gender] = source.startsWith('Hed_') ? item : {...item, mask:gender === 'female' ? f : m};
    }
    const {name, englishName} = variants.female;
    const entry = {id:id(source), source, name:name.replace(/（女款）$/, ''), englishName, variants, brand};
    // Headgear records use the last two fields for the ear rule and the
    // hairstyles that fit this model in the original GearInfo_Head table.
    if (source.startsWith('Hed_')) {
      entry.ears = f;
      Object.assign(entry, fitTable(m));
    }
    return entry;
  }
  const hair = data.hair.map(source => {
    const player = Number(source[5]);
    return {...single(source, sexes[player % 2]), species:player < 2 ? 'squid' : 'octopus'};
  });
  return {
    game:'spl2', poses:data.poses, ink:data.ink, avatars:data.avatars.map((source,i) => ({...file(source),species:i < 2 ? 'squid' : 'octopus',gender:sexes[i % 2]})), hair, brows:[],
    clothes:data.clothes.map(gear), shoes:data.shoes.map(gear),
    bottoms:data.bottoms.map(([source, gender, mask]) => single(source, sexes[gender], mask)),
    headgear:[{id:id('none:headgear'), name:'不戴发饰', empty:true, ...fitTable(data.noneFits)}, ...data.headgear.map(gear)],
    eyes:['#2377a4','#603b27','#ba7c15','#4d8337','#1a9382','#5741bb','#ba4b93','#ba3131','#767676']
      .map((color, i) => ({color, name:['蓝色','棕色','金色','绿色','青色','紫色','粉色','红色','灰色'][i]}))
  };
}
export const defaults = Object.freeze({
  species:'squid', gender:'female', hair:id('Hair00_00'), brow:0, outfit:id('Clt_FST001'),
  bottom:id('Btm_000'), headgear:id('none:headgear'), headgearStyle:0, headgearAdjustment:'',
  shoes:id('Shs_FST000'), eye:0, color:'#fe7220', hairTipColor:''
});
export function fitSelections(input, catalog) {
  if (catalog.game !== 'spl2') throw Error('喷2搭配目录不匹配');
  const s = {...defaults, ...input};
  if (!['squid','octopus'].includes(s.species)) s.species = defaults.species;
  if (!sexes.includes(s.gender)) s.gender = defaults.gender;
  for (const [field, choices] of [
    ['hair', catalog.hair.filter(entry => entry.species === s.species)],
    ['outfit', catalog.clothes], ['bottom', catalog.bottoms], ['shoes', catalog.shoes],
    ['headgear', catalog.headgear]
  ]) {
    const valid = choices.filter(entry => field === 'headgear' ? headgearAvailable(entry, s) : supports(entry, s.gender));
    if (!valid.length) throw Error('喷2穿搭资源不完整');
    if (!valid.some(entry => entry.id === s[field])) {
      s[field] = (valid.find(entry => entry.id === defaults[field]) ?? valid[0]).id;
    }
  }
  const {species,gender,hair,outfit,bottom,shoes,headgear} = s;
  return {species,gender,hair,outfit,bottom,shoes,headgear,brow:0,headgearStyle:0,
    eye:Number.isInteger(s.eye) && catalog.eyes[s.eye] ? s.eye : defaults.eye,
    color:typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color.toLowerCase() : defaults.color};
}
