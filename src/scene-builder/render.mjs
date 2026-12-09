import * as T from 'three';
import {OrbitControls} from '../vendor/three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {loadProfile} from '../look-profiles.js';
import {loadModelFile} from '../model-files.js';
import {createWeaponMount} from '../pose-weapons.js?v=9fc1ba01f73b';
import {binary,camera,clamp,outputSize,poseAt,transform} from './project.mjs?v=74e049095f9c';
const base=document.querySelector('meta[name=resource-base]').content;
const records=new Map();
const rads=x=>T.MathUtils.degToRad(x);
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r));
export const resource=path=>new URL(path,path?.startsWith('/spl3-xiaoyu-resources-pack/')?location.href:base).href;
export async function listModels(game,section){
 const key=game+':'+section;
 if(!records.has(key))records.set(key,(async()=>{
  const part=game==='spl3'&&section==='skills'?'sub-special':section;
  const response=await fetch(new URL('../catalog/'+game+'/'+part+'.json',import.meta.url),{cache:'no-cache'});
  if(!response.ok)throw Error('该模型分类暂时无法加载');
  const json=await response.json();return (json.items||[]).flatMap(row=>Array.isArray(row.variants)?row.variants.map(v=>({...row,...v,variants:undefined})):row).filter(x=>x.id&&x.glb);
 })().catch(e=>{records.delete(key);throw e;}));
 return records.get(key);
}
export async function findItem(a){const item=(await listModels(a.game,a.section)).find(x=>x.id===a.itemId);if(!item)throw Error('资源库里找不到这个模型');return item;}
function dispose(root){
 root.traverse(o=>{o.geometry?.dispose();o.skeleton?.dispose();for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){for(const v of Object.values(m)){if(v?.isTexture)v.dispose();}m.dispose();}});
}
function fitOnGround(root,size,center=true){
 root.updateMatrixWorld(true);const b=new T.Box3().setFromObject(root),v=b.getSize(new T.Vector3());
 if(!Number.isFinite(v.x+v.y+v.z)||Math.max(v.x,v.y,v.z)===0)throw Error('模型没有可显示的几何');
 const factor=size/Math.max(v.x,v.y,v.z);root.scale.multiplyScalar(factor);
 const point=b.getCenter(new T.Vector3()).multiplyScalar(factor);
 if(center)root.position.x-=point.x,root.position.z-=point.z;
 root.position.y-=b.min.y*factor;
}
const handRanks={open:[0,0,0,0,0],relaxed:[.12,.25,.38,.48,.53],fist:[.55,1,1,1,1],grip:[.36,.52,.65,.73,.81],point:[.42,0,.9,.95,1],peace:[.35,0,0,.95,1],thumb:[0,.9,.95,1,1],rock:[.3,0,.95,.95,0],ok:[.68,.67,0,.04,.06]};
function applyHands(rig,hands){
 for(const [side,suffix] of [['left','L'],['right','R']]){
  const ranks=handRanks[hands?.[side]];if(!ranks)continue;
  for(const [digit,rank] of ranks.entries())for(let joint=1;joint<=(digit?3:2);joint++){
   const bone=rig?.getObjectByName('Finger_'+String.fromCharCode(65+digit)+'_'+joint+'_'+suffix);
   bone?.rotateZ(rank*(suffix==='L'?-1:1)*(joint===1?.92:1.08));
  }
 }
}
export function makeStage(surface,onCamera,onSelect,onTransform){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 const canvas=renderer.domElement;canvas.setAttribute('aria-label','三维场景，可用视图工具旋转或移动物件');canvas.tabIndex=0;surface.append(canvas);
 const scene=new T.Scene(),root=new T.Group(),current=new Map();scene.add(root);
 const cam=new T.PerspectiveCamera(34,1,.01,2000);cam.position.set(.25,1.03,3.8);
 const orbit=new OrbitControls(cam,canvas);orbit.target.set(0,.65,0);orbit.enableDamping=false;orbit.minDistance=.05;orbit.maxDistance=800;
 const hemi=new T.HemisphereLight(),key=new T.DirectionalLight(),fill=new T.DirectionalLight(),rim=new T.DirectionalLight();
 scene.add(hemi,key,key.target,fill,fill.target,rim,rim.target);key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.018;key.shadow.bias=-.0004;
 const floor=new T.Mesh(new T.PlaneGeometry(1000,1000),new T.ShadowMaterial({opacity:.3,depthWrite:false}));floor.rotation.x=-Math.PI/2;floor.position.y=-.006;floor.receiveShadow=true;scene.add(floor);
 const selectionColor=getComputedStyle(document.documentElement).getPropertyValue('--site-accent').trim()||'#81feff';
 const selectedBox=new T.BoxHelper(new T.Object3D(),selectionColor);selectedBox.visible=false;scene.add(selectedBox);
 const directions={x:new T.Vector3(1,0,0),y:new T.Vector3(0,1,0),z:new T.Vector3(0,0,1)};
 const gizmo=new T.Group(), arrows={};
 for(const [axis,color] of Object.entries({x:0xff5e60,y:0x72e27c,z:0x6398ff})){
  const arrow=new T.ArrowHelper(directions[axis],new T.Vector3(),1,color,.23,.16);arrow.userData.axis=axis;
  for(const obj of [arrow.line,arrow.cone]){obj.material.depthTest=false;obj.renderOrder=900;}
  arrows[axis]=arrow;gizmo.add(arrow);
 }
 gizmo.visible=false;scene.add(gizmo);
 let selected=null,tool='view',axis='free',locked=false,loading=0,active=null,suppressed=false,exporting=false,desired=new Set(),generation=0,animationBones=null;
 const draw=()=>{
  if(exporting)return;
  const entry=current.get(selected);
  if(selectedBox.visible)selectedBox.update();
  gizmo.visible=!!entry?.ready&&entry.wrapper.visible&&!entry.spec.anchored&&tool==='move';
  if(gizmo.visible){
   const box=bounds(selected), size=box.getSize(new T.Vector3());
   gizmo.position.set((box.min.x+box.max.x)/2,box.min.y+size.y*.49,(box.min.z+box.max.z)/2);
   const len=clamp(cam.position.distanceTo(gizmo.position)*.16,.25,24);
   for(const [k,arrow] of Object.entries(arrows)){arrow.visible=axis==='free'||axis===k;arrow.setLength(len,len*.27,len*.18);}
  }
  renderer.render(scene,cam);
 };
 const snapCamera=()=>({position:cam.position.toArray(),target:orbit.target.toArray(),fov:cam.fov,locked});
 orbit.addEventListener('change',()=>{if(!suppressed&&!exporting){draw();onCamera?.(snapCamera(),false);}});
 orbit.addEventListener('end',()=>{if(!suppressed&&!exporting)onCamera?.(snapCamera(),true);});
 function setCamera(value){const a=camera(value);suppressed=true;cam.position.fromArray(a.position);orbit.target.fromArray(a.target);cam.fov=a.fov;cam.updateProjectionMatrix();locked=a.locked;orbit.enabled=tool==='view'&&!locked&&['free','rotate'].includes(axis);orbit.update();suppressed=false;draw();}
 function resize(w,h){if(w<2||h<2)return;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();draw();}
 function mark(id,which=tool){
  selected=id;const entry=current.get(id);selectedBox.visible=!!entry?.ready&&entry.wrapper.visible&&which!=='view';
  if(selectedBox.visible)selectedBox.setFromObject(entry.wrapper);draw();
 }
 function mode(which,lane){
  tool=which;axis=lane;surface.dataset.tool=tool;
  orbit.enabled=which==='view'&&!locked&&['free','rotate'].includes(axis);
  orbit.enableRotate=true;orbit.enablePan=axis==='free';orbit.enableZoom=axis==='free';mark(selected);
 }
 function bounds(id){
  const b=new T.Box3(), entry=id&&current.get(id);
  if(id&&entry?.ready)b.expandByObject(entry.wrapper);
  else for(const e of current.values())if(e.ready&&e.wrapper.visible)b.expandByObject(e.wrapper);
  if(b.isEmpty()||!Number.isFinite(b.min.y))b.set(new T.Vector3(-.4,0,-.3),new T.Vector3(.4,1.4,.3));return b;
 }
 function frame(kind='full',id){
  const b=bounds(id),center=b.getCenter(new T.Vector3()),v=b.getSize(new T.Vector3()),keep=kind==='half'?.54:kind==='close'?.31:1;
  if(keep<1){center.y=b.max.y-v.y*keep*.47;v.y*=keep;v.x*=keep+.17;}
  const distance=Math.max(v.y,v.x/Math.max(.25,cam.aspect),.35)*.57/Math.tan(rads(cam.fov)/2)+v.z*.3;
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
 function remove(e){
  e.abort?.abort();e.attachedFrom?.remove(e.wrapper);
  for(const child of [...current.values()])if(child.attachedFrom&&e.wrapper.getObjectById(child.attachedFrom.id))root.add(child.wrapper),child.attachedFrom=null;
  e.wrapper.removeFromParent();e.held?.clear();dispose(e.wrapper);if(e.extra)scene.remove(e.extra);
 }
 function apply(e,a,useAttachment=true){
  const v=transform(a),outer=e.wrapper;
  if(useAttachment){
   const bone=a.attach&&current.get(a.attach.to)?.made?.rig?.getObjectByName(a.attach.bone);
   if(bone&&e.kind!=='character'&&outer.parent!==bone){bone.add(outer);e.attachedFrom=bone;}
   else if(!bone&&outer.parent!==root){root.add(outer);e.attachedFrom=null;}
  }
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
  const now=++e.gen;e.abort?.abort();e.abort=new AbortController();loading++;
  try{
   let actual,made,held,item,profile,pose;
   if(a.kind==='character'){
    profile=await loadProfile(a.game);made=await profile.core.assemble(profile.catalog,profile.core.normalize(a.state,profile.catalog));actual=made.character;
    pose=a.pose&&a.pose!=='rest'?await profile.core.loadPreviewPose(a.pose):null;
    profile.core.setPreviewPose(made,pose,false);
    applyHands(made.rig,a.hands);
    for(const [k,v] of Object.entries(a.joints||{})){const bone=made.rig?.getObjectByName(k);if(bone?.isBone)bone.rotation.set(...v.map(rads));}
    if(a.weapon&&a.pose!=='rest'){held=createWeaponMount();await held.set(made,a.pose,a.weapon).catch(()=>{});}
   }else{
    let data;
    if(a.kind==='import'){const blob=await binary(a.assetId);if(!blob)throw Error('本地导入文件不在当前浏览器');data=await blob.arrayBuffer();}
    else{item=await findItem(a);data=await (await loadModelFile(item,'glb',{signal:e.abort.signal})).arrayBuffer();}
    actual=(await new GLTFLoader().parseAsync(data,'')).scene;
    fitOnGround(actual,['scenes','maps'].includes(a.section)?8:1.15);
   }
   if(now!==e.gen||!desired.has(a.id)){held?.clear();dispose(actual);return;}
   for(const child of [...current.values()])if(child.attachedFrom&&e.wrapper.getObjectById(child.attachedFrom.id))root.add(child.wrapper),child.attachedFrom=null;
   e.held?.clear();for(const old of [...e.wrapper.children]){old.removeFromParent();dispose(old);}
   actual.traverse(obj=>{if(obj.isMesh){obj.castShadow=true;obj.receiveShadow=true;}});
   e.wrapper.add(actual);Object.assign(e,{made,held,item,profile,pose,ready:true,error:null});
  }catch(err){if(now===e.gen&&err.name!=='AbortError')e.error=err.message||'模型加载失败';}
  finally{loading--;}
 }
 async function sync(actors){
  const turn=++generation;desired=new Set(actors.map(a=>a.id));
  for(const [id,e] of current)if(!desired.has(id)){remove(e);current.delete(id);}
  const work=[];
  for(const a of actors){
   let e=current.get(a.id);
   if(!e){e={wrapper:new T.Group(),gen:0,ready:false,kind:a.kind};e.wrapper.userData.sceneId=a.id;current.set(a.id,e);root.add(e.wrapper);}
   const code=JSON.stringify([a.kind,a.game,a.itemId,a.assetId,a.state,a.pose,a.weapon,a.joints,a.hands]);
   e.spec=a;if(e.code!==code){e.code=code;const pending=e.pending=build(e,a);void pending.finally(()=>{if(e.pending===pending)e.pending=null;});}if(e.pending)work.push(e.pending);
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
 function pick(x,y){
  rayAt(x,y);
  for(const hit of ray.intersectObjects(root.children,true)){
   let o=hit.object, id=null, visible=true;
   while(o&&o!==root){if(!o.visible)visible=false;id??=o.userData.sceneId;o=o.parent;}
   if(id&&visible)return id;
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
  if(tool==='view'){
   active=[event.clientX,event.clientY];
   if(!locked&&['x','y','z'].includes(axis)){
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
  if(tool==='view'&&active&&event.type!=='pointercancel'&&Math.hypot(event.clientX-active[0],event.clientY-active[1])<6){const id=pick(event.clientX,event.clientY);if(id)onSelect(id);}active=null;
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
 function recordRig(e) {
  const map=new Map();
  e.made.rig.traverse(b=>{if(b.isBone)map.set(b,{position:b.position.clone(),rotation:b.quaternion.clone(),scale:b.scale.clone()});});
  return map;
 }
 function mixRig(a,b,t) {
  for(const [bone,left] of a){const right=b.get(bone)||left;bone.position.lerpVectors(left.position,right.position,t);bone.quaternion.slerpQuaternions(left.rotation,right.rotation,t);bone.scale.lerpVectors(left.scale,right.scale,t);}
 }
 async function prepareAnimation(anim) {
  if(anim.keys.length<2){animationBones=null;return;}
  const items=[];
  for(const [id,e] of current)if(e.ready&&e.made&&anim.keys.some(k=>k.poses?.[id])){
   const original=recordRig(e),tracked=[];
   try{
    for(const k of anim.keys){
     const s=k.poses?.[id]||e.spec, pose=s.pose!=='rest'?await e.profile.core.loadPreviewPose(s.pose):null;
     e.profile.core.setPreviewPose(e.made,pose,false);applyHands(e.made.rig,s.hands);
     for(const [key,v] of Object.entries(s.joints||{})){const b=e.made.rig.getObjectByName(key);if(b?.isBone)b.rotation.set(...v.map(rads));}
     tracked.push(recordRig(e));
    }
    items.push({original,tracked});
   }finally{mixRig(original,original,0);}
  }
  animationBones=items;
 }
 function endAnimation(){if(animationBones)for(const x of animationBones)mixRig(x.original,x.original,0);animationBones=null;draw();}
 function animationAt(anim,t,original){
  const a=anim.keys.length>1?poseAt(anim.keys,t,anim.smooth):null;
  if(a){
   if(animationBones){let k=0,part=t;while(k<anim.keys.length-1&&part>=anim.keys[k].hold){part-=anim.keys[k].hold;k++;}const next=Math.min(anim.keys.length-1,k+1),step=clamp(part/(anim.keys[k].hold||1),0,1),ease=anim.smooth?step*step*(3-2*step):step;
    for(const x of animationBones)mixRig(x.tracked[k],x.tracked[next],ease);}
   setCamera(a.camera);for(const [id,v] of Object.entries(a.actors)){const e=current.get(id);if(e)apply(e,{...e.spec,...v},false);}draw();return;}
  const factor=clamp(t/anim.seconds,0,1),mode=anim.move;const c={...original,position:[...original.position],target:[...original.target]};
  const v=new T.Vector3().fromArray(c.position).sub(new T.Vector3().fromArray(c.target));
  if(['orbit','arc','spiral'].includes(mode)){v.applyAxisAngle(new T.Vector3(0,1,0),factor*(mode==='arc'?Math.PI/2:Math.PI*2));if(mode==='spiral')v.multiplyScalar(1-factor*.35),v.y+=factor*.6;}
  if(['push','pull','dolly'].includes(mode)){v.multiplyScalar(mode==='pull'?1+factor*.5:1-factor*.48);if(mode==='dolly')c.fov=clamp(original.fov+factor*24,12,85);}
  if(mode==='truck')c.target[0]+=(factor-.5)*1.5;
  if(mode==='crane')v.y+=1.5*factor;
  c.position=c.target.map((n,i)=>n+v.getComponent(i));setCamera(c);
 }
 async function capture(w,{pass='color',animate,fromCamera,blobPhoto=null}={}){
  if(loading)throw Error('请等模型加载完成');
  const {width,height}=outputSize(w);
  const dst=document.createElement('canvas');dst.width=width;dst.height=height;
  const ctx=dst.getContext('2d');if(!ctx)throw Error('浏览器没有可用的画布');
  const photo=blobPhoto?await createImageBitmap(blobPhoto):null;
  drawBackground(ctx,w,photo);
  if(animate)animationAt(animate.data,animate.t,fromCamera);
  const view=cam.clone();view.aspect=width/height;view.updateProjectionMatrix();const s=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio();
  const former=selectedBox.visible;selectedBox.visible=false;gizmo.visible=false;exporting=true;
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
  try{
   renderer.setPixelRatio(1);
   const ss=w.quality==='ultra'?2:w.quality==='high'?1.5:1,step=Math.min(1280,Math.floor(renderer.capabilities.maxTextureSize/ss));
   for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
    const tw=Math.min(step,width-x),th=Math.min(step,height-y);
    view.setViewOffset(width,height,x,y,tw,th);renderer.setSize(Math.round(tw*ss),Math.round(th*ss),false);renderer.render(scene,view);
    ctx.drawImage(canvas,x,y,tw,th);
    if(!animate)await nextFrame();
   }
   if(w.exportOverlay&&w.lock&&pass==='color')drawLock(ctx,w);
   return dst;
  }finally{
   for(const [o,e] of edges){o.remove(e);e.geometry.dispose();e.material.dispose();}
   if(scene.overrideMaterial!==old)scene.overrideMaterial?.dispose();scene.overrideMaterial=old;floor.visible=shadow;renderer.setPixelRatio(ratio);renderer.setSize(s.x,s.y,false);selectedBox.visible=former;exporting=false;photo?.close();draw();
  }
 }
 setCamera({});return {canvas,sync,resize,mode,mark,frame,bounds,setCamera,getCamera:snapCamera,setupLight,capture,prepareAnimation,endAnimation,animationAt,draw,entry:id=>current.get(id),applyPlacement:a=>{const e=current.get(a.id);if(e){e.spec=a;apply(e,a);extraLight(e,a.ownLight);draw();}},retry:()=>{for(const e of current.values())if(e.error)e.code=null;},hasMissing:()=>[...current.values()].some(e=>!e.spec.hidden&&(!!e.error||!e.ready)),loading:()=>loading};
}
function random(seed){let a=seed|0;return()=>((a=Math.imul(a,1664525)+1013904223|0)>>>0)/4294967296;}
export function drawBackground(ctx,w,photo){
 const {width:a,height:b}=ctx.canvas;ctx.clearRect(0,0,a,b);
 if(w.background==='transparent')return;
 if(w.background==='photo'&&photo){
  const scale=Math.max(a/photo.width,b/photo.height);const x=(a-photo.width*scale)/2,y=(b-photo.height*scale)/2;
  ctx.save();ctx.filter='blur('+w.blur*a/700+'px)';ctx.drawImage(photo,x,y,photo.width*scale,photo.height*scale);ctx.restore();
  ctx.fillStyle='rgba(0,0,0,'+w.dim+')';ctx.fillRect(0,0,a,b);return;
 }
 if(w.background==='solid'||w.background==='photo'){ctx.fillStyle=w.solid;ctx.fillRect(0,0,a,b);return;}
 if(w.background==='gradient'){
  const angle=rads(w.angle-90),d=Math.abs(a*Math.cos(angle))+Math.abs(b*Math.sin(angle));
  const grad=w.radial?ctx.createRadialGradient(a/2,b/2,0,a/2,b/2,Math.hypot(a,b)/2):ctx.createLinearGradient((a-d*Math.cos(angle))/2,(b-d*Math.sin(angle))/2,(a+d*Math.cos(angle))/2,(b+d*Math.sin(angle))/2);
  w.colors.forEach((c,i)=>grad.addColorStop(i/(w.colors.length-1),c));ctx.fillStyle=grad;ctx.fillRect(0,0,a,b);return;
 }
 ctx.fillStyle=w.patternBase;ctx.fillRect(0,0,a,b);ctx.fillStyle=w.foreground;ctx.strokeStyle=w.foreground;
 const dim=Math.min(a,b),step=Math.max(12,dim/11*w.patternScale),r=random(w.seed);
 for(let y=-step;y<b+step;y+=step)for(let x=-step;x<a+step;x+=step){
  const row=Math.round(y/step),col=Math.round(x/step);
  if(w.pattern==='checker'){if((row+col)%2===0)ctx.fillRect(x,y,step+1,step+1);}
  else if(w.pattern==='stripe'){if(col%2===0)ctx.fillRect(x,y,step*.47,step+1);}
  else if(w.pattern==='grid'){ctx.fillRect(x,y,step+1,Math.max(1,dim/380));ctx.fillRect(x,y,Math.max(1,dim/380),step+1);}
  else if(w.pattern==='wave'){ctx.beginPath();ctx.lineWidth=Math.max(1,step*.06);ctx.moveTo(x,y);ctx.bezierCurveTo(x+step*.33,y-step*.38,x+step*.67,y+step*.38,x+step,y);ctx.stroke();}
  else if(w.pattern==='dot'){ctx.beginPath();ctx.arc(x+step*.35,y+step*.4,step*.16,0,Math.PI*2);ctx.fill();}
  else {const radius=(.12+r()*.24)*step,cx=x+r()*step,cy=y+r()*step;ctx.beginPath();for(let i=0;i<12;i++){let k=i*Math.PI/6,sz=radius*(.52+r()*.62);ctx.lineTo(cx+Math.cos(k)*sz,cy+Math.sin(k)*sz);}ctx.closePath();ctx.fill();}
 }
}
export function lockStrings(date=new Date()){return {day:new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(date),time:new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}).format(date)};}
function drawLock(ctx,w){
 const {width:a,height:b}=ctx.canvas,{day,time}=lockStrings();ctx.save();ctx.fillStyle='#fff';ctx.textAlign='center';ctx.shadowColor='#000a';ctx.shadowBlur=a*.014;
 if(w.clock){ctx.font='600 '+a*.041+'px system-ui';ctx.fillText(day,a/2,b*.155);ctx.save();ctx.translate(a/2,b*.24);ctx.scale(1,w.clockHeight);ctx.font='750 '+a*.15+'px system-ui';ctx.fillText(time,0,0);ctx.restore();}
 if(w.shortcuts){ctx.font='600 '+a*.055+'px system-ui';for(const [x,s] of [[.13,'◉'],[.87,'▣']]){ctx.beginPath();ctx.fillStyle='#0008';ctx.arc(a*x,b*.92,a*.045,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(s,a*x,b*.934);}}
 ctx.restore();
}
