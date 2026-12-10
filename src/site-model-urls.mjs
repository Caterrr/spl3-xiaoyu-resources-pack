// Files converted for this library live alongside the application on GitHub Pages.
export function siteModelUrls(item) {
  const row = {...item};
  for (const field of ['poster', 'blend', 'glb']) {
    if (row[field]) row[field] = new URL(row[field], import.meta.url).href;
  }
  return row;
}
