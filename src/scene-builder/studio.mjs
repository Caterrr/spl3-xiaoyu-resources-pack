import {loadProfile} from '../look-profiles.js';
import {savedLooks, syncLooks} from '../account.js';
import {readLookInput,saveNewLook} from '../look-library.js';
import {poseThumbnail} from '../pose-thumbnails.js';
import {listWeapons,compatibleWeapon} from './weapons.mjs?v=a759c90f1473';
import {saveModelFile,loadModelFile} from '../model-files.js';
import {makeStage,listModels,findItem,resource,drawBackground,lockStrings} from './render.mjs?v=f4af887f1dc7';
import {actor,project,readProjects,saveProjects,normalizeProject,uuid,copy,transform,outputSize,limits,lights,sizes,games,sections,binary,clamp} from './project.mjs?v=4fea93a10561';

const $=id=>document.getElementById(id), panel=$('inspector'), dlg=$('scene-dialog'), body=$('dialog-body');
const nameOfLook=()=>selected()?.name??'搭配';
const state=readProjects(),hadSaved=state.projects.length>0;
if(!state.projects.length){const p=project();p.selected=p.actors[0].id;state.projects.push(p);state.current=p.id;}
let doc=state.projects.find(p=>p.id===state.current)||state.projects[0];
let view='actor', tool='view', joint='', busy=false, playing=false, openLibVersion=0, uiVersion=0, started=hadSaved, stage, cachedImage=null, imageKey=null;
let past=[],future=[],dragBase=null,lastCamera,saveTimer;
const selected=()=>doc.actors.find(a=>a.id===doc.selected)||null;
const note=s=>{$('status').textContent=s;};
const error=e=>note(e?.message||String(e));
const make=(tag,content='',attrs={})=>{const e=document.createElement(tag);if(content)e.textContent=content;for(const [k,v] of Object.entries(attrs))if(v!=null)e.setAttribute(k,v);return e;};
const option=(label,value)=>new Option(label,value), row=(...elements)=>{const e=make('div','',{class:'sb-row'});e.append(...elements);return e;};
const btn=(s,action,attrs={})=>{const e=make('button',s,{type:'button',...attrs});e.addEventListener('click',()=>Promise.resolve().then(action).catch(error));return e;};
const help=s=>make('p',s,{class:'sb-help'});
function field(label,e){const l=make('label');l.append(make('span',label),e);return l;}
function group(title,...elements){const f=make('fieldset');f.append(make('legend',title),...elements);return f;}
function menu(title,list,value,onChange){const e=make('select','',{'aria-label':title});e.replaceChildren(...list.map(([v,s])=>option(s,v)));e.value=String(value??'');e.addEventListener('change',()=>Promise.resolve(onChange(e.value)).catch(error));return field(title,e);}
function textField(title,value,fn,{type='text',min,max,step,maxLength=100}={}){const e=make('input','',{type,'aria-label':title,min,max,step,maxlength:maxLength});e.value=value??'';e.addEventListener('change',()=>Promise.resolve(fn(type==='number'?+e.value:e.value)).catch(error));return field(title,e);}
function slider(title,value,min,max,step,fn){
 const e=make('input','',{type:'range',min,max,step,'aria-label':title}), l=make('label'), h=make('span',title), n=make('output',String(value));h.append(n);l.append(h,e);e.value=value;
 e.addEventListener('input',()=>{n.textContent=e.value;fn(+e.value,false);});e.addEventListener('change',()=>fn(+e.value,true));return l;
}
function flag(title,value,fn){const l=make('label','',{class:'sb-toggle'}),e=make('input','',{type:'checkbox'});e.checked=!!value;l.append(e,title);e.addEventListener('change',()=>fn(e.checked));return l;}
function swatch(title,value,fn){const i=make('input','',{type:'color','aria-label':title});i.value=value;i.addEventListener('change',()=>fn(i.value));return field(title,i);}
function put(target,saved=doc){
 const index=state.projects.findIndex(p=>p.id===saved.id);if(index>=0)state.projects[index]=saved;else state.projects.push(saved);
 state.current=target;try{saveProjects(state);}catch{note('浏览器存储空间不足，建议先导出项目文件。');}
}
function save(){doc.updated=Date.now();clearTimeout(saveTimer);put(doc.id);}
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
 for(const id of ['remove','rename','duplicate'])$(id).disabled=!selected()||busy||playing;
 $('download').disabled=busy||!stage;
}
function select(id){
 if(!doc.actors.some(a=>a.id===id)||busy||playing)return;doc.selected=id;save();joint='';refresh();stage?.mark(id);
}
function updateVisual(){
 if(!stage)return;
 stage.setupLight(doc.lighting);
 const entry=selected();stage.mark(entry?.id);updateWallpaper();
}
function refresh(){
 const active=selected();const list=$('objects');list.replaceChildren(...doc.actors.map(a=>{
  const li=make('li'),b=btn('',()=>select(a.id),{'aria-pressed':String(a===active)});
  b.append(make('span',a.name,{class:'name'}),make('small',a.hidden?'隐藏':(a.kind==='character'?games[a.game]:a.kind==='import'?'导入':sections[a.section]||'模型')));li.append(b);return li;
 }));
 $('count').textContent=doc.actors.length+' 件';$('scene-empty').hidden=doc.actors.length>0;
 for(const b of panel.parentNode.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===view));
 buttons();void inspector();
}
let buildVersion=0,projectChange=0;
async function buildScene({fit=false}={}){
 if(!stage)return;
 const v=++buildVersion, first=!started,pid=projectChange;
 note(doc.actors.length?'正在装配场景…':'空白场景');
 const r=await stage.sync(doc.actors);
 if(r.stale||v!==buildVersion||pid!==projectChange)return;
 if((fit||first)&&doc.actors.length&&!r.errors.length){started=true;stage.frame();}else if(!r.errors.length&&doc.actors.length)started=true;
 $('retry-scene').hidden=!r.errors.length;note(r.errors.length?r.errors.join('；'):(doc.actors.length?'场景就绪':'空白场景'));
 updateVisual();buttons();
 // The actor panel may need newly loaded skeleton/pose options.
 if(view==='actor'&&tool==='pose')void inspector();
}
function resume(){projectChange++;dragBase=null;lastCamera=null;stage?.setCamera(doc.camera);refresh();updateWallpaper();void buildScene();}

function resize(){
 const size=outputSize(doc.wallpaper), box=$('stage-box'), frame=$('frame');
 const ratio=size.width/size.height,maxW=box.clientWidth-10,maxH=box.clientHeight-10;
 const w=Math.round(Math.max(1,Math.min(maxW,maxH*ratio))),h=Math.round(w/ratio);
 frame.style.width=w+'px';frame.style.height=h+'px';
 const c=$('backdrop'), d=Math.min(devicePixelRatio||1,2);
 if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.max(1,Math.round(w*d));c.height=Math.max(1,Math.round(h*d));stage?.resize(w,h);}
 const ctx=c.getContext('2d');if(ctx)drawBackground(ctx,doc.wallpaper,cachedImage);
}
function updateWallpaper(){
 const w=doc.wallpaper, lock=$('lock-preview');
 lock.hidden=!w.lock;$('lock-time').hidden=$('lock-date').hidden=!w.clock;$('lock-shortcuts').hidden=!w.shortcuts;
 $('lock-time').style.transform='scaleY('+w.clockHeight+')';
 const s=lockStrings();$('lock-date').textContent=s.day;$('lock-time').textContent=s.time;resize();
 if(imageKey!==w.photo){
  imageKey=w.photo;cachedImage?.close?.();cachedImage=null;
  const wanted=imageKey;if(wanted)binary(wanted).then(b=>b?createImageBitmap(b):null).then(img=>{if(wanted===imageKey){cachedImage=img;resize();}else img?.close?.();}).catch(error);
 }
}
function add(a){
 if(doc.actors.length>=limits.actors)throw Error('一个场景最多放 '+limits.actors+' 件物件');
 const empty=!doc.actors.length;
 change(d=>{d.actors.push(a);d.selected=a.id;view='actor';},{redraw:true});
 void buildScene({fit:empty});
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
 if(!/\.glb$/i.test(f.name)||f.size>98*1024*1024)throw Error('请选择不超过 98 MB 的 GLB 文件');
 const h=new DataView(await f.slice(0,12).arrayBuffer());if(h.byteLength<12||h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||h.getUint32(8,true)!==f.size)throw Error('不是完整的 GLB 2.0 文件');
 const jsonHeader=new DataView(await f.slice(12,20).arrayBuffer());
 if(jsonHeader.byteLength!==8||jsonHeader.getUint32(4,true)!==0x4e4f534a)throw Error('GLB 缺少模型数据');
 const end=20+jsonHeader.getUint32(0,true);if(end>f.size||end>16*1024*1024)throw Error('GLB 数据不完整或过大');
 const gltf=JSON.parse(await f.slice(20,end).text());
 if([...(gltf.buffers||[]),...(gltf.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('请导入包含内嵌资源的 GLB，不支持外链贴图');
 const id=uuid();await binary(id,f);add({...actor('spl3',f.name.replace(/\.glb$/i,''),.65),kind:'import',assetId:id});
}
function open(title,...items){$('dialog-title').textContent=title;body.replaceChildren(...items);if(!dlg.open)dlg.showModal();}
function library(){
 let game='spl3',section='props',query='',page=0;const count=30;
 const search=make('input','',{type:'text',placeholder:'查找模型名称或编号','aria-label':'查找模型'}),grid=make('div','',{class:'sb-library-list'}),foot=make('div','',{class:'sb-row'}),stateText=make('p','',{role:'status'});
 const header=row(menu('游戏',Object.entries(games),game,v=>{game=v;page=0;void draw();}),menu('分类',Object.entries(sections),section,v=>{section=v;page=0;void draw();}));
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
 const rows=make('div');const addBlank=btn('新建项目',()=>{if(state.projects.length>=limits.projects)throw Error('当前浏览器已达项目数量上限');const n=project(prompt('项目名称','新场景')?.trim()||'新场景',false);state.projects.push(n);void chooseProject(n.id);});
 const file=make('input','',{type:'file',accept:'.json,application/json','aria-label':'导入场景项目'});const importLabel=make('label','导入项目',{class:'sb-button'});importLabel.append(file);
 file.addEventListener('change',async()=>{try{const f=file.files?.[0];if(!f)return;if(f.size>2*1024*1024)throw Error('导入项目超过大小上限');if(state.projects.length>=limits.projects)throw Error('当前浏览器已达项目数量上限');const p=normalizeProject(JSON.parse(await f.text()));p.id=uuid();state.projects.push(p);await chooseProject(p.id);}catch(e){error(e);}});
 for(const p of [...state.projects].sort((a,b)=>b.updated-a.updated)){
  const el=make('div','',{class:'sb-project'}),label=make('div');label.append(make('strong',p.name),help(p.actors.length+' 件物件 · '+new Date(p.updated).toLocaleDateString('zh-CN')));
  el.append(label,row(btn('打开',()=>chooseProject(p.id)),btn('重命名',()=>{const v=prompt('项目名称',p.name);if(v?.trim()){p.name=v.trim().slice(0,60);put(doc.id,p);projectList();}}),btn('复制',()=>{if(state.projects.length>=limits.projects)throw Error('项目已达数量上限');const n=copy(p);n.id=uuid();n.name=p.name+' 副本';n.updated=Date.now();put(doc.id,n);projectList();}),btn('下载',()=>saveModelFile(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}),safeName(p.name)+'.json')),btn('删除',()=>{if(!confirm('删除项目「'+p.name+'」？'))return;state.projects=state.projects.filter(x=>x.id!==p.id);if(p.id===doc.id){doc=state.projects[0]||project('新场景',false);past=[];future=[];save();resume();}else save();projectList();})));rows.append(el);
 }
 open('项目',row(addBlank,importLabel),help('项目存在当前浏览器；导入的照片和 GLB 也留在此设备。项目 JSON 不会复制这些本地文件。'),rows);
}
function actorPatch(a,patch,rebuild=true){change(()=>Object.assign(a,patch),{rebuild});}
function changeLook(a,patch){change(()=>{a.state={...a.state,...patch};},{rebuild:true});}
const handNames=[['','原手势'],['open','展开'],['relaxed','放松'],['fist','握拳'],['grip','抓握'],['point','指向'],['peace','剪刀手'],['thumb','点赞'],['rock','摇滚'],['ok','OK']];
let outfitRows=20,poseRows=20,poseGroup='',poseQuery='',outfitQuery='',wearSelect='outfit';
const wardrobeLabels={hair:'发型',headgear:'头饰',outfit:'衣服 / 套装',bottom:'裤子',shoes:'鞋子'};
const actorWear=(cat,k)=>cat[{outfit:'clothes',bottom:'bottoms'}[k]||k]||(k==='outfit'?cat.outfits:[])||[];
function wardrobe(parent,a,profile,n){
 const groupLabel='换装';
 const render=()=>{
  const f=group(groupLabel), controls=row(menu('换装类别',Object.entries(wardrobeLabels).filter(([k])=>actorWear(profile.catalog,k).length),wearSelect,v=>{wearSelect=v;outfitRows=20;render();}));
  const s=make('input','',{type:'text',placeholder:'搜服装',value:outfitQuery,'aria-label':'搜服装'}),grid=make('div','',{class:'sb-library-list'});
  function choices(){
   const query=outfitQuery.trim().toLowerCase();const records=actorWear(profile.catalog,wearSelect).filter(i=>(i.empty||!i.variants||i.variants[n.gender])&&(!i.species||i.species===n.species)&&(!query||(i.name+' '+i.id).toLowerCase().includes(query)));
   const elements=records.slice(0,outfitRows).map(it=>{
    const button=btn('',()=>changeLook(a,{[wearSelect]:it.id}),{'aria-pressed':String(n[wearSelect]===it.id),class:'sb-choice',title:it.name||it.id});
    const poster=it.variants?.[n.gender]?.poster||it.poster;if(poster){const img=make('img','',{alt:'',loading:'lazy'});img.src=resource(poster);button.append(img);}
    button.append(make('span',it.name||it.id));return button;
   });
   if(outfitRows<records.length)elements.push(btn('加载更多',()=>{outfitRows+=20;choices();}));
   grid.replaceChildren(...elements);
  }
  s.addEventListener('input',()=>{outfitQuery=s.value;outfitRows=20;choices();});choices();f.append(controls,s,grid);
  parent.replaceChildren(f);
 };
 if(!actorWear(profile.catalog,wearSelect).length)wearSelect='outfit';render();
}
function poses(parent,a,core){
 const all=[{id:'rest',label:'原姿势',group:'常用'},...core.previewPoses.filter(p=>p.id!=='rest')];
 const f=group('姿势和手势'),q=make('input','',{type:'text',placeholder:'搜索姿势',value:poseQuery,'aria-label':'搜索姿势'}),grid=make('div','',{class:'sb-library-list'});
 function draw(){
  const query=poseQuery.trim().toLowerCase(), ps=all.filter(p=>(!poseGroup||p.group===poseGroup)&&(!query||(p.label+' '+p.id).toLowerCase().includes(query)));
  grid.replaceChildren(...ps.slice(0,poseRows).map(p=>{
   const el=btn('',()=>actorPatch(a,{pose:p.id,weapon:compatibleWeapon(p.id,a.weapon)}),{class:'sb-choice','aria-pressed':String(p.id===a.pose),title:p.label});
   const im=poseThumbnail(p.id);if(im)el.append(im);el.append(make('span',p.label));return el;
  }),...(ps.length>poseRows?[btn('加载更多',()=>{poseRows+=20;draw();})]:[]));
 }
 q.addEventListener('input',()=>{poseQuery=q.value;poseRows=20;draw();});draw();
 f.append(menu('姿势分类',[['','全部'],...[...new Set(all.map(x=>x.group))].filter(Boolean).map(x=>[x,x])],poseGroup,v=>{poseGroup=v;poseRows=20;draw();}),q,grid,
 menu('左手',handNames,a.hands.left,v=>actorPatch(a,{hands:{...a.hands,left:v}})),menu('右手',handNames,a.hands.right,v=>actorPatch(a,{hands:{...a.hands,right:v}})));
 const arms=make('div');f.append(arms);
 listWeapons(a.pose).then(r=>{if(arms.isConnected&&r.length)arms.replaceChildren(menu('手持武器',[['','不装备'],...r.map(x=>[x.key,x.label])],a.weapon,v=>actorPatch(a,{weapon:v})));}).catch(()=>{});
 parent.append(f);
}
async function inspector(){
 const version=++uiVersion,active=selected(), f=document.createDocumentFragment();
 if(view==='actor'){
  if(!active){panel.replaceChildren(help('先在场景里添加一个角色或模型。'));return;}
  const a=active;
  const shift=(k,v,end)=>liveEdit(()=>{a[k]=v;stage?.applyPlacement(a);},end);
  f.append(group('物件位置',flag('隐藏此物件',a.hidden,v=>actorPatch(a,{hidden:v})),
   slider('左右 X',a.x,-8,8,.01,(v,e)=>shift('x',v,e)),slider('高低 Y',a.y,-5,8,.01,(v,e)=>shift('y',v,e)),slider('前后 Z',a.z,-8,8,.01,(v,e)=>shift('z',v,e)),
   slider('转向',a.rotation,-360,360,1,(v,e)=>shift('rotation',v,e)),slider('大小',a.scale,.1,5,.01,(v,e)=>shift('scale',v,e)),
   row(btn('置于地面',()=>actorPatch(a,{y:0})),btn('对准物件',()=>stage?.frame('full',a.id)),btn('重置位置',()=>actorPatch(a,{x:0,y:0,z:0,rotation:0,scale:1})))));
  if(a.kind==='character'){
   const profile=await loadProfile(a.game).catch(e=>{f.append(help(e.message));return null;});
   if(version!==uiVersion)return;
   if(profile){
    const n=profile.core.normalize(a.state,profile.catalog);const cat=profile.catalog;
    const char=group('角色',row(menu('种族',[['squid','鱿鱼'],['octopus','章鱼']],n.species,v=>changeLook(a,{species:v})),menu('体型',[['female','女'],['male','男']],n.gender,v=>changeLook(a,{gender:v}))),
     menu('眉毛',[0,1,2,3].map(x=>[x,'眉毛 '+(x+1)]),n.brow,v=>changeLook(a,{brow:+v})),menu('眼色',(cat.eyes||[]).map((v,i)=>[i,v.name||'眼色 '+(i+1)]),n.eye,v=>changeLook(a,{eye:+v})),
     row(swatch('墨色',n.color,v=>changeLook(a,{color:v})),swatch('发尾',n.hairTipColor||n.color,v=>changeLook(a,{hairTipColor:v})),swatch('肤色',n.skinColor||'#e3a686',v=>changeLook(a,{skinColor:v,skinPreset:null}))),
     flag('恢复默认发尾色',!n.hairTipColor,()=>changeLook(a,{hairTipColor:''})),
     row(btn('收藏搭配',()=>looks(a)),btn('随机穿搭',()=>{const fields={};for(const k of Object.keys(wardrobeLabels)){const q=actorWear(cat,k).filter(x=>(!x.species||x.species===n.species)&&(x.empty||!x.variants||x.variants[n.gender]));if(q.length)fields[k]=q[Math.floor(Math.random()*q.length)].id;}changeLook(a,fields);})));
    f.append(char);
    const wear=make('div');f.append(wear);wardrobe(wear,a,profile,n);
    poses(f,a,profile.core);
    const entry=stage?.entry(a.id),bones=[];entry?.made?.rig?.traverse(b=>{if(b.isBone&&b.name&&!bones.includes(b.name))bones.push(b.name);});
    if(bones.length&&tool==='pose'){
     joint=bones.includes(joint)?joint:bones[0];const g=group('关节细调',menu('关节',bones.map(b=>[b,b]),joint,v=>{joint=v;void inspector();}));
     const b=entry.made.rig.getObjectByName(joint);
     const rot=a.joints?.[joint]||[b.rotation.x,b.rotation.y,b.rotation.z].map(x=>Math.round(x*180/Math.PI));
     for(const [i,k] of ['X','Y','Z'].entries())g.append(slider(k,rot[i],-180,180,1,(v,end)=>liveEdit(()=>{const q=[...(a.joints?.[joint]||rot)];q[i]=v;a.joints={...a.joints,[joint]:q};b.rotation[k.toLowerCase()]=v*Math.PI/180;stage.draw();},end,true)));
     g.append(btn('清除关节细调',()=>actorPatch(a,{joints:{},hands:{}})));f.append(g);
    }
   }
  }else{
   const g=group('绑定到角色'),chars=doc.actors.filter(x=>x.kind==='character');
   g.append(menu('角色',[['','不绑定'],...chars.map(c=>[c.id,c.name])],a.attach?.to||'',id=>actorPatch(a,{attach:id?{to:id,bone:'Wrist_R'}:null,x:id?0:a.x,y:id?0:a.y,z:id?0:a.z})));
   if(a.attach){const bones=[];stage?.entry(a.attach.to)?.made?.rig?.traverse(b=>{if(b.isBone&&b.name&&!bones.includes(b.name))bones.push(b.name);});g.append(menu('挂点',[...new Set(['Wrist_R','Wrist_L','Head','Spine_3',...bones])].map(x=>[x,x]),a.attach.bone,v=>actorPatch(a,{attach:{...a.attach,bone:v}})));}
   f.append(g);
  }
  f.append(flag('为此物件设置独立补光',!!a.ownLight,v=>actorPatch(a,{ownLight:v?{...doc.lighting}:null})));
  if(a.ownLight)f.append(lightControls(a.ownLight,(p)=>actorPatch(a,{ownLight:{...a.ownLight,...p}}),false));
 }else if(view==='camera'){
  const c=doc.camera;
  f.append(group('镜头和取景',row(btn('全身',()=>stage?.frame('full')),btn('半身',()=>stage?.frame('half',active?.id)),btn('特写',()=>stage?.frame('close',active?.id))),
   flag('锁定视角',c.locked,v=>change(()=>{doc.camera.locked=v;stage?.setCamera(doc.camera);})),slider('视角 FOV',c.fov,12,90,1,(v,e)=>liveEdit(()=>{c.fov=v;stage?.setCamera(c);},e)),
   btn('恢复默认视角',()=>stage?.frame('full'))));
  const g=group('精确位置');for(const [i,k] of ['X','Y','Z'].entries())g.append(textField('相机 '+k,c.position[i],v=>change(()=>{c.position[i]=v;stage?.setCamera(c);}),{type:'number',step:.05}));f.append(g);
 }else if(view==='light')f.append(lightControls(doc.lighting,p=>change(()=>Object.assign(doc.lighting,p)),true));
 else if(view==='wallpaper')f.append(wallpaper());
 else if(view==='animation')f.append(animationPanel());
 if(version===uiVersion)panel.replaceChildren(f);
}
function lightControls(l,set,global){
 const g=group(global?'场景打光':'独立补光');
 if(global)g.append(menu('预设',[['studio','摄影棚'],['soft','柔光'],['sunset','日落'],['neon','霓虹'],['daylight','日光'],['dramatic','戏剧光'],['flat','平光']],l.preset,v=>set({...lights.studio,...lights[v],preset:v})));
 for(const [k,s,min,max,step] of [['ambient','环境光',0,6,.05],['key','主光',0,8,.05],['azimuth','主光方向',-180,360,1],['elevation','主光高度',-85,85,1],['fill','补光',0,6,.05],['rim','轮廓光',0,6,.05],['rimAzimuth','轮廓灯方向',-180,360,1],['rimElevation','轮廓灯高度',-85,85,1],['exposure','曝光',.1,4,.05],['shadowOpacity','阴影浓度',0,1,.01],['softness','阴影柔度',0,1,.01]]){
  if(!global&&!['key','azimuth','elevation','rim'].includes(k))continue;
  g.append(slider(s,l[k],min,max,step,(v,end)=>{if(end)set({[k]:v});else if(global)stage?.setupLight({...l,[k]:v});}));
 }
 for(const [k,s] of [['sky','天空'],['ground','地面反光'],['keyColor','主光色'],['fillColor','补光色'],['rimColor','轮廓光色']])if(global||['keyColor','rimColor'].includes(k))g.append(swatch(s,l[k],v=>set({[k]:v})));
 if(global)g.append(flag('显示阴影',l.shadow,v=>set({shadow:v})),menu('色调映射',[['neutral','中性'],['linear','线性'],['aces','ACES'],['agx','AgX']],l.tone,v=>set({tone:v})));
 return g;
}
async function looks(a){
 const slot=make('div'), list=()=>{slot.replaceChildren(...savedLooks().map(l=>row(make('span',l.name+' · '+games[l.game]),btn('用于当前角色',()=>{dlg.close();actorPatch(a,{game:l.game,state:{...l.state},pose:l.state.pose||'rest',weapon:l.state.weapon||''});}),btn('作为新角色加入',()=>{dlg.close();addCharacter(l.game,l);}))));
 if(!slot.children.length)slot.append(help('这里会显示奇迹鱿鱿里已保存的搭配。'));};list();
 const code=make('input','',{type:'text',placeholder:'输入分享码或搭配链接','aria-label':'搭配分享码'});
 open('收藏搭配',slot,row(btn('保存当前搭配',async()=>{const name=prompt('搭配名称',nameOfLook());if(!name?.trim())return;const profile=await loadProfile(a.game);await saveNewLook({name:name.trim(),game:a.game,state:{...profile.core.normalize(a.state,profile.catalog),pose:a.pose,weapon:a.weapon}});list();})),
 code,row(btn('导入到当前角色',async()=>{const l=await readLookInput(code.value.trim());dlg.close();actorPatch(a,{game:l.game,state:{...l.state},pose:l.state.pose||'rest',weapon:l.state.weapon||''});}),btn('导入为新角色',async()=>{const l=await readLookInput(code.value.trim());dlg.close();addCharacter(l.game,l);})));
 void syncLooks().then(()=>{if(dlg.open&&slot.isConnected)list();}).catch(()=>{});
}
function wallpaper(){
 const w=doc.wallpaper, f=document.createDocumentFragment(),size=outputSize(w),set=patch=>change(()=>Object.assign(w,patch));
 f.append(group('尺寸和画质',menu('尺寸',[['phone','iPhone 1206 × 2622'],['air','iPhone Air 1260 × 2736'],['max','iPhone Max 1320 × 2868'],['pad','iPad 2064 × 2752'],['mini','iPad mini 1488 × 2266'],['portrait','9:16 竖屏'],['square','1:1 方形'],['wide','16:9 横屏'],['custom','自定义']],w.preset,v=>set({preset:v})),
  ...(w.preset==='custom'?[textField('宽度',w.width,v=>set({width:clamp(v||1600,64,8192)}),{type:'number',min:64,max:8192}),textField('高度',w.height,v=>set({height:clamp(v||2000,64,8192)}),{type:'number',min:64,max:8192})]:[]),
  flag('横竖换向',w.landscape,v=>set({landscape:v})),menu('分辨率倍率',[.5,1,1.5,2,3,4].map(x=>[x,x+'×']),w.scale,v=>set({scale:+v})),
  menu('画质',[['draft','草稿'],['standard','标准'],['high','高'],['ultra','极致']],w.quality,v=>set({quality:v})),menu('图像格式',[['png','PNG 无损'],['jpeg','JPEG 小体积']],w.format,v=>set({format:v})),help(size.width+' × '+size.height+(size.limited?'（受浏览器画布上限限制）':''))));
 const bg=group('背景',menu('背景类型',[['solid','纯色'],['gradient','渐变'],['pattern','图案'],['photo','照片'],['transparent','透明']],w.background,v=>set({background:v})));
 if(w.background==='solid')bg.append(swatch('背景色',w.solid,v=>set({solid:v})));
 if(w.background==='gradient'){
  bg.append(row(...w.colors.map((s,i)=>swatch('颜色 '+(i+1),s,v=>set({colors:w.colors.map((x,j)=>j===i?v:x)})))),
  flag('径向渐变',w.radial,v=>set({radial:v})),slider('角度',w.angle,0,360,1,(v,e)=>liveEdit(()=>w.angle=v,e)));
 }
 if(w.background==='pattern')bg.append(menu('图案',[['ink','墨点'],['dot','波点'],['checker','棋盘'],['wave','波浪'],['stripe','条纹'],['grid','网格']],w.pattern,v=>set({pattern:v})),
  row(swatch('图案色',w.foreground,v=>set({foreground:v})),swatch('底色',w.patternBase,v=>set({patternBase:v}))),
  slider('图案大小',w.patternScale,.25,5,.05,(v,e)=>liveEdit(()=>w.patternScale=v,e)),btn('换一组图案',()=>set({seed:Math.floor(Math.random()*9999)})));
 if(w.background==='photo'){
  const f=make('input','',{type:'file',accept:'image/*','aria-label':'上传背景照片'});
  f.addEventListener('change',async()=>{try{const b=f.files?.[0];if(!b)return;if(b.size>24*1024*1024)throw Error('背景照片请小于 24 MB');const id=uuid();const im=await createImageBitmap(b);im.close();await binary(id,b);set({photo:id});}catch(e){error(e);}});
  bg.append(field('背景照片',f),slider('模糊',w.blur,0,32,1,(v,e)=>liveEdit(()=>w.blur=v,e)),slider('压暗',w.dim,0,.9,.02,(v,e)=>liveEdit(()=>w.dim=v,e)));
 }
 f.append(bg,group('锁屏预览',flag('显示锁屏叠层',w.lock,v=>set({lock:v})),flag('日期和时钟',w.clock,v=>set({clock:v})),flag('底部快捷图标',w.shortcuts,v=>set({shortcuts:v})),slider('时钟高度',w.clockHeight,.5,1.8,.05,(v,e)=>liveEdit(()=>w.clockHeight=v,e)),flag('将锁屏界面烘进图片',w.exportOverlay,v=>set({exportOverlay:v}))));
 return f;
}
const moves=[['orbit','环绕'],['arc','弧线'],['push','推近'],['pull','拉远'],['truck','横移'],['crane','升降'],['dolly','滑动变焦'],['spiral','螺旋']];
const poseKeys=()=>Object.fromEntries(doc.actors.filter(p=>p.kind==='character').map(p=>[p.id,{pose:p.pose||'rest',joints:copy(p.joints||{}),hands:copy(p.hands||{})}]));
function animationPanel(){
 const a=doc.animation, set=p=>change(()=>Object.assign(a,p));
 const f=group('相机动画',menu('运镜',moves,a.move,v=>set({move:v})),slider('时长（秒）',a.seconds,1,20,.5,(v,e)=>liveEdit(()=>a.seconds=v,e)),
 menu('帧率',[12,24,30,60].map(v=>[v,v+' fps']),a.fps,v=>set({fps:+v})),flag('循环',a.loop,v=>set({loop:v})),flag('平滑插值',a.smooth,v=>set({smooth:v})),
 row(btn(playing?'停止':'预览',()=>playing?stop():play()),btn('添加关键帧',()=>{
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
 const w={...doc.wallpaper};if(pass!=='color'){w.background='transparent';w.format='png';}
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
 if(format==='vrm'){const {exportVRM}=await import('../customizer-vrm.js');buffer=await exportVRM(model,a.name);}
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
 open('导出场景',group('图像和视频',row(btn('壁纸图片',run(()=>imageExport())),btn('场景视频',run(videoExport)),btn('分享上次导出',shareLast)),help('视频格式取决于浏览器（MP4 或 WebM）。网页版不能直接写入系统锁屏或生成 iOS Live Photo。')),
 group('参考图',row(...[['线稿','lineart'],['深度','depth'],['法线','normal'],['白模','clay']].map(([s,p])=>btn(s,run(()=>imageExport(p)))))),
 group('所选物件',row(...['glb','vrm','blend'].map((s,i)=>btn(['GLB','VRM','Blender'][i],run(()=>characterExport(s)))))));
}
try{
 stage=makeStage($('surface'),(c,end)=>{if(playing||busy)return;if(!end){lastCamera??=copy(doc);doc.camera=c;postpone();}else{if(lastCamera)push(lastCamera);lastCamera=null;doc.camera=c;save();}},
  select,(id,patch,end)=>{const a=doc.actors.find(x=>x.id===id);if(a)liveEdit(()=>Object.assign(a,patch),end);});
 stage.setCamera(doc.camera);
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe($('stage-box'));
}catch(e){note('当前浏览器无法开启 WebGL。请在支持硬件加速的浏览器中重试，项目和设置仍可打开。');}
$('retry-scene').addEventListener('click',()=>{stage?.retry();void buildScene();});
$('projects').addEventListener('click',projectList);$('download').addEventListener('click',exportMenu);
$('add-spl3').addEventListener('click',()=>{try{addCharacter('spl3');}catch(e){error(e);}});$('add-raiders').addEventListener('click',()=>{try{addCharacter('raiders');}catch(e){error(e);}});
$('open-library').addEventListener('click',library);$('import-model').addEventListener('change',e=>{void importModel(e.target.files?.[0]).catch(error);e.target.value='';});
$('duplicate').addEventListener('click',()=>{try{duplicate();}catch(e){error(e);}});$('rename').addEventListener('click',rename);$('remove').addEventListener('click',remove);
$('undo').addEventListener('click',()=>replace(past,future));$('redo').addEventListener('click',()=>replace(future,past));$('fit').addEventListener('click',()=>stage?.frame());
$('axis').addEventListener('change',e=>stage?.mode(tool,e.target.value));
for(const b of document.querySelectorAll('[data-tool]'))b.addEventListener('click',()=>{
 tool=b.dataset.tool;stage?.mode(tool,$('axis').value);for(const x of document.querySelectorAll('[data-tool]'))x.setAttribute('aria-pressed',String(x===b));if(tool!=='view'){view='actor';refresh();}
});
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{view=b.dataset.tab;refresh();});
$('fullscreen').addEventListener('click',async()=>{
 const el=$('stage-panel');if(document.fullscreenElement){await document.exitFullscreen();return;}
 if(el.classList.contains('sb-immersive')){el.classList.remove('sb-immersive');return;}
 try{if(!el.requestFullscreen)throw Error();await el.requestFullscreen();}catch{el.classList.add('sb-immersive');}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('stage-panel').classList.contains('sb-immersive'))$('stage-panel').classList.remove('sb-immersive');
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea,select,[contenteditable]')){e.preventDefault();e.shiftKey?replace(future,past):replace(past,future);}
});
window.addEventListener('pagehide',save);
setInterval(()=>{const s=lockStrings();$('lock-date').textContent=s.day;$('lock-time').textContent=s.time;},30000);
refresh();updateWallpaper();if(stage)void buildScene({fit:!hadSaved});
