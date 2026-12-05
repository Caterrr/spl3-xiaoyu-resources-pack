const profiles = {
  spl3:{core:'./customizer-spl3-core.js?v=9b413e60c8b3',catalog:'./catalog/spl3/customizer.json?v=c662621acc70'},
  raiders:{core:'./customizer-core.js?v=a71dcf08b5b7',catalog:'./catalog/raiders/customizer.json?v=afa33936a92f'}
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
