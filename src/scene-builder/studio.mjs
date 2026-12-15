import {projectText as pt} from './project-text.mjs?v=b3ee18f3a1d7';
import {assets,checkGLB,checkPhoto,commitProject,configuration,localProject,openProjectFile,packageProject} from './project-files.mjs?v=123a924ab63b';
import {readSceneHandoff,clearSceneHandoff} from './handoff.mjs?v=8ee8cd6216a7';
import {loadProfile} from '../look-profiles.js?v=d95058a3d445';
import {savedLooks, syncLooks, changeLook as changeSavedLook} from '../account.js?v=94b36b1379d6';
import {readLookInput,saveNewLook} from '../look-library.js?v=841b55fc6313';
import {createProjectPreviews} from './project-previews.mjs?v=b50595877f0e';
import {createScenePreviews} from './look-previews.mjs?v=4746ead8ab7a';
import {poseThumbnail} from '../pose-thumbnails.js';
import {listWeapons,compatibleWeapon} from './weapons.mjs?v=6decfec6124e';
import {saveModelFile,loadModelFile} from '../model-files.js';
import {listedModel} from '../catalog-visibility.mjs?v=5912c729e099';
import {makeStage,listModels,resource,drawBackground,lockStrings} from './render.mjs?v=f27880931c05';
import {actor,project,readProjects,saveProjects,normalizeProject,uuid,copy,transform,outputSize,limits,lights,sizes,games,sections,binary,clamp,initialCamera} from './project.mjs?v=047d88136878';

const $=id=>document.getElementById(id), panel=$('inspector'), dlg=$('scene-dialog'), body=$('dialog-body');
const nameOfLook=()=>selected()?.name??'搭配';
const previews=createScenePreviews({loadProfile,resource,hasWebGL:()=>Boolean(stage)});
const projectPreviews=createProjectPreviews({
 makeStage,drawBackground,hasWebGL:()=>Boolean(stage),
 currentStage:p=>p===doc&&!playing&&!busy?stage:null
});
dlg.addEventListener('close',()=>{if(!dlg.open)projectPreviews.clear();});
const state=readProjects(),hadSaved=state.projects.length>0;
if(!state.projects.length){const p=project(pt('untitled'));p.selected=p.actors[0].id;state.projects.push(p);state.current=p.id;}
let doc=state.projects.find(p=>p.id===state.current)||state.projects[0];
const intakeUrl=new URL(location.href),carryToken=intakeUrl.searchParams.get('carry');
let importedLook=false,carryIssue='';
if(carryToken){
 try{
  const incoming=readSceneHandoff(sessionStorage,carryToken);
  if(incoming){
   if(hadSaved&&state.projects.length>=limits.projects)throw Error('PROJECT_LIMIT');
   const fresh=project(pt('portrait'),false),a=actor(incoming.game,'角色 1');
   a.state=incoming.state;a.pose=incoming.pose||'rest';a.weapon=incoming.weapon||'';
   fresh.actors=[a];fresh.selected=a.id;
   const normalized=normalizeProject(fresh);
   const target={projects:[...(hadSaved?state.projects:[]),normalized],current:normalized.id};
   saveProjects(target);
   state.projects=target.projects;state.current=target.current;doc=normalized;importedLook=true;
   clearSceneHandoff(sessionStorage);
  }else carryIssue='没有读到要带入的角色。请从奇迹鱿鱿再试一次。';
 }catch(e){carryIssue=e.message==='PROJECT_LIMIT'?'项目已满。请从「项目」清理一个项目后再带入角色。':'未能带入角色；原来的项目没有被替换。';}
 if(importedLook){
  intakeUrl.searchParams.delete('carry');history.replaceState(history.state,'',intakeUrl);
 }
}
let workspace='create', view='character', tool='view', axis='free', joint='', busy=false, playing=false, openLibVersion=0, uiVersion=0, started=hadSaved, stage, cachedImage=null, imageKey=null;
let past=[],future=[],dragBase=null,lastCamera,saveTimer,backdropStamp,backdropImage;
const selected=()=>doc.actors.find(a=>a.id===doc.selected)||null;
let statusTimer,missingPhoto=null;
const note=(s,quiet=false)=>{
 clearTimeout(statusTimer);
 const el=$('status');el.textContent=s;el.dataset.quiet=String(quiet);
 if(s==='文件下载已发起'||s==='模型下载已发起')statusTimer=setTimeout(()=>el.dataset.quiet='true',3500);
};
const error=e=>note(e?.message||String(e));
const make=(tag,content='',attrs={})=>{const e=document.createElement(tag);if(content)e.textContent=content;for(const [k,v] of Object.entries(attrs))if(v!=null)e.setAttribute(k,v);return e;};
const option=(label,value)=>new Option(label,value), row=(...elements)=>{const e=make('div','',{class:'sb-row'});e.append(...elements);return e;};
const btn=(s,action,attrs={})=>{const e=make('button',s,{type:'button',...attrs});e.addEventListener('click',()=>Promise.resolve().then(action).catch(error));return e;};
const help=s=>make('p',s,{class:'sb-help'});
const copyByLang={
 builder:['多人场景','Group Scenes','グループ撮影','단체 장면'],beta:['测试版','Beta','ベータ版','베타'],
 skip:['跳到场景工作区','Skip to scene','シーンへ移動','장면 작업 영역으로 건너뛰기'],
 workflow:['工作区','Workspace','ワークスペース','작업 공간'],create:['创作','Create','作成','제작'],
 background:['背景','Background','背景','배경'],scene:['场景','Scene','シーン','장면'],
 downloadScene:['下载场景','Download scene','シーンをダウンロード','장면 다운로드'],
 projects:['项目','Projects','プロジェクト','프로젝트'],export:['导出','Export','書き出し','내보내기'],
 firstAdd:['＋ 添加模型','＋ Add a model','＋ モデルを追加','＋ 모델 추가'],
 add:['添加角色或道具','Add a character or prop','キャラや小物を追加','캐릭터 또는 소품 추가'],
 models:['场景模型','Models in this scene','シーンのモデル','장면 속 모델'],modelActions:['模型操作','Model actions','モデルの操作','모델 작업'],
 addSpl2:['喷2角色','Splatoon 2 character','スプラ2のキャラ','스플래툰 2 캐릭터'],
 addSpl3:['喷3角色','Splatoon 3 character','スプラ3のキャラ','스플래툰 3 캐릭터'],addRaiders:['涂击队角色','Raiders character','レイダースのキャラ','레이더스 캐릭터'],
 library:['从模型库添加','Choose from library','ライブラリから選ぶ','라이브러리에서 선택'],import:['导入 GLB','Import GLB','GLB を読み込む','GLB 가져오기'],
 preview:['场景预览，拖动旋转或移动所选模型','Scene preview. Drag to rotate or move the selected model.','シーンのプレビュー。ドラッグで視点またはモデルを動かします。','장면 미리 보기. 드래그해 시점이나 선택한 모델을 움직입니다.'],
 resize:['调整预览高度','Resize preview','プレビューの高さを調整','미리 보기 높이 조절'],
 fit:['适配全景','Fit all models','全体を表示','전체 모델 맞춤'],fullscreen:['全屏预览','Full screen','全画面','전체 화면'],exitFull:['退出全屏','Exit full screen','全画面を終了','전체 화면 종료'],
 undo:['撤销','Undo','元に戻す','실행 취소'],redo:['重做','Redo','やり直す','다시 실행'],
 gestures:['拖动画面时','Drag to','ドラッグで操作','드래그 동작'],view:['视角','View','視点','시점'],move:['移动','Move','移動','이동'],axes:['方向','Axis','方向','방향'],
 poseTool:['姿势','Pose','ポーズ','포즈'],poseHint:['拖动圆点摆姿势，选中后拖动彩环旋转，拖动眼圈调视线','Drag dots to pose, colored rings to rotate, and eye circles to aim','点をドラッグしてポーズを調整。色付きのリングで回転、目の輪で視線を調整','점을 드래그해 자세를, 색상 고리로 회전을, 눈의 원으로 시선을 조절하세요'],
 duplicate:['复制','Duplicate','複製','복제'],rename:['重命名','Rename','名前を変更','이름 바꾸기'],remove:['移除','Remove','取り除く','제거'],
 settings:['场景设置','Scene settings','シーン設定','장면 설정'],place:['摆放','Place','配置','배치'],style:['穿搭','Style','衣装','꾸미기'],
 character:['角色','Character','キャラ','캐릭터'],appearanceTab:['外观','Appearance','外見','외형'],favorites:['收藏','Favorites','お気に入り','즐겨찾기'],
 quality:['画质','Quality','画質','화질'],hair:['发型','Hair','髪型','헤어'],brows:['眉毛','Brows','眉','눈썹'],colors:['颜色','Colors','色','색상'],
 pose:['姿势','Pose','ポーズ','포즈'],camera:['镜头','Camera','カメラ','카메라'],light:['光照','Light','照明','조명'],canvas:['画布','Canvas','画面','캔버스'],
 canvasTools:['画布与动画','Canvas and animation','画面とアニメーション','캔버스와 애니메이션'],image:['图片','Image','画像','이미지'],animation:['动画','Animation','動き','애니메이션'],
 position:['位置','Position','位置','위치'],leftRight:['左右 X','X · Left/right','X · 左右','X · 좌우'],upDown:['高度 Y','Y · Height','Y · 高さ','Y · 높이'],backFront:['前后 Z','Z · Depth','Z · 前後','Z · 앞뒤'],
 ground:['贴地','Snap to floor','床に合わせる','바닥에 맞춤'],reset:['复位','Reset','リセット','초기화'],orientation:['旋转与比例','Rotation and scale','回転と大きさ','회전 및 크기'],
 hide:['隐藏模型','Hide model','モデルを隠す','모델 숨기기'],show:['显示模型','Show model','モデルを表示','모델 표시'],pin:['锁定位置','Lock position','位置を固定','위치 잠금'],unpin:['解锁位置','Unlock position','位置の固定を解除','위치 잠금 해제'],
 wearCategory:['服装分类','Clothing category','服の種類','의상 분류'],wearSearch:['搜索服装','Search clothes','服を検索','의상 검색'],wearTools:['搭配工具','Look tools','コーデの操作','코디 도구'],appearance:['角色外观','Character details','キャラの外見','캐릭터 외형'],
 poseCategory:['姿势分类','Pose category','ポーズの種類','포즈 분류'],poseSearch:['搜索姿势','Search poses','ポーズを検索','포즈 검색'],commonPoses:['常用姿势','Common poses','よく使うポーズ','자주 쓰는 포즈'],allPoses:['全部','All','すべて','모두'],hands:['手势','Hand poses','手の形','손 모양'],joints:['关节细调','Joint controls','関節の調整','관절 조정'],
 exportScene:['导出场景','Export scene','シーンを書き出す','장면 내보내기'],exportImage:['图片','Image','画像','이미지'],exportVideo:['视频','Video','動画','동영상'],share:['分享上次导出','Share last export','前回の書き出しを共有','마지막 내보내기 공유'],
 reference:['参考图','Reference passes','参考画像','참고 이미지'],modelOutput:['所选模型','Selected model','選択中のモデル','선택한 모델']
};
let langIndex=0;
const t=key=>copyByLang[key][langIndex];
function setLanguage(){
 langIndex=({en:1,ja:2,ko:3})[document.documentElement.lang.split('-')[0]]??0;
 for(const e of document.querySelectorAll('[data-scene-copy]'))e.textContent=t(e.dataset.sceneCopy);
 for(const e of document.querySelectorAll('[data-scene-aria]')){
  const label=t(e.dataset.sceneAria);e.setAttribute('aria-label',label);
  if(e.hasAttribute('title'))e.title=label;
 }
 const wrap=[0,2].includes(langIndex) ? ['（','）'] : [' (',')'];
 document.title=t('builder')+wrap[0]+t('beta')+wrap[1]+' · 奇迹鱿鱿';
 document.querySelector('#surface canvas')?.setAttribute('aria-label',t('preview'));
}
const disclosureState=new Set();
function disclosure(key,title,...items){
 const d=make('details','',{class:'sb-disclosure'});d.open=disclosureState.has(key);
 d.append(make('summary',title),...items);
 d.addEventListener('toggle',()=>{if(!d.isConnected)return;d.open?disclosureState.add(key):disclosureState.delete(key);});
 return d;
}
function updateProjectBadge(){ $('projects').title=doc.name; }

function field(label,e){const l=make('label');l.append(make('span',label),e);return l;}
function group(title,...elements){const f=make('fieldset');if(title)f.append(make('legend',title));f.append(...elements);return f;}
function menu(title,list,value,onChange){const e=make('select','',{'aria-label':title});e.replaceChildren(...list.map(([v,s])=>option(s,v)));e.value=String(value??'');e.addEventListener('change',()=>Promise.resolve(onChange(e.value)).catch(error));return field(title,e);}
function textField(title,value,fn,{type='text',min,max,step,maxLength=100}={}){const e=make('input','',{type,'aria-label':title,min,max,step,maxlength:maxLength});e.value=value??'';e.addEventListener('change',()=>Promise.resolve(fn(type==='number'?+e.value:e.value)).catch(error));return field(title,e);}
function slider(title,value,min,max,step,fn){
 const e=make('input','',{type:'range',min,max,step,'aria-label':title}), l=make('label','',{class:'sb-slider'}), h=make('span',title), n=make('output',String(value));l.append(h,e,n);e.value=value;
 e.addEventListener('input',()=>{n.textContent=e.value;fn(+e.value,false);});e.addEventListener('change',()=>fn(+e.value,true));return l;
}
function flag(title,value,fn){const l=make('label','',{class:'sb-toggle'}),e=make('input','',{type:'checkbox'});e.checked=!!value;l.append(e,title);e.addEventListener('change',()=>fn(e.checked));return l;}
function swatch(title,value,fn){const i=make('input','',{type:'color','aria-label':title});i.value=value;i.addEventListener('change',()=>fn(i.value));return field(title,i);}
function put(target,saved=doc){
 const index=state.projects.findIndex(p=>p.id===saved.id);if(index>=0)state.projects[index]=saved;else state.projects.push(saved);
 state.current=target;try{saveProjects(state);}catch{note(pt('storageError'));}
}
function save(){doc.updated=Date.now();clearTimeout(saveTimer);put(doc.id);updateProjectBadge();}
function postpone(){clearTimeout(saveTimer);saveTimer=setTimeout(save,240);}
function push(before=copy(doc)){past.push(before);if(past.length>65)past.shift();future=[];buttons();}
function change(fn,{rebuild=false,redraw=true}={}){
 if(busy||playing)return;push();fn(doc);save();if(redraw)refresh();if(rebuild)void buildScene();else updateVisual();
}
function liveEdit(fn,final,rebuild=false){
 if(busy||playing)return;
 dragBase??=copy(doc);fn(doc);if(final){push(dragBase);dragBase=null;save();}else postpone();
 if(rebuild){if(final)void buildScene();}else updateVisual();if(final)buttons();
}
function replace(from,to){
 if(!from.length||busy||playing)return;to.push(copy(doc));doc=normalizeProject(from.pop());save();resume();
}
function buttons(){
 $('undo').disabled=busy||!past.length;$('redo').disabled=busy||!future.length;
 for(const id of ['remove','rename','duplicate','toggle-visible','toggle-locked'])$(id).disabled=!selected()||busy||playing;
 $('download').disabled=busy||!stage;
 const a=selected();
 document.querySelector('[data-tool=move]').disabled=!a||busy||playing;
 document.querySelector('[data-tool=pose]').disabled=a?.kind!=='character'||a.hidden||!stage?.entry(a.id)?.ready||busy||playing;
}
function select(id){
 if(id===doc.selected)return;
 if(!doc.actors.some(a=>a.id===id)||busy||playing)return;doc.selected=id;save();joint='';refresh();stage?.mark(id);
}
function updateVisual(){
 if(!stage)return;
 stage.setupLight(doc.lighting);
 const entry=selected();stage.mark(entry?.id);updateWallpaper();
}
const characterTabs=['character','style','pose','favorites'];
function tabs(){
 const a=selected();
 if(characterTabs.includes(view)&&view!=='favorites'&&a?.kind!=='character')view='actor';
 for(const b of document.querySelectorAll('[data-tab]')){
  b.hidden=b.dataset.sectionMode!=='both'&&b.dataset.sectionMode!==workspace;
  b.disabled=characterTabs.includes(b.dataset.tab)&&b.dataset.tab!=='favorites'&&a?.kind!=='character';
  b.setAttribute('aria-pressed',String(b.dataset.tab===view));
 }
 for(const b of document.querySelectorAll('[data-workspace]'))b.setAttribute('aria-pressed',String(b.dataset.workspace===workspace));
}
const axisSets={
 view:[['free',['自由','Free','自由','자유']],['x',['平移','Pan','左右','좌우']],['y',['升降','Lift','上下','상하']],['z',['推拉','Zoom','ズーム','줌']],['rotate',['环绕','Orbit','回転','회전']]],
 move:[['free',['地面','Ground','地面','바닥']],['x',['左右','Sides','左右','좌우']],['y',['高度','Height','高さ','높이']],['z',['前后','Depth','奥行き','깊이']],['rotate',['转向','Turn','向き','방향']]]
};
const axisToggle=$('axis-toggle'), axisPicker=$('axis-chips');
function showAxis(open,{focus=false}={}){
 axisPicker.hidden=!open;axisToggle.setAttribute('aria-expanded',String(open));
 if(open&&focus)axisPicker.querySelector('[aria-pressed=true]')?.focus();
}
function applyTool(next){
 if(tool!==next){axis='free';showAxis(false);}
 tool=next;
 stage?.mode(tool,axis);
 for(const b of document.querySelectorAll('button[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
 const choices=axisSets[tool];
 $('gesture-direction').hidden=!choices;
 if(!choices){showAxis(false);return;}
 const direction=choices.find(([k])=>k===axis)?.[1][langIndex]??t('axes');
 const activeAxis=axis==='rotate'?'↻':axis.toUpperCase();
 const axisText=axis==='free'?t('axes'):activeAxis;
 $('axis-label').textContent=axisText;
 axisToggle.setAttribute('aria-label',t('axes')+' · '+direction);
 axisToggle.title=t('axes')+' · '+direction;
 axisPicker.replaceChildren(...choices.map(([k,labels])=>{
  const mark={x:'X ',y:'Y ',z:'Z ',rotate:'↻ '}[k]||'';
  return btn(mark+labels[langIndex],()=>{axis=k;applyTool(tool);showAxis(false);axisToggle.focus({preventScroll:true});},{'data-axis':k,'aria-pressed':String(axis===k)});
 }));
}
axisToggle.addEventListener('click',event=>showAxis(axisPicker.hidden,{focus:!event.detail}));
document.addEventListener('click',e=>{
 if(!axisPicker.hidden&&!e.target.closest('.sb-direction'))showAxis(false);
});
function refresh(){
 const active=selected();const list=$('objects');
 const focused=document.activeElement?.dataset.sceneObject;
 const previousScroll=list.scrollLeft;
 list.replaceChildren(...doc.actors.map((a,i)=>{
  const li=make('li'), type=a.kind==='character'?games[a.game]:'GLB',stateLabel=a.hidden?t('hide'):a.anchored?t('pin'):'';
  const b=btn('',()=>select(a.id),{'aria-pressed':String(a===active),'data-scene-object':a.id,title:[a.name,type,stateLabel].filter(Boolean).join(' · ')});
  b.append(make('small',a.hidden?'○':a.anchored?'◇':String(i+1),{'aria-hidden':'true'}),make('span',a.name,{class:'name'}));li.append(b);return li;
 }));
 list.scrollLeft=previousScroll;
 const selectedChip=[...list.querySelectorAll('button')].find(b=>b.dataset.sceneObject===active?.id);
 if(focused&&selectedChip)selectedChip.focus({preventScroll:true});
 if(selectedChip&&selectedChip.offsetLeft+selectedChip.offsetWidth>list.scrollLeft+list.clientWidth)list.scrollLeft=selectedChip.offsetLeft+selectedChip.offsetWidth-list.clientWidth;
 $('selection-tools').hidden=!active;
 $('toggle-visible').textContent=t(active?.hidden?'show':'hide');
 $('toggle-locked').textContent=t(active?.anchored?'unpin':'pin');
 $('roster').hidden=!doc.actors.length;
 $('scene-empty').hidden=!!doc.actors.length;
 if((!active&&tool==='move')||(tool==='pose'&&(active?.kind!=='character'||active.hidden)))applyTool('view');
 tabs();buttons();updateProjectBadge();void inspector();
}
let buildVersion=0,projectChange=0;
async function buildScene({fit=false}={}){
 if(!stage)return;
 const v=++buildVersion, first=!started,pid=projectChange;
 note(doc.actors.length?'正在装配场景…':'空白场景');
 const r=await stage.sync(doc.actors);
 if(r.stale||v!==buildVersion||pid!==projectChange)return;
 if((fit||first)&&doc.actors.length&&!r.errors.length){started=true;stage.frame();}else if(!r.errors.length&&doc.actors.length)started=true;
 $('retry-scene').hidden=!r.errors.length;note(r.errors.length?r.errors.join('；'):(doc.actors.length?'场景就绪':'空白场景'),!r.errors.length);
 if(missingPhoto&&missingPhoto===doc.wallpaper.photo&&doc.wallpaper.background==='photo'&&!r.errors.length)note(pt('missingPhoto'));
 updateVisual();buttons();
 projectPreviews.refresh(doc);
 // The actor panel may need newly loaded skeleton/pose options.
 if(view==='pose'||(view==='actor'&&selected()?.attach))void inspector();
}
function resume(){projectChange++;dragBase=null;lastCamera=null;stage?.setCamera(doc.camera);refresh();updateWallpaper();void buildScene();}

function resize(){
 const size=outputSize(doc.wallpaper), box=$('stage-box'), frame=$('frame');
 const output=workspace==='export',inset=output?18:0,maxW=box.clientWidth-inset,maxH=box.clientHeight-inset;
 const ratio=output?size.width/size.height:Math.max(.6,maxW/Math.max(1,maxH));
 const w=Math.round(Math.max(1,Math.min(maxW,maxH*ratio))),h=Math.round(w/ratio);
 frame.style.width=w+'px';frame.style.height=h+'px';
 const c=$('backdrop'), d=Math.min(devicePixelRatio||1,2);
 if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.max(1,Math.round(w*d));c.height=Math.max(1,Math.round(h*d));stage?.resize(w,h);}
 const stamp=JSON.stringify([c.width,c.height,doc.wallpaper]);
 if(stamp!==backdropStamp||cachedImage!==backdropImage){
  const ctx=c.getContext('2d');if(ctx)drawBackground(ctx,doc.wallpaper,cachedImage);
  backdropStamp=stamp;backdropImage=cachedImage;
 }
}
function updateWallpaper(){
 const w=doc.wallpaper, lock=$('lock-preview');
 lock.hidden=workspace!=='export'||!w.lock||(view==='animation'&&!w.exportOverlay);$('lock-time').hidden=$('lock-date').hidden=!w.clock;$('lock-shortcuts').hidden=!w.shortcuts;
 $('lock-time').style.transform='scaleY('+w.clockHeight+')';
 const s=lockStrings();$('lock-date').textContent=s.day;$('lock-time').textContent=s.time;resize();
 if(imageKey!==w.photo){
  imageKey=w.photo;missingPhoto=null;cachedImage?.close?.();cachedImage=null;
  const wanted=imageKey;
  if(wanted)binary(wanted).then(b=>b?createImageBitmap(b):null).then(img=>{
   if(wanted!==imageKey){img?.close?.();return;}
   cachedImage=img;
   if(!img&&doc.wallpaper.background==='photo'){missingPhoto=wanted;note(pt('missingPhoto'));}
   resize();
  }).catch(error);
 }
}
function add(a){
 if(doc.actors.length>=limits.actors)throw Error('一个场景最多放 '+limits.actors+' 件物件');
 const empty=!doc.actors.length;
 change(d=>{d.actors.push(a);d.selected=a.id;view='actor';},{redraw:true});
 void buildScene({fit:empty||!doc.camera.locked});
}
function addCharacter(g,look){
 const x=doc.actors.filter(a=>a.kind==='character').length;
 const a=actor(g,look?.name||'角色 '+(x+1),x===0?0:((x%2)?1:-1)*Math.ceil(x/2)*.87);
 if(look){a.state={...look.state};a.pose=look.state.pose||'rest';a.weapon=look.state.weapon||'';}
 add(a);
}
function duplicate(){
 const a=selected();if(!a)return;const n=copy(a);n.id=uuid();n.name=(n.name+' 副本').slice(0,72);n.x+=.42;add(n);
}
function rename(){
 const a=selected();if(!a)return;const v=prompt('物件名称',a.name);
 if(v?.trim())change(()=>{a.name=v.trim().slice(0,72);});
}
function remove(){
 const a=selected();if(!a)return;
 change(d=>{d.actors=d.actors.filter(n=>n!==a);for(const e of d.actors)if(e.attach?.to===a.id)e.attach=null;d.selected=d.actors[0]?.id||null;},{rebuild:true});
}
async function importModel(f){
 if(!f)return;
 try{await checkGLB(f);}catch(e){throw Error(pt(e.message));}
 const id=uuid();await binary(id,f);add({...actor('spl3',f.name.replace(/\.glb$/i,''),.65),kind:'import',assetId:id});
}
function open(title,...items){$('dialog-title').textContent=title;body.replaceChildren(...items);if(!dlg.open)dlg.showModal();}
function library(){
 let game='spl3',section='props',query='',page=0;const count=30;
 const search=make('input','',{type:'text',placeholder:'查找模型名称或编号','aria-label':'查找模型'}),grid=make('div','',{class:'sb-library-list'}),foot=make('div','',{class:'sb-row'}),stateText=make('p','',{role:'status'});
 const sectionMenu=menu('分类',Object.entries(sections),section,v=>{section=v;page=0;void draw();});
 const header=row(menu('游戏',Object.entries(games),game,v=>{
  game=v;page=0;const select=sectionMenu.querySelector('select');
  const available=game==='spl2'?[['weapons',sections.weapons],['characters',sections.characters],['maps',sections.maps],['skills',sections.skills]]:Object.entries(sections);
  select.replaceChildren(...available.map(([value,label])=>option(label,value)));
  if(!available.some(([value])=>value===section))section=available[0][0];
  select.value=section;void draw();
 }),sectionMenu);
 open('模型库',header,search,stateText,grid,foot);
 search.addEventListener('input',()=>{query=search.value.toLowerCase().trim();page=0;void draw();});
 async function draw(){
  const version=++openLibVersion;stateText.textContent='正在读取目录…';grid.replaceChildren();foot.replaceChildren();
  try{
   const list=await listModels(game,section);if(version!==openLibVersion||!dlg.open)return;
   const rows=list.filter(it=>!query||(it.name+' '+it.id).toLowerCase().includes(query));stateText.textContent='共 '+rows.length+' 件模型';
   for(const it of rows.slice(page*count,(page+1)*count)){
    const card=make('article','',{class:'sb-model-card'}), title=make('h3',it.name||it.id);
    if(it.poster){const img=make('img','',{alt:'',loading:'lazy'});img.src=resource(it.poster);card.append(img);}
    const addBtn=btn('加入场景',()=>{const a={...actor(game,it.name||it.id,doc.actors.length ? .65 : 0),kind:'prop',pose:'rest',section,itemId:it.id};dlg.close();add(a);});
    card.append(title,addBtn);
    for(const [format,label] of [['glb','GLB'],['blend','Blender']])if(it[format])card.append(btn(label,async()=>{note('正在准备 '+label+' 下载…');saveModelFile(await loadModelFile(it,format),safeName(it.name||it.id)+'.'+format);note('模型下载已发起');}));
    grid.append(card);
   }
   if(page>0)foot.append(btn('上一页',()=>{page--;void draw();}));
   if((page+1)*count<rows.length)foot.append(btn('下一页',()=>{page++;void draw();}));
  }catch(e){if(version===openLibVersion)stateText.textContent=e.message;}
 }
 void draw();
}
const safeName=name=>String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,80)||'奇迹鱿鱿';
async function chooseProject(id){
 if(busy||playing)return;const n=state.projects.find(p=>p.id===id);if(!n)return;save();doc=normalizeProject(n);past=[];future=[];started=true;dlg.close();save();resume();
}
function projectList(){
 projectPreviews.clear();
 const rows=make('div','',{class:'sb-project-grid','data-language-notice':'projects'});
 const message=make('p','',{class:'sb-project-message',role:'status','data-language-notice':'projects',hidden:''});
 const live=()=>dlg.open&&message.isConnected;
 const report=key=>{
  message.hidden=!key;
  message.textContent=key?pt(key):'';
  if(key)message.scrollIntoView({block:'nearest'});
 };
 // Keep errors in the dialog. Closing it during an import cancels activation.
 const run=async(key,task)=>{
  if(!live()||body.inert)return;
  body.inert=true;report(key);
  try{await task();}
  catch(e){if(live())report(e.message);}
  finally{body.inert=false;}
 };
 const full=()=>state.projects.length>=limits.projects;
 function install(incoming,repair){
  return run('saving',async()=>{
   await commitProject(incoming,p=>{
    if(!live()||busy||playing)throw Error('storageError');
    if(!repair&&full())throw Error('limit');
    const projects=state.projects.map(x=>x.id===doc.id?doc:x);
    if(repair){
     const index=projects.findIndex(x=>x.id===p.id);
     if(index<0)throw Error('invalidProject');
     projects[index]=p;
    }else{
     p.id=uuid();projects.push(p);
    }
    p.updated=Date.now();
    const next={projects,current:p.id};
    saveProjects(next);
    clearTimeout(saveTimer);Object.assign(state,next);doc=p;
   });
   past=[];future=[];started=true;dlg.close();updateProjectBadge();resume();
  });
 }
 function relink(incoming,repair=false){
  if(!live())return;
  report('');
  const missing=incoming.refs.filter(ref=>!ref.file);
  const files=make('div','',{class:'sb-missing-files','data-language-notice':'projects'});
  const apply=btn(pt(repair?'repair':'import'),()=>install(incoming,repair),{class:'sb-primary',disabled:''});
  for(const ref of missing){
   const photo=ref.kind==='photo',label=photo?pt('background'):ref.name+'.glb';
   const input=make('input','',{type:'file',accept:photo?'image/*':'.glb','aria-label':label});
   const choice=make('label','',{class:'sb-button'}),caption=make('span',pt('locate'));
   choice.append(caption,input);
   const line=row(make('span',label),choice);
   input.addEventListener('change',async()=>{
    const file=input.files[0];input.value='';if(!file)return;
    ref.file=null;apply.disabled=true;caption.textContent=pt('locate');
    await run('',async()=>{
     try{await (photo?checkPhoto:checkGLB)(file);}
     catch(e){input.focus();throw e;}
     ref.file=file;ref.fresh=true;caption.textContent=file.name;caption.title=file.name;
     apply.disabled=missing.some(r=>!r.file);
    });
   });
   files.append(line);
  }
  projectPreviews.clear();
  open(pt('repair'),files,message,row(btn(pt('back'),projectList),apply));
  dlg.scrollTop=0;
 }
 const addBlank=btn('',()=>{
  if(full())return report('limit');
  const n=project(pt('blank'),false);state.projects.push(n);void chooseProject(n.id);
 },{class:'sb-project-tile sb-new-project'});
 addBlank.append(make('span','＋',{class:'sb-tile-icon','aria-hidden':'true'}),make('strong',pt('create')));rows.append(addBlank);
 const file=make('input','',{type:'file',accept:'.json,.zip,application/json,application/zip','aria-label':pt('import')});
 const importLabel=make('label',pt('import'),{class:'sb-button','data-language-notice':'projects'});importLabel.append(file);
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];file.value='';if(!f)return;
  if(full())return report('limit');
  let incoming;
  await run('loading',async()=>{incoming=await openProjectFile(f);});
  if(!incoming||!live())return;
  if(incoming.refs.some(r=>!r.file))relink(incoming);
  else await install(incoming,false);
 });
 for(const p of [...state.projects].sort((a,b)=>b.updated-a.updated)){
  const hasFiles=assets(p).length>0;
  const choose=async()=>{
   if(!hasFiles)return chooseProject(p.id);
   let incoming;
   await run('',async()=>{incoming=await localProject(p);});
   if(!incoming||!live())return;
   if(incoming.refs.some(r=>!r.file))relink(incoming,true);
   else await chooseProject(p.id);
  };
  const el=make('article','',{class:'sb-project-card'}),tile=btn('',choose,{class:'sb-project-tile',title:p.name,'aria-current':p.id===doc.id?'true':null});
  const preview=make('canvas','',{class:'sb-project-preview','aria-hidden':'true'});
  const count=pt(p.actors.length===1?'item':'items',p.actors.length);
  tile.append(preview,make('strong',p.name),make('small',(p.id===doc.id?pt('current'):'')+count));
  projectPreviews.watch(preview,p);
  const actions=make('details'),summary=make('summary',pt('actions'));
  const renameProject=()=>{
   const v=prompt(pt('name'),p.name);
   if(v?.trim()){p.name=v.trim().slice(0,60);put(doc.id,p);updateProjectBadge();projectList();}
  };
  const duplicateProject=()=>{
   if(full())return report('limit');
   const n=copy(p);n.id=uuid();n.name=pt('copy',p.name).slice(0,60);n.updated=Date.now();put(doc.id,n);projectList();
  };
  const deleteProject=()=>{
   if(!confirm(pt('confirm',p.name)))return;
   state.projects=state.projects.filter(x=>x.id!==p.id);void projectPreviews.forget(p.id);
   if(p.id===doc.id){doc=state.projects[0]||project(pt('blank'),false);past=[];future=[];save();resume();}
   else save();
   projectList();
  };
  const download=()=>run('packing',async()=>{
   try{
    const bundle=await packageProject(p);
    if(live()){saveModelFile(bundle,safeName(p.name)+'.zip');report('');}
   }catch(e){
    if(e.message!=='missingFiles')throw e;
    relink(await localProject(p),true);
   }
  });
  const config=()=>run('',()=>saveModelFile(configuration(p),safeName(p.name)+'.json'));
  const tools=row(btn(t('rename'),renameProject),btn(t('duplicate'),duplicateProject));
  if(hasFiles)tools.append(btn(pt('bundle'),download,{'data-project-download':'zip'}));
  tools.append(btn(pt(hasFiles?'configOnly':'config'),config,{'data-project-download':'json'}),btn(pt('remove'),deleteProject));
  actions.append(summary,tools);el.append(tile,actions);rows.append(el);
 }
 open(t('projects'),rows,message,row(importLabel),help(pt('storage')));
}
function actorPatch(a,patch,rebuild=true){change(()=>{Object.assign(a,patch);if(!rebuild)stage?.applyPlacement(a);},{rebuild});}
function changeLook(a,patch){change(()=>{a.state={...a.state,...patch};},{rebuild:true});}
const handNames=[['','原手势'],['open','展开'],['relaxed','放松'],['fist','握拳'],['grip','抓握'],['point','指向'],['peace','剪刀手'],['thumb','点赞'],['rock','摇滚'],['ok','OK']];
let outfitRows=20,poseRows=20,poseGroup='common',poseQuery='',outfitQuery='',wearSelect='outfit';
const commonPoses=['rest','stand','crouch','Emote_WaveHands_EdWait','Emote_BlowKiss_EdWait',
 'Emote_SittingCrossedLegs_EdWait','Wait_Plaza_LeanWall00','win15'];
const wardrobeLabels={
 hair:['发型','Hair','髪型','헤어'],headgear:['头饰','Headgear','アタマ','헤드기어'],outfit:['衣服 / 套装','Clothes','フク','옷'],
 bottom:['裤子','Pants','ボトムス','바지'],shoes:['鞋子','Shoes','クツ','신발']
};
const actorWear=(cat,k)=>cat[{outfit:'clothes',bottom:'bottoms'}[k]||k]||(k==='outfit'?cat.outfits:[])||[];
const eligibleWear=(cat,k,n)=>actorWear(cat,k).filter(i=>(i.empty||!i.variants||i.variants[n.gender])&&(!i.species||i.species===n.species)&&(!i.hair||!Array.isArray(i.hair)||i.hair.includes(n.hair)));
const hairColors=['#ff5d1c','#f5cc26','#a5d83d','#25b89a','#3587ed','#6147d4','#b546da','#ef68ae','#eeeeee','#222222'];
function wearChoice(it,n,k,action,attrs={},imageOnly=false){
 const b=btn('',action,{'aria-pressed':String(n[k]===it.id),class:'sb-choice','data-scene-wear':String(it.id),title:it.name||String(it.id),...attrs});
 const poster=it.variants?.[n.gender]?.poster||it.poster;
 if(poster){const el=make('img','',{alt:'',loading:'lazy'});el.src=resource(poster);b.append(el);}
 if(!imageOnly)b.append(make('span',it.name||String(it.id)));
 if(imageOnly&&!poster)b.append(make('span','◌',{'aria-hidden':'true'}));
 if(imageOnly){b.classList.add('sb-image-choice');b.setAttribute('aria-label',it.name||String(it.id));b.removeAttribute('title');}
 return b;
}
function wardrobe(parent,a,profile,n){
 const categories=['headgear','outfit','bottom','shoes'].filter(k=>actorWear(profile.catalog,k).length);
 const categoryLocale=k=>wardrobeLabels[k][langIndex];
 if(!categories.includes(wearSelect))wearSelect=categories.includes('outfit')?'outfit':categories[0]??'outfit';
 const f=group(null), grid=make('div','',{class:'sb-library-list'});
 const s=make('input','',{type:'search',placeholder:t('wearSearch'),value:outfitQuery,'aria-label':t('wearSearch')});
 const category=make('div','',{class:'sb-segment sb-wear-tabs',role:'group','aria-label':t('wearCategory')});
 const controls=make('div','',{class:'sb-wear-controls'});
 const warning=help('');warning.setAttribute('role','status');
 function choices(){
  const query=outfitQuery.trim().toLowerCase(), all=eligibleWear(profile.catalog,wearSelect,n);
  const records=all.filter(i=>!query||(i.name+' '+i.id).toLowerCase().includes(query));
  const flags=profile.core.wearFlags?.(profile.catalog,n)||{};
  const blocked={headgear:flags.integratedHeadgear,bottom:flags.hidePants,shoes:flags.integratedShoes}[wearSelect];
  warning.hidden=!blocked;
  warning.textContent=['这套服装已自带此部位。换下后可继续选择。','This outfit already includes this item. Change outfits to select one.','この衣装に含まれている部位です。衣装を変えると選べます。','이 의상에 포함된 부위입니다. 의상을 바꾸면 선택할 수 있습니다.'][langIndex];
  s.hidden=a.game!=='raiders'&&all.length<=12&&!outfitQuery;
  for(const b of category.children)b.setAttribute('aria-pressed',String(b.dataset.wearKind===wearSelect));
  const elements=records.slice(0,outfitRows).map(it=>wearChoice(it,n,wearSelect,()=>changeLook(a,{[wearSelect]:it.id}),{disabled:blocked?'':null}));
  if(outfitRows<records.length)elements.push(btn('加载更多',()=>{outfitRows+=20;choices();}));
  grid.replaceChildren(...(elements.length?elements:[help(['没有匹配项','No matches','見つかりません','검색 결과 없음'][langIndex])]));
 }
 category.append(...categories.map(k=>btn(categoryLocale(k),()=>{wearSelect=k;outfitRows=20;outfitQuery='';s.value='';choices();},{'data-wear-kind':k})));
 category.hidden=categories.length<2;
 controls.append(category,s,warning);
 s.addEventListener('input',()=>{outfitQuery=s.value;outfitRows=20;choices();});choices();f.append(controls,grid);
  parent.replaceChildren(f);
}
function poses(parent,a,core){
 const all=[{id:'rest',label:'初始姿势'},...core.previewPoses.filter(p=>p.id!=='rest')];
 const byId=new Map(all.map(p=>[p.id,p]));
 const common=commonPoses.map(id=>byId.get(id)).filter(Boolean);
 const groups=[...new Set(all.map(x=>x.group))].filter(Boolean);
 if(!['common','',...groups].includes(poseGroup))poseGroup='common';
 const f=group(null),q=make('input','',{type:'search',placeholder:t('poseSearch'),value:poseQuery,'aria-label':t('poseSearch')}),
  grid=make('div','',{class:'sb-library-list sb-pose-list'}),footer=make('div','',{class:'sb-row'});
 function draw(){
  const query=poseQuery.trim().toLowerCase();
  const source=poseGroup==='common'?(query?all:common):poseGroup?all.filter(p=>p.group===poseGroup):all;
  const ps=source.filter(p=>!query||(p.label+' '+p.id).toLowerCase().includes(query));
  grid.replaceChildren(...ps.slice(0,poseRows).map(p=>{
   const label=p.id==='win15'?'斜举手':p.label;
   const el=btn('',()=>actorPatch(a,{pose:p.id,weapon:compatibleWeapon(p.id,a.weapon)}),{class:'sb-choice','data-scene-pose':p.id,'aria-pressed':String(p.id===a.pose),title:label});
   const im=poseThumbnail(p.id);
   if(im)el.append(im);
   else {const preview=make('span','',{class:'sb-pose-preview'});el.append(preview);
    previews.observe(preview,{game:a.game,state:{...a.state,pose:p.id,weapon:''}},'pose');}
   el.append(make('span',label,{class:'sb-choice-label'}));return el;
  }));
  footer.replaceChildren(...(!ps.length?[help('没有匹配项')]:ps.length>poseRows?[btn('加载更多',()=>{poseRows+=20;draw();})]:[]));
  footer.hidden=!footer.childElementCount;
 }
 grid.addEventListener('keydown',e=>{
  const active=e.target.closest('[data-scene-pose]');if(!active)return;
  const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key];if(!delta)return;
  const buttons=[...grid.children];e.preventDefault();buttons[clamp(buttons.indexOf(active)+delta,0,buttons.length-1)]?.focus();
 });
 q.addEventListener('input',()=>{poseQuery=q.value;poseRows=20;draw();});draw();
 const controls=make('div','',{class:'sb-picker-tools'});controls.append(
  menu(t('poseCategory'),[['common',t('commonPoses')],['',t('allPoses')],...groups.map(x=>[x,x])],poseGroup,v=>{poseGroup=v;poseRows=20;draw();}),q);
 const arms=make('div','',{class:'sb-pose-weapon',hidden:''});
 f.append(controls,grid,footer,arms,disclosure('scene-hands',t('hands'),group(null,row(
  menu('左手',handNames,a.hands.left,v=>actorPatch(a,{hands:{...a.hands,left:v}})),menu('右手',handNames,a.hands.right,v=>actorPatch(a,{hands:{...a.hands,right:v}}))))));
 listWeapons(a.pose).then(r=>{if(arms.isConnected&&r.length){arms.hidden=false;arms.replaceChildren(menu('手持武器',[['','不装备'],...r.map(x=>[x.key,x.label])],a.weapon,v=>actorPatch(a,{weapon:v})));}}).catch(()=>{});
 parent.append(f);
}
async function inspector(){
 const version=++uiVersion,active=selected(), f=document.createDocumentFragment();
 const focused=document.activeElement;
 const focusAttr=panel.contains(focused)?['data-scene-pose','data-scene-wear','data-output','data-bg-option','data-ink-preset','data-ink-shuffle','aria-label'].find(k=>focused.hasAttribute(k)):null;
 const finish=()=>{
  if(version!==uiVersion)return;
  const keepFocus=focusAttr&&document.activeElement===focused;
  panel.replaceChildren(f);
  if(keepFocus)[...panel.querySelectorAll('['+focusAttr+']')].find(el=>el.getAttribute(focusAttr)===focused.getAttribute(focusAttr))?.focus({preventScroll:true});
 };
 if(view==='actor'){
  if(!active){f.append(help('添加角色或道具后即可摆放。'));}else{
  const a=active;
  const shift=(k,v,end)=>liveEdit(()=>{a[k]=v;stage?.applyPlacement(a);},end);
  const sliderFor=(title,k,min,max,step)=>slider(title,a[k]??0,min,max,step,(v,e)=>shift(k,v,e));
  const reset=()=>actorPatch(a,{x:0,y:0,z:0,rotation:0,pitch:0,roll:0,scale:1},false);
  const ground=()=>{
   if(!stage?.entry(a.id)?.ready)return;
   const lowest=stage.bounds(a.id).min.y;
   if(Number.isFinite(lowest))actorPatch(a,{y:a.y-lowest},false);
  };
  f.append(group(null,sliderFor(t('leftRight'),'x',-8,8,.01),sliderFor(t('upDown'),'y',-5,8,.01),sliderFor(t('backFront'),'z',-8,8,.01),
   row(btn(t('ground'),ground,{'data-scene-floor':''}),btn(t('reset'),reset,{'data-scene-place-reset':''}))));
  f.append(disclosure('orientation',t('orientation'),group(null,sliderFor('转向','rotation',-360,360,1),sliderFor('大小','scale',.1,5,.01),
   sliderFor('前倾','pitch',-180,180,1),sliderFor('侧倾','roll',-180,180,1),
   row(btn('竖直',()=>actorPatch(a,{pitch:0,roll:0},false)),btn('放平',()=>actorPatch(a,{pitch:90,roll:0},false))),
   row(...[.5,1,2].map(v=>btn(v+'×',()=>actorPatch(a,{scale:v},false)))))));
  if(a.kind!=='character'){
   const chars=doc.actors.filter(x=>x.kind==='character');
   const g=group(null,menu('角色',[['','不绑定'],...chars.map(c=>[c.id,c.name])],a.attach?.to||'',id=>actorPatch(a,{attach:id?{to:id,bone:'Wrist_R'}:null,x:id?0:a.x,y:id?0:a.y,z:id?0:a.z})));
   if(a.attach){const bones=[];stage?.entry(a.attach.to)?.made?.rig?.traverse(b=>{if(b.isBone&&b.name&&!bones.includes(b.name))bones.push(b.name);});g.append(menu('挂点',[...new Set(['Wrist_R','Wrist_L','Head','Spine_3',...bones])].map(x=>[x,x]),a.attach.bone,v=>actorPatch(a,{attach:{...a.attach,bone:v}})));}
   if(chars.length||a.attach)f.append(disclosure('attachment','绑定到角色',g));
  }
  }
 }else if(['character','style','pose'].includes(view)){
  if(active?.kind!=='character'){f.append(help('选择或添加角色。'));finish();return;}
  const a=active;
  const profile=await loadProfile(a.game).catch(e=>{f.append(help(e.message));return null;});
  if(version!==uiVersion)return;
  if(profile){
   const n=profile.core.normalize(a.state,profile.catalog),cat=profile.catalog;
   if(view==='character'){
    const species=[['squid','鱿鱼'],['octopus','章鱼']].filter(([k])=>!cat.avatars?.length||cat.avatars.some(x=>x.species===k));
    const picks=(key,list)=>{const grid=make('div','',{class:'sb-library-list sb-body-choices'});grid.append(...list.map(([id,name])=>{
      const img=cat.avatars?.find(x=>x.species===(key==='species'?id:n.species)&&x.gender===(key==='gender'?id:n.gender));
      return wearChoice({id,name,poster:img?.poster},n,key,()=>changeLook(a,{[key]:id}));
    }));return grid;};
    f.append(group(['种族','Species','種族','종족'][langIndex],picks('species',species)),group(['体型','Body','体型','체형'][langIndex],picks('gender',[['female','女'],['male','男']])),
     row(btn('随机搭配',()=>{const fields={},pick=q=>q[Math.floor(Math.random()*q.length)];for(const k of Object.keys(wardrobeLabels)){
       const items=eligibleWear(cat,k,n);if(items.length)fields[k]=pick(items).id;
      }fields.color=pick(hairColors.slice(0,8));if(cat.eyes?.length)fields.eye=Math.floor(Math.random()*cat.eyes.length);changeLook(a,fields);}),
      btn('恢复默认',()=>actorPatch(a,{state:{},pose:'stand',joints:{},hands:{},weapon:''}))));


    const grid=make('div','',{class:'sb-library-list'});
    grid.append(...eligibleWear(cat,'hair',n).map(it=>wearChoice(it,n,'hair',()=>changeLook(a,{hair:it.id}),{},true)));
    f.append(group(t('hair'),grid));
    const brows=make('div','',{class:'sb-library-list'});
    const matched=(cat.brows||[]).filter(x=>x.species===n.species&&x.gender===n.gender);
    const options=matched.length?matched:[0,1,2,3].map(style=>({style,name:t('brows')+' '+(style+1)}));
    brows.append(...options.map(it=>wearChoice({...it,id:it.style},n,'brow',()=>changeLook(a,{brow:it.style}),{},true)));
    if(a.game!=='spl2')f.append(group(t('brows'),brows));
    const swatches=(arr,state,onPick)=>{const box=make('div','',{class:'sb-ink-palettes'});arr.forEach(([c,name,id])=>{
      if(!/^#[0-9a-f]{6}$/i.test(c||''))return;const b=btn('',()=>onPick(id),{'aria-label':name,'aria-pressed':String(state===id)});b.style.background=c;box.append(b);
    });return box;};
    f.append(group(t('colors'),
     swatches(hairColors.map(c=>[c,c,c]),n.color,color=>changeLook(a,{color})),swatch('头发颜色',n.color,v=>changeLook(a,{color:v})),
     ...(cat.eyes?.length?[swatches(cat.eyes.map((v,i)=>[v.color,v.name,i]),n.eye,eye=>changeLook(a,{eye})),menu('眼睛颜色',cat.eyes.map((v,i)=>[i,v.name||'眼色 '+(i+1)]),n.eye,v=>changeLook(a,{eye:+v}))]:[]),
     row(swatch('发尾',n.hairTipColor||n.color,v=>changeLook(a,{hairTipColor:v})),swatch('肤色',n.skinColor||'#e3a686',v=>changeLook(a,{skinColor:v,skinPreset:null}))),
     flag('恢复默认发尾色',!n.hairTipColor,()=>changeLook(a,{hairTipColor:''}))));
   }else if(view==='style'){const wear=make('div');f.append(wear);wardrobe(wear,a,profile,n);}
  }
  if(profile&&view==='pose'){
   if(tool==='pose')f.append(help(t('poseHint')));
   poses(f,a,profile.core);
   f.append(row(btn('随机一个姿势',()=>{const p=profile.core.previewPoses.filter(x=>x.id!=='rest');if(p.length)actorPatch(a,{pose:p[Math.floor(Math.random()*p.length)].id,joints:{},hands:{}});}),btn('还原姿势',()=>actorPatch(a,{joints:{},hands:{}}))));
   const entry=stage?.entry(a.id),bones=[];entry?.made?.rig?.traverse(b=>{if(b.isBone&&b.name&&!bones.includes(b.name))bones.push(b.name);});
   if(bones.length){
    joint=bones.includes(joint)?joint:bones[0];const g=group(null,menu('关节',bones.map(b=>[b,b]),joint,v=>{joint=v;stage.selectJoint(v);void inspector();}));
    const b=entry.made.rig.getObjectByName(joint);
    const rot=a.joints?.[joint]||[b.rotation.x,b.rotation.y,b.rotation.z].map(x=>Math.round(x*180/Math.PI));
    for(const [i,k] of ['X','Y','Z'].entries())g.append(slider(k,Math.round(rot[i]),-180,180,1,(v,end)=>liveEdit(()=>{const q=[...(a.joints?.[joint]||rot)];q[i]=v;a.joints={...a.joints,[joint]:q};b.rotation[k.toLowerCase()]=v*Math.PI/180;stage.draw();},end,true)));
    g.append(btn('清除关节细调',()=>actorPatch(a,{joints:{},hands:{}})));f.append(disclosure('joints',t('joints'),g));
   }
  }
 }
 if(view==='actor'){
  const c=doc.camera;
  f.append(group(null,row(btn('全身',()=>stage?.frame('full',active?.id)),btn('半身',()=>stage?.frame('half',active?.id)),btn('特写',()=>stage?.frame('close',active?.id))),
   btn('重置视角',()=>change(d=>{d.camera=copy(initialCamera);stage?.setCamera(d.camera);})) ,
   slider('焦距 / FOV',c.fov,12,90,1,(v,e)=>liveEdit(()=>{c.fov=v;stage?.setCamera(c);},e)),flag('锁定视角',c.locked,v=>change(()=>{doc.camera.locked=v;stage?.setCamera(doc.camera);}))));
  const g=group(null);for(const [i,k] of ['X','Y','Z'].entries())g.append(textField('相机 '+k,c.position[i],v=>change(()=>{c.position[i]=v;stage?.setCamera(c);}),{type:'number',step:.05}));f.append(disclosure('camera-position','精确坐标',g));
 }else if(view==='light'){
  const options=[['studio','摄影棚'],['soft','柔光'],['sunset','日落'],['neon','霓虹'],['daylight','日光'],['dramatic','戏剧光'],['flat','平光']];
  const l=doc.lighting, set=p=>change(()=>Object.assign(doc.lighting,p));
  f.append(group(null,row(...options.map(([v,label])=>btn(label,()=>set({...lights.studio,...lights[v],preset:v}),{'aria-pressed':String(l.preset===v)})))));
  f.append(disclosure('light','手动调光',lightControls(l,set,true)));
  if(active)f.append(disclosure('actor-light','独立补光',flag('启用',!!active.ownLight,v=>actorPatch(active,{ownLight:v?{...l}:null},false)),
   ...(active.ownLight?[lightControls(active.ownLight,p=>actorPatch(active,{ownLight:{...active.ownLight,...p}},false),false)]:[])));
 }else if(view==='background'){
  f.append(wallpaper('background'));
 }else if(view==='wallpaper'){
  f.append(wallpaper('image'));
 }else if(view==='quality'){
  f.append(wallpaper('quality'));
 }else if(view==='animation'){
  f.append(animationPanel());
 }else if(view==='favorites'){
  f.append(looksPanel(active?.kind==='character'?active:null));
 }
 finish();
}
function lightControls(l,set,global){
 const g=group(null);

 for(const [k,s,min,max,step] of [['ambient','环境光',0,6,.05],['key','主光',0,8,.05],['azimuth','主光方向',-180,360,1],['elevation','主光高度',-85,85,1],['fill','补光',0,6,.05],['rim','轮廓光',0,6,.05],['rimAzimuth','轮廓灯方向',-180,360,1],['rimElevation','轮廓灯高度',-85,85,1],['exposure','曝光',.1,4,.05],['shadowOpacity','阴影浓度',0,1,.01],['softness','阴影柔度',0,1,.01]]){
  if(!global&&!['key','azimuth','elevation','rim'].includes(k))continue;
  g.append(slider(s,l[k],min,max,step,(v,end)=>{if(end)set({[k]:v});else if(global)stage?.setupLight({...l,[k]:v});}));
 }
 for(const [k,s] of [['sky','天空'],['ground','地面反光'],['keyColor','主光色'],['fillColor','补光色'],['rimColor','轮廓光色']])if(global||['keyColor','rimColor'].includes(k))g.append(swatch(s,l[k],v=>set({[k]:v})));
 if(global)g.append(flag('显示阴影',l.shadow,v=>set({shadow:v})),menu('色调映射',[['neutral','中性'],['linear','线性'],['aces','ACES'],['agx','AgX']],l.tone,v=>set({tone:v})));
 return g;
}
function looksPanel(a){
 const host=make('div'),slot=make('div','',{class:'sb-favorite-list'});
 const apply=l=>actorPatch(a,{game:l.game,state:{...l.state},pose:l.state.pose||'rest',weapon:l.state.weapon||''});
 function list(){
  const rows=savedLooks().map(l=>{
   const card=make('article','',{class:'sb-favorite-card'}),thumb=make('div','',{class:'sb-favorite-thumb'});
   const text=make('div','',{class:'sb-favorite-caption'});text.append(make('strong',l.name),make('small',games[l.game]));
   const actions=row(btn('换上',()=>apply(l),{disabled:a?null:''}),btn('加入场景',()=>addCharacter(l.game,l)),btn('删除',()=>{if(confirm('删除收藏「'+l.name+'」？')){changeSavedLook(l,true);list();}}));
   card.append(thumb,text,actions);previews.observe(thumb,l,'outfit');return card;
  });
  slot.replaceChildren(...(rows.length?rows:[help('还没有收藏。保存当前搭配后，可以一键换回或加入场景。')]));
 }
 const code=make('input','',{type:'text',placeholder:'输入分享码或搭配链接','aria-label':'搭配分享码'});
 host.append(btn('收藏当前搭配',async()=>{const name=prompt('搭配名称',nameOfLook());if(!name?.trim())return;const profile=await loadProfile(a.game);await saveNewLook({name:name.trim(),game:a.game,state:{...profile.core.normalize(a.state,profile.catalog),pose:a.pose,weapon:a.weapon}});list();},{disabled:a?null:''}),slot,disclosure('look-import','导入搭配',code,row(btn('导入到当前角色',async()=>apply(await readLookInput(code.value.trim())),{disabled:a?null:''}),btn('导入为新角色',async()=>{const l=await readLookInput(code.value.trim());addCharacter(l.game,l);}))));
 list();void syncLooks().then(()=>{if(host.isConnected)list();}).catch(()=>{});return host;
}
function wallpaper(part){
 const w=doc.wallpaper, f=document.createDocumentFragment(),size=outputSize(w),set=patch=>change(()=>Object.assign(w,patch));
 if(part==='quality'){
  const sizeText=size.width+' × '+size.height;
  const format=menu('图像格式',[['png','PNG 无损'],['jpeg','JPEG 小体积']],w.background==='transparent'?'png':w.format,v=>set({format:v}));
  format.querySelector('select').disabled=w.background==='transparent';
  return group(t('quality'),menu('渲染精度',[['draft','草稿'],['standard','标准'],['high','高'],['ultra','极致']],w.quality,v=>set({quality:v})),format,
   menu('分辨率倍率',[.5,1,1.5,2,3,4].map(x=>[x,x+'×']),w.scale,v=>set({scale:+v})),
   help(sizeText+(w.background==='transparent'?' · 透明背景固定使用 PNG':'')+(size.limited?' · 画布大小已限制':'')));
 }
 if(part==='image') f.append(group(null,btn('导出图片',()=>exporting(imageExport),{disabled:stage?null:''}),menu('尺寸',[['phone','iPhone 1206 × 2622'],['air','iPhone Air 1260 × 2736'],['max','iPhone Max 1320 × 2868'],['pad','iPad 2064 × 2752'],['mini','iPad mini 1488 × 2266'],['portrait','9:16 竖屏'],['square','1:1 方形'],['wide','16:9 横屏'],['custom','自定义']],w.preset,v=>set({preset:v})),
  ...(w.preset==='custom'?[textField('宽度',w.width,v=>set({width:clamp(v||1600,64,8192)}),{type:'number',min:64,max:8192}),textField('高度',w.height,v=>set({height:clamp(v||2000,64,8192)}),{type:'number',min:64,max:8192})]:[]),
  flag('横竖换向',w.landscape,v=>set({landscape:v})),disclosure('resolution','分辨率',menu('分辨率倍率',[.5,1,1.5,2,3,4].map(x=>[x,x+'×']),w.scale,v=>set({scale:+v})),
  help(size.width+' × '+size.height+(size.limited?'（画布大小已限制）':'')))));
 const names={
  background:['背景','Background','背景','배경'],solid:['纯色','Solid','単色','단색'],gradient:['渐变','Gradient','グラデーション','그라데이션'],
  pattern:['图案','Pattern','パターン','패턴'],photo:['照片','Photo','写真','사진'],transparent:['透明','Clear','透明','투명'],
  ink:['墨点','Ink','インク','잉크'],dot:['波点','Dots','ドット','도트'],stripe:['斜条纹','Stripes','斜め縞','사선'],
  grid:['网格','Grid','グリッド','격자'],checker:['棋盘','Check','市松','체커'],wave:['波浪','Waves','波','물결'],
  size:['大小','Size','サイズ','크기'],shuffle:['换一组墨点','Shuffle splats','インクをシャッフル','잉크 재배치'],
  colors:['配色','Colors','配色','배색'],inkColor:['图案色','Pattern color','模様の色','패턴 색'],baseColor:['底色','Base color','背景色','바탕색']
 };
 const label=k=>names[k][langIndex], chips=(className,key,options,value,fn)=>{
  const e=make('div','',{class:className,role:'group','aria-label':label(key)});
  e.append(...options.map(k=>btn(label(k),()=>fn(k),{'aria-pressed':String(k===value),'data-bg-option':k})));return e;
 };
 const bg=group(null);bg.className='sb-backdrop-settings';
 bg.append(chips('sb-backdrop-tabs','background',['solid','gradient','pattern','photo','transparent'],w.background,v=>set({background:v})));
 const card=(key,...elements)=>{const el=group(label(key),...elements);el.className='sb-backdrop-card';return el;};
 if(w.background==='solid')bg.append(card('colors',swatch(label('baseColor'),w.solid,v=>set({solid:v}))));
 if(w.background==='gradient'){
  bg.append(card('colors',row(...w.colors.map((s,i)=>swatch(label('colors')+' '+(i+1),s,v=>set({colors:w.colors.map((x,j)=>j===i?v:x)})))),
  flag('径向渐变',w.radial,v=>set({radial:v})),slider('角度',w.angle,0,360,1,(v,e)=>liveEdit(()=>w.angle=v,e))));
 }
 if(w.background==='pattern'){
  const palettes=[['#ffffff','#25b89a'],['#ff4fa0','#1d1d3b'],['#f5cc26','#6147d4'],['#1c1c1e','#f5cc26'],['#ffffff','#ff5d1c'],['#a5d83d','#2a1a4a'],['#3587ed','#e9f3ff'],['#ffffff','#ef68ae']];
  const palette=make('div','',{class:'sb-ink-palettes'});
  palettes.forEach(([foreground,patternBase],i)=>{
   const b=btn('',()=>set({foreground,patternBase}),{'aria-label':label('colors')+' '+(i+1),'aria-pressed':String(w.foreground===foreground&&w.patternBase===patternBase),'data-ink-preset':String(i)});
   b.style.setProperty('--ink-fg',foreground);b.style.setProperty('--ink-bg',patternBase);palette.append(b);
  });
  const patternSize=slider(label('size'),w.patternScale,.25,3,.05,(v,e)=>liveEdit(()=>w.patternScale=v,e));
  const output=patternSize.querySelector('output'),range=patternSize.querySelector('input');
  const format=()=>{output.textContent=Number(range.value).toFixed(1)+'×';};format();range.addEventListener('input',format);
  bg.append(card('pattern',chips('sb-segment sb-pattern-chips','pattern',['ink','dot','stripe','grid','checker',...(w.pattern==='wave'?['wave']:[])],w.pattern,v=>set({pattern:v})),
   patternSize,...(w.pattern==='ink'?[btn('⤨  '+label('shuffle'),()=>set({seed:(w.seed+1+Math.floor(Math.random()*9998))%9999}),{'data-ink-shuffle':''})]:[])),
   card('colors',palette,row(swatch(label('inkColor'),w.foreground,v=>set({foreground:v})),swatch(label('baseColor'),w.patternBase,v=>set({patternBase:v})))));
 }
 if(w.background==='photo'){
  const f=make('input','',{type:'file',accept:'image/*','aria-label':'上传背景照片'});
  f.addEventListener('change',async()=>{try{const b=f.files?.[0];if(!b)return;try{await checkPhoto(b);}catch(e){throw Error(pt(e.message));}const id=uuid();await binary(id,b);set({photo:id});}catch(e){error(e);}});
  bg.append(field('背景照片',f),slider('模糊',w.blur,0,32,1,(v,e)=>liveEdit(()=>w.blur=v,e)),slider('压暗',w.dim,0,.9,.02,(v,e)=>liveEdit(()=>w.dim=v,e)));
 }
 if(part==='background')return bg;
 f.append(disclosure('lock','锁屏预览',group(null,flag('显示锁屏叠层',w.lock,v=>set({lock:v})),flag('日期和时钟',w.clock,v=>set({clock:v})),flag('底部快捷图标',w.shortcuts,v=>set({shortcuts:v})),slider('时钟高度',w.clockHeight,.5,1.8,.05,(v,e)=>liveEdit(()=>w.clockHeight=v,e)),flag('将锁屏界面烘进图片',w.exportOverlay,v=>set({exportOverlay:v})))));
 return f;
}
const moves=[['orbit','环绕'],['arc','弧线'],['push','推近'],['pull','拉远'],['truck','横移'],['crane','升降'],['dolly','滑动变焦'],['spiral','螺旋']];
const poseKeys=()=>Object.fromEntries(doc.actors.filter(p=>p.kind==='character').map(p=>[p.id,{pose:p.pose||'rest',joints:copy(p.joints||{}),hands:copy(p.hands||{})}]));
function animationPanel(){
 const a=doc.animation, set=p=>change(()=>Object.assign(a,p));
 const f=group(null,menu('运镜',moves,a.move,v=>set({move:v})),slider('时长（秒）',a.seconds,1,20,.5,(v,e)=>liveEdit(()=>a.seconds=v,e)),
 disclosure('animation-options','动画设置',group(null,menu('帧率',[12,24,30,60].map(v=>[v,v+' fps']),a.fps,v=>set({fps:+v})),
 row(flag('循环',a.loop,v=>set({loop:v})),flag('平滑插值',a.smooth,v=>set({smooth:v}))))),
 row(btn(playing?'停止':'预览',()=>playing?stop():play(),{disabled:stage?null:''}),btn('导出视频',()=>exporting(videoExport),{disabled:stage&&videoMime()?null:''}),btn('添加关键帧',()=>{
  if(a.keys.length>=limits.keys)throw Error('关键帧已达数量上限');
  change(()=>a.keys.push({id:uuid(),hold:1,camera:stage?.getCamera()||copy(doc.camera),actors:Object.fromEntries(doc.actors.map(p=>[p.id,transform(p)])),poses:poseKeys()}));
 })));
 a.keys.forEach((k,i)=>f.append(row(make('span','关键帧 '+(i+1)),btn('跳转',()=>change(d=>{d.camera=copy(k.camera);stage?.setCamera(d.camera);for(const p of d.actors)if(k.actors[p.id])Object.assign(p,k.actors[p.id],k.poses?.[p.id]||{});},{rebuild:true})),btn('替换',()=>change(()=>{k.camera=stage?.getCamera()||copy(doc.camera);k.actors=Object.fromEntries(doc.actors.map(p=>[p.id,transform(p)]));k.poses=poseKeys();})),btn('移除',()=>set({keys:a.keys.filter(v=>v!==k)}))),textField('停留秒数',k.hold,v=>change(()=>k.hold=clamp(v||1,.1,15)),{type:'number',min:.1,max:15,step:.1})));
 return f;
}
const duration=a=>a.keys.length>1?a.keys.slice(0,-1).reduce((n,k)=>n+k.hold,0):a.seconds;
let playToken=0;
function stop(){
 playing=false;playToken++;stage?.endAnimation();stage?.setCamera(doc.camera);void buildScene();refresh();
}
async function play(){
 if(!stage||busy)return;if(stage.loading())throw Error('请等模型加载完成');
 const time=duration(doc.animation),origin=stage.getCamera(),token=++playToken;playing=true;void inspector();try{await stage.prepareAnimation(doc.animation);}catch(e){stop();throw e;}if(token!==playToken){stage.endAnimation();return;}const start=performance.now();
 const tick=now=>{if(!playing||token!==playToken)return;const t=(now-start)/1000;if(t>time&&!doc.animation.loop){stop();return;}
  stage.animationAt(doc.animation,doc.animation.loop?t%time:Math.min(time,t),origin);requestAnimationFrame(tick);};
 requestAnimationFrame(tick);
}
const mimeOf=format=>format==='jpeg'?'image/jpeg':'image/png';
function canvasBlob(canvas,mime){return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('浏览器无法编码这张图')),mime,.94));}
let take;
async function imageExport(pass='color'){
 if(!stage)return;
 if(stage.hasMissing())throw Error('场景仍有未加载的物件。重试或移除该物件后再导出。');
 const w={...doc.wallpaper};if(w.background==='transparent')w.format='png';if(pass!=='color'){w.background='transparent';w.format='png';}
 const blobPhoto=w.photo?await binary(w.photo):null;
 const canvas=await stage.capture(w,{pass,blobPhoto}), format=w.format;
 take={blob:await canvasBlob(canvas,mimeOf(format)),name:safeName(doc.name)+(pass==='color'?'':'-'+pass)+(format==='jpeg'?'.jpg':'.png')};
 saveModelFile(take.blob,take.name);
}
async function characterExport(format){
 const a=selected(),e=a&&stage?.entry(a.id);if(!e?.ready)throw Error('先选中一个已经加载的角色或物件');
 if(a.kind==='prop'){if(format==='vrm')throw Error('资源库模型只支持原版 GLB 和 Blender 下载');const blob=await loadModelFile(e.item,format==='blend'?'blend':'glb');saveModelFile(blob,safeName(a.name)+'.'+format);return;}
 if(a.kind==='import'){if(format!=='glb')throw Error('导入物件只能下载原始 GLB');const b=await binary(a.assetId);if(!b)throw Error('没有找到本地模型');saveModelFile(b,safeName(a.name)+'.glb');return;}
 const model=e.made,core=e.profile.core;let buffer;
 if(format==='vrm'){const {exportVRM}=await import('../customizer-vrm.js?v=85bbf9637980');buffer=await exportVRM(model,a.name);}
 else {
  buffer=await core.exportCharacter(model,e.pose);
  if(format==='blend'){const {blenderCharacter}=await import('../customizer-blend.js');buffer=await blenderCharacter(buffer);}
 }
 const b=buffer instanceof Blob?buffer:new Blob([buffer],{type:'application/octet-stream'});saveModelFile(b,safeName(a.name)+'.'+format);
}
function videoMime(){return ['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(m=>globalThis.MediaRecorder?.isTypeSupported(m));}
async function videoExport(){
 if(stage.hasMissing())throw Error('场景仍有未加载的物件。重试或移除该物件后再导出。');
 const mime=videoMime();if(!mime||!HTMLCanvasElement.prototype.captureStream)throw Error('当前浏览器不支持视频导出');
 const origin=stage.getCamera(), data=doc.animation, seconds=Math.min(20,duration(data)), fps=Math.min(data.fps,30);
 const w={...doc.wallpaper,quality:'draft',scale:Math.min(doc.wallpaper.scale,1)};let {width,height}=outputSize(w);const coefficient=Math.min(1,1280/Math.max(width,height));width=Math.max(2,Math.floor(width*coefficient));height=Math.max(2,Math.floor(height*coefficient));
 Object.assign(w,{preset:'custom',width,height,scale:1,landscape:false});
 width-=width%2;height-=height%2;w.width=width;w.height=height;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d'),stream=canvas.captureStream(fps),rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});
 const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};const ended=new Promise((ok,fail)=>{rec.onstop=ok;rec.onerror=e=>fail(e.error);});
 const photo=w.photo?await binary(w.photo):null;let tick=0;await stage.prepareAnimation(data);const start=performance.now();
 try{rec.start();
  while(tick<Math.ceil(seconds*fps)){
   const p=await stage.capture(w,{animate:{data,t:tick/fps},fromCamera:origin,blobPhoto:photo});ctx.clearRect(0,0,width,height);ctx.drawImage(p,0,0);p.width=p.height=1;tick++;
   note('导出视频 '+Math.min(100,Math.round(tick/(seconds*fps)*100))+'%');
   await new Promise(r=>setTimeout(r,Math.max(0,start+tick*1000/fps-performance.now())));
  }
  if(rec.state!=='inactive')rec.stop();await ended;
  const type=mime.startsWith('video/mp4')?'mp4':'webm';take={blob:new Blob(chunks,{type:'video/'+type}),name:safeName(doc.name)+'.'+type};if(!take.blob.size)throw Error('浏览器未生成视频');saveModelFile(take.blob,take.name);
 }finally{if(rec.state!=='inactive')rec.stop();for(const track of stream.getTracks())track.stop();stage.endAnimation();stage.setCamera(origin);void buildScene();}
}
async function shareLast(){
 if(!take)throw Error('先导出一张图片或一段视频');
 const file=new File([take.blob],take.name,{type:take.blob.type});
 if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file]});
 else saveModelFile(take.blob,take.name);
}
async function exporting(doWork){
 if(busy||!stage)return;if(playing)stop();busy=true;dlg.close();buttons();note('正在导出…');
 try{await doWork();note('文件下载已发起');}catch(e){error(e);}finally{busy=false;buttons();}
}
function exportMenu(){
 const run=fn=>()=>exporting(fn);
 disclosureState.delete('reference-exports');disclosureState.delete('model-exports');
 const fileType=doc.wallpaper.background==='transparent'?'PNG':doc.wallpaper.format.toUpperCase();
 const mime=videoMime(),videoType=mime?.startsWith('video/mp4')?'MP4':mime?'WebM':'';
 const actions=row(btn(t('exportImage')+' · '+fileType,run(()=>imageExport()),{class:'sb-primary','data-scene-export':'image'}),
  btn(t('exportVideo')+(videoType?' · '+videoType:''),run(videoExport),{disabled:videoType?null:'','data-scene-export':'video'}));
 open(t('exportScene'),actions,...(take?[btn(t('share'),shareLast)]:[]),
  disclosure('reference-exports',t('reference'),row(...[['线稿','lineart'],['深度','depth'],['法线','normal'],['白模','clay']].map(([label,pass])=>btn(label,run(()=>imageExport(pass)),{'data-scene-export':pass})))),
  ...(selected()&&(selected().kind!=='prop'||listedModel(stage?.entry(selected().id)?.item))?[disclosure('model-exports',t('modelOutput'),row(...[['glb','GLB'],['vrm','VRM'],['blend','Blender']]
   .filter(([format])=>selected().kind==='character'||format==='glb'||(format==='blend'&&selected().kind==='prop'))
   .map(([format,label])=>btn(label,run(()=>characterExport(format)),{'data-scene-export':format}))))]:[]));
}

try{
 stage=makeStage($('surface'),(c,end)=>{if(playing||busy)return;if(!end){lastCamera??=copy(doc);doc.camera=c;postpone();}else{if(lastCamera)push(lastCamera);lastCamera=null;doc.camera=c;save();}},
  select,(id,patch,end)=>{const a=doc.actors.find(x=>x.id===id);if(a&&(!a.anchored||patch.joints)){liveEdit(()=>Object.assign(a,patch),end);if(end&&(view==='actor'||patch.joints&&view==='pose'))void inspector();}},
  name=>{if(joint!==name){joint=name;if(view==='pose')void inspector();}});
 stage.setCamera(doc.camera);
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe($('stage-box'));
}catch(e){note('当前浏览器无法开启 WebGL。请在支持硬件加速的浏览器中重试，项目和设置仍可打开。');}
$('retry-scene').addEventListener('click',()=>{stage?.retry();void buildScene();});
$('projects').addEventListener('click',projectList);$('download').addEventListener('click',exportMenu);
const addControl=$('add-model');
function addMenu(){
 const addGame=game=>{addCharacter(game);dlg.close();};
 const choices=make('div','',{class:'sb-add-options'});
 choices.append(btn(t('addSpl2'),()=>addGame('spl2'),{id:'add-spl2'}),btn(t('addSpl3'),()=>addGame('spl3'),{id:'add-spl3'}),btn(t('addRaiders'),()=>addGame('raiders'),{id:'add-raiders'}),
  btn(t('library'),library,{id:'open-library'}),btn(t('import'),()=>{dlg.close();$('import-model').click();},{id:'import-trigger'}));
 open(t('add'),choices);choices.querySelector('button').focus({preventScroll:true});
}
addControl.addEventListener('click',addMenu);
$('empty-add').addEventListener('click',addMenu);
document.addEventListener('click',e=>{
 const actions=$('selection-tools');if(actions.open&&!actions.contains(e.target))actions.open=false;
});
$('import-model').addEventListener('change',e=>{void importModel(e.target.files?.[0]).catch(error);e.target.value='';});
for(const [id,fn] of [['duplicate',duplicate],['rename',rename],['remove',remove],
 ['toggle-visible',()=>{const a=selected();if(a)actorPatch(a,{hidden:!a.hidden},false);}],
 ['toggle-locked',()=>{const a=selected();if(a)actorPatch(a,{anchored:!a.anchored},false);}]])
 $(id).addEventListener('click',()=>{const d=$('selection-tools');d.open=false;d.querySelector('summary').focus({preventScroll:true});try{fn();}catch(e){error(e);}});
$('undo').addEventListener('click',()=>replace(past,future));$('redo').addEventListener('click',()=>replace(future,past));$('fit').addEventListener('click',()=>stage?.frame());
for(const b of document.querySelectorAll('button[data-tool]'))b.addEventListener('click',()=>{
 applyTool(b.dataset.tool);
 if(tool==='pose'&&workspace==='create'){view='pose';panel.scrollTop=0;refresh();updateWallpaper();}
});
const recentTabs={create:'character',export:'actor'};
for(const b of document.querySelectorAll('[data-workspace]'))b.addEventListener('click',()=>{
 if(workspace===b.dataset.workspace)return;
 recentTabs[workspace]=view;workspace=b.dataset.workspace;view=recentTabs[workspace];panel.scrollTop=0;
 applyTool('view');refresh();updateWallpaper();
});
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{
 view=b.dataset.tab;panel.scrollTop=0;
 outfitQuery='';outfitRows=20;
 if(workspace==='export'){applyTool('view');}
 refresh();updateWallpaper();
});
const handle=$('sheet-handle'), editor=document.querySelector('.sb');
let sheetDrag=null,didDrag=false,heightChoice=.34;
const heightStops=[.28,.34,.47];
function setHeight(part){
 heightChoice=part;editor.style.setProperty('--mobile-stage',Math.round(part*100)+'svh');
 $('stage-panel').toggleAttribute('data-tall',part>.4);
}
handle.addEventListener('pointerdown',e=>{sheetDrag={y:e.clientY,part:heightChoice};didDrag=false;handle.setPointerCapture(e.pointerId);});
handle.addEventListener('pointermove',e=>{if(!sheetDrag)return;const dy=e.clientY-sheetDrag.y;if(Math.abs(dy)>4)didDrag=true;if(didDrag)setHeight(clamp(sheetDrag.part+dy/document.documentElement.clientHeight,.25,.56));});
function finishSheet(e){if(!sheetDrag)return;const requested=sheetDrag.part+(e.clientY-sheetDrag.y)/document.documentElement.clientHeight;if(didDrag)setHeight(heightStops.reduce((a,b)=>Math.abs(b-requested)<Math.abs(a-requested)?b:a));sheetDrag=null;}
handle.addEventListener('pointerup',finishSheet);handle.addEventListener('pointercancel',finishSheet);
handle.addEventListener('click',()=>{if(didDrag){didDrag=false;return;}setHeight(heightStops.find(x=>x>heightChoice+.02)??heightStops[0]);});
const fullscreen=$('fullscreen'),stagePanel=$('stage-panel');
const shortLandscape=matchMedia('(max-width:1000px) and (max-height:560px) and (orientation:landscape)');
function fitShortLandscape(){
 if(!shortLandscape.matches)return;
 const top=Math.ceil(stagePanel.getBoundingClientRect().top+scrollY);
 editor.style.setProperty('--scene-frame-offset',(top+56)+'px');
}
const chromeResize=new ResizeObserver(fitShortLandscape);
for(const bar of document.querySelectorAll('.scene-page .site-header,.sb-title'))chromeResize.observe(bar);
shortLandscape.addEventListener('change',fitShortLandscape);
window.addEventListener('resize',fitShortLandscape);
fitShortLandscape();

function fullscreenLabel(){
 const active=document.fullscreenElement===stagePanel||stagePanel.classList.contains('sb-immersive');
 fullscreen.setAttribute('aria-pressed',String(active));
 const label=t(active?'exitFull':'fullscreen');fullscreen.setAttribute('aria-label',label);fullscreen.title=label;
}
fullscreen.addEventListener('click',async()=>{
 if(document.fullscreenElement){await document.exitFullscreen();return;}
 if(stagePanel.classList.contains('sb-immersive')){stagePanel.classList.remove('sb-immersive');fullscreenLabel();return;}
 try{if(!stagePanel.requestFullscreen)throw Error();await stagePanel.requestFullscreen();}catch{stagePanel.classList.add('sb-immersive');fullscreenLabel();}
});
document.addEventListener('fullscreenchange',fullscreenLabel);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('selection-tools').open){$('selection-tools').open=false;$('selection-tools').querySelector('summary').focus();}
 if(e.key==='Escape'&&!axisPicker.hidden){showAxis(false);axisToggle.focus();}
 if(e.key==='Escape'&&stagePanel.classList.contains('sb-immersive')){stagePanel.classList.remove('sb-immersive');fullscreenLabel();}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea,select,[contenteditable]')){e.preventDefault();e.shiftKey?replace(future,past):replace(past,future);}
});
window.addEventListener('pagehide',save);
setInterval(()=>{const s=lockStrings();$('lock-date').textContent=s.day;$('lock-time').textContent=s.time;},30000);
setLanguage();
new MutationObserver(()=>{setLanguage();fullscreenLabel();applyTool(tool);refresh();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
applyTool('view');refresh();updateWallpaper();
if(stage)void buildScene({fit:!hadSaved||importedLook}).then(()=>{if(carryIssue)note(carryIssue);});
else if(carryIssue)note(carryIssue);
