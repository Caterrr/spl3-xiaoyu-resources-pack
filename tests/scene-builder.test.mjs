import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {project,actor,normalizeProject,outputSize,modelSections} from '../src/scene-builder/project.mjs';
import {installSceneNavigation} from '../scripts/scene-navigation.mjs';

test('the library and saved projects use the same game-specific model sections',()=>{
 const prop={...actor('spl2','滚筒首领'),kind:'prop',section:'enemies',itemId:'spl2-enm-rollerking'};
 for(const game of ['spl2','spl3','raiders','phantom']){
  const keys=modelSections(game).map(([key])=>key);
  assert.equal(keys.includes('decor'),game!=='spl2');
  assert.equal(keys.includes('enemies'),game==='spl2');
  assert.equal(keys.includes('accessories'),game==='spl2');
  const tank={...prop,game,section:'accessories',itemId:'spl2-tnk-octlv0-m'};
  const equipped=normalizeProject({...project(),actors:[tank]});
  assert.deepEqual(equipped.actors.map(a=>a.itemId),game==='spl2'?[tank.itemId]:[]);
  const saved=normalizeProject({...project(),actors:[{...prop,game}]});
  assert.deepEqual(saved.actors.map(a=>a.itemId),game==='spl2'?[prop.itemId]:[]);
 }
});

test('each character keeps its own headgear placement and visibility when reopening a scene',()=>{
 const scene=project();
 scene.actors.push(actor('spl2','角色 2'),actor('raiders','角色 3'),actor('spl3','角色 4'));
 const looks=[
  {headgear:'spl3:Hed_CAP000',headgearStyle:1,headgearAdjustment:'spl3:Hed_CAP000|1|0,2.5,0,0,15,0,106,1,1'},
  {headgear:'spl2:Hed_FST000',headgearAdjustment:'spl2:Hed_FST000|0|0,0,0,0,0,0,100,1'},
  {outfit:'Clt_AGL001',headgearAdjustment:'raiders:Clt_AGL001|0|0,0,0,0,0,0,100,0,1'},
  {headgear:'spl3:Hed_CAP000'}
 ];
 scene.actors.forEach((a,i)=>a.state=looks[i]);
 const reopened=normalizeProject(JSON.parse(JSON.stringify(scene)));
 assert.deepEqual(reopened.actors.map(a=>a.state),looks);
});

test('a mixed scene preserves distinct outfits, pose, props, camera and background',()=>{
 const p=project();p.actors.push(actor('raiders','角色 2',1));
 const a=p.actors[0];a.pose='Emote_WaveHands_EdWait';a.state={bottom:'spl3:Btm_001_InkSolid',color:'#f0429d'};a.joints.Head=[10,20,30];a.pitch=30;a.roll=-10;a.anchored=true;
 p.actors.push({...actor('phantom','地图'),kind:'prop',section:'maps',itemId:'Item_1',attach:{to:a.id,bone:'Wrist_L'}});
 p.wallpaper.background='transparent';p.camera.fov=56;p.selected=p.actors[1].id;
 const copy=normalizeProject(JSON.parse(JSON.stringify(p)));
 assert.equal(copy.actors[0].state.bottom,a.state.bottom);assert.equal(copy.actors[0].pose,a.pose);assert.deepEqual(copy.actors[0].joints.Head,[10,20,30]);
 assert.equal(copy.actors[0].pitch,30);assert.equal(copy.actors[0].roll,-10);assert.equal(copy.actors[0].anchored,true);
 assert.equal(copy.actors[2].attach.bone,'Wrist_L');assert.equal(copy.actors[2].section,'maps');assert.equal(copy.selected,p.selected);assert.equal(copy.camera.fov,56);assert.equal(copy.wallpaper.background,'transparent');
});
test('rejects malformed projects and clamps oversize render dimensions',()=>{
 assert.throws(()=>normalizeProject({actors:'none'}));const p=project();p.actors.push({id:'bad',kind:'prop',game:'spl3',section:'../../untrusted',itemId:'abc'});
 assert.equal(normalizeProject(p).actors.length,1);
 const r=outputSize({preset:'custom',width:8192,height:8192,scale:4});assert(r.width*r.height<=33500000);assert(r.limited);
 const o=outputSize({preset:'phone',landscape:true,scale:.5});assert.deepEqual([o.width,o.height],[1311,603]);
});
test('new scenes are transparent and legacy projects keep their framing and chosen backdrop',()=>{
 const p=project();
 assert.equal(p.wallpaper.background,'transparent');
 assert.equal(p.wallpaper.format,'png');
 assert(!('animation' in p));
 const wallpaper={...p.wallpaper,background:'gradient',lock:true,clock:true,clockHeight:1,exportOverlay:true,shortcuts:true};
 const saved=normalizeProject({...p,wallpaper});
 assert.deepEqual(saved.wallpaper,{...p.wallpaper,background:'gradient'});
 assert.deepEqual(saved.camera,p.camera);
 assert(!('animation' in saved));
});
function navFixture(dir) {
 const source=new URL('../src/',import.meta.url);
 for(const file of ['index.html','scene-builder.html']){
  writeFileSync(join(dir,file),readFileSync(new URL(file,source)));
 }
 const nested=join(dir,'studio-preview');
 mkdirSync(nested);
 writeFileSync(join(nested,'customizer.html'),readFileSync(new URL('studio-preview/customizer.html',source)));
 return nested;
}

test('the same real navigation is applied across main and nested site documents',()=>{
 const dir=mkdtempSync(join(tmpdir(),'scene-menu-test-'));
 try{
  const nested=navFixture(dir);
  installSceneNavigation(dir);installSceneNavigation(dir);
  assert.match(readFileSync(join(nested,'customizer.html'),'utf8'),/href="\.\.\/scene-builder\.html"/);
  assert.match(readFileSync(join(nested,'customizer.html'),'utf8'),/src="\.\.\/site-navigation\.js" defer/);
  for(const f of ['index.html','scene-builder.html']){
   const h=readFileSync(join(dir,f),'utf8').match(/<header class="site-header"[^>]*>[\s\S]*?<\/header>/)[0];
   assert.equal((h.match(/data-scene-builder/g)||[]).length,1);
   assert.equal((h.match(/class="feature-option-icon"/g)||[]).length,6);
   assert.equal((h.match(/data-nav-next="games"/g)||[]).length,1);
   for(const id of ['rush','spray']){
    assert.ok(h.includes('href="./games/'+id+'/"'));
    assert.ok(readFileSync(join(nested,'customizer.html'),'utf8').includes('href="../games/'+id+'/"'));
   }
   assert.doesNotMatch(h, /href="[^"]*render-contest\.html"/);
   assert.doesNotMatch(h,/href="\.\/index\.html"/);
   assert.match(h,/data-nav-solo href="\.\/customizer\.html\?mode=solo"/);
   assert.match(h,/data-game="spl3" data-section="sub-special"/);
   const library=h.split('id="model-library-menu"')[1].split('data-nav-menu="create"')[0];
   assert.doesNotMatch(library,/data-nav-back|<h2|data-section="customizer"/);
   assert.equal((library.match(/data-nav-next=/g)||[]).length,4);
   for(const id of ['spl3','raiders','phantom','spl2']){
    assert.ok(library.includes('id="nav-pick-'+id+'" data-nav-next="'+id+'" aria-controls="nav-game-'+id+'" aria-expanded="false"'));
    assert.ok(library.includes('id="nav-game-'+id+'" data-nav-view="'+id+'" hidden inert><ul aria-labelledby="nav-pick-'+id+'">'));
    assert.ok(library.includes('data-game="'+id+'" data-section="characters"'));
   }
   assert.equal((library.match(/class="gear-subnavigation"/g)||[]).length,2);
   assert.doesNotMatch(library,/<(?:a|button)\b[^>]*>(?!<span>)/);
   assert.match(h,/id="nav-games"[^>]*><button[^>]*data-nav-back/);
   assert.match(h,/data-site-theme-open/);
   assert.match(h,/data-language type="button"/);
   const ids=[...h.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
   assert.equal(ids.length,new Set(ids).size);
  }
 }finally{rmSync(dir,{force:true,recursive:true});}
});

test('every rendered contact menu gains one X link with the right destination, without changing plain pages',()=>{
 const dir=mkdtempSync(join(tmpdir(),'scene-x-contact-'));
 try{
  navFixture(dir);
  writeFileSync(join(dir,'plain.html'),'<main>Plain</main>');
  installSceneNavigation(dir);installSceneNavigation(dir);
  for(const file of ['index.html','scene-builder.html']){
   const h=readFileSync(join(dir,file),'utf8');
   assert.equal((h.match(/data-x-contact/g)||[]).length,1);
   assert.match(h,/href="https:\/\/x.com\/cater255\?s=11" target="_blank" rel="noopener noreferrer"/);
   assert.match(h,/<span>X<\/span>/);
   assert.ok(h.indexOf('data-x-contact')<h.indexOf('github.com/Caterrr'));
  }
  assert.equal(readFileSync(join(dir,'plain.html'),'utf8'),'<main>Plain</main>');
 }finally{rmSync(dir,{force:true,recursive:true});}
});

test('Octo Expansion stays a single Splatoon 2 model and existing scenes keep their placement',()=>{
 const id='agent8-octo-expansion';
 const catalog=game=>JSON.parse(readFileSync(new URL('../src/catalog/'+game+'/characters.json',import.meta.url))).items;
 assert.equal(catalog('spl3').filter(v=>v.id===id).length,0);
 const items=catalog('spl2').filter(v=>v.id===id);
 assert.equal(items.length,1);
 for(const k of ['glb','blend','poster'])assert.ok(items[0][k].startsWith('./character-assemblies/spl2-'+id+'/'));
 const old={...actor('spl3','8号'),kind:'prop',section:'characters',itemId:id,x:2,rotation:42};
 const current=normalizeProject({actors:[old]});
 const [model]=current.actors;
 assert.equal(model.game,'spl2');assert.equal(model.id,old.id);assert.equal(model.itemId,id);
 assert.equal(model.x,2);assert.equal(model.rotation,42);
 assert.deepEqual(normalizeProject(current),current);
});
