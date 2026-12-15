const profiles = {
  spl2:{core:'./customizer-spl2-core.js',catalog:'./assets/spl2-solo/catalog.json'},
  spl3:{core:'./customizer-spl3-core.js',catalog:'./catalog/spl3/customizer.json'},
  raiders:{core:'./customizer-core.js',catalog:'./catalog/raiders/customizer.json'}
};
const catalogs = new Map();

export function loadProfile(game,{expand=true}={}) {
  const key=expand?game:`raw:${game}`;
  if (!Object.hasOwn(profiles, game)) return Promise.reject(Error('未知的搭配版本。'));
  if (!catalogs.has(key)) {
    const profile = profiles[game];
    const pending = Promise.all([
      import(profile.core),
      fetch(new URL(profile.catalog, import.meta.url)).then(response => {
        if (!response.ok) throw Error('搭配目录加载失败。');
        return response.json();
      }),
    ]).then(async ([core,data]) => ({core,catalog:expand && core.expandCatalog ? await core.expandCatalog(data) : data}))
      .catch(error => { catalogs.delete(key); throw error; });
    catalogs.set(key,pending);
  }
  return catalogs.get(key);
}
