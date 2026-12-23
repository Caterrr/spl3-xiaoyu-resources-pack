import {propPool} from './prop-pool.mjs';
import {clone as cloneProp} from '../vendor/three/examples/jsm/utils/SkeletonUtils.js';
import {parsePreview,useSlices} from '../model-preview.mjs';
import {frameDistance} from './framing.mjs';
import {disposeModel as dispose} from '../model-disposal.mjs';
import {studioShadows} from '../studio-shadows.mjs';
import {weaponModel,weaponFill,selection} from '../weapon-forms.js';
import {propInk} from '../weapon-ink/character.mjs';
import {readHeadgearAdjustment,hideHairIndex,hideEarsIndex} from '../customizer-headgear-adjustment.js';
import {inkChanged} from '../hair-gradient-control.js';
import * as T from 'three';
import {createPoseRig,poseTargets} from './pose-rig.mjs';
import {poseOverlay} from './pose-overlay.mjs';
import {OrbitControls} from '../vendor/three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {loadProfile} from '../look-profiles.js';
import {loadModelFile} from '../model-files.js';
import {createWeaponMount} from '../pose-weapons.js';
import {binary,camera,clamp,outputSize,transform} from './project.mjs';
import {sceneModelIndex} from '../catalog-visibility.mjs';
import {catalogCache,catalogData} from '../catalog-data.mjs';
const base=document.querySelector('meta[name=resource-base]').content;
const rads=x=>T.MathUtils.degToRad(x);
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r));
export const resource=path=>new URL(path,path?.startsWith('/spl3-xiaoyu-resources-pack/')?location.href:base).href;
const catalog=catalogCache(async(game,section)=>{
 const part=(game==='spl3'||game==='spl2')&&section==='skills'?'sub-special':section;
 const {items}=await catalogData(game,part);
 return sceneModelIndex(items);
});
export async function listModels(game,section){return (await catalog(game,section)).choices;}
export async function findItem(a){const item=(await catalog(a.game,a.section)).byId.get(a.itemId);if(!item)throw Error('资源库里找不到这个模型');return item;}
function fitOnGround(root,size,center=true){
 root.updateMatrixWorld(true);const b=new T.Box3().setFromObject(root),v=b.getSize(new T.Vector3());
 if(!Number.isFinite(v.x+v.y+v.z)||Math.max(v.x,v.y,v.z)===0)throw Error('模型没有可显示的几何');
 const factor=size/Math.max(v.x,v.y,v.z);root.scale.multiplyScalar(factor);
 const point=b.getCenter(new T.Vector3()).multiplyScalar(factor);
 if(center)root.position.x-=point.x,root.position.z-=point.z;
 root.position.y-=b.min.y*factor;
}
export function makeStage(surface,onCamera,onSelect,onTransform,onJoint,onSample,onRestore){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 const canvas=renderer.domElement;canvas.setAttribute('aria-label','三维场景，可用视图工具旋转或移动物件');canvas.tabIndex=0;surface.append(canvas);
 const borrowProp=propPool(cloneProp,dispose);
 // Retain only the verified compressed source for active streamed props.
 // Rebuild from it without a network request if the GPU loses its context.
 const streams=new Map();
 let contextVersion=0;
 function lost(){
  contextVersion++;
  for(const e of current.values()){
   const backup=streams.get(e.loadingKey)||streams.get(e.item?.glbSha256);
   if(!backup)continue;
   e.backup=backup;
   e.abort?.abort();releaseContents(e);e.code=null;e.ready=false;
  }
 }
 function restore(){
  if(onRestore)void onRestore();
  else void sync([...current.values()].map(e=>e.spec));
 }
 canvas.addEventListener('webglcontextlost',lost);
 canvas.addEventListener('webglcontextrestored',restore);
 const scene=new T.Scene(),root=new T.Group(),current=new Map();scene.add(root);
 const cam=new T.PerspectiveCamera(34,1,.01,2000);cam.position.set(.25,1.03,3.8);
 const orbit=new OrbitControls(cam,canvas);orbit.target.set(0,.65,0);orbit.enableDamping=false;orbit.minDistance=.05;orbit.maxDistance=800;
 const hemi=new T.HemisphereLight(),key=new T.DirectionalLight(),fill=new T.DirectionalLight(),rim=new T.DirectionalLight();
 scene.add(hemi,key,key.target,fill,fill.target,rim,rim.target);key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.018;key.shadow.bias=-.0004;
 const floor=new T.Mesh(new T.PlaneGeometry(1000,1000),new T.ShadowMaterial({opacity:.3,depthWrite:false}));floor.rotation.x=-Math.PI/2;floor.position.y=-.006;floor.receiveShadow=true;scene.add(floor);
 const selectedBox=new T.BoxHelper(new T.Object3D(),document.documentElement.style.getPropertyValue('--site-accent'));selectedBox.visible=false;scene.add(selectedBox);
 const directions={x:new T.Vector3(1,0,0),y:new T.Vector3(0,1,0),z:new T.Vector3(0,0,1)};
 const gizmo=new T.Group(), arrows={};
 for(const [axis,color] of Object.entries({x:0xff5e60,y:0x72e27c,z:0x6398ff})){
  const arrow=new T.ArrowHelper(directions[axis],new T.Vector3(),1,color,.23,.16);arrow.userData.axis=axis;
  for(const obj of [arrow.line,arrow.cone]){obj.material.depthTest=false;obj.renderOrder=900;}
  arrows[axis]=arrow;gizmo.add(arrow);
 }
 gizmo.visible=false;scene.add(gizmo);
 let selected=null,tool='view',axis='free',locked=false,active=null,suppressed=false,exporting=false,generation=0;
 // A discarded build may still be decoding while the current scene is ready.
 function loading(){
  let count=0;
  for(const e of current.values())if(e.pending)count++;
  return count;
 }
 // Keep long tentacles out of the isolated hand view. The scene itself,
 // project cards and downloads always use the selected outfit's visibility.
 function renderEditor(){
  const rig=focus?.hand&&current.get(selected)?.puppet;
  const head=rig?.get?.('Head');
  if(!head||!rig.hairMeshes.size){renderer.render(scene,cam);return;}
  const size=rig.character.getWorldScale(new T.Vector3()).x;
  const inView=head.getWorldPosition(new T.Vector3()).project(cam);
  const zoomedOut=cam.position.distanceTo(orbit.target)*Math.tan(rads(cam.fov)/2)>.39*size;
  if(zoomedOut||Math.max(Math.abs(inView.x),Math.abs(inView.y),Math.abs(inView.z))<=1.1){
   renderer.render(scene,cam);return;
  }
  const visible=[...rig.hairMeshes].filter(m=>m.visible);
  try{
   for(const m of visible)m.visible=false;
   renderer.render(scene,cam);
  }finally{for(const m of visible)m.visible=true;}
 }
 const draw=()=>{
  if(exporting||renderer.getContext().isContextLost())return;
  const entry=current.get(selected);
  if(selectedBox.visible)selectedBox.update();
  gizmo.visible=!!entry?.ready&&entry.wrapper.visible&&!entry.spec.anchored&&tool==='move';
  if(gizmo.visible){
   const box=bounds(selected), size=box.getSize(new T.Vector3());
   gizmo.position.set((box.min.x+box.max.x)/2,box.min.y+size.y*.49,(box.min.z+box.max.z)/2);
   const len=clamp(cam.position.distanceTo(gizmo.position)*.16,.25,24);
   for(const [k,arrow] of Object.entries(arrows)){arrow.visible=axis==='free'||axis===k;arrow.setLength(len,len*.27,len*.18);}
  }
  renderEditor();overlay.paint();
 };
 function updateSelectionColor({detail}){
  selectedBox.material.color.set(detail.color);
  if(selectedBox.visible)draw();
 }
 window.addEventListener('site-theme-change',updateSelectionColor);
 let focus=null;
 const snapCamera=()=>({position:cam.position.toArray(),target:orbit.target.toArray(),fov:cam.fov,locked});
 orbit.addEventListener('change',()=>{if(!suppressed&&!exporting){draw();if(!focus)onCamera?.(snapCamera(),false);}});
 orbit.addEventListener('end',()=>{if(!suppressed&&!exporting&&!focus)onCamera?.(snapCamera(),true);});
 function setCamera(value,temporary=false){if(!temporary)focus=null;const a=camera(value);suppressed=true;cam.position.fromArray(a.position);orbit.target.fromArray(a.target);cam.fov=a.fov;cam.updateProjectionMatrix();locked=a.locked;orbit.enabled=!locked&&(tool==='pose'||tool==='view'&&['free','rotate'].includes(axis));orbit.update();suppressed=false;draw();}
 function resize(w,h){if(w<2||h<2)return;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();draw();}
 function mark(id,which=tool){
  const changed=selected!==id;
  if(changed){overlay.cancel();unfocus();}
  selected=id;const entry=current.get(id);selectedBox.visible=!!entry?.ready&&entry.wrapper.visible&&which==='move';
  if(selectedBox.visible)selectedBox.setFromObject(entry.wrapper);
  if(changed&&tool==='pose')frameJoints();
  draw();
 }
 function mode(which,lane){
  const entering=which==='pose'&&tool!=='pose';
  if(which!=='pose'){overlay.cancel();unfocus();canvas.removeAttribute('data-over-joint');}
  tool=which;axis=lane;surface.dataset.tool=tool;
  orbit.enabled=!locked&&(which==='pose'||which==='view'&&['free','rotate'].includes(axis));
  orbit.enableRotate=true;orbit.enablePan=axis==='free';orbit.enableZoom=axis==='free';mark(selected);
  if(entering)frameJoints();
 }
 function bounds(id){
  const b=new T.Box3(), entry=id&&current.get(id);
  if(id&&entry?.ready)b.expandByObject(entry.wrapper);
  else for(const e of current.values())if(e.ready&&e.wrapper.visible)b.expandByObject(e.wrapper);
  if(b.isEmpty()||!Number.isFinite(b.min.y))b.set(new T.Vector3(-.4,0,-.3),new T.Vector3(.4,1.4,.3));return b;
 }
 function frame(kind='full',id){
  if(focus)unfocus();
  const b=bounds(id),center=b.getCenter(new T.Vector3()),v=b.getSize(new T.Vector3()),keep=kind==='half'?.54:kind==='close'?.31:1;
  if(keep<1){center.y=b.max.y-v.y*keep*.47;v.y*=keep;v.x*=keep+.17;}
  const distance=keep===1?frameDistance(v,cam):
   Math.max(v.y,v.x/Math.max(.25,cam.aspect),.35)*.57/Math.tan(rads(cam.fov)/2)+v.z*.3;
  const direction=cam.position.clone().sub(orbit.target).normalize();
  setCamera({...snapCamera(),position:center.clone().addScaledVector(direction.lengthSq()>.5?direction:new T.Vector3(.1,0,1).normalize(),distance).toArray(),target:center.toArray()});
  onCamera?.(snapCamera(),true);
 }
 function pointLight(l,target,a,e,d){l.target.position.copy(target);l.position.copy(target).add(new T.Vector3(Math.sin(rads(a))*Math.cos(rads(e)),Math.sin(rads(e)),Math.cos(rads(a))*Math.cos(rads(e))).multiplyScalar(d));}
 function setupLight(l){
  const b=bounds(),target=b.getCenter(new T.Vector3()),r=Math.min(100,Math.max(3,b.getSize(new T.Vector3()).length()*.64));
  hemi.color.set(l.sky);hemi.groundColor.set(l.ground);hemi.intensity=l.ambient;
  key.color.set(l.keyColor);key.intensity=l.key;fill.color.set(l.fillColor);fill.intensity=l.fill;rim.color.set(l.rimColor);rim.intensity=l.rim;
  pointLight(key,target,l.azimuth,l.elevation,r*2);pointLight(fill,target,l.azimuth-95,25,r*2);pointLight(rim,target,l.rimAzimuth,l.rimElevation,r*2);
  Object.assign(key.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.05,far:r*5});key.shadow.camera.updateProjectionMatrix();key.shadow.radius=1+l.softness*6;
  key.castShadow=l.shadow;floor.visible=l.shadow&&![...current.values()].some(x=>x.ready&&x.wrapper.visible&&['maps','scenes'].includes(x.spec.section));floor.material.opacity=l.shadowOpacity;
  renderer.toneMapping={linear:T.LinearToneMapping,neutral:T.NeutralToneMapping,aces:T.ACESFilmicToneMapping,agx:T.AgXToneMapping}[l.tone]??T.NeutralToneMapping;
  renderer.toneMappingExposure=l.exposure;draw();
 }
 function releaseContents(e){
  // Props attached to a bone are independent entries and may still be in use.
  for(const child of current.values()){
   if(child.attachedFrom&&e.wrapper.getObjectById(child.attachedFrom.id)){
    root.add(child.wrapper);child.attachedFrom=null;
   }
  }
  e.held?.clear();e.puppet?.gaze?.blink?.dispose();
  for(const old of [...e.wrapper.children]){
   old.removeFromParent();
   if(old!==e.shared?.scene)dispose(old,true);
  }
  e.shared?.release();e.shared=null;
 }
 function remove(e){
  e.gen++;e.abort?.abort();
  releaseContents(e);
  e.wrapper.removeFromParent();if(e.extra)scene.remove(e.extra);
 }
 function apply(e,a){
  const v=transform(a),outer=e.wrapper;
  const bone=a.attach&&current.get(a.attach.to)?.made?.rig?.getObjectByName(a.attach.bone);
  if(bone&&e.kind!=='character'&&outer.parent!==bone){bone.add(outer);e.attachedFrom=bone;}
  else if(!bone&&outer.parent!==root){root.add(outer);e.attachedFrom=null;}
  outer.position.set(v.x,v.y,v.z);outer.rotation.set(rads(v.pitch),rads(v.rotation),rads(v.roll),'YXZ');outer.scale.setScalar(v.scale);outer.visible=!a.hidden;outer.updateMatrixWorld(true);
 }
 function extraLight(e,l){
  if(e.extra){scene.remove(e.extra);e.extra=null;}
  if(!l||!e.ready||!e.wrapper.visible||[...current.values()].filter(a=>a.extra).length>=5)return;
  const center=new T.Box3().setFromObject(e.wrapper).getCenter(new T.Vector3());
  const group=new T.Group(),l1=new T.PointLight(l.keyColor,l.key*2.2,2.5),l2=new T.PointLight(l.rimColor,l.rim*2.2,2.5);
  l1.position.copy(center).add(new T.Vector3(Math.sin(rads(l.azimuth))*.85,Math.sin(rads(l.elevation))*.85,Math.cos(rads(l.azimuth))*.85));
  l2.position.copy(center).add(new T.Vector3(-.6,1,-.65));group.add(l1,l2);e.extra=group;scene.add(group);
 }
 async function build(e,a){
  ++e.gen;e.abort?.abort();e.abort=new AbortController();
  const signal=e.abort.signal,backup=e.backup;
  e.backup=null;
  let weaponAsset,actual,shared,made,held,item,profile,pose,puppet,installed=false;
  try{
   if(a.kind==='character'){
    profile=await loadProfile(a.game);
    signal.throwIfAborted();
    made=await profile.core.assemble(profile.catalog,profile.core.normalize(a.state,profile.catalog),()=>signal.aborted);
    actual=made.character;
    signal.throwIfAborted();
    pose=a.pose&&a.pose!=='rest'?await profile.core.loadPreviewPose(a.pose):null;
    signal.throwIfAborted();
    puppet=createPoseRig(made,()=>profile.core.setPreviewPose(made,pose,false));
    syncVisibility(puppet,profile,made.state);
    if(a.weapon&&a.pose!=='rest'){
     held=createWeaponMount();
     signal.addEventListener('abort',held.clear,{once:true});
     try{await held.set(made,a.pose,a.weapon);}
     finally{signal.removeEventListener('abort',held.clear);}
    }
   }else{
    let file;
    if(a.kind==='import'){
     file=await binary(a.assetId);
     if(!file)throw Error('本地导入文件不在当前浏览器');
    }else{
     item=await findItem(a);
     signal.throwIfAborted();
     if(a.section==='weapons'){
      weaponAsset=await weaponModel(item,selection(a.weapon).form,signal);
      file=weaponAsset.blob;
     }else if(a.kind==='prop'&&item.glbSha256&&!item.nativeBombMotions&&!item.studioReflection&&
              !item.surfaceProfile&&!item.eyeProfile&&!item.rasterProfile){
      e.loadingKey=item.glbSha256;
      shared=await borrowProp(item.glbSha256,signal,async sharedSignal=>{
       const key=item.glbSha256;
       const blob=backup?.key===key?backup.blob:await loadModelFile(item,'glb',{signal:sharedSignal});
       sharedSignal.throwIfAborted();
       if(useSlices(item,a.section)){
        streams.set(key,{key,blob});
        sharedSignal.addEventListener('abort',()=>streams.delete(key),{once:true});
       }
       const {asset,streamed}=await parsePreview(new GLTFLoader(),blob,item,a.section,sharedSignal,renderer);
       if(!streamed&&!sharedSignal.aborted)streams.delete(key);
       return asset.scene;
      });
     }else file=await loadModelFile(item,'glb',{signal});
    }
    const {asset,data}=shared?{asset:shared}:await parsePreview(new GLTFLoader(),file,item,a.section,signal);
    actual=asset.scene;
    signal.throwIfAborted();
    if(item?.nativeBombMotions)(await import('../bomb-motion.mjs')).restPose(T,asset);
    if(a.section==='weapons')weaponFill(actual,selection(a.weapon).light);
    if(item?.studioReflection){
     const {studioReflection}=await import('../studio-reflection.mjs');
     await studioReflection(actual,item.studioReflection,signal,item.previewCamera?.environment).catch(()=>{});
    }
    if(item?.surfaceProfile==='spl3-showcase'){
     const {applyShowcase}=await import('../showcase.mjs');
     await applyShowcase(actual,data,signal);
    }
    if(item?.eyeProfile==='spl2-eye-highlight-v1'){
     const {applyNpcEyes,sceneEyeMaterials}=await import('../npc-eyes.mjs');
     await applyNpcEyes(sceneEyeMaterials(actual),data,signal);
    }
    if(item?.rasterProfile==='spl2-additive-lens'||item?.rasterProfile==='spl2-depth'){
     const {applyLayoutBlend}=await import('../layout-materials.mjs');
     actual.traverse(node=>{
      if(node.isMesh)for(const material of [].concat(node.material))applyLayoutBlend(material);
     });
    }
    if(weaponAsset){
     weaponAsset.paint=propInk(asset,weaponAsset,signal);
     await weaponAsset.paint(selection(a.weapon).ink);
    }
    fitOnGround(actual,['scenes','maps'].includes(a.section)?8:1.15);
   }
   signal.throwIfAborted();
   actual.traverse(obj=>studioShadows(obj,true,true));
   releaseContents(e);
   e.wrapper.add(actual);Object.assign(e,{made,puppet,held,item,shared,weaponAsset,weapon:a.weapon,profile,pose,ready:true,error:null});
   installed=true;
   if(puppet)updateJoints(e,e.spec);
  }catch(err){
   if(!signal.aborted)e.error=err.message||'模型加载失败';
  }finally{
   if(e.abort.signal===signal)e.loadingKey=null;
   if(!installed){
    if(e.abort.signal===signal)e.abort.abort();
    held?.clear();puppet?.gaze?.blink?.dispose();
    if(shared)shared.release();else dispose(actual,true);
   }
  }
 }
 const modelCode=a=>JSON.stringify([a.kind,a.game,a.itemId,a.assetId,a.state,a.pose,a.weapon]);
 function previewWeapon(id,hex){
  const e=current.get(id);
  if(!e||e.pending||e.error)return;
  if(e.weaponAsset)e.weaponAsset.paint(hex).then(draw,()=>{}); // Committing reports a failed mask load.
  else if(e.held){e.held.preview(hex);draw();}
 }
 function canRecolor(e,a){
  if((!e.held&&!e.weaponAsset)||e.pending||e.error||e.code!==modelCode({...a,weapon:e.weapon}))return false;
  const key=e.weaponAsset?'prop/'+a.game+'/'+a.itemId:'';
  const last=selection(e.weapon||key),next=selection(a.weapon||key);
  return next.key===last.key&&next.form===last.form&&next.light===last.light;
 }
 async function recolor(e,a){
  const version=e.gen;
  e.weapon=a.weapon;
  try{
   if(e.weaponAsset)await e.weaponAsset.paint(selection(a.weapon).ink);
   else await e.held.set(e.made,a.pose,a.weapon);
  }catch(err){if(e.gen===version&&err.name!=='AbortError')e.error=err.message||'武器改色失败';}
 }
 const jointCode=a=>JSON.stringify([a.joints,a.hands]);
 function updateJoints(e,a){
  e.puppet.apply(a.joints,a.hands);e.puppet.refreshBounds();e.jointCode=jointCode(a);
 }
 function syncVisibility(rig,{core,catalog},state){
  const rules=core.headgearRules(catalog,state);
  const settings=readHeadgearAdjustment(state.headgearAdjustment,core.headgearAdjustmentKey(catalog,state));
  rig.visibility(rules.hideHair||settings[hideHairIndex],rules.hideEars||settings[hideEarsIndex]);
 }
 function updateAppearance(a,state){
  const e=current.get(a.id);
  if(!e?.made||e.pending||e.error)return;
  const {made,profile:{core}}=e,previous=made.state;
  if(inkChanged(previous,state))core.tintCharacter(made.tints,state);
  if(previous.eye!==state.eye){
   const gaze=e.puppet.gaze;
   gaze?.blink?.restore();core.setEye(made,state.eye);gaze?.apply(e.puppet.resolveLook(a.joints));
  }
  if(previous.skinColor!==state.skinColor||previous.skinPreset!==state.skinPreset)core.setSkinColor(made.skin,state.skinColor,state.skinPreset);
  if(previous.headgearAdjustment!==state.headgearAdjustment){
   made.adjustHeadgear(state.headgearAdjustment);
   syncVisibility(e.puppet,e.profile,state);
  }
  made.state={...state};e.code=modelCode(a);draw();
 }
 async function sync(actors){
  overlay.cancel();
  const turn=++generation,desired=new Set(actors.map(a=>a.id));
  for(const [id,e] of current)if(!desired.has(id)){remove(e);current.delete(id);}
  const work=[];
  for(const a of actors){
   let e=current.get(a.id);
   if(!e){e={wrapper:new T.Group(),gen:0,ready:false,kind:a.kind};e.wrapper.userData.sceneId=a.id;current.set(a.id,e);root.add(e.wrapper);}
   const code=modelCode(a);
   e.spec=a;
   if(e.code!==code){
    const paint=canRecolor(e,a);
    e.code=code;
    const pending=e.pending=paint?recolor(e,a):build(e,a);
    void pending.finally(()=>{if(e.pending===pending)e.pending=null;});
   }
   if(e.pending)work.push(e.pending);
   else if(e.puppet&&e.jointCode!==jointCode(a))updateJoints(e,a);
   apply(e,a);
  }
  draw();await Promise.all(work);if(turn!==generation)return {stale:true};
  for(const a of actors){const e=current.get(a.id);if(e){apply(e,a);extraLight(e,a.ownLight);}}
  mark(selected);
  return {errors:[...current.values()].filter(e=>e.error).map(e=>e.spec.name+'：'+e.error)};
 }
 const ray=new T.Raycaster(),keys=new Map();let gesture=null, cameraGesture=null;
 let gestureChanged=false;
 function rayAt(x,y){const r=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((x-r.x)/r.width*2-1,1-(y-r.y)/r.height*2),cam);}
 function editable(){
  const entry=current.get(selected);
  return tool==='pose'&&entry?.ready&&!entry.pending&&!entry.error&&entry.wrapper.visible&&!exporting?entry:null;
 }
 // Looking closely at a finger must not change the saved composition.
 function unfocus(backToBody=false){
  if(!focus)return;
  if(backToBody&&focus.bodyView){
   const prev=focus.bodyView;delete focus.bodyView;
   focus.hand=false;setCamera(prev,true);
  }else setCamera(focus);
  onSample?.();
 }
 // In a group photo the active actor can be only a few pixels tall.
 // Frame the body once on entry, without following the pointer while posing.
 function frameJoints(){
  const rig=editable()?.puppet;
  if(!rig||focus||!canvas.clientWidth)return;
  const size=rig.character.getWorldScale(new T.Vector3()).x;
  const bones=poseTargets(rig.controls).body.map(k=>rig.get(k).getWorldPosition(new T.Vector3()));
  if(!bones.length)return;
  const box=new T.Box3().setFromPoints(bones);
  const target=box.getCenter(new T.Vector3()),d=target.clone().applyMatrix4(cam.matrixWorldInverse);
  const safe=Math.min(300,canvas.clientHeight*.71);
  const tangent=Math.tan(rads(cam.fov)/2);
  const small=1.5*size*canvas.clientHeight<safe*2*-d.z*tangent;
  if(!small&&bones.some(v=>{
   const p=v.clone().project(cam);
   return Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1;
  }))return;
  const head=rig.get('Head');
  if(head)box.expandByPoint(head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.51,0).applyQuaternion(rig.headOrientation()).multiplyScalar(size)));
  box.min.y-=.14*size;
  box.getCenter(target);
  const dir=cam.getWorldDirection(new T.Vector3()).negate();
  const extent=box.getSize(new T.Vector3());
  extent.x+=.32*size;
  const dist=frameDistance(extent,cam);
  focus=snapCamera();focus.framed=true;
  setCamera({...focus,target:target.toArray(),position:dir.multiplyScalar(dist).add(target).toArray()},true);
  onSample?.();
 }
 function zoomJoint(id,retarget=false){
  const e=editable(),rig=e?.puppet,c=rig?.controls.get(id);if(!c)return;
  if(focus&&!retarget){unfocus();return;}
  const face=c.group==='face'||c.group==='hair'||id==='Head';
  const center=(face?rig.get('Head'):c.bone).getWorldPosition(new T.Vector3());
  const size=rig.character.getWorldScale(new T.Vector3()).x;
  const dir=focus?new T.Vector3().fromArray(focus.position).sub(new T.Vector3().fromArray(focus.target)).normalize():cam.position.clone().sub(orbit.target).normalize();
  // Leave enough room between the eyes and brows to edit them by touch.
  const faceSize=clamp(Math.min(canvas.clientWidth,canvas.clientHeight)/310,.73,1);
  let targetSize=(c.group==='face'?(rig.s2?.51:.56)*faceSize:face?(rig.s2?.64:.73):.78)*size;
  if(face){
   const forward=rig.headOrientation();
   center.add(new T.Vector3(0,rig.s2?.18:.21,0).applyQuaternion(forward).multiplyScalar(size));
   if(c.group==='face'||c.group==='hair')dir.set(0,0,1).applyQuaternion(forward);
  }
  if(c.group==='fingers'&&rig.get('Wrist_'+c.side)){
   const point=b=>b.getWorldPosition(new T.Vector3());
   const wrist=point(rig.get('Wrist_'+c.side)),box=new T.Box3().expandByPoint(wrist);
   const tips=[];
   for(const {bone,digit} of rig.controls.values())if(digit?.side===c.side){
    const p=point(bone);
    box.expandByPoint(p);
    if(digit.segment===1)tips[digit.index]=p;
   }
   box.getCenter(center);
   // Look at the back of the hand, not along a row of overlapping fingers.
   const a=tips[1],b=tips.at(-1);
   if(a&&b){
    const normal=new T.Vector3().crossVectors(a.sub(wrist),b.sub(wrist));
    if(normal.lengthSq()>1e-10){
     normal.normalize();
     const outside=wrist.clone().sub(point(rig.get('Skl_Root')||rig.character));
     if(normal.dot(outside)<0)normal.negate();
     // Tilt slightly toward the fingertips, away from long hair and sleeves.
     dir.copy(normal).addScaledVector(center.clone().sub(wrist).normalize(),.48).normalize();
    }
   }
   targetSize=Math.max(size*.26,box.getSize(new T.Vector3()).length()*.91);
  }
  const dist=targetSize*.6/Math.tan(rads(cam.fov)/2)/Math.min(1,cam.aspect)+targetSize*.31;
  // Preserve the temporary full-body framing of a small actor across
  // close-ups. Leaving the editor still restores the original group shot.
  if(retarget&&focus?.framed)focus.bodyView??=snapCamera();
  focus??=snapCamera();focus.hand=c.group==='fingers';
  setCamera({...focus,position:center.clone().addScaledVector(dir,dist).toArray(),target:center.toArray()},true);
  onSample?.();
 }
 function pinchZoom(start){
  const span=([a,b])=>Math.max(5,Math.hypot(a[0]-b[0],a[1]-b[1]));
  const pos=cam.position.clone().sub(orbit.target),initial=span(start);
  let changed=false;
  return pair=>{
   if(!pair){if(changed&&!focus)onCamera?.(snapCamera(),true);changed=false;return;}
   if(locked)return;
   const next=pos.clone().setLength(clamp(pos.length()*initial/span(pair),orbit.minDistance,orbit.maxDistance));
   setCamera({...snapCamera(),position:next.add(orbit.target).toArray()},true);
   changed=true;if(!focus)onCamera?.(snapCamera(),false);
  };
 }
 function commitPose(e,joints){
  if(!e?.puppet||e.pending||e!==current.get(selected))return;
  if(JSON.stringify(e.spec.joints)===JSON.stringify(joints))return;
  e.puppet.refreshBounds();
  onTransform?.(e.spec.id,{joints},true);
  e.spec.joints=joints;e.jointCode=jointCode(e.spec);
 }
 let moveFrame;
 function previewPose(){
  moveFrame??=requestAnimationFrame(()=>{moveFrame=null;draw();});
 }
 const overlay=poseOverlay({canvas,surface,cam,current:editable,draw,previewPose,select:onJoint,commit:commitPose,sample:onSample,zoom:pinchZoom,frontHit});
 function pick(x,y){return frontHit(x,y)?.id;}
 function frontHit(x,y){
  rayAt(x,y);
  for(const hit of ray.intersectObjects(root.children,true)){
   let o=hit.object, id=null, visible=true;
   while(o&&o!==root){if(!o.visible)visible=false;id??=o.userData.sceneId;o=o.parent;}
   if(id&&visible)return {id,hit};
  }
 }
 function pickArrow(x,y){
  if(!gizmo.visible)return null;
  rayAt(x,y);
  ray.params.Line.threshold=clamp(cam.position.distanceTo(gizmo.position)*.022,.015,1);
  for(const hit of ray.intersectObjects(Object.values(arrows).filter(o=>o.visible),true)){
   if(hit.object.parent?.userData.axis)return hit.object.parent.userData.axis;
  }
  return null;
 }
 function ground(x,y,height){rayAt(x,y);return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-height),new T.Vector3());}
 function pair(){const a=[...keys.values()];return a.length===2?{dist:Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]),angle:Math.atan2(a[0][1]-a[1][1],a[0][0]-a[1][0])}:null;}
 function pixel(v){const p=v.clone().project(cam);return new T.Vector2(p.x*canvas.clientWidth*.5,-p.y*canvas.clientHeight*.5);}
 function readGesture(e,x,y,lane){
  const v={...e.spec,...transform(e.spec)};
  const origin=gizmo.position.clone(), parent=e.wrapper.parent;
  const along=directions[lane]?.clone();
  if(along&&parent){const local=parent.worldToLocal(origin.clone());along.copy(parent.localToWorld(local.add(along)).sub(origin));}
  return {id:e.spec.id,x,y,base:v,lane,ground:ground(x,y,v.y),pair:pair(),
   screenAxis:along?pixel(origin.clone().add(along)).sub(pixel(origin)):null};
 }
 canvas.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  if(tool==='view'||tool==='pose'){
   active=event.pointerType==='touch'&&!event.isPrimary?null:[event.clientX,event.clientY];
   if(tool==='view'&&!locked&&['x','y','z'].includes(axis)){
    cameraGesture={base:snapCamera(),pointer:event.pointerId,axis,changed:false};canvas.setPointerCapture(event.pointerId);
   }
   return;
  }
  const arrow=pickArrow(event.clientX,event.clientY);
  const at=arrow?selected:pick(event.clientX,event.clientY);
  if(at&&at!==selected&&!gesture)onSelect(at);
  const e=current.get(gesture?.id||at||selected);if(!e?.ready||e.spec.anchored||tool!=='move'||keys.size>=2)return;
  if(!gesture)gestureChanged=false;
  canvas.setPointerCapture(event.pointerId);keys.set(event.pointerId,[event.clientX,event.clientY]);
  gesture=readGesture(e,event.clientX,event.clientY,arrow||axis);
 });
 canvas.addEventListener('pointermove',event=>{
  if(cameraGesture?.pointer===event.pointerId){
   const dx=event.clientX-active[0],dy=event.clientY-active[1];
   if(Math.hypot(dx,dy)<2&&!cameraGesture.changed)return;
   const c=camera(cameraGesture.base);
   const target=new T.Vector3().fromArray(c.target), position=new T.Vector3().fromArray(c.position);
   const size=position.distanceTo(target)*2*Math.tan(rads(c.fov)/2)/canvas.clientHeight;
   if(cameraGesture.axis==='x'){
    const right=new T.Vector3(1,0,0).applyQuaternion(cam.quaternion).multiplyScalar(-dx*size);position.add(right);target.add(right);
   }else if(cameraGesture.axis==='y'){position.y+=dy*size;target.y+=dy*size;}
   else{position.sub(target).multiplyScalar(Math.exp(dy*.007)).add(target);}
   c.position=position.toArray();c.target=target.toArray();setCamera(c);
   onCamera?.(snapCamera(),false);cameraGesture.changed=true;return;
  }
  if(!gesture||!keys.has(event.pointerId))return;
  keys.set(event.pointerId,[event.clientX,event.clientY]);const e=current.get(gesture.id);if(!e)return;
  const v=gesture.base,dx=event.clientX-gesture.x,dy=event.clientY-gesture.y,p=pair(),lane=gesture.lane,patch={};
  if(p&&gesture.pair&&gesture.pair.dist>5){patch.scale=clamp(v.scale*p.dist/gesture.pair.dist,.03,20);patch.rotation=v.rotation+T.MathUtils.radToDeg(p.angle-gesture.pair.angle);}
  else if(lane==='rotate')patch.rotation=v.rotation+dx*.72;
  else if(directions[lane]){
   const screen=gesture.screenAxis, depth=cam.position.distanceTo(orbit.target);
   const offset=screen.lengthSq()>9?(dx*screen.x+dy*screen.y)/screen.lengthSq():(lane==='x'?dx:-dy)*.006*depth;
   patch[lane]=clamp(v[lane]+offset,-500,500);
  }else{
   const point=ground(event.clientX,event.clientY,v.y);
   if(point&&gesture.ground){patch.x=clamp(v.x+point.x-gesture.ground.x,-500,500);patch.z=clamp(v.z+point.z-gesture.ground.z,-500,500);}
  }
  if(Object.keys(patch).some(k=>Math.abs(patch[k]-e.spec[k])>1e-5)){
   e.spec={...e.spec,...patch};apply(e,e.spec);onTransform(e.spec.id,patch,false);gestureChanged=true;draw();
  }
 });
 function finish(event){
  if(cameraGesture?.pointer===event.pointerId){
   if(cameraGesture.changed){onCamera?.(snapCamera(),true);active=null;}
   cameraGesture=null;
  }
  if((tool==='view'||tool==='pose')&&active&&event.type!=='pointercancel'&&Math.hypot(event.clientX-active[0],event.clientY-active[1])<6){const id=pick(event.clientX,event.clientY);if(id)onSelect(id);}active=null;
  keys.delete(event.pointerId);
  if(!gesture)return;
  const e=current.get(gesture.id);
  if(keys.size&&e){const [[x,y]]=[...keys.values()];gesture=readGesture(e,x,y,gesture.lane);return;}
  gesture=null;if(e&&gestureChanged)onTransform(e.spec.id,transform(e.spec),true);gestureChanged=false;
 }
 canvas.addEventListener('pointerup',finish);canvas.addEventListener('pointercancel',finish);
 canvas.addEventListener('wheel',event=>{
  if(tool==='view'&&axis==='z'&&!locked){
   event.preventDefault();const c=snapCamera(),target=new T.Vector3().fromArray(c.target);
   c.position=new T.Vector3().fromArray(c.position).sub(target).multiplyScalar(Math.exp(event.deltaY*.0015)).add(target).toArray();
   onCamera?.(snapCamera(),false);setCamera(c);onCamera?.(snapCamera(),true);return;
  }
  if(tool!=='move'||!selected)return;const e=current.get(selected);if(!e?.ready||e.spec.anchored)return;
  event.preventDefault();const patch={scale:clamp(e.spec.scale*Math.exp(-event.deltaY*.0015),.03,20)};
  e.spec={...e.spec,...patch};apply(e,e.spec);onTransform(e.spec.id,patch,true);draw();
 },{passive:false});
 async function capture(w,{pass='color',photo=null}={}){
  const version=contextVersion;
  const checkContext=()=>{
   if(version!==contextVersion||renderer.getContext().isContextLost())throw Error('图形设备已重置，请重试导出');
  };
  checkContext();
  if(loading())throw Error('请等模型加载完成');
  const {width,height}=outputSize(w);
  const dst=document.createElement('canvas');dst.width=width;dst.height=height;
  const ctx=dst.getContext('2d');if(!ctx)throw Error('浏览器没有可用的画布');
  drawBackground(ctx,w,photo);
  const view=cam.clone();view.aspect=width/height;view.updateProjectionMatrix();const s=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio();
  const former=selectedBox.visible;selectedBox.visible=false;gizmo.visible=false;overlay.layer.style.display='none';exporting=true;
  const old=scene.overrideMaterial,shadow=floor.visible,oldFar=view.far,edges=[];
  if(pass!=='color')floor.visible=false;
  if(pass==='normal')scene.overrideMaterial=new T.MeshNormalMaterial();
  if(pass==='depth'){view.far=Math.min(oldFar,cam.position.distanceTo(orbit.target)+bounds().getSize(new T.Vector3()).length()*.75);view.updateProjectionMatrix();scene.overrideMaterial=new T.MeshDepthMaterial();}
  if(pass==='clay')scene.overrideMaterial=new T.MeshStandardMaterial({color:'#d0c9c0',roughness:.87});
  if(pass==='lineart'){
   scene.overrideMaterial=new T.MeshBasicMaterial({color:0xffffff});
   root.traverse(o=>{if(!o.isMesh)return;edges.push([o,new T.LineSegments(new T.EdgesGeometry(o.geometry,24),new T.LineBasicMaterial({color:0x282631}))]);});
   for(const [o,e] of edges){e.material.depthFunc=T.LessEqualDepth;o.add(e);}
  }
  // The renderer draws the export in tiles. Keep the preview still until it is restored.
  const still=document.createElement('canvas');
  still.width=canvas.width;still.height=canvas.height;
  still.getContext('2d')?.drawImage(canvas,0,0);
  canvas.after(still);canvas.hidden=true;
  try{
   renderer.setPixelRatio(1);
   const ss=w.quality==='ultra'?2:w.quality==='high'?1.5:1,step=Math.min(1280,Math.floor(renderer.capabilities.maxTextureSize/ss));
   for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
    const tw=Math.min(step,width-x),th=Math.min(step,height-y);
    view.setViewOffset(width,height,x,y,tw,th);renderer.setSize(Math.round(tw*ss),Math.round(th*ss),false);renderer.render(scene,view);
    ctx.drawImage(canvas,x,y,tw,th);
    await nextFrame();checkContext();
   }
   return dst;
  }finally{
   for(const [o,e] of edges){o.remove(e);e.geometry.dispose();e.material.dispose();}
   if(scene.overrideMaterial!==old)scene.overrideMaterial?.dispose();scene.overrideMaterial=old;floor.visible=shadow;renderer.setPixelRatio(ratio);renderer.setSize(s.x,s.y,false);selectedBox.visible=former;exporting=false;canvas.hidden=false;still.remove();draw();
  }
 }
 // Use the saved lens at the card's aspect ratio without moving the editor
 // camera, resizing its canvas or baking selection and pose controls into it.
 function paintPreview(ctx){
  if(loading()||exporting||renderer.getContext().isContextLost())return false;
  const {width,height}=ctx.canvas,view=cam.clone();
  if(focus){view.position.fromArray(focus.position);view.lookAt(new T.Vector3().fromArray(focus.target));view.fov=focus.fov;}
  view.aspect=width/height;view.updateProjectionMatrix();
  const box=selectedBox.visible,axes=gizmo.visible;
  try{
   selectedBox.visible=gizmo.visible=false;
   renderer.render(scene,view);ctx.drawImage(canvas,0,0,width,height);
   return true;
  }finally{
   selectedBox.visible=box;gizmo.visible=axes;
   if(canvas.isConnected)renderEditor();
  }
 }
 function destroy(){
  window.removeEventListener('site-theme-change',updateSelectionColor);
  for(const e of current.values())remove(e);
  canvas.removeEventListener('webglcontextlost',lost);
  canvas.removeEventListener('webglcontextrestored',restore);
  generation++;current.clear();orbit.dispose();key.shadow.dispose();
  dispose(scene);renderer.dispose();renderer.forceContextLoss();
  if(moveFrame!=null)cancelAnimationFrame(moveFrame);
  overlay.destroy();canvas.remove();
 }
 setCamera({});return {canvas,sync,updateAppearance,previewWeapon,paintPreview,destroy,resize,mode,mark,configurePose:overlay.configure,previewPose,cancelPose:overlay.cancel,commitPose,zoomJoint,unfocus,focused:()=>!!focus,cameraPoint:()=>focus?new T.Vector3().fromArray(focus.position):cam.position.clone(),frame,bounds,setCamera,setupLight,capture,draw,entry:id=>current.get(id),applyPlacement:a=>{const e=current.get(a.id);if(e){e.spec=a;apply(e,a);extraLight(e,a.ownLight);draw();}},retry:()=>{for(const e of current.values())if(e.error)e.code=null;},hasMissing:()=>[...current.values()].some(e=>!e.spec.hidden&&(!!e.error||!e.ready)),loading};
}
function inkRandom(seed){
 let state=BigInt.asUintN(64,BigInt(Math.trunc(seed))*0x9E3779B97F4A7C15n)|1n;
 return ()=>{state=BigInt.asUintN(64,state^(state<<13n));state^=state>>7n;state=BigInt.asUintN(64,state^(state<<17n));return Number(state%1000000n)/1e6;};
}
function paintInk(ctx,w,h,scale,seed){
 const r=inkRandom(seed),count=Math.floor(18/Math.max(.4,scale)**2)+6;
 ctx.save();
 for(let n=0;n<count;n++){
  const x=r()*w,y=r()*h,radius=Math.min(w,h)*(.03+r()*.09)*scale;
  ctx.globalAlpha=.55+r()*.45;
  const lobes=9+Math.floor(r()*6),points=Array.from({length:lobes},(_,i)=>{
   const a=i/lobes*2*Math.PI,d=radius*(.75+r()*.45);
   return [x+Math.cos(a)*d,y+Math.sin(a)*d];
  });
  const first=points[0],last=points.at(-1);
  ctx.beginPath();ctx.moveTo((first[0]+last[0])/2,(first[1]+last[1])/2);
  for(let i=0;i<lobes;i++){
   const a=points[i],b=points[(i+1)%lobes];ctx.quadraticCurveTo(...a,(a[0]+b[0])/2,(a[1]+b[1])/2);
  }
  ctx.closePath();ctx.fill();
  const drops=3+Math.floor(r()*5);
  for(let i=0;i<drops;i++){
   const a=r()*2*Math.PI,d=radius*(1.25+r()*1.1),size=radius*(.06+r()*.16);
   ctx.beginPath();ctx.arc(x+Math.cos(a)*d,y+Math.sin(a)*d,size,0,Math.PI*2);ctx.fill();
  }
 }
 ctx.restore();
}
export function drawBackground(ctx,w,photo){
 const {width:a,height:b}=ctx.canvas;ctx.clearRect(0,0,a,b);
 if(w.background==='transparent')return;
 if(w.background==='photo'||w.background==='nso'){
  if(!photo){ctx.fillStyle=w.solid;ctx.fillRect(0,0,a,b);return;}
  const width=photo.naturalWidth||photo.width,height=photo.naturalHeight||photo.height;
  const scale=Math.max(a/width,b/height);
  ctx.save();
  if(w.background==='photo'&&w.blur)ctx.filter='blur('+w.blur*a/700+'px)';
  ctx.drawImage(photo,(a-width*scale)/2,(b-height*scale)/2,width*scale,height*scale);
  ctx.restore();
  if(w.background==='photo'&&w.dim){ctx.fillStyle='rgba(0,0,0,'+w.dim+')';ctx.fillRect(0,0,a,b);}
  return;
 }
 if(w.background==='solid'){ctx.fillStyle=w.solid;ctx.fillRect(0,0,a,b);return;}
 if(w.background==='gradient'){
  const angle=rads(w.angle-90),d=Math.abs(a*Math.cos(angle))+Math.abs(b*Math.sin(angle));
  const grad=w.radial?ctx.createRadialGradient(a/2,b/2,0,a/2,b/2,Math.hypot(a,b)/2):ctx.createLinearGradient((a-d*Math.cos(angle))/2,(b-d*Math.sin(angle))/2,(a+d*Math.cos(angle))/2,(b+d*Math.sin(angle))/2);
  w.colors.forEach((c,i)=>grad.addColorStop(i/(w.colors.length-1),c));ctx.fillStyle=grad;ctx.fillRect(0,0,a,b);return;
 }
 ctx.fillStyle=w.patternBase;ctx.fillRect(0,0,a,b);ctx.fillStyle=w.foreground;ctx.strokeStyle=w.foreground;
 const step=Math.min(a,b)/9*w.patternScale;
 if(w.pattern==='ink')return paintInk(ctx,a,b,w.patternScale,w.seed);
 if(w.pattern==='stripe'){
  ctx.save();ctx.translate(a/2,b/2);ctx.rotate(-Math.PI/4);
  const span=Math.hypot(a,b);for(let x=-span;x<span;x+=step*.7)ctx.fillRect(x,-span,step*.35,span*2);
  ctx.restore();return;
 }
 if(w.pattern==='grid'){
  ctx.lineWidth=Math.max(1,step*.05);ctx.beginPath();
  for(let x=(a%step)/2;x<a;x+=step){ctx.moveTo(x,0);ctx.lineTo(x,b);}
  for(let y=(b%step)/2;y<b;y+=step){ctx.moveTo(0,y);ctx.lineTo(a,y);}
  ctx.stroke();return;
 }
 if(w.pattern==='dot'){
  for(let row=0,y=-step;y<b+step;y+=step*.866,row++)
   for(let x=(row%2?-.5:-1)*step;x<a+step;x+=step){ctx.beginPath();ctx.arc(x,y,step*.18,0,Math.PI*2);ctx.fill();}
  return;
 }
 for(let row=0,y=0;y<b;y+=step,row++)for(let col=0,x=0;x<a;x+=step,col++){
  if(w.pattern==='checker'){if((row+col)%2===0)ctx.fillRect(x,y,step,step);}
  else if(w.pattern==='wave'){
   ctx.beginPath();ctx.lineWidth=Math.max(1,step*.06);ctx.moveTo(x,y);ctx.bezierCurveTo(x+step*.33,y-step*.38,x+step*.67,y+step*.38,x+step,y);ctx.stroke();
  }
 }
}
