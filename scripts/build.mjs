import {installSceneNavigation} from './scene-navigation.mjs';
import {applyGearMaterials} from './gear-materials.mjs';
import {cpSync,mkdirSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
// Stop deployment if a primary browser entry cannot even be parsed.
for(const path of ['src/app.js','src/customizer.js','src/studio-preview/customizer.js','src/customizer-language.js','src/language-notice.js','src/scene-builder/studio.mjs']){
 const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:readFileSync(root+path),encoding:'utf8'});
 if(result.error||result.status!==0)throw Error('Invalid browser module: '+path+'\n'+(result.stderr||result.error||''));
}

mkdirSync(root+'dist',{recursive:true});
cpSync(root+'src',root+'dist',{recursive:true});
applyGearMaterials(new URL('../dist/', import.meta.url));

installSceneNavigation(fileURLToPath(new URL('../dist', import.meta.url)));

// Keep local previews self-contained. The public build uses the same revision
// of the repository for large Splatoon 2 downloads and WebGL payloads.
if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === 'Caterrr/spl3-xiaoyu-resources-pack') {
  const {publishSpl2Catalogs} = await import('./pages-models.mjs');
  publishSpl2Catalogs(root+'dist', process.env.GITHUB_REPOSITORY, process.env.GITHUB_SHA);
}
