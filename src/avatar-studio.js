import {bindColorInput, inkChanged, mountHairGradient} from './hair-gradient-control.js';
import {loadProfile} from './look-profiles.js';
import {mountHeadgearControls} from './customizer-headgear-controls.js';
import {setupAvatarBackground} from './avatar-background.js';
import {interfaceText} from './customizer-language.js';
import {compatibleWeapon, createWeaponMount, setupWeaponPicker} from './pose-weapons.js';
import {loadingFailure} from './loading-failure.js';
import {setupExportDialog} from './customizer-png.js';
import {setupPosePanel} from './customizer-pose-menu.js';
import {savePhoto,session as activeAccount} from './account.js';
import * as THREE from './vendor/three/build/three.module.min.js';
import {facialControls, portraitCameras, actionCamera, framedPng} from './customizer-portrait.js';
import {lookAction} from './look-state.js';
import {mountSavedLooks, readStored, writeStored} from './saved-looks.js';

const $ = id => document.getElementById(id);
const headgearControls=mountHeadgearControls($('outfits'),$('headgear-style'),value=>change({headgearAdjustment:value}));
const cameraModes=new Set(['head','bust','free']);
const faceNames=['neutral','smile','pout','brow'];
const defaults={yaw:0,pitch:0,zoom:1,panX:0,panY:0};
const cropRatios={'1:1':1,'16:9':16/9,'21:9':21/9,'2:3':2/3,'3:4':3/4};
const paperColors=[['米白','#eee9df'],['天蓝','#99cbea'],['浅粉','#e8b3c1'],['薄荷','#b5d9c3'],['白色','#ffffff'],['炭黑','#252525']];
const gearLabels={clothes:'衣服',bottoms:'裤子',headgear:'发饰',shoes:'鞋子',outfits:'套装'};
const gearKeys={clothes:'outfit',outfits:'outfit',bottoms:'bottom',headgear:'headgear',shoes:'shoes'};
const projectKey='ink-board-portrait-project';
const hex=color=>/^#[a-f0-9]{6}$/i.test(color||'');
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function read(key,session=false) {
  try {return readStored(key,session?sessionStorage:localStorage);} catch {return null;}
}
const params=new URLSearchParams(location.search);
const from=params.get('from');
const fromCustomizer=from==='customizer'||from==='preview';
const lastDraft=read(projectKey)||{};
const recipe=read('ink-board-recipe')||{};
const studioGame=value=>['spl2','raiders'].includes(value)?value:'spl3';
const originGame=studioGame(params.get('game'));
function takeSource(){
  if(!fromCustomizer)return null;
  const item=read('ink-studio-source',true);
  try{sessionStorage.removeItem('ink-studio-source');}catch{}
  return item?.game===originGame&&item.state?item:null;
}
const source=takeSource();
const gameValue=source?.game||lastDraft.game||(fromCustomizer?originGame:recipe.actor>=4?'raiders':'spl3');
let game=studioGame(gameValue);
const boardURL='./guestbook.html?compose=1'+(location.hash==='#author'?'#author':'');
$('back').href=boardURL;
if(from==='account'){
  const returnTo=new URL(sessionStorage.getItem('ink-avatar-return')||'./index.html',location.href);
  if(returnTo.origin===location.origin&&returnTo.pathname.startsWith(new URL('./',location.href).pathname))$('back').href=returnTo.href;
  $('back').lastChild.textContent=' 返回';
  $('use').textContent='保存账号头像';
}
if(fromCustomizer){
  $('back').href=(from==='preview'?'./studio-preview/':'./')+'customizer.html?game='+originGame;
  $('back').lastChild.textContent=' '+interfaceText('返回换装');
  // Appearance is edited in the customizer; the studio only frames the shot.
  for(const panel of ['actor','wear'])document.querySelector(`[data-panel="${panel}"]`).hidden=true;
}
// Tell the customizer which pose was last chosen here, so going back keeps it.
function shareStudioPose(){
  if(!fromCustomizer)return;
  const key=game+'-customizer-view';
  try{
    const view=JSON.parse(localStorage.getItem(key)||'null')||{};
    localStorage.setItem(key,JSON.stringify({...view,pose,weapon}));
  }catch{}
}
let mode='head',face='neutral',pose='stand',editorSource=null,editorPose=null;
let crop='1:1',cropRotated=false;
const settings={...defaults};
let activePanel='camera',feature='hair',gear='clothes';
let renderer,scene,model,core,catalog,state,bases,applyFace,shot;
let modelTicket=0,poseTicket=0,built=false,ready=false,saving=false,retryAction;
let stageWidth=0,stageHeight=0,edge=0,raf=0;
const display=new THREE.OrthographicCamera();
const exportCamera=new THREE.OrthographicCamera();
const drafts=new Map();
const draftKey=game=>projectKey+'-'+game;
function photoSettings(){
  const backdrop=background.settings;
  return {mode,face,pose,weapon,crop,cropRotated,paper:backdrop.solid,backdrop,camera:{...settings}};
}
function persistDraft(){
  if(!state)return;
  const draft={game,state,...photoSettings(),editorSource,editorPose,editorWeapon};
  drafts.set(game,draft);
  writeStored(draftKey(game),draft);
  writeStored(projectKey,draft);
}
function frameFromDraft(draft){
  mode=cameraModes.has(draft.mode)?draft.mode:'head';
  const storedFace=draft.face==='squint'?'smile':draft.face;
  const recipeFace=Number(recipe.face)===4?'smile':faceNames[recipe.face];
  face=faceNames.includes(storedFace)?storedFace:(recipeFace||'neutral');
  crop=Object.hasOwn(cropRatios,draft.crop)?draft.crop:'1:1';
  cropRotated=crop!=='1:1'&&draft.cropRotated===true;
  pose=draft.pose||'stand';
  weapon=compatibleWeapon(pose,draft.weapon);
  Object.assign(settings,defaults);
  for(const [key,min,max] of [['yaw',-180,180],['pitch',-75,75],['zoom',.5,2.5],['panX',-1,1],['panY',-1,1]]){
    if(Number.isFinite(draft.camera?.[key]))settings[key]=clamp(draft.camera[key],min,max);
  }
  background.restore(draft,recipe.paper);
  present();
  showModes();
  showCrop();
}
function pressed(element,value){element.setAttribute('aria-pressed',String(value));}
function buttons(selector,attr,value){for(const button of document.querySelectorAll(selector))pressed(button,button.dataset[attr]===value);}
function actionState(){
  window.dispatchEvent(new Event('ink-look-ready'));
  for(const id of ['use','open-export','download-png'])$(id).disabled=!ready||saving||background.pending;
  for(const id of ['download-png-transparent','dice'])$(id).disabled=!ready||saving;
  $('center').disabled=!ready||saving||mode!=='free';
}
function status(text='',retry=null){
  $('load-text').textContent=text;
  $('loading').hidden=!text;
  $('retry').hidden=!retry;
  retryAction=retry;
}
$('retry').onclick=()=>retryAction?.();
function present(){
  if(!renderer||!shot||!edge)return;
  display.copy(shot);
  display.left*=stageWidth/edge;display.right*=stageWidth/edge;
  display.top*=stageHeight/edge;display.bottom*=stageHeight/edge;
  display.updateProjectionMatrix();
  background.frame(stageWidth/edge,stageHeight/edge);
  renderer.render(scene,display);
}
function updateShot(){
  if(!built||!bases)return;
  shot=mode==='free'?actionCamera(model.character,bases,'bust',settings):bases[mode];
  present();
}
function scheduleShot(){
  if(!raf)raf=requestAnimationFrame(()=>{raf=0;persistDraft();updateShot();});
}
function resize(){
  const stage=$('stage');
  stageWidth=stage.clientWidth;stageHeight=stage.clientHeight;
  const ratio=cropRotated?1/cropRatios[crop]:cropRatios[crop];
  const frameWidth=Math.min(stageWidth,stageHeight*ratio)*.84;
  const frameHeight=frameWidth/ratio;
  edge=Math.min(frameWidth,frameHeight);
  stage.style.setProperty('--frame',frameWidth+'px');
  stage.style.setProperty('--frame-ratio',ratio);
  if(renderer&&edge){renderer.setSize(stageWidth,stageHeight,false);present();}
}
function showCrop(){
  buttons('[data-crop]','crop',crop);
  for(const button of document.querySelectorAll('[data-crop]')){
    const ratio=button.dataset.crop;
    button.textContent=ratio===crop&&cropRotated?ratio.split(':').reverse().join(':'):ratio;
  }
  $('crop-rotate').disabled=crop==='1:1';
  resize();
}
function showModes(){
  buttons('[data-mode]','mode',mode);
  buttons('[data-face]','face',face);
  $('free-tools').hidden=mode!=='free';
  $('stage').dataset.free=String(mode==='free');
  if(renderer){
    renderer.domElement.tabIndex=mode==='free'?0:-1;
    if(mode==='free')renderer.domElement.setAttribute('aria-describedby','pan-help');
    else renderer.domElement.removeAttribute('aria-describedby');
  }
  for(const id of ['yaw','pitch','zoom']){
    $(id).value=settings[id];
    document.querySelector('output[for="'+id+'"]').value=id==='zoom'?Math.round(settings.zoom*100)+'%':settings[id]+'°';
  }
}
const weaponMount = createWeaponMount();
let weapon = '', editorWeapon = '';
const showWeapon = setupWeaponPicker($('studio-poses'), key => {
  weapon = key; persistDraft(); shareStudioPose(); applyPose();
}, {filter:key=>poseMenu?.setWeapon(key),color:()=>state?.color,preview:hex=>{
  weaponMount.preview(hex);if(built)updateShot();
}});
let poseMenu;
function chooseStudioPose(id, reveal=false, example){
  if(!core)return;
  if(mode!=='free'){mode='free';showModes();}
  pose=id;weapon=compatibleWeapon(id,weapon)||example||'';poseMenu.select(id,reveal);showWeapon(id,weapon);persistDraft();shareStudioPose();applyPose();
}
function pickPoseOptions(){
  poseMenu?.destroy();
  poseMenu=setupPosePanel($('studio-poses'),core.previewPoses,(id,example)=>chooseStudioPose(id,false,example));
  if(pose!=='rest'&&!core.previewPoses.some(item=>item.id===pose)){pose='stand';weapon='';}
  poseMenu.select(pose,true);showWeapon(pose,weapon);
}
let appliedPose='';
async function applyPose(){
  if(!built)return;
  const ticket=++poseTicket;
  const chosen=mode==='free'?pose:'stand';
  showWeapon(chosen,weapon,Boolean(weapon && weaponMount.equipped !== weapon));
  ready=false;actionState();
  try {
    if(appliedPose!==chosen){
      status('正在切换动作…');
      const data=await core.loadPreviewPose(chosen);
      if(ticket!==poseTicket||!built)return;
      applyFace('neutral');
      core.setPreviewPose(model,data);
      applyFace=facialControls(model.character);appliedPose=chosen;
    }
    try {
      await weaponMount.set(model,chosen,weapon);
    } catch (error) {
      if(ticket!==poseTicket)return;
      showWeapon(chosen,weapon);
      applyFace(face);updateShot();
      status(loadingFailure('武器加载失败。'),applyPose);
      return;
    }
    if(ticket!==poseTicket||!built)return;
    showWeapon(chosen,weapon);
    applyFace(face);updateShot();
    status();ready=true;actionState();
  } catch {if(ticket===poseTicket)status(loadingFailure('动作加载失败。'),applyPose);}
}
function colors(){
  core.tintCharacter(model.tints,state);core.setEye(model,state.eye);
  core.setSkinColor(model.skin,state.skinColor,state.skinPreset);model.state={...state};
}
async function build(){
  weaponMount.clear();
  const ticket=++modelTicket,engine=core;
  ++poseTicket;built=ready=false;actionState();status('正在加载角色…');
  let next;
  try {
    const standing=await engine.loadPreviewPose('stand');
    if(ticket!==modelTicket)return;
    const result=next=await engine.assemble(catalog,{...state},()=>ticket!==modelTicket);
    if(ticket!==modelTicket){engine.dispose(result.character);return;}
    result.adjustHeadgear?.(state.headgearAdjustment);
    engine.setPreviewPose(result,standing);
    const nextBases=portraitCameras(result.character);
    if(model){scene.remove(model.character);engine.dispose(model.character);}
    model=result;next=null;scene.add(model.character);
    colors();bases=nextBases;applyFace=facialControls(model.character);appliedPose='stand';built=true;
    await applyPose();
  } catch {
    if(next && next!==model)engine.dispose(next.character);
    if(ticket===modelTicket)status(loadingFailure('角色加载失败。'),build);
  }
}
function chooseSwatch(parent,items,current,choose){
  parent.replaceChildren(...items.map(({label,color,value})=>{
    const b=document.createElement('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);
    b.style.setProperty('--swatch',color);b.dataset.value=String(value);pressed(b,current===value);
    b.onclick=()=>choose(value);return b;
  }));
}
function gallery(parent,items,current,changeValue,disabled=false){
  parent.replaceChildren(...items.map(item=>{
    const b=document.createElement('button');b.type='button';b.disabled=disabled;b.dataset.value=String(item.value);
    b.title=item.accessibleName||item.name;b.setAttribute('aria-label',b.title);pressed(b,item.value===current);
    const poster=item.variants?.[state.gender]?.poster||item.poster;
    if(poster){const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.alt='';img.src=poster;b.append(img);}
    else b.textContent=item.name||'无';
    b.onclick=()=>changeValue(item.value);return b;
  }));
}
function syncHeadgearAdjustment(){
  const key=activePanel==='wear'&&(gear==='headgear'||game==='raiders') ? core.headgearAdjustmentKey?.(catalog,state) : '';
  headgearControls.sync(key,state.headgearAdjustment,key ? core.headgearRules?.(catalog,state) : {});
}
function showGallery(){
  if(!catalog||!state)return;
  syncHeadgearAdjustment();
  if(activePanel==='actor'){
    buttons('[data-feature]','feature',feature);
    const items=feature==='hair'?catalog.hair.filter(x=>x.species===state.species&&(game==='raiders'||core.supports(x,state.gender))):catalog.brows.filter(x=>x.species===state.species&&x.gender===state.gender);
    gallery($('features'),items.map(x=>({...x,value:feature==='hair'?x.id:x.style})),state[feature],value=>change({[feature]:value}));
  }else if(activePanel==='wear'){
    const items=game==='raiders'?catalog.outfits:catalog[gear].filter(x=>gear==='headgear'?core.headgearAvailable(x,state):core.supports(x,state.gender));
    const flags=game==='spl3'?core.wearFlags(catalog,state):{};
    const note=gear==='shoes'&&flags.integratedShoes?'这套衣服自带鞋子。':gear==='bottoms'&&flags.hidePants?'这套衣服自带下装。'
      :gear==='headgear'&&flags.integratedHeadgear?'这套衣服自带帽子。':'';
    $('headgear-style').hidden=gear!=='headgear'||!flags.alternateHeadgear;
    $('headgear-style').value=state.headgearStyle??0;
    $('wear-note').textContent=note;$('wear-note').hidden=!note;
    const key=gearKeys[gear];
    gallery($('outfits'),items.map(x=>({...x,value:x.id})),state[key],value=>{
      change(key==='headgear'&&value!==state.headgear?{headgear:value,headgearStyle:0}:{[key]:value});
    },!!note);
  }
}
const syncHairGradient=mountHairGradient($('hair-gradient'),change);
function showHairGradient(){
  syncHairGradient(state,game!=='raiders'||!catalog.outfits.find(item=>item.id===state.outfit)?.hideHair);
}
function syncActorColors(){
  for(const [id, color] of [['ink',state.color],['skin',state.skinColor]]) {
    const hex=$(id+'-hex');
    $(id).value=hex.value=color;
    hex.setCustomValidity('');
  }
}
function showActor(){
  if(!state)return;
  for(const id of ['species','gender'])$(id).value=state[id];
  syncActorColors();showHairGradient();
  chooseSwatch($('skin-presets'),core.SKIN_PRESETS.map((color,i)=>({label:interfaceText('肤色')+' '+(i+1),color,value:i})),state.skinPreset,value=>change({skinPreset:value}));
  chooseSwatch($('eyes'),catalog.eyes.map((x,i)=>({label:x.name,color:x.color,value:i})),state.eye,value=>change({eye:value}));
}
function change(patch,{replace=false}={}){
  if(!core||!catalog||!state)return;
  const prev=state;
  state=core.normalize(replace?patch:{...state,...patch},catalog);persistDraft();
  const structure=['species','gender','hair','brow','outfit','bottom','headgear','headgearStyle','shoes'].some(key=>prev[key]!==state[key]);
  if(structure){
    const galleryParent=document.activeElement?.closest('.choices');
    const activeValue=galleryParent?document.activeElement.dataset.value:null;
    showActor();showGallery();
    if(galleryParent)Array.from(galleryParent.children).find(b=>b.dataset.value===activeValue)?.focus({preventScroll:true});
    return build();
  }
  if(Object.hasOwn(patch,'headgearAdjustment'))syncHeadgearAdjustment();
  if(built){
    if(prev.headgearAdjustment!==state.headgearAdjustment)model.adjustHeadgear?.(state.headgearAdjustment);
    if(inkChanged(prev,state)){
      core.tintCharacter(model.tints,state);
      if(weapon&&mode==='free')showWeapon(pose,weapon);
    }
    if(prev.eye!==state.eye)core.setEye(model,state.eye);
    if(prev.skinColor!==state.skinColor||prev.skinPreset!==state.skinPreset)core.setSkinColor(model.skin,state.skinColor,state.skinPreset);
    model.state={...state};present();
  }
  if(prev.eye!==state.eye)for(const b of $('eyes').children)pressed(b,Number(b.dataset.value)===state.eye);
  if(prev.skinPreset!==state.skinPreset)for(const b of $('skin-presets').children)pressed(b,Number(b.dataset.value)===state.skinPreset&&state.skinPreset!==null);
  if(inkChanged(prev,state))showHairGradient();
  if(prev.color!==state.color||prev.skinColor!==state.skinColor)syncActorColors();
}
async function loadGame(nextGame,{look,source,frame}={}){
  persistDraft();weaponMount.clear();
  headgearControls.sync('','');
  game=nextGame;const ticket=++modelTicket;
  ++poseTicket;state=catalog=core=null;built=ready=false;actionState();
  const draft=drafts.get(game)||read(draftKey(game))||(lastDraft.game===game?lastDraft:{});
  const signature=source?.state?JSON.stringify(source.state):null;
  const selectedPose=source?.pose&&source.pose!=='rest'?source.pose:null;
  // Reopening the studio with the same editor selection resumes the studio draft.
  const changedAppearance=signature&&draft.editorSource&&signature!==draft.editorSource;
  const changedPose=selectedPose&&selectedPose!==draft.editorPose;
  const sourceWeapon=compatibleWeapon(selectedPose,source?.weapon);
  const useSource=signature&&(!draft.state||changedAppearance||changedPose||sourceWeapon!==(draft.editorWeapon||''));
  editorWeapon=signature?sourceWeapon:(draft.editorWeapon||'');
  editorSource=signature||draft.editorSource||null;
  editorPose=selectedPose||(changedAppearance?null:draft.editorPose)||null;
  frameFromDraft(frame||(useSource?{...draft,pose:selectedPose||'stand',weapon:sourceWeapon,mode:selectedPose?'free':'head'}:draft));
  $('actor').inert=$('wear').inert=true;$('game').value=game;
  status('正在加载搭配目录…');
  try{
    const loaded=await loadProfile(game);
    if(ticket!==modelTicket)return;
    ({core,catalog}=loaded);
    const restored=look||(useSource?source.state:draft.state);
    let initial=core.restoreSkinSave(restored||read(game+'-character-v1'))||core.DEFAULTS;
    if(!fromCustomizer&&!restored&&Number.isInteger(recipe.actor)&&((recipe.actor>=4)===(game==='raiders'))){
      initial={...initial,species:recipe.actor%4<2?'squid':'octopus',gender:recipe.actor%2?'male':'female',color:hex(recipe.ink)?recipe.ink:initial.color};
    }
    state=core.normalize(initial,catalog);gear=game==='raiders'?'outfits':'clothes';
    if (game==='spl2') {feature='hair';face='neutral';}
    document.querySelector('[data-feature="brow"]').closest('.chips').hidden=!catalog.brows.length;
    $('faces').closest('fieldset').hidden=game==='spl2';
    const types=game==='raiders'?['outfits']:['clothes','headgear','bottoms','shoes'];
    $('gear').replaceChildren(...types.map(id=>new Option(gearLabels[id],id)));$('gear').value=gear;
    pickPoseOptions();showActor();showGallery();$('actor').inert=$('wear').inert=false;
    persistDraft();
    await build();
  }catch{if(ticket===modelTicket)status(loadingFailure('搭配目录加载失败。'),()=>loadGame(game,{look,source,frame}));}
}
for(const b of document.querySelectorAll('[data-panel]'))b.onclick=()=>{
  activePanel=b.dataset.panel;
  buttons('[data-panel]','panel',activePanel);
  for(const p of document.querySelectorAll('.panel'))p.hidden=p.id!==activePanel;
  if(activePanel==='pose')poseMenu?.showSelected();
  showGallery();
};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
  mode=b.dataset.mode;showModes();if(mode==='free')poseMenu?.showSelected();persistDraft();applyPose();
};
for(const b of document.querySelectorAll('[data-face]'))b.onclick=()=>{
  face=b.dataset.face;showModes();persistDraft();
  if(ready){applyFace(face);updateShot();}
};
for(const button of document.querySelectorAll('[data-crop]'))button.onclick=()=>{
  if(crop===button.dataset.crop)return;
  crop=button.dataset.crop;
  cropRotated=false;
  showCrop();
  persistDraft();
};
$('crop-rotate').onclick=()=>{
  cropRotated=!cropRotated;
  showCrop();
  persistDraft();
};
for(const b of document.querySelectorAll('[data-feature]'))b.onclick=()=>{feature=b.dataset.feature;showGallery();};
$('game').onchange=()=>loadGame($('game').value);
for(const id of ['species','gender'])$(id).onchange=()=>change({[id]:$(id).value});
bindColorInput($('ink'),$('ink-hex'),color=>{if (state && color !== state.color) change({color});});
bindColorInput($('skin'),$('skin-hex'),color=>{
  if (state && (color !== state.skinColor || state.skinPreset !== null)) change({skinColor:color,skinPreset:null});
});
$('gear').onchange=()=>{gear=$('gear').value;showGallery();$('outfits').scrollTop=0;};
$('dice').onclick=()=>{
  if(!ready||saving||!core)return;
  const choices=poseMenu.randomChoices().filter(p=>p.id!==pose);
  if(!choices.length)return;
  if(mode!=='free'){mode='free';showModes();}
  chooseStudioPose(choices[Math.floor(Math.random()*choices.length)].id,true);
};
$('center').onclick=()=>{Object.assign(settings,defaults);showModes();scheduleShot();};
for(const id of ['yaw','pitch','zoom'])$(id).oninput=()=>{
  settings[id]=Number($(id).value);showModes();scheduleShot();
};
const background=setupAvatarBackground(paperColors,chooseSwatch,()=>game,()=>{
  present();
  persistDraft();
  actionState();
});
function installGestures(canvas){
  const pointers=new Map();
  let start;
  function anchors(){
    const [a,b]=pointers.values();
    if(!a)return null;
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(b.x-a.x,b.y-a.y)}:{...a,span:0};
  }
  function anchor(){const at=anchors();start=at&&{...at,...settings};}
  canvas.addEventListener('pointerdown',e=>{
    if(mode!=='free'||e.button!==0||pointers.size>=2)return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);anchor();
  });
  canvas.addEventListener('pointermove',e=>{
    if(mode!=='free'||!start||!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const at=anchors();
    settings.panX=clamp(start.panX+(at.x-start.x)/edge,-1,1);
    settings.panY=clamp(start.panY+(at.y-start.y)/edge,-1,1);
    if(start.span>1&&at.span){settings.zoom=clamp(start.zoom*at.span/start.span,.5,2.5);showModes();}
    scheduleShot();
  });
  canvas.addEventListener('lostpointercapture',e=>{pointers.delete(e.pointerId);anchor();});
  canvas.addEventListener('keydown',e=>{
    const step={ArrowLeft:[-.025,0],ArrowRight:[.025,0],ArrowUp:[0,-.025],ArrowDown:[0,.025]}[e.key];
    if(mode!=='free'||!step)return;
    e.preventDefault();settings.panX=clamp(settings.panX+step[0],-1,1);settings.panY=clamp(settings.panY+step[1],-1,1);scheduleShot();
  });
  canvas.addEventListener('wheel',e=>{
    if(mode!=='free')return;
    e.preventDefault();settings.zoom=clamp(settings.zoom*Math.exp(-e.deltaY*.0015),.5,2.5);showModes();scheduleShot();
  },{passive:false});
}
async function useAvatar(){
  if($('use').disabled)return;
  saving=true;actionState();$('feedback').textContent='';
  try{
    updateShot();
    const ratio=renderer.getPixelRatio();
    let avatar;
    try{
      background.frame(1,1);
      renderer.setDrawingBufferSize(128,128,1);
      renderer.render(scene,shot);
      avatar=renderer.domElement.toDataURL('image/png');
    }finally{renderer.setDrawingBufferSize(stageWidth,stageHeight,ratio);present();}
    if(!avatar.startsWith('data:image/png;base64,'))throw Error();
    if(from==='account'&&!activeAccount())throw Error('请先登录，再保存账号头像。');
    await savePhoto(avatar);
    persistDraft();
    if (fromCustomizer) $('feedback').textContent='头像已更新。';
    else location.replace(from==='account'?$('back').href:boardURL.replace('compose=1','compose=avatar'));
  }catch(error){
    $('feedback').textContent=error.message||'头像保存失败，请重试。';
  }finally{
    saving=false;actionState();
  }
}
$('headgear-style').onchange=event=>change({headgearStyle:Number(event.target.value)});
$('use').onclick=useAvatar;
function exportDimensions(){
  const dimensions=crop.split(':').map(Number);
  if(cropRotated)dimensions.reverse();
  const [width,height]=dimensions;
  const pixelScale=Math.floor(1024/Math.max(width,height));
  return [width*pixelScale,height*pixelScale];
}
$('open-export').addEventListener('click',()=>{
  const [width,height]=exportDimensions();
  $('export-size').textContent=`${interfaceText('尺寸')} ${width} × ${height} px · ${cropRotated?crop.split(':').reverse().join(':'):crop}`;
});
setupExportDialog($('open-export'),$('export-options'),async (_format,transparent)=>{
  if(!ready||saving||(!transparent&&background.pending))return;
  saving=true;actionState();$('download-status').textContent='正在导出 PNG…';
  try{
    updateShot();
    const dimensions=crop.split(':').map(Number);
    if(cropRotated)dimensions.reverse();
    const [width,height]=dimensions;
    const shortSide=Math.min(width,height),longSide=Math.max(width,height);
    exportCamera.copy(shot);
    exportCamera.left*=width/shortSide;exportCamera.right*=width/shortSide;
    exportCamera.top*=height/shortSide;exportCamera.bottom*=height/shortSide;
    exportCamera.updateProjectionMatrix();
    background.frame(width/shortSide,height/shortSide);
    const pixelScale=Math.floor(1024/longSide);
    const blob=await framedPng(renderer,scene,exportCamera,present,transparent,width*pixelScale,height*pixelScale);
    const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=interfaceText('奇迹鱿鱿-头像.png').replace(/\.png$/,transparent?'-transparent.png':'.png');
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    $('download-status').textContent=`已生成 PNG · ${(blob.size/1048576).toFixed(1)} MB`;
  }catch{$('download-status').textContent='照片保存失败，请重试。';}
  finally{saving=false;actionState();}
});
const studioBar=document.querySelector('.studio-bar');
new ResizeObserver(()=>document.documentElement.style.setProperty('--studio-header-height',studioBar.offsetHeight+'px')).observe(studioBar);
function init(){
  try{
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.LinearToneMapping;
    renderer.domElement.setAttribute('aria-label','角色预览');
    $('stage').prepend(renderer.domElement);
    scene=new THREE.Scene();scene.background=background.texture;
    scene.add(new THREE.HemisphereLight(0xffffff,0x6f737e,2.6));
    const key=new THREE.DirectionalLight(0xffffff,2.5);key.position.set(3,5,5);scene.add(key);
    const fill=new THREE.DirectionalLight(0xaabfff,1.2);fill.position.set(-3,2,-3);scene.add(fill);
    renderer.domElement.addEventListener('webglcontextlost',event=>{
      event.preventDefault();++modelTicket;++poseTicket;built=ready=false;actionState();
      status(loadingFailure('三维预览已中断。'),()=>location.reload());
    });
    installGestures(renderer.domElement);new ResizeObserver(resize).observe($('stage'));resize();loadGame(game,{source});background.loadStoredPhoto();
  }catch{status(loadingFailure('无法打开三维预览，可以尝试开启浏览器硬件加速。'),()=>location.reload());}
}
mountSavedLooks($('open-looks'),{
  current:()=>ready&&!saving?{game,state,pose:mode==='free'?pose:'stand',weapon:weaponMount.equipped,name:(game==='raiders'?catalog.outfits:catalog.clothes).find(item=>item.id===state.outfit)?.name}:null,
  previewAssets:loadProfile,
  applyLabel:'套用到头像',editInPlace:false,
  apply:look=>{
    const savedPose=look.state.pose||'stand';
    if(look.game!==game||!state){
      const frame={...photoSettings(),pose:savedPose,weapon:look.state.weapon};
      if(savedPose!=='stand')frame.mode='free';
      return loadGame(look.game,{look:look.state,frame});
    }
    const action=lookAction({...look.state,pose:savedPose},core.previewPoses);
    pose=action.pose;
    weapon=action.weapon;
    if(pose!=='stand')mode='free';
    showModes();
    poseMenu.select(pose,true);
    const buildTask=change(core.restoreSkinSave(look.state),{replace:true});
    return buildTask||applyPose();
  }
});
window.addEventListener('pagehide',()=>{if(raf)persistDraft();});
init();
