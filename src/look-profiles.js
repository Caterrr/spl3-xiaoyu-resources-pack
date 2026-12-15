const profiles = {
  spl2:{core:'./customizer-spl2-core.js?v=dc771c7d8317',catalog:'./assets/spl2-solo/catalog.json?v=c5b5b7892dd1'},
  spl3:{core:'./customizer-spl3-core.js?v=4e204a9824ef',catalog:'./catalog/spl3/customizer.json?v=ae8a8b7c47f6'},
  raiders:{core:'./customizer-core.js?v=b32f6b3159ae',catalog:'./catalog/raiders/customizer.json?v=ae8a8b7c47f6'}
};
const catalogs = new Map();

export function loadProfile(game) {
  if (!Object.hasOwn(profiles, game)) return Promise.reject(Error('未知的搭配版本。'));
  if (!catalogs.has(game)) {
    const profile = profiles[game];
    const pending = Promise.all([
      import(profile.core),
      fetch(new URL(profile.catalog, import.meta.url)).then(response => {
        if (!response.ok) throw Error('搭配目录加载失败。');
        return response.json();
      }),
    ]).then(async ([core,data]) => ({core,catalog:core.expandCatalog ? await core.expandCatalog(data) : data}))
      .catch(error => { catalogs.delete(game); throw error; });
    catalogs.set(game,pending);
  }
  return catalogs.get(game);
}
