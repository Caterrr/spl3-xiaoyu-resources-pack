const profiles = {
  spl3:{core:'./customizer-spl3-core.js?v=4b4def273953',catalog:'./catalog/spl3/customizer.json?v=ae8a8b7c47f6'},
  raiders:{core:'./customizer-core.js?v=4b4def273953',catalog:'./catalog/raiders/customizer.json?v=ae8a8b7c47f6'}
};
const catalogs = new Map();

export function loadProfile(game) {
  if (!catalogs.has(game)) {
    const profile = profiles[game];
    const pending = Promise.all([
      import(profile.core),
      fetch(profile.catalog).then(response => {
        if (!response.ok) throw Error('搭配目录加载失败。');
        return response.json();
      }),
    ]).then(([core,data]) => ({core,catalog:core.expandCatalog ? core.expandCatalog(data) : data}))
      .catch(error => { catalogs.delete(game); throw error; });
    catalogs.set(game,pending);
  }
  return catalogs.get(game);
}
