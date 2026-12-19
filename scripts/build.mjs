import {versionAssets} from './version-assets.mjs';
import {queueMapImages} from './map-preview.mjs';
import {installSceneNavigation} from './scene-navigation.mjs';
import {applyGearMaterials} from './gear-materials.mjs';
import {cpSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
// Check the theme and character rig before copying any large assets.
const checks=spawnSync(process.execPath,['--test',root+'tests/site-theme.test.mjs',root+'tests/scene-pose-rig.test.mjs',root+'tests/weapon-forms.test.mjs'],{stdio:'inherit'});
if(checks.status!==0)throw checks.error||Error('Theme or pose rig checks failed');

// Stop deployment if a primary browser entry cannot even be parsed.
for(const path of ['src/site-theme.js','src/credit-scatter.js','src/account-ui.js','src/scene-builder/render.mjs','src/app.js','src/customizer.js','src/character-editor.js','src/studio-preview/customizer.js','src/customizer-language.js','src/language-notice.js','src/scene-builder/studio.mjs']){
 const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:readFileSync(root+path),encoding:'utf8'});
 if(result.error||result.status!==0)throw Error('Invalid browser module: '+path+'\n'+(result.stderr||result.error||''));
}

mkdirSync(root+'dist',{recursive:true});
const publicPages = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === 'Caterrr/spl3-xiaoyu-resources-pack';
cpSync(root+'src',root+'dist',{recursive:true,filter: path =>
  !publicPages || (!path.endsWith('/verified-downloads') && !/\/(character|model)-assemblies\/spl2-[\w-]+\/chunks$/.test(path))
});
for(const game of ['rush','spray']){
  const result=spawnSync('python3',['-m','zipfile','-e',root+'scripts/game-assets/'+game+'.zip',root+'dist/games/'+game],{stdio:'inherit'});
  if(result.status!==0)throw Error('Unable to unpack game assets: '+game);
}
const viewerPath = root + 'dist/vendor/model-viewer.min.js';
writeFileSync(viewerPath, queueMapImages(readFileSync(viewerPath, 'utf8')));
applyGearMaterials(new URL('../dist/', import.meta.url));

installSceneNavigation(root+'dist');

// Keep local previews self-contained. The public build uses the same revision
// of the repository for large Splatoon 2 downloads and WebGL payloads.
if (publicPages) {
  const {publishVerifiedModels} = await import('./verified-models.mjs');
  publishVerifiedModels(root+'dist',root+'src', process.env.GITHUB_REPOSITORY, process.env.GITHUB_SHA);
  const {publishSpl2Catalogs} = await import('./pages-models.mjs');
  publishSpl2Catalogs(root+'dist',root+'src', process.env.GITHUB_REPOSITORY, process.env.GITHUB_SHA, process.env.SPL2_SPARSE === 'true');
}

versionAssets(root+'dist');
