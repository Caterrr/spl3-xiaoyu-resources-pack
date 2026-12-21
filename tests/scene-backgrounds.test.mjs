import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {presetName,presetUrl,presetCatalog} from '../src/background-presets.mjs';
import {project,normalizeProject} from '../src/scene-builder/project.mjs';
import {configuration,openProjectFile,packageProject} from '../src/scene-builder/project-files.mjs';
import {previewStamp} from '../src/scene-builder/project-previews.mjs';
import {wallpaperKey,wallpaperImage} from '../src/scene-builder/wallpaper-image.mjs';
import {imageSettings} from '../src/scene-builder/output.mjs';

const load=name=>JSON.parse(readFileSync(new URL('../src/assets/backgrounds/nso/'+name,import.meta.url)));
const catalog=load('catalog.json');

test('presets point to the original NSO images for their own game',()=>{
 const {images}=load('sources.json');
 for(const game of ['spl3','raiders']){
  const files=catalog[game];
  assert(files.length>0);
  assert.equal(new Set(files).size,files.length);
  for(const file of files){
   assert(presetName(file));
   const info=images[file];
   assert(info.sources.some(s=>s.game===game&&s.name.startsWith('NSO_')));
   assert.equal(file,info.pixelSha256.slice(0,20)+'.png');
   const png=readFileSync(new URL(presetUrl(file)));
   assert.equal(createHash('sha256').update(png).digest('hex'),info.sha256);
   assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],info.dimensions);
  }
 }
});

test('both editors share a catalog request and can retry after offline or invalid data',async t=>{
 const responses=[new Response(null,{status:503}),Response.json({...catalog,spl3:['../outside.png']}),Response.json(catalog)];
 t.mock.method(globalThis,'fetch',()=>Promise.resolve(responses.shift()));
 const first=presetCatalog();
 assert.equal(presetCatalog(),first);
 await assert.rejects(first);
 await assert.rejects(presetCatalog());
 assert.deepEqual(await presetCatalog(),catalog);
 assert.deepEqual(await presetCatalog(),catalog);
});

test('preset projects keep just a local preset name and never export a previous photo',async()=>{
 const p=project(),w=p.wallpaper;
 assert.equal(w.background,'transparent');
 Object.assign(w,{background:'nso',nso:catalog.spl3[0],format:'jpeg',photo:'my-photo'});
 const stamp=await previewStamp(p);
 const noRead=()=>assert.fail('private photo was read');
 for(const file of [configuration(p),new File([await packageProject(p,noRead)],'project.zip')]){
  const {project:saved,refs}=await openProjectFile(file,noRead);
  assert.deepEqual(refs,[]);
  assert.equal(saved.wallpaper.nso,w.nso);
  assert.equal(saved.wallpaper.photo,null);
  assert.equal(wallpaperKey(saved.wallpaper),wallpaperKey(w));
 }
 assert.equal(w.photo,'my-photo');
 assert.equal(imageSettings(w).format,'jpeg');
 assert.equal(wallpaperKey(imageSettings(w,'lineart')),null);
 w.nso=catalog.raiders[0];
 assert.notEqual(await previewStamp(p),stamp);
 assert.equal(wallpaperKey({...w,background:'photo'}),'photo:my-photo');
});

test('project input cannot turn a preset into an arbitrary URL or local path',async()=>{
 for(const nso of [null,'','../'+catalog.spl3[0],'https://example.org/'+catalog.spl3[0],['invalid']]){
  const wallpaper={background:'nso',nso};
  assert.equal(normalizeProject({...project(),wallpaper}).wallpaper.background,'transparent');
  assert.equal(wallpaperKey(wallpaper),null);
  assert.equal(await wallpaperImage(wallpaper),null);
 }
});
