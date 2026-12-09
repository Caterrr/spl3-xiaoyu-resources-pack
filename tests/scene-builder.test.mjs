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
test('question-mark menus get one scene link, with preview-relative paths',()=>{
 const dir=mkdtempSync(join(tmpdir(),'scene-menu-test-')),nested=join(dir,'studio-preview');
 try{
  mkdirSync(nested);
  const page='<header class="site-header"><ul id="feature-subnavigation"><li>About</li></ul></header>';
  writeFileSync(join(dir,'index.html'),page);writeFileSync(join(nested,'customizer.html'),page);writeFileSync(join(dir,'scene-builder.html'),'<!-- scene-site-header -->');
  installSceneNavigation(dir);installSceneNavigation(dir);
  assert.match(readFileSync(join(nested,'customizer.html'),'utf8'),/href="\.\.\/scene-builder\.html"/);
  for(const f of ['index.html','scene-builder.html'])assert.equal(readFileSync(join(dir,f),'utf8').match(/data-scene-builder/g).length,1);
 }finally{rmSync(dir,{force:true,recursive:true});}
});

test('every rendered contact menu gains one X link with the right destination, without changing plain pages',()=>{
 const dir=mkdtempSync(join(tmpdir(),'scene-x-contact-'));
 try{
  const nav='<header class="site-header"><ul id="contact-subnavigation"><li>Instagram</li><li style="--menu-order:3"><a class="contact-option" href="https://github.com/Caterrr">GitHub</a></li></ul></header>';
  writeFileSync(join(dir,'index.html'),nav);
  writeFileSync(join(dir,'scene-builder.html'),'<!-- scene-site-header -->');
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
