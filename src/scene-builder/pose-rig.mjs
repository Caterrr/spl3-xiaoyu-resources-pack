import {AnimationClip,Quaternion,QuaternionKeyframeTrack,VectorKeyframeTrack,Vector3,Euler,MathUtils} from '../vendor/three/build/three.module.min.js';
import {point,angle,limb,mirrorRotation} from './limbs.mjs';
import {createGaze,gazeVector} from './gaze.mjs';

const {degToRad:rad,radToDeg:deg,clamp}=MathUtils;
const sides=['L','R'],other=s=>s==='L'?'R':'L',hand=s=>s==='L'?'left':'right';
const xyz=['x','y','z'],zero=[0,0,0],vector=()=>new Vector3();
const positionKey=id=>'@'+id;
const ranks={open:[0,0,0,0,0],relaxed:[.12,.25,.38,.48,.53],fist:[1,1,1,1,1],grip:[.36,.52,.65,.73,.81],point:[.42,0,.9,.95,1],peace:[.35,0,0,.95,1],thumb:[0,.9,.95,1,1],rock:[.3,0,.95,.95,0],ok:[.68,.67,0,.04,.06]};
const limbs={arm:['Arm_1','Arm_2','Wrist'],leg:['Leg_1','Leg_2','Ankle']};
const rotations=b=>xyz.map(k=>deg(b.rotation[k]));
const sideOf=name=>name.match(/(?:_|^Front|^Scaler_[FR])([LR])(?:_\d+)?$/i)?.[1].toUpperCase();
const sibling=(id,side)=>id.replace(new RegExp(side+'(?=(_\\d+)?$)','i'),other(side));
const finger=id=>/^Finger_([A-E])_([123])_([LR])$/.exec(id);
const finger2=id=>/^finger([AB])([12])_([LR])$/.exec(id);
export function digitOf(id){
 const match=finger(id)||finger2(id);
 if(match)return {index:'ABCDE'.indexOf(match[1])+Number(id.startsWith('f')),segment:+match[2],side:match[3]};
 if(/^thumb_[LR]$/.test(id))return {index:0,segment:1,side:id.at(-1)};
}
export const curlKey=(side,n)=>'Curl_'+n+'_'+side;
export function clearFingers(joints,side,index){
 return Object.fromEntries(Object.entries(joints).filter(([id])=>{
  const digit=digitOf(id);
  return !(digit?.side===side&&(index==null||index===digit.index))&&!(index==null?id.startsWith('Curl_')&&id.endsWith('_'+side):id===curlKey(side,index));
 }));
}

export function curlFingers(joints,side,index,value,count){
 const next=clearFingers(joints,side,index);
 for(let i=0;i<count;i++)if(index==null||i===index)next[curlKey(side,i)]=[MathUtils.clamp(value,0,100),0,0];
 return next;
}
const curlAngles=(digit,s2)=>s2?(digit.index?[-63,-71]:[-34]):(digit.index?[60,72,47]:[26,38,24]);

// Keep the complete bind hierarchy for existing projects and exports. Only
// the primary pivots are interactive, one per finger or independent lock.
const body=['Head','Spine_3','Skl_Root',...sides.flatMap(s=>
 ['Arm_1','Arm_2','Wrist','Leg_1','Leg_2','Ankle'].map(k=>k+'_'+s))];
const expression=/^(?:Gaze(?:_[LR])?|Blink_[LR]|Head_Eyeblow_[LR]|Mouth_Corner_[LR]|Mouth_Joe|eyebrow\d*|mouth00)$/;
export function poseTargets(controls,rotate=false){
 const zones={body:body.filter(k=>controls.has(k)&&(rotate||!k.startsWith('Leg_1_'))),face:[],hair:[],L:[],R:[]};
 const hair=new Set();
 for(const c of controls.values()){
  if(c.group==='face'&&expression.test(c.id))zones.face.push(c.id);
  if(c.digit?.segment===1)zones[c.digit.side].push(c.id);
  if(c.group==='hair'&&!/^(?:Z_|Scaler|Ph[yi]sicsRoot|Nape_Root|Hair_All)/i.test(c.id))hair.add(c.bone);
 }
 for(const side of sides)if(controls.has('Grip_'+side))zones[side].push('Grip_'+side);
 for(const {id,bone,group} of controls.values()){
  if(group!=='hair'||!hair.has(bone))continue;
  const parent=bone.parent;
  if(!hair.has(parent)||/^(?:Head_Root|Hair)$/i.test(parent.name)||parent.children.filter(b=>hair.has(b)).length>1)zones.hair.push(id);
 }
 return zones;
}

function hairBones(character,meshes){
 const result=new Set(),used=new Set(),mounted=new Set();
 // The second game's meshes are reparented onto the player. In particular
 // Hair03_01's mesh is just called "base", but its bones still use this mount.
 character.getObjectByName('Hair_Mount')?.traverse(b=>mounted.add(b));
 character.traverse(o=>{
  if(!o.isSkinnedMesh)return;
  let parent=o;
  while(parent&&!/^(Har_|Hair_Mount$|Hair\d)/i.test(parent.name))parent=parent.parent;
  if(!mounted.size&&!parent)return;
  const {skinWeight,skinIndex}=o.geometry.attributes;
  let mountedHair=false;
  for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
   if(skinWeight.getComponent(i,j)<=1e-5)continue;
   const b=o.skeleton.bones[skinIndex.getComponent(i,j)];
   if(!mounted.size||mounted.has(b)){used.add(b);mountedHair=true;}
  }
  if(mountedHair)meshes.add(o);
 });
 for(const bone of used){
  for(let b=bone;b?.isBone;b=b.parent){
   if(/^(?:Head|Hair_Mount|base|nw4f_root(?:_\d+)?)$/i.test(b.name))break;
   result.add(b);
  }
 }
 return result;
}

// Snapshot the authored bind transforms before applying the library pose.
// Hair and eyebrows sometimes each own a bone called Head_Root.
export function createPoseRig(made,setPreset){
 const {character,game}=made,s2=game==='spl2';
 const records=new Map(),all=new Map(),controls=new Map(),hairMeshes=new Set(),hair=hairBones(character,hairMeshes);
 character.updateMatrixWorld(true);
 character.traverse(bone=>{
  if(!bone.isBone)return;
  const id=hair.has(bone)&&/^head_root$/i.test(bone.name)?'HairRoot':bone.name;
  const info={id,bone,bind:bone.quaternion.clone(),bindPos:bone.position.clone(),bindSize:bone.scale.clone(),
   parentBind:angle(bone.parent),units:bone.parent.getWorldScale(vector()).x};
  all.set(bone,info);
  if(!records.has(id))records.set(id,info);
 });
 setPreset();
 const gaze=createGaze(character);
 for(const r of all.values()){
  r.base=r.bone.quaternion.clone();r.origin=r.bone.position.clone();
 }
 const get=id=>records.get(id)?.bone;
 function add(group,id,type='rotate',props={}){
  const r=records.get(id);
  if(!r&&type!=='gaze'&&type!=='blink')return;
  const side=sideOf(id),mate=side&&sibling(id,side);
  controls.set(id,{...r,id,group,type,side,mate:mate&&records.has(mate)?mate:null,...props});
 }
 for(const id of ['Head','Neck','Spine_3','Spine_2','Spine_1','Skl_Root','Waist'])add('body',id,id==='Skl_Root'?'root':'rotate');
 for(const side of sides){
  add('body','Clavicle_'+side);
  for(const [family,list] of Object.entries(limbs)){
   const chain=list.map(k=>k+'_'+side),valid=chain.every(get);
   chain.forEach((id,i)=>add('body',id,valid?['rotate','bend','reach'][i]:'rotate',valid?{family,chain}:{}));
  }
  add('body','Toe_'+side);
 }
 if(gaze){
  add('face','Gaze','gaze');
  for(const c of gaze.controls)add('face',c.name,'gaze',{mate:'Gaze_'+other(sideOf(c.name))});
  if(gaze.blink)for(const s of sides)add('face','Blink_'+s,'blink',{mate:'Blink_'+other(s)});
 }
 if(s2){
  for(const id of records.keys())if(/^eyebrow\d*$/i.test(id)||id==='mouth00')add('face',id,'face');
  for(const s of sides)add('face','ear_'+s);
 }else{
  for(const id of ['Head_Eyeblow','Mouth_Corner','Head_Cheek','Ear'])for(const s of sides)add('face',id+'_'+s,id==='Ear'?'rotate':'face');
  add('face','Mouth_Joe','face');
 }
 for(const side of sides){
  const bone=get('Wrist_'+side),id='Grip_'+side;
  if(bone&&[...records.keys()].some(k=>digitOf(k)?.side===side)){
   controls.set(id,{id,bone,side,mate:'Grip_'+other(side),type:'grip',group:'fingers'});
  }
 }
 for(const [id,r] of records){
  const digit=digitOf(id);
  if(digit)add('fingers',id,'rotate',{digit});
  if(hair.has(r.bone))add('hair',id,'hair');
 }
 // The second game's eyebrow and lip pivots are at the base of the model.
 // Locate their actual skinned surfaces before projecting the handles.
 if(s2)character.traverseVisible(o=>{
  const c=controls.get(o.name.split('__')[0]);
  if(c?.type==='face'&&o.boundingSphere){
   const center=o.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
   c.anchor=c.bone.worldToLocal(center);
  }
 });
 for(const id of records.keys())if(!controls.has(id)&&!/^Head_Eyeblow_[LR]_1$/.test(id))add('other',id);
 // Keep the transforms when headgear hides a part, and expose its controls
 // again as soon as it is visible. No reloading the actor or scanning weights.
 const ranges=new Map([...controls].map(([id,c])=>[id,moveRange(c)]));
 const covered=[...controls.values()].filter(c=>c.group==='hair'||/^ear_[LR]$/i.test(c.id));
 function visibility(hideHair,hideEars){
  for(const c of covered){
   if(c.group==='hair'?hideHair:hideEars)controls.delete(c.id);
   else if(!controls.has(c.id))controls.set(c.id,c);
  }
 }
 const gripTargets=(hands,joints,side)=>{
  const handPose=ranks[hands?.[hand(side)]];
  return Array.from({length:s2?3:5},(_,i)=>joints[curlKey(side,i)]?.[0]??(handPose&&handPose[i]*100));
 };
 function rotationBase(c,hands,joints){
  if(!c.digit)return c.base;
  const {index,side,segment}=c.digit;
  const curl=gripTargets(hands,joints,side)[index];
  if(curl==null)return c.base;
  const angle=rad(curlAngles(c.digit,s2)[segment-1]*clamp(curl,0,100)/100);
  return c.bind.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),angle));
 }
 // Reapply manual finger rotations relative to the new bend. Each sample
 // uses the stored pose, so moving the slider back never compounds a twist.
 function bendFingers(joints,hands,side,index,value){
  const next=curlFingers(joints,side,index,value,s2?3:5);
  for(const [id,angles] of Object.entries(joints)){
   const c=controls.get(id);
   if(c?.digit?.side!==side||index!=null&&c.digit.index!==index)continue;
   const old=new Quaternion().setFromEuler(new Euler(...angles.map(rad)));
   const delta=rotationBase(c,hands,joints).clone().invert().multiply(old);
   const e=new Euler().setFromQuaternion(rotationBase(c,hands,next).clone().multiply(delta));
   next[id]=xyz.map(k=>deg(e[k]));
  }
  return next;
 }
 // Estimate the starting curl from the posed knuckles, including library
 // poses. Reading an estimate must never overwrite the artist's rotations.
 function curlLevels(hands,joints,side){
  const values=gripTargets(hands,joints,side),angles=values.map(()=>[]);
  for(const {bone,bind,digit,id} of controls.values()){
   if(digit?.side!==side)continue;
   const q=bind.clone().invert().multiply(bone.quaternion);
   const z=wrap(deg(2*Math.atan2(q.z,q.w)));
   angles[digit.index].push(clamp(z/curlAngles(digit,s2)[digit.segment-1],0,1)*100);
   if(joints[id]&&!joints[curlKey(side,digit.index)])values[digit.index]=null;
  }
  return values.map((v,i)=>v??(angles[i].length?average(angles[i]):0));
 }
 function apply(joints={},hands={}){
  const levels=Object.fromEntries(sides.map(s=>[s,gripTargets(hands,joints,s)]));
  for(const [id,r] of records){
   const b=r.bone,digit=controls.get(id)?.digit;
   b.position.copy(r.origin);b.quaternion.copy(r.base);
   // Blender's master grip drives 26/38/24 degrees on the thumb, 60/72/47 on the fingers.
   const grip=digit&&levels[digit.side][digit.index];
   if(grip!=null){
    const n=digit.segment-1;
    const curl=curlAngles(digit,s2);
    b.quaternion.copy(r.bind);b.rotateZ(rad(curl[n]*clamp(grip,0,100)/100));
   }
   if(Object.hasOwn(joints,id))b.rotation.set(...joints[id].map(rad));
   const key=id.replace(/^(Head_Eyeblow_[LR])_1$/,'$1');
   const offset=joints[positionKey(key)];
   if(offset){
    const limit=ranges.get(key);
    if(limit)b.position.add(vector().fromArray(offset.map((x,i)=>clamp(x,...limit[i]))).applyQuaternion(r.parentBind.clone().invert()).multiplyScalar(.01/r.units));
   }
  }
  character.updateWorldMatrix(true,true);
  if(gaze)gaze.apply(resolveLook(joints));
 }
 // Positive X is character left. The gaze target can follow the head, or
 // stay in character space while the neck and torso are being posed.
 function faceFrame(){
  const head=records.get('Head');
  return angle(character).invert().multiply(angle(head.bone)).multiply(head.bind.clone().invert()).multiply(head.parentBind.clone().invert());
 }
 function resolveLook(joints){
  if(!joints.Look_L&&!joints.Look_R)return joints;
  const result={...joints},frame=faceFrame().invert();
  for(const side of sides){
   const target=joints['Look_'+side];if(!target)continue;
   const d=vector().fromArray(target).applyQuaternion(frame),depth=Math.max(.01,d.z);
   result['Gaze_'+side]=gazeVector(d.x/(.56*depth),-d.y/(.44*depth));
  }
  return result;
 }
 function setLook(joints,locked){
  const next={...joints},frame=faceFrame();
  for(const side of sides){
   const [x,y]=joints['Gaze_'+side]||zero;
   if(locked)next['Look_'+side]=new Vector3(x*.56,-y*.44,1).applyQuaternion(frame).toArray();
   else delete next['Look_'+side];
  }
  return next;
 }
 function faceCamera(joints,camera){
  const d=character.worldToLocal(camera.clone()).sub(character.worldToLocal(point(get('Head'))));
  d.add(new Vector3(0,-.21,-.17).applyQuaternion(faceFrame())).normalize();
  const next=resolveLook({...joints,Look_L:d.toArray(),Look_R:d.toArray()});
  return joints.Look_L?next:setLook(next,false);
 }
 // Retain the GLB bind pose and carry the actual frame, including edits to accessory rigs.
 // A name lookup would confuse duplicate roots and leave the wrong rig posed.
 function tracksFor(copy,blender=false){
  const tracks=[];
  function visit(node,clone){
   const record=all.get(node);
   if(record)for(const [prop,base] of [['position',record.bindPos],['quaternion',record.bind],['scale',record.bindSize]]){
    // The Blender loader constrains the separate brow armature to the
    // face control after sampling frame one. Avoid applying its offset twice.
    if(blender&&prop==='position'&&/^Head_Eyeblow_[LR]_1$/.test(record.id)){
     const face=records.get(record.id.slice(0,-2));
     if(face){
      clone.position.sub(face.bone.position).add(face.bindPos);
      continue;
     }
    }
    if(node[prop].equals(base))continue;
    const Track=prop==='quaternion'?QuaternionKeyframeTrack:VectorKeyframeTrack;
    tracks.push(new Track(clone.uuid+'.'+prop,[0,1],[...base,...node[prop]]));
    clone[prop].copy(base);
   }
   node.children.forEach((child,i)=>visit(child,clone.children[i]));
  }
  visit(character,copy);copy.updateMatrixWorld(true);
  return tracks.length?[new AnimationClip('YY Current Pose',-1,tracks)]:[];
 }
 function refreshBounds(){
  // Mounting can move the rig before its first render. Only updateMatrixWorld
  // runs SkinnedMesh's bindMatrixInverse update, keeping bounds mesh-local.
  character.parent?.updateWorldMatrix(true,false);
  character.updateMatrixWorld(true);
  character.traverse(o=>{if(o.isSkinnedMesh){o.computeBoundingBox();o.computeBoundingSphere();}});
 }
 return {controls,visibility,gaze,hairMeshes,rotationBase,bendFingers,fingerCount:s2?3:5,resolveLook,setLook,faceCamera,headOrientation:()=>angle(character).multiply(faceFrame()),apply,tracksFor,refreshBounds,curlLevels,get,character,s2};
}

function moveRange(c){
 if(c?.type==='root')return [[-100,100],[-100,100],[-100,100]];
 if(c?.type==='hair')return [[-15,15],[-15,15],[-15,15]];
 if(c?.type==='face')return c.id==='Mouth_Joe'?[[0,0],[-5,0],[0,0]]:[[-2.5,2.5],[-1.4,1.4],[-2,2]];
}

const pair=id=>id==='Gaze'?['L','R']:[id.at(-1)];
const blinkKey=s=>'Blink_'+s;
const eyes=(joints,id)=>pair(id).map(s=>joints['Gaze_'+s]||zero);
const average=values=>values.reduce((a,b)=>a+b,0)/values.length;
const wrap=v=>Math.round(((v+540)%360-180)*10)/10;
const component=(v,k)=>v[xyz[k]];
const worldScale=o=>o.getWorldScale(vector()).x;

function limbFor(rig,ids){
 const forward=new Vector3(0,0,ids[0].startsWith('Leg')?1:-1).applyQuaternion(angle(rig.character));
 return limb(ids.map(rig.get),forward);
}
function twistAngle(c,child){
 const axis=point(child).sub(point(c.bone)).applyQuaternion(angle(c.bone).invert()).normalize();
 const q=c.base.clone().invert().multiply(c.bone.quaternion);
 return wrap(deg(2*Math.atan2(axis.dot(vector().set(q.x,q.y,q.z)),q.w)));
}
// Match MCH-脚跟 / MCH-前掌 from the source rig. Lift the heel around
// the ball of the foot or the toes around the heel, not the ankle pivot.
function footRoll(rig,c,frame,from,to){
 const ankle=rig.controls.get(c.chain[2]),b=ankle.bone;
 const rest=ankle.parentBind.clone().multiply(ankle.bind),x=new Vector3(1,0,0);
 const flat=angle(b).multiply(rest.clone().invert()).multiply(new Quaternion().setFromAxisAngle(x,-rad(from)));
 const scale=worldScale(rig.character);
 function offset(v){
  const p=new Vector3(0,-.1276,v>0?.179:-.081);
  if(rig.s2)p.z*=.71;
  return p.clone().sub(p.applyAxisAngle(x,rad(v))).applyQuaternion(flat).multiplyScalar(scale);
 }
 frame.solve(frame.end.clone().sub(offset(from)).add(offset(to)));
 const target=flat.multiply(new Quaternion().setFromAxisAngle(x,rad(to))).multiply(rest);
 b.quaternion.copy(angle(b.parent).invert().multiply(target));
}
export function isRotatable(c){return c&&!['face','gaze','blink','grip'].includes(c.type);}
export function poseFields(rig,c,joints,rotate,hands){
 const fields=[];
 const field=(name,value,min,max,unit='°',step=1)=>fields.push({name,value:Math.round(value/step)*step,min,max,unit,step});
 if(c.digit&&!rotate){
  field('bend',rig.curlLevels(hands,joints,c.side)[c.digit.index],0,100,'%');
 }else if(c.type==='grip'){
  field('grip',average(rig.curlLevels(hands,joints,c.side)),0,100,'%');
 }else if(c.type==='blink'){
  field('blink',joints[c.id]?.[0]||0,0,100,'%');
 }else if(c.type==='gaze'){
  const values=eyes(rig.resolveLook(joints),c.id);
  field('horizontal',100*average(values.map(p=>p[0])),-100,100,'%');
  field('vertical',-100*average(values.map(p=>p[1])),-100,100,'%');
  if(rig.gaze.blink)field('blink',average(pair(c.id).map(s=>joints[blinkKey(s)]?.[0]||0)),0,100,'%');
 }else if(rotate||c.type==='rotate'){
  // Simple controls use character axes, rings and exact angles use local bone axes.
  const q=c.parentBind.clone().multiply(c.bone.quaternion).multiply(c.base.clone().invert()).multiply(c.parentBind.clone().invert());
  const simple=!rotate&&c.group==='body';
  const local=rig.rotationBase(c,hands,joints).clone().invert().multiply(c.bone.quaternion);
  const values=simple?new Euler().setFromQuaternion(q,'YXZ').toArray():new Euler().setFromQuaternion(local).toArray();
  const names=simple?['nod','turn','tilt']:['X','Y','Z'];
  names.forEach((k,i)=>field(k,deg(values[i]),simple&&i===0?-90:-180,simple&&i===0?90:180));
 }else if(c.chain){
  const frame=limbFor(rig,c.chain);
  if(!frame)return fields;
  if(c.type==='reach'){
   const reach=frame.end.clone().sub(frame.start).applyQuaternion(angle(rig.character).invert()).multiplyScalar(100/worldScale(rig.character));
   const range=Math.ceil((point(rig.get(c.chain[1])).distanceTo(frame.start)+point(rig.get(c.chain[1])).distanceTo(frame.end))*100/worldScale(rig.character));
   for(const [i,k] of ['horizontal','vertical','depth'].entries())field(k,component(reach,i),-range,range,'cm',.1);
  }
  field('bend',deg(frame.bend),0,179);
  field('swivel',poleAngle(rig,c,frame),-180,180);
  field('upperTwist',twistAngle(rig.controls.get(c.chain[0]),rig.get(c.chain[1])),-180,180);
  field('lowerTwist',twistAngle(rig.controls.get(c.chain[1]),rig.get(c.chain[2])),-180,180);
  if(c.family==='leg'&&rig.get('Toe_'+c.side))field('roll',joints['Roll_'+c.side]?.[0]??0,-35,70);
 }else{
  const range=moveRange(c),offset=joints[positionKey(c.id)]||zero;
  for(const [i,k] of ['horizontal','vertical','depth'].entries()){
   const [min,max]=range[i];if(min!==max)field(k,offset[i],min,max,'cm',c.type==='face'?.05:.1);
  }
 }
 return fields;
}
function poleAngle(rig,c,frame){
 const {axis,pole}=frame;
 const forward=new Vector3(0,0,c.family==='leg'?1:-1).applyQuaternion(angle(rig.character));
 forward.addScaledVector(axis,-axis.dot(forward));
 if(forward.lengthSq()<1e-6)return 0;
 forward.normalize();
 return Math.round(deg(Math.atan2(axis.dot(vector().crossVectors(forward,pole)),forward.dot(pole))));
}

export function resetJoint(rig,c,joints,{mirror=false,rotate=false}={}){
 const paired=mirror&&rig.controls.has(c.mate);
 let next={...joints};
 for(const id of [c.id,...(paired?[c.mate]:[])]){
  const item=rig.controls.get(id);
  if(!item)continue;
  if(item.type==='grip')next=clearFingers(next,item.side);
  if(item.digit&&!rotate)next=clearFingers(next,item.side,item.digit.index);
  if(item.type==='gaze'){
   for(const s of pair(id)){
    delete next['Gaze_'+s];delete next[blinkKey(s)];delete next['Look_'+s];
   }
   if(!paired&&id!=='Gaze'&&(next.Look_L||next.Look_R)){
    const unlocked=rig.setLook(rig.resolveLook(next),false);
    return unlocked;
   }
  }
  if(item.chain&&!rotate&&item.type!=='rotate'){
   for(const key of item.chain)delete next[key];
   if(item.family==='leg')delete next['Roll_'+item.side];
  }
  if(rotate&&item.type==='reach'&&item.family==='leg')delete next['Roll_'+item.side];
  if(!rotate)delete next[positionKey(id)];
  delete next[id];
 }
 return next;
}

// A drag is a transaction: every sample starts at the same pose. Only release
// writes a project edit, so a cancelled touch can be rolled back exactly.
export function beginPoseEdit(rig,c,joints,hands,{mirror=false,pin=false,rotate=false}={}){
 const {bone,id,type}=c,partner=mirror&&rig.controls.get(c.mate);
 const frame=c.chain&&limbFor(rig,c.chain);
 const bases=bone&&{q:bone.quaternion.clone(),parent:angle(bone.parent)};
 const legs=pin&&type==='root'?sides.map(s=>{
  const ids=limbs.leg.map(k=>k+'_'+s);
  if(!ids.every(rig.get))return null;
  const [hip,knee,end]=ids.map(k=>point(rig.get(k)));
  return {ids,end,foot:angle(rig.get(ids[2])),length:hip.distanceTo(knee)+knee.distanceTo(end)};
 }).filter(Boolean):[];
 const offset=joints[positionKey(id)]||zero;
 const fields=poseFields(rig,c,joints,rotate,hands),initial=name=>fields.find(f=>f.name===name)?.value||0;
 const baseEyes=type==='gaze'?eyes(rig.resolveLook(joints),id):null;
 const restore=()=>rig.apply(joints,hands);
 const rotation=(q)=>{
  restore();bone.quaternion.copy(q);
  return finish({...joints},[id]);
 };
 function finish(next,changed){
  for(const name of changed){
   const item=rig.controls.get(name);if(!item)continue;
   next[name]=rotations(item.bone);
   const mate=partner&&rig.controls.get(item.mate);
   if(mate){mate.bone.quaternion.copy(mirrorRotation(item,mate));next[mate.id]=rotations(mate.bone);}
  }
  rig.apply(next,hands);
  // Project the pelvis into the overlap of the two reach spheres before
  // solving each knee. A locked foot must not slide when dragged too far.
  if(legs.length){
   const correction=vector();
   const hips=legs.map(l=>point(rig.get(l.ids[0])));
   for(let pass=0;pass<10;pass++)for(const [i,{end,length}] of legs.entries()){
    const reach=hips[i].clone().add(correction).sub(end);
    if(reach.length()>length)correction.addScaledVector(reach,length/reach.length()-1);
   }
   if(correction.lengthSq()>1e-12){
    const delta=correction.applyQuaternion(bases.parent.clone().invert()).applyQuaternion(c.parentBind)
     .multiplyScalar(100*c.units/worldScale(bone.parent));
    next[positionKey(id)]=delta.add(vector().fromArray(next[positionKey(id)]||zero)).toArray();
    rig.apply(next,hands);
   }
  }
  for(const {ids,end,foot} of legs){
   const target=limbFor(rig,ids);
   if(!target)continue;
   target.solve(end);
   const ankle=rig.get(ids[2]);
   ankle.quaternion.copy(angle(ankle.parent).invert().multiply(foot));
   for(const key of ids)next[key]=rotations(rig.get(key));
  }
  if(legs.length)rig.character.updateWorldMatrix(true,true);
  return next;
 }
 function move(values){
  const range=moveRange(c);
  const p=values.map((v,i)=>clamp(v,...range[i]));
  const next={...joints,[positionKey(id)]:p};
  if(partner)next[positionKey(c.mate)]=[-p[0],p[1],p[2]];
  return finish(next,[]);
 }
 function look(values,blink){
  const next={...rig.resolveLook(joints)};
  for(const [i,s] of pair(id).entries()){
   if(blink!=null)next[blinkKey(s)]=[clamp(blink,0,100),0,0];
   else next['Gaze_'+s]=gazeVector(...values[i]);
  }
  if(partner){
   if(blink!=null)next[blinkKey(partner.side)]=[...next[blinkKey(c.side)]];
   else{const [x,y]=next[id];next[partner.id]=[-x,y,0];}
  }
  return finish(next.Look_L&&blink==null?rig.setLook(next,true):next,[]);
 }
 function solve(target,options){
  restore();frame.solve(target,options);
  return finish({...joints},c.chain);
 }
 function field(key,value){
  if(type==='grip'||c.digit&&key==='bend'){
   const digit=c.digit?.index;
   let next=rig.bendFingers(joints,hands,c.side,digit,value);
   if(partner)next=rig.bendFingers(next,hands,partner.side,digit,value);
   return finish(next,[]);
  }
  const coord=['horizontal','vertical','depth'].indexOf(key);
  if(type==='gaze'||type==='blink'){
   if(key==='blink')return look(null,value);
   return look(baseEyes.map(p=>p.with(coord,(coord?-1:1)*value/100)));
  }
  if(coord!==-1){
   if(!frame)return move(offset.with(coord,value));
   const q=angle(rig.character),v=frame.end.clone().sub(frame.start).applyQuaternion(q.clone().invert());
   v[xyz[coord]]=value*.01*worldScale(rig.character);
   return solve(v.applyQuaternion(q).add(frame.start));
  }
  if(key==='roll'){
   restore();
   const v=clamp(value,-35,70);
   footRoll(rig,c,frame,initial(key),v);
   const next={...joints,['Roll_'+c.side]:[v,0,0]};
   if(partner)next['Roll_'+partner.side]=[v,0,0];
   return finish(next,c.chain);
  }
  if(frame&&['bend','swivel','upperTwist','lowerTwist'].includes(key)){
   const opts=key==='bend'?{flex:rad(value)}:{[key]:rad(value-initial(key))};
   if(key==='swivel'&&frame.bend<.06)opts.flex=rad(18);
   return solve(frame.end,opts);
  }
  const i=['nod','turn','tilt'].indexOf(key);
  if(i!==-1){
   const q=c.parentBind.clone().multiply(bases.q).multiply(c.base.clone().invert()).multiply(c.parentBind.clone().invert());
   const e=new Euler().setFromQuaternion(q,'YXZ');e[xyz[i]]=rad(value);
   return rotation(c.parentBind.clone().invert().multiply(new Quaternion().setFromEuler(e)).multiply(c.parentBind).multiply(c.base));
  }
  const base=rig.rotationBase(c,hands,joints);
  const e=new Euler().setFromQuaternion(base.clone().invert().multiply(bases.q));e[key.toLowerCase()]=rad(value);
  return rotation(base.clone().multiply(new Quaternion().setFromEuler(e)));
 }
 function drag(delta){
  if(type==='reach'&&frame)return solve(frame.end.clone().add(delta));
  const local=delta.clone().applyQuaternion(bases.parent.clone().invert()).applyQuaternion(c.parentBind);
  return move(local.multiplyScalar(100*c.units/worldScale(bone.parent)).add(vector().fromArray(offset)).toArray());
 }
 function swipe(x,y,camera){
  if(c.digit&&!rotate)return field('bend',initial('bend')+y);
  if(type==='grip')return field('grip',initial('grip')+y);
  if(type==='blink')return field('blink',initial('blink')+y*1.5);
  if(type==='bend'&&!rotate&&frame){
   const projected=vector().crossVectors(frame.axis,frame.pole).applyQuaternion(camera.clone().invert());
   const sign=projected.x<0?-1:1;
   // A completely straight limb has no visible pole. Start a small bend
   // progressively instead of flipping its plane or producing a dead drag.
   const floor=Math.min(18,Math.abs(x)*.65);
   const flex=rad(clamp(deg(frame.bend)-y*1.2,floor,179));
   return solve(frame.end,{flex,swivel:rad(x*sign*1.35)});
  }
  const q=new Quaternion().setFromEuler(new Euler(y*.011,x*.011,0,'YXZ'));
  const basis=bases.parent.clone().invert().multiply(camera);
  return rotation(basis.clone().multiply(q).multiply(basis.invert()).multiply(bases.q));
 }
 return {field,drag,swipe,restore,reset:next=>finish(next,[]),look:values=>look(values),
  ring:(axis,amount)=>rotation(bases.q.clone().multiply(new Quaternion().setFromAxisAngle(axis,amount)))};
}
