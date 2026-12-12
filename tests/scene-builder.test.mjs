import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {project,actor,normalizeProject,outputSize,poseAt,transform} from '../src/scene-builder/project.mjs';
import {installSceneNavigation} from '../scripts/scene-navigation.mjs';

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
test('timeline camera and object transforms interpolate without forcing the last pose early',()=>{
 const fixed=project(false).camera;
 const keys=[{hold:2,camera:fixed,actors:{a:transform({x:0})}},{hold:1,camera:{...fixed,fov:50},actors:{a:transform({x:4,pitch:36,roll:20})}}];
 assert.equal(poseAt(keys,1).actors.a.x,2);
 assert.equal(poseAt(keys,1).actors.a.pitch,18);assert.equal(poseAt(keys,1).actors.a.roll,10);
 assert.equal(poseAt(keys,1).camera.fov,42);
 assert.equal(poseAt(keys,2).actors.a.x,4);
});
function navFixture(dir) {
 const source=new URL('../src/',import.meta.url);
 for(const file of ['index.html','scene-builder.html','site-navigation.css','site-navigation.js']){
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
  assert.match(readFileSync(join(nested,'customizer.html'),'utf8'),/src="\.\.\/site-navigation\.js\?v=[0-9a-f]{12}"/);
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
   assert.match(h,/data-nav-view="spl3" hidden inert>[\s\S]*?class="gear-subnavigation"/);
   assert.match(h,/data-nav-view="raiders" hidden inert>/);
   assert.doesNotMatch(h,/data-section="customizer"/);
   assert.match(h,/data-nav-view="phantom" hidden inert/);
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
