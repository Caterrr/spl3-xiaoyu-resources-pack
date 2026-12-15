import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

// Keep unrelated module URLs intact. Re-hash importers after their theme dependencies
// so a cached entry point can never pin the old WebGL or particle code.
const modules = [
  'site-theme.js', 'account-ui.js', 'credit-scatter.js', 'customizer-credit.js',
  'scene-builder/credit.mjs', 'scene-builder/render.mjs',
  'scene-builder/weapons.mjs', 'scene-builder/studio.mjs',
];

export function themeAssetVersions(dir) {
  const versions = new Map();
  const hash = data => createHash('sha256').update(data).digest('hex').slice(0,12);
  function rewrite(source, file) {
    return source.replace(/(["'])(\.\.?\/[\w./-]+\.(?:css|m?js))(?:\?v=[\w.-]+)?\1/g, (url,quote,path) => {
      const target = resolve(dirname(file),path);
      if (path.endsWith('.css') && !versions.has(target)) versions.set(target,hash(readFileSync(target)));
      const version = versions.get(target);
      return version ? quote + path + '?v=' + version + quote : url;
    });
  }
  for (const path of modules) {
    const file = resolve(dir,path);
    const original = readFileSync(file,'utf8');
    const source = rewrite(original,file);
    if (source !== original) writeFileSync(file,source);
    versions.set(file,hash(source));
  }
  return (html,file) => html.includes('site-theme.js') ? rewrite(html,file) : html;
}
