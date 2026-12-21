import {presetName} from '../background-presets.mjs';
export const games={spl2:'喷2',spl3:'喷3',raiders:'涂击队',phantom:'秩序'};
export const sections={characters:'角色',enemies:'敌人',accessories:'配件',props:'杂物',decor:'装饰',weapons:'武器',skills:'技能',scenes:'场景',maps:'地图'};
export function modelSections(game){
 return Object.entries(sections).filter(([key])=>game==='spl2' ? key!=='decor' : key!=='enemies'&&key!=='accessories');
}
// Ratios are ordered from tall to wide. Old device canvases keep their exact pixel dimensions.
export const sizes={
 '9:21':[1080,2520],'9:16':[1080,1920],'2:3':[1080,1620],'3:4':[1080,1440],'4:5':[1080,1350],
 '1:1':[1600,1600],
 '5:4':[1350,1080],'4:3':[1440,1080],'3:2':[1620,1080],'16:9':[1920,1080],'21:9':[2520,1080]
};
const deviceSizes={phone:[1206,2622],air:[1260,2736],max:[1320,2868],pad:[2064,2752],mini:[1488,2266]};
const oldRatios={portrait:'9:16',wide:'16:9',square:'1:1'};
export const lights={
 studio:{sky:'#ffffff',ground:'#717688',ambient:2.35,key:2.6,keyColor:'#ffffff',azimuth:32,elevation:42,fill:1.1,fillColor:'#b0c7ff',rim:.32,rimColor:'#ffffff',rimAzimuth:155,rimElevation:32,exposure:1,shadow:true,shadowOpacity:.29,softness:.5,tone:'neutral'},
 soft:{ambient:3.05,key:1.15,fill:1.55,shadowOpacity:.16,softness:.9},
 sunset:{sky:'#ffdbac',ground:'#654768',keyColor:'#ffd197',fillColor:'#b5abff',rimColor:'#ffa65c',ambient:1.7,key:3.2,rim:.9,elevation:22},
 neon:{sky:'#acaeff',ground:'#3b254d',keyColor:'#ff5196',fillColor:'#6de8fc',rimColor:'#6e8bff',ambient:1.12,key:2.5,fill:2,rim:2},
 daylight:{sky:'#c8ddff',ground:'#888875',ambient:2.45,key:3.2,shadowOpacity:.4,elevation:58},
 dramatic:{ambient:.8,key:3.7,fill:.4,rim:1.4,shadowOpacity:.46,softness:.22},
 flat:{ambient:3.6,key:.8,fill:.7,shadow:false}
};
export const limits={actors:24,projects:30,keys:40,dimension:8192,area:33_500_000};
export const uuid=()=>globalThis.crypto.randomUUID();
export const copy=value=>JSON.parse(JSON.stringify(value));
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const num=(x,lo,hi,fallback)=>Number.isFinite(+x)&&x!==null&&x!==''?clamp(+x,lo,hi):fallback;
export const HEX=/^#[0-9a-f]{6}$/i;
const text=(s,n)=>typeof s==='string'?s.slice(0,n):'';
const color=(v,f)=>HEX.test(v)?v:f;
const tuple=(x,f)=>Array.isArray(x)&&x.length===3?x.map((v,i)=>num(v,-3000,3000,f[i])):[...f];
export const initialCamera={position:[.25,1.03,3.8],target:[0,.65,0],fov:34,locked:false};
export const initialWallpaper={preset:'9:16',width:1600,height:2000,scale:1,quality:'standard',format:'png',background:'transparent',solid:'#191a32',colors:['#1e2b53','#685a95','#d9969a'],angle:135,radial:false,pattern:'ink',foreground:'#f6dfed',patternBase:'#276d79',patternScale:1,seed:7,photo:null,blur:0,dim:0};
export function actor(game,name,x=0){return {id:uuid(),kind:'character',game,name,state:{},pose:'stand',x,y:0,z:0,rotation:0,pitch:0,roll:0,scale:1,hidden:false,anchored:false,joints:{},hands:{},attach:null,ownLight:null};}
export function project(name='未命名场景',withActor=true){return {id:uuid(),name,updated:Date.now(),actors:withActor?[actor('spl3','角色 1')]:[],selected:null,camera:copy(initialCamera),lighting:{...lights.studio,preset:'studio'},wallpaper:copy(initialWallpaper)};}
export function transform(a){return {x:num(a.x,-500,500,0),y:num(a.y,-500,500,0),z:num(a.z,-500,500,0),rotation:num(a.rotation,-1440,1440,0),pitch:num(a.pitch,-180,180,0),roll:num(a.roll,-180,180,0),scale:num(a.scale,.03,20,1)};}
export function camera(raw={}){return {position:tuple(raw.position,initialCamera.position),target:tuple(raw.target,initialCamera.target),fov:num(raw.fov,12,90,34),locked:!!raw.locked};}
export function swapFrame({preset,width,height}){
 return preset==='custom'?{width:height,height:width}:{preset:preset.split(':').reverse().join(':')};
}
function readFrame(w){
 const id=typeof w.preset==='string'?w.preset:'';
 const key=Object.hasOwn(oldRatios,id)?oldRatios[id]:id;
 const legacy=Object.hasOwn(deviceSizes,key)?deviceSizes[key]:null;
 const preset=legacy||key==='custom'?'custom':Object.hasOwn(sizes,key)?key:initialWallpaper.preset;
 const [width,height]=legacy||[num(w.width,64,limits.dimension,initialWallpaper.width),num(w.height,64,limits.dimension,initialWallpaper.height)];
 const frame={preset,width,height};
 if(w.landscape)Object.assign(frame,swapFrame(frame));
 return frame;
}
export function outputSize(w){
 const frame=readFrame(w);
 const [width,height]=sizes[frame.preset]||[frame.width,frame.height],scale=num(w.scale,.5,4,1);
 const limit=Math.min(scale,limits.dimension/Math.max(width,height),Math.sqrt(limits.area/(width*height)));
 return {width:Math.floor(width*limit),height:Math.floor(height*limit),limited:limit<scale-.001};
}
function light(raw={}){
 const v={...lights.studio};
 for(const k of ['sky','ground','keyColor','fillColor','rimColor'])v[k]=color(raw[k],v[k]);
 for(const k of ['ambient','key','fill','rim','exposure'])v[k]=num(raw[k],0,12,v[k]);
 for(const k of ['azimuth','rimAzimuth'])v[k]=num(raw[k],-360,360,v[k]);
 for(const k of ['elevation','rimElevation'])v[k]=num(raw[k],-85,85,v[k]);
 for(const k of ['shadowOpacity','softness'])v[k]=num(raw[k],0,1,v[k]);
 v.shadow=raw.shadow!==false;v.tone=['neutral','linear','aces','agx'].includes(raw.tone)?raw.tone:'neutral';
 v.preset=Object.hasOwn(lights,raw.preset)?raw.preset:'studio';return v;
}
export function normalizeProject(input){
 if(!input||typeof input!=='object'||!Array.isArray(input.actors))throw Error('不是有效的场景项目');
 const p=project(text(input.name,60)||'未命名场景',false);p.id=text(input.id,90)||p.id;p.updated=num(input.updated,0,Date.now(),p.updated);
 const used=new Set();
 for(const a of input.actors.slice(0,limits.actors)){
  if(!a||typeof a!=='object')continue;
  const kind=['prop','import'].includes(a.kind)?a.kind:'character';
  // Old projects stored the Octo Expansion assembly in the Splatoon 3 catalog.
  const moved=kind==='prop'&&a.game==='spl3'&&a.section==='characters'&&a.itemId==='agent8-octo-expansion';
  const game=moved?'spl2':Object.hasOwn(games,a.game)?a.game:'spl3';
  if(kind==='character'&&game==='phantom')continue;
  const id=text(a.id,90);if(!id||used.has(id))continue;used.add(id);
  if(kind==='prop'&&(!modelSections(game).some(([key])=>key===a.section)||!text(a.itemId,220)))continue;
  if(kind==='import'&&!text(a.assetId,100))continue;
  const st=Object.fromEntries(Object.entries(a.state||{}).filter(([k,v])=>/^[\w-]{1,50}$/.test(k)&&!['constructor','__proto__','prototype'].includes(k)&&['number','string','boolean'].includes(typeof v)).slice(0,60));
  const joints=Object.fromEntries(Object.entries(a.joints||{}).slice(0,320).map(([k,v])=>[text(k,90),tuple(v,[0,0,0])]));
  p.actors.push({id,kind,game,name:text(a.name,72)||'物件',...transform(a),state:st,pose:text(a.pose,110)||'rest',weapon:text(a.weapon,180),hidden:!!a.hidden,anchored:!!a.anchored,itemId:text(a.itemId,220),section:text(a.section,30),assetId:text(a.assetId,100),joints,hands:{left:text(a.hands?.left,14),right:text(a.hands?.right,14)},attach:a.attach&&typeof a.attach==='object'?{to:text(a.attach.to,90),bone:text(a.attach.bone,90)}:null,ownLight:a.ownLight?light(a.ownLight):null});
 }
 p.selected=p.actors.find(a=>a.id===input.selected)?.id||p.actors[0]?.id||null;
 p.camera=camera(input.camera);p.lighting=light(input.lighting);
 const w=input.wallpaper||{},v=p.wallpaper;
 for(const k of ['solid','foreground','patternBase'])v[k]=color(w[k],v[k]);
 v.colors=v.colors.map((s,i)=>color(w.colors?.[i],s));
 Object.assign(v,readFrame(w));
 for(const [k,a,b] of [['scale',.5,4],['angle',0,360],['patternScale',.25,5],['seed',0,9999],['blur',0,32],['dim',0,.9]])v[k]=num(w[k],a,b,v[k]);
 v.radial=!!w.radial;
 for(const [k,options] of [['quality',['draft','standard','high','ultra']],['background',['nso','solid','gradient','pattern','photo','transparent']],['format',['png','jpeg']],['pattern',['ink','dot','checker','wave','stripe','grid']]])if(options.includes(w[k]))v[k]=w[k];
 if(presetName(w.nso))v.nso=w.nso;
 else if(v.background==='nso')v.background='transparent';
 v.photo=text(w.photo,100)||null;
 // Old files may still contain authored keyframes. Preserve them on save only.
 const a=input.animation;
 if(!Array.isArray(a?.keys)||!a.keys.length)return p;
 p.animation={};
 if(['orbit','arc','push','pull','truck','crane','dolly','spiral'].includes(a.move))p.animation.move=a.move;
 p.animation.seconds=num(a.seconds,1,20,4);p.animation.fps=num(a.fps,12,60,30);p.animation.loop=a.loop!==false;p.animation.smooth=a.smooth!==false;
 p.animation.keys=a.keys.slice(0,limits.keys).filter(k=>k&&typeof k==='object').map(k=>({id:text(k.id,90)||uuid(),hold:num(k.hold,.1,15,1),camera:camera(k.camera),actors:Object.fromEntries(Object.entries(k.actors||{}).filter(([id])=>used.has(id)).map(([id,v])=>[id,transform(v||{})])),poses:Object.fromEntries(Object.entries(k.poses||{}).filter(([id,v])=>used.has(id)&&v&&typeof v==='object').map(([id,v])=>[id,{pose:text(v.pose,110)||'rest',joints:Object.fromEntries(Object.entries(v.joints||{}).slice(0,100).map(([key,val])=>[text(key,90),tuple(val,[0,0,0])])),hands:{left:text(v.hands?.left,14),right:text(v.hands?.right,14)}}]))}));
 return p;
}
const key='ink-scene-builder-projects-v1';
export function readProjects(){try{const p=JSON.parse(localStorage.getItem(key));return {current:p.current,projects:p.projects.slice(0,limits.projects).map(normalizeProject)};}catch{return {current:null,projects:[]};}}
export function saveProjects(data){localStorage.setItem(key,JSON.stringify(data));}
// Some WebKit private windows can store bytes in IndexedDB but not Blobs.
// Keep existing Blob records readable, including the {stamp,blob} preview cache.
let storeFileBytes=false;
function fileRecord(value){
 const file=value?.blob??value;
 if(!(file?.fileBytes instanceof ArrayBuffer))return value;
 const options={type:file.type};
 const blob=file.name?new File([file.fileBytes],file.name,options):new Blob([file.fileBytes],options);
 return file===value?blob:{...value,blob};
}
function access(db,id,value){
 return new Promise((ok,fail)=>{
  const tx=db.transaction('files',value===undefined?'readonly':'readwrite'),files=tx.objectStore('files');
  const req=value===undefined?files.get(id):value===null?files.delete(id):files.put(value,id);
  tx.oncomplete=()=>ok(req.result);
  // A bubbling request error can arrive before tx.error has been set.
  tx.onabort=()=>fail(tx.error||req.error||Error('storageError'));
 });
}
export async function binary(id,value){
 const db=await new Promise((ok,fail)=>{const req=indexedDB.open('ink-scene-files-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});
 try{
  if(value===undefined)return fileRecord(await access(db,id));
  const file=value?.blob??value;
  if(!(file instanceof Blob))return await access(db,id,value);
  if(!storeFileBytes){
   try{return await access(db,id,value);}
   catch(e){if(!['UnknownError','DataCloneError'].includes(e.name))throw e;}
  }
  const saved={fileBytes:await file.arrayBuffer(),type:file.type,name:file.name};
  const result=await access(db,id,file===value?saved:{...value,blob:saved});
  storeFileBytes=true;
  return result;
 }finally{db.close();}
}
