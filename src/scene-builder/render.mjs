import * as T from 'three';
import {rotationRings,pickRing,ringDrag,rotateJoint} from './rotation-rings.mjs?v=6683247b83ba';
import {createGaze,gazeVector} from './gaze.mjs?v=f56252bdd833';
import {OrbitControls} from '../vendor/three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {loadProfile} from '../look-profiles.js?v=d95058a3d445';
import {loadModelFile} from '../model-files.js';
import {createWeaponMount} from '../pose-weapons.js?v=7566a7205f7c';
import {binary,camera,clamp,outputSize,poseAt,transform} from './project.mjs?v=afe21ba5ecda';
import {sceneModelIndex} from '../catalog-visibility.mjs?v=5912c729e099';
import {siteModelUrls} from '../site-model-urls.mjs';
const base=document.querySelector('meta[name=resource-base]').content;
const records=new Map();
const rads=x=>T.MathUtils.degToRad(x);
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r));
export const resource=path=>new URL(path,path?.startsWith('/spl3-xiaoyu-resources-pack/')?location.href:base).href;
async function catalog(game,section){
 const key=game+':'+section;
 if(!records.has(key))records.set(key,(async()=>{
  const part=(game==='spl3'||game==='spl2')&&section==='skills'?'sub-special':section;
  const response=await fetch(new URL('../catalog/'+game+'/'+part+'.json',import.meta.url),{cache:'no-cache'});
  if(!response.ok)throw Error('该模型分类暂时无法加载');
  const {items=[]}=await response.json();
  return sceneModelIndex(game==='spl2'?items.map(siteModelUrls):items);
 })().catch(e=>{records.delete(key);throw e;}));
 return records.get(key);
}
export async function listModels(game,section){return (await catalog(game,section)).choices;}
export async function findItem(a){const item=(await catalog(a.game,a.section)).byId.get(a.itemId);if(!item)throw Error('资源库里找不到这个模型');return item;}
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
   // Finger chains already mirror their rest transforms; both sides use the same curl sign.
   bone?.rotateZ(rank*(joint===1?.92:1.08));
  }
 }
}
export function makeStage(surface,onCamera,onSelect,onTransform,onJoint){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 const canvas=renderer.domElement;canvas.setAttribute('aria-label','三维场景，可用视图工具旋转或移动物件');canvas.tabIndex=0;surface.append(canvas);
 const svgNode=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const handles=svgNode('svg',{class:'sb-joint-overlay','aria-hidden':'true'});handles.style.display='none';surface.append(handles);
 const joints=[
  ['Head','Neck'],['Neck','Spine_2'],['Skl_Root','Skl_Root'],
  ...['L','R'].flatMap(side=>[['Wrist_'+side,'Arm_1_'+side,'Arm_2_'+side],['Arm_2_'+side,'Arm_1_'+side],['Ankle_'+side,'Leg_1_'+side,'Leg_2_'+side],['Leg_2_'+side,'Leg_1_'+side]])
 ];
 const links=[['Head','Neck'],['Neck','Skl_Root'],...['L','R'].flatMap(side=>[['Neck','Arm_1_'+side],['Arm_1_'+side,'Arm_2_'+side],['Arm_2_'+side,'Wrist_'+side],['Skl_Root','Leg_1_'+side],['Leg_1_'+side,'Leg_2_'+side],['Leg_2_'+side,'Ankle_'+side]])];
 let jointDrag=null,posePoint='',screenHandles=[],rings=[];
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
  renderer.render(scene,cam);drawJoints();
 };
 function updateSelectionColor({detail}){
  selectedBox.material.color.set(detail.color);
  if(selectedBox.visible)draw();
 }
 window.addEventListener('site-theme-change',updateSelectionColor);
 const snapCamera=()=>({position:cam.position.toArray(),target:orbit.target.toArray(),fov:cam.fov,locked});
 orbit.addEventListener('change',()=>{if(!suppressed&&!exporting){draw();onCamera?.(snapCamera(),false);}});
 orbit.addEventListener('end',()=>{if(!suppressed&&!exporting)onCamera?.(snapCamera(),true);});
 function setCamera(value){const a=camera(value);suppressed=true;cam.position.fromArray(a.position);orbit.target.fromArray(a.target);cam.fov=a.fov;cam.updateProjectionMatrix();locked=a.locked;orbit.enabled=!locked&&(tool==='pose'||tool==='view'&&['free','rotate'].includes(axis));orbit.update();suppressed=false;draw();}
 function resize(w,h){if(w<2||h<2)return;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();draw();}
 function mark(id,which=tool){
  if(selected!==id)posePoint='';
  selected=id;const entry=current.get(id);selectedBox.visible=!!entry?.ready&&entry.wrapper.visible&&which==='move';
  if(selectedBox.visible)selectedBox.setFromObject(entry.wrapper);draw();
 }
 function mode(which,lane){
  if(which!=='pose')posePoint='';
  tool=which;axis=lane;surface.dataset.tool=tool;
  orbit.enabled=!locked&&(which==='pose'||which==='view'&&['free','rotate'].includes(axis));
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
  const now=++e.gen;e.abort?.abort();e.abort=new AbortController();const signal=e.abort.signal;loading++;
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
    const asset=await new GLTFLoader().parseAsync(data,'');
    if(item?.nativeBombMotions)(await import('../bomb-motion.mjs')).restPose(T,asset);
    actual=asset.scene;
    if(item?.eyeProfile==='spl2-eye-highlight-v1'){
     const {applyNpcEyes,sceneEyeMaterials}=await import('../npc-eyes.mjs');
     await applyNpcEyes(sceneEyeMaterials(actual),data,signal);
    }
    if(item?.rasterProfile==='spl2-additive-lens'){
     const {applyLayoutBlend}=await import('../layout-materials.mjs');
     actual.traverse(node=>{
      if(node.isMesh)for(const material of [].concat(node.material))applyLayoutBlend(material);
     });
    }
    fitOnGround(actual,['scenes','maps'].includes(a.section)?8:1.15);
   }
   if(now!==e.gen||!desired.has(a.id)){held?.clear();dispose(actual);return;}
   for(const child of [...current.values()])if(child.attachedFrom&&e.wrapper.getObjectById(child.attachedFrom.id))root.add(child.wrapper),child.attachedFrom=null;
   e.held?.clear();for(const old of [...e.wrapper.children]){old.removeFromParent();dispose(old);}
   actual.traverse(obj=>{if(obj.isMesh){obj.castShadow=true;obj.receiveShadow=true;}});
   const gaze=made&&createGaze(actual);gaze?.apply(a.joints);
   e.wrapper.add(actual);Object.assign(e,{made,gaze,held,item,profile,pose,ready:true,error:null});
  }catch(err){if(now===e.gen&&err.name!=='AbortError')e.error=err.message||'模型加载失败';}
  finally{loading--;}
 }
 const modelCode=a=>JSON.stringify([a.kind,a.game,a.itemId,a.assetId,a.state,a.pose,a.weapon,a.joints,a.hands]);
 async function sync(actors){
  const turn=++generation;desired=new Set(actors.map(a=>a.id));
  for(const [id,e] of current)if(!desired.has(id)){remove(e);current.delete(id);}
  const work=[];
  for(const a of actors){
   let e=current.get(a.id);
   if(!e){e={wrapper:new T.Group(),gen:0,ready:false,kind:a.kind};e.wrapper.userData.sceneId=a.id;current.set(a.id,e);root.add(e.wrapper);}
   const code=modelCode(a);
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
 function poseRig(){
  const e=current.get(selected);
  return tool==='pose'&&e?.ready&&!e.pending&&e.wrapper.visible&&!exporting?e.made?.rig:null;
 }
 function drawJoints(){
  const rig=poseRig(),w=canvas.clientWidth,h=canvas.clientHeight;
  handles.style.display=rig&&w&&h?'':'none';screenHandles=[];rings=[];
  if(!rig||!w||!h)return;
  handles.setAttribute('viewBox','0 0 '+w+' '+h);
  const project=name=>{
   const b=rig.getObjectByName(name);if(!b?.isBone)return null;
   const v=b.getWorldPosition(new T.Vector3()).project(cam);
   return v.z>1||v.z< -1?null:[(v.x+1)*w/2,(1-v.y)*h/2];
  };
  const lines=links.flatMap(([a,b])=>{const p=project(a),q=project(b);return p&&q?[svgNode('line',{x1:p[0],y1:p[1],x2:q[0],y2:q[1]})]:[];});
  const dots=joints.flatMap(spec=>{
   const [name,...chain]=spec,at=project(name);
   if(!at||at[0]<0||at[0]>w||at[1]<0||at[1]>h||chain.some(n=>!rig.getObjectByName(n)?.isBone))return [];
   screenHandles.push({spec,at});
   return [svgNode('circle',{cx:at[0],cy:at[1],r:name===posePoint?6:4.5,'data-joint':name,...(name===posePoint?{'data-active':''}:{})})];
  });
  for(const control of current.get(selected).gaze?.controls||[]){
   const hit=control.project(cam,w,h);if(!hit)continue;
   const [cx,cy]=hit.at;
   if(cx<0||cx>w||cy<0||cy>h)continue;
   screenHandles.push(hit);
   dots.push(svgNode('circle',{cx,cy,r:5,'data-joint':control.name,'data-eye':'',...(control.name===posePoint?{'data-active':''}:{})}));
  }
  const active=screenHandles.find(h=>h.spec[0]===posePoint);
  const pivot=active?.drag?rig.getObjectByName('Head'):posePoint&&rig.getObjectByName(posePoint);
  const center=active?.at||(pivot&&project(posePoint));
  if(center&&pivot?.isBone&&center[0]>=0&&center[0]<=w&&center[1]>=0&&center[1]<=h){
   const orientation=cam.quaternion.clone().invert().multiply(worldQuat(pivot));
   const radius=clamp(Math.min(w,h)*.15,46,64);
   rings=jointDrag?.rings||rotationRings(center,orientation,radius,screenHandles.map(h=>h.at),w,h);
  }
  const overlay=[];
  for(const back of [true,false])for(const ring of rings){
   const pts=back?ring.points.slice(32):ring.points.slice(0,33);
   overlay.push(svgNode('path',{'data-ring':ring.axis,d:'M'+pts.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join('L'),
    fill:'none',stroke:ring.color,'stroke-width':jointDrag?.ring===ring?3.8:2.3,opacity:back ? .48 : 1}));
  }
  for(const ring of rings){
   const [x,y]=ring.label,label=svgNode('g',{'data-axis-label':ring.axis});
   label.append(svgNode('circle',{cx:x,cy:y,r:8,style:'fill:'+ring.color}));
   const text=svgNode('text',{x,y:y+3.5,'text-anchor':'middle'});text.textContent=ring.axis;
   label.append(text);overlay.push(label);
  }
  if(rings.length&&jointDrag?.bone?.isBone&&jointDrag.patch){
   const {ring,degrees}=jointDrag,[x,y]=ring.center;
   const readout=svgNode('text',{x:clamp(x,32,w-32),y:y>ring.radius+28?y-ring.radius-13:y+ring.radius+19,
    'text-anchor':'middle','data-angle':'',fill:ring.color});
   readout.textContent=ring.axis+' '+degrees+'°';overlay.push(readout);
  }
  handles.replaceChildren(...lines,...overlay,...dots);
 }
 function jointHit(event){
  const r=canvas.getBoundingClientRect();let distance=event.pointerType==='touch'?25:15,hit=null;
  for(const h of screenHandles){
   const d=Math.hypot(event.clientX-r.left-h.at[0],event.clientY-r.top-h.at[1]);
   if(d<distance){distance=d;hit=h;}
  }
  if(rings.length){
   const p=[event.clientX-r.left,event.clientY-r.top],touch=event.pointerType==='touch';
   if(!hit||distance>(touch?12:7)){
    const ring=pickRing(rings,p,touch);
    if(ring)return {spec:[posePoint],ring,p};
   }
  }
  return hit;
 }
 const swallow=e=>{e.preventDefault();e.stopImmediatePropagation();};
 const world=b=>b.getWorldPosition(new T.Vector3());
 const worldQuat=b=>b.getWorldQuaternion(new T.Quaternion());
 function aim(b,path,target){
  const pivot=world(b),from=world(path).sub(pivot),to=target.clone().sub(pivot);
  if(from.lengthSq()<1e-9||to.lengthSq()<1e-9)return;
  const q=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()).multiply(worldQuat(b));
  b.quaternion.copy(worldQuat(b.parent).invert().multiply(q));b.updateWorldMatrix(false,true);
 }
 function poseDown(event){
  if(tool!=='pose'||event.button!==0)return;
  if(jointDrag){swallow(event);return;}
  const hit=jointHit(event),rig=poseRig();if(!rig||!hit)return;
  const [name,...names]=hit.spec;
  const drag={e:current.get(selected),id:event.pointerId,name,x:event.clientX,y:event.clientY,patch:null};
  if(hit.ring){
   const bone=rig.getObjectByName(name);
   const base=bone?.isBone?bone.quaternion.clone():drag.e.spec.joints?.[name]||[0,0,0];
   jointDrag={...drag,ring:hit.ring,rings,angle:ringDrag(hit.ring,hit.p),bone,base};
  }else if(hit.drag)jointDrag={...drag,eye:hit.drag};
  else {
   const bones=names.map(n=>rig.getObjectByName(n)),tip=rig.getObjectByName(name);
   const end=world(tip),plane=new T.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new T.Vector3()),end);
   rayAt(event.clientX,event.clientY);
   const initial=ray.ray.intersectPlane(plane,new T.Vector3());if(!initial)return;
   jointDrag={...drag,bones,tip,plane,offset:end.sub(initial),base:bones.map(b=>b.quaternion.clone())};
  }
  posePoint=name;canvas.setPointerCapture(event.pointerId);draw();swallow(event);
  if(!hit.drag&&!hit.ring)onJoint?.(name);
 }
 function poseMove(event){
  const g=jointDrag;
  if(!g){if(tool==='pose')canvas.toggleAttribute('data-over-joint',!!jointHit(event));return;}
  if(g.id!==event.pointerId)return;
  swallow(event);
  if(!g.patch&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<3)return;
  if(tool!=='pose'||current.get(selected)!==g.e||g.e.pending||exporting)return;
  if(g.ring){
   const r=canvas.getBoundingClientRect(),angle=g.angle([event.clientX-r.left,event.clientY-r.top]);
   g.degrees=Math.round(T.MathUtils.radToDeg(angle));
   const edits={...g.e.spec.joints};
   if(g.bone?.isBone)edits[g.name]=rotateJoint(g.bone,g.base,g.ring.unit,angle);
   else {
    // Eyes are UV controls. Tilt vertically, pan horizontally or orbit the gaze.
    const [x,y]=g.base,c=Math.cos(angle),s=Math.sin(angle);
    edits[g.name]=g.ring.axis==='X'?gazeVector(x,y+angle):g.ring.axis==='Y'?gazeVector(x+angle,y):gazeVector(x*c+y*s,y*c-x*s);
    g.e.gaze.apply(edits);
   }
   updateDrag(g,edits);return;
  }
  if(g.eye){
   const joints={...g.e.spec.joints,[g.name]:g.eye(event.clientX-g.x,event.clientY-g.y)};
   g.e.gaze.apply(joints);
   updateDrag(g,joints);return;
  }
  rayAt(event.clientX,event.clientY);
  const target=ray.ray.intersectPlane(g.plane,new T.Vector3());if(!target)return;target.add(g.offset);
  const [top,mid]=g.bones;
  g.bones.forEach((b,i)=>b.quaternion.copy(g.base[i]));top.updateWorldMatrix(true,true);
  if(mid){
   const origin=world(top), elbow=world(mid).sub(origin), tail=world(g.tip).sub(world(mid));
   const a=elbow.length(),b=tail.length(),reach=target.clone().sub(origin);
   if(a<1e-5||b<1e-5||reach.lengthSq()<1e-9)return;
   const length=clamp(reach.length(),Math.abs(a-b)+1e-5,a+b-1e-5);
   const dir=reach.normalize(),across=elbow.clone().addScaledVector(dir,-elbow.dot(dir));
   if(across.lengthSq()<1e-8){
    across.set(0,-1,0).applyQuaternion(cam.quaternion).addScaledVector(dir,dir.dot(new T.Vector3(0,1,0).applyQuaternion(cam.quaternion)));
    if(across.lengthSq()<1e-8)across.set(1,0,0).applyQuaternion(cam.quaternion).cross(dir);
   }
   const along=(a*a-b*b+length*length)/(2*length);
   const bend=origin.clone().addScaledVector(dir,along).addScaledVector(across.normalize(),Math.sqrt(Math.max(0,a*a-along*along)));
   aim(top,mid,bend);aim(mid,g.tip,origin.addScaledVector(dir,length));
  }else if(top!==g.tip)aim(top,g.tip,target);
  else{
   const angle=new T.Euler((event.clientY-g.y)*.008,(event.clientX-g.x)*.009,0,'YXZ');
   const q=new T.Quaternion().setFromEuler(angle),parent=worldQuat(top.parent),basis=parent.clone().invert().multiply(cam.quaternion);
   top.quaternion.copy(basis.clone().multiply(q).multiply(basis.invert()).multiply(g.base[0]));
  }
  const edits={...g.e.spec.joints};
  for(const bone of g.bones)edits[bone.name]=[bone.rotation.x,bone.rotation.y,bone.rotation.z].map(T.MathUtils.radToDeg);
  updateDrag(g,edits);
 }
 function updateDrag(g,joints){
  g.patch={joints};onTransform(g.e.spec.id,g.patch,false);
  g.e.spec={...g.e.spec,joints};g.e.code=modelCode(g.e.spec);draw();
 }
 function poseFinish(event){
  const g=jointDrag;if(g?.id!==event.pointerId)return;
  jointDrag=null;swallow(event);if(g.ring)draw();
  if(g.patch){onTransform(g.e.spec.id,g.patch,true);g.e.code=modelCode(g.e.spec);}
 }
 canvas.addEventListener('pointerdown',poseDown,true);
 canvas.addEventListener('pointermove',poseMove,true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,poseFinish,true);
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
  if(tool==='view'||tool==='pose'){
   active=[event.clientX,event.clientY];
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
  if((tool==='view'||tool==='pose')&&active&&event.type!=='pointercancel'&&Math.hypot(event.clientX-active[0],event.clientY-active[1])<6){const id=pick(event.clientX,event.clientY);if(tool==='pose'&&posePoint){posePoint='';draw();}if(id)onSelect(id);}active=null;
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
    items.push({original,tracked,gaze:e.gaze,joints:e.spec.joints,frames:anim.keys.map(key=>(key.poses?.[id]||e.spec).joints)});
   }finally{mixRig(original,original,0);}
  }
  animationBones=items;
 }
 function endAnimation(){if(animationBones)for(const x of animationBones){mixRig(x.original,x.original,0);x.gaze?.apply(x.joints);}animationBones=null;draw();}
 function animationAt(anim,t,original){
  const a=anim.keys.length>1?poseAt(anim.keys,t,anim.smooth):null;
  if(a){
   if(animationBones){let k=0,part=t;while(k<anim.keys.length-1&&part>=anim.keys[k].hold){part-=anim.keys[k].hold;k++;}const next=Math.min(anim.keys.length-1,k+1),step=clamp(part/(anim.keys[k].hold||1),0,1),ease=anim.smooth?step*step*(3-2*step):step;
    for(const x of animationBones){mixRig(x.tracked[k],x.tracked[next],ease);x.gaze?.apply(x.frames[k],x.frames[next],ease);}}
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
  const former=selectedBox.visible;selectedBox.visible=false;gizmo.visible=false;handles.style.display='none';exporting=true;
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
 // Use the saved lens at the card's aspect ratio without moving the editor
 // camera, resizing its canvas or baking selection and pose controls into it.
 function paintPreview(ctx){
  if(loading||exporting||renderer.getContext().isContextLost())return false;
  const {width,height}=ctx.canvas,view=cam.clone();
  view.aspect=width/height;view.updateProjectionMatrix();
  const box=selectedBox.visible,axes=gizmo.visible;
  try{
   selectedBox.visible=gizmo.visible=false;
   renderer.render(scene,view);ctx.drawImage(canvas,0,0,width,height);
   return true;
  }finally{
   selectedBox.visible=box;gizmo.visible=axes;
   if(canvas.isConnected)renderer.render(scene,cam);
  }
 }
 function destroy(){
  window.removeEventListener('site-theme-change',updateSelectionColor);
  for(const e of current.values())remove(e);
  current.clear();desired.clear();orbit.dispose();key.shadow.dispose();
  dispose(scene);renderer.dispose();renderer.forceContextLoss();
  handles.remove();canvas.remove();
 }
 setCamera({});return {canvas,sync,paintPreview,destroy,resize,mode,mark,selectJoint(name){if(tool==='pose'){posePoint=name;draw();}},frame,bounds,setCamera,getCamera:snapCamera,setupLight,capture,prepareAnimation,endAnimation,animationAt,draw,entry:id=>current.get(id),applyPlacement:a=>{const e=current.get(a.id);if(e){e.spec=a;apply(e,a);extraLight(e,a.ownLight);draw();}},retry:()=>{for(const e of current.values())if(e.error)e.code=null;},hasMissing:()=>[...current.values()].some(e=>!e.spec.hidden&&(!!e.error||!e.ready)),loading:()=>loading};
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
export function lockStrings(date=new Date()){return {day:new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(date),time:new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}).format(date)};}
function drawLock(ctx,w){
 const {width:a,height:b}=ctx.canvas,{day,time}=lockStrings();ctx.save();ctx.fillStyle='#fff';ctx.textAlign='center';ctx.shadowColor='#000a';ctx.shadowBlur=a*.014;
 if(w.clock){ctx.font='600 '+a*.041+'px system-ui';ctx.fillText(day,a/2,b*.155);ctx.save();ctx.translate(a/2,b*.24);ctx.scale(1,w.clockHeight);ctx.font='750 '+a*.15+'px system-ui';ctx.fillText(time,0,0);ctx.restore();}
 if(w.shortcuts){ctx.font='600 '+a*.055+'px system-ui';for(const [x,s] of [[.13,'◉'],[.87,'▣']]){ctx.beginPath();ctx.fillStyle='#0008';ctx.arc(a*x,b*.92,a*.045,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(s,a*x,b*.934);}}
 ctx.restore();
}
