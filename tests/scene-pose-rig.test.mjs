import test from 'node:test';
import assert from 'node:assert/strict';
import {Frustum,PerspectiveCamera,Bone,BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,Skeleton,SkinnedMesh,Euler,Group,Quaternion,Vector3,MathUtils} from '../src/vendor/three/build/three.module.min.js';
import {limb,point,angle,mirrorRotation} from '../src/scene-builder/limbs.mjs';
import {createPoseRig,beginPoseEdit,resetJoint,poseFields,digitOf,clearFingers,poseTargets} from '../src/scene-builder/pose-rig.mjs';
import {rotationRings,pickRing} from '../src/scene-builder/rotation-rings.mjs';
import {jointName} from '../src/scene-builder/rig-text.mjs';
import {layoutHandles} from '../src/scene-builder/pose-overlay.mjs';
import {normalizeProject,project} from '../src/scene-builder/project.mjs';

const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
const close=(a,b)=>near(a.distanceTo(b),0);
const equalRotation=(a,b)=>near(a.angleTo(b),0);
function setup(game='spl3',customize=()=>{}){
 const character=new Group(),bones={};
 function bone(parent,id,x=0,y=0,z=0){
  const b=bones[id]=new Bone();parent.add(b);b.name=id;b.position.set(x,y,z);return b;
 }
 const hips=bone(character,'Skl_Root',0,1,0),spine=bone(hips,'Spine_3',0,.25);
 const head=bone(spine,'Head',0,.25);
 for(const [s,d] of [['L',1],['R',-1]]){
  const arm=bone(spine,'Arm_1_'+s,d*.1),lower=bone(arm,'Arm_2_'+s,d*.28),hand=bone(lower,'Wrist_'+s,d*.23);
  bone(hand,game==='spl2'?'fingerA1_'+s:'Finger_B_1_'+s,d*.1);
  const leg=bone(hips,'Leg_1_'+s,d*.1),knee=bone(leg,'Leg_2_'+s,0,-.43);
  const ankle=bone(knee,'Ankle_'+s,0,-.4);bone(ankle,'Toe_'+s,0,0,.1);
  bone(head,'Head_Eyeblow_'+s,d*.1,.2);bone(head,'Head_Eyeblow_'+s+'_1',d*.1,.2);
 }
 customize(character,bones,bone);
 const rig=createPoseRig({character,game},()=>{head.rotation.z=.09;});
 return {rig,character,bones};
}
test('Zoom culls a posed part at its actual position after mounting a character off center',()=>{
 const {rig,character,bones}=setup();
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',new Float32BufferAttribute([-.03,1.5,0,.03,1.5,0],3));
 geometry.setAttribute('skinIndex',new Uint16BufferAttribute(new Array(8).fill(0),4));
 geometry.setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0,1,0,0,0],4));
 const eye=new SkinnedMesh(geometry);
 character.add(eye);
 character.updateMatrixWorld(true);
 eye.bind(new Skeleton([bones.Head]));

 // Asynchronous assembly finishes after the stage has placed the actor.
 const actor=new Group(),camera=new PerspectiveCamera(40,1,.01,100);
 actor.position.x=1.2;
 actor.updateMatrixWorld(true);
 actor.add(character);
 function inView(z){
  camera.position.set(0,1.5,z);
  camera.updateMatrixWorld(true);
  return new Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)).intersectsObject(eye);
 }
 for(const side of [1,-1]){
  actor.position.x=side*1.2;
  actor.rotation.y=side*.25;
  actor.scale.setScalar(side===1?1:.9);
  rig.apply({Head:[0,0,side*15]});
  rig.refreshBounds();
  actor.updateMatrixWorld(true); // first render uses the cached bounds
  assert.ok(inView(4));
  assert.ok(!inView(3));
  assert.ok(inView(4));
  for(const i of [0,1]){
   const v=eye.getVertexPosition(i,new Vector3());
   assert.ok(eye.boundingBox.distanceToPoint(v)<1e-6);
   assert.ok(eye.boundingSphere.distanceToPoint(v)<1e-6);
  }
 }
});

test('Reach follows the drag plane, preserves hand orientation and clamps to the limb length',()=>{
 const {rig,bones:b}=setup();
 const chain=[b.Arm_1_L,b.Arm_2_L,b.Wrist_L];
 b.Wrist_L.rotation.z=.32;
 const before=angle(b.Wrist_L);
 const target=new Vector3(.37,1.12,.08);
 const ik=limb(chain,new Vector3(0,0,-1));
 ik.solve(target);
 close(point(b.Wrist_L),target);equalRotation(angle(b.Wrist_L),before);
 near(point(b.Arm_2_L).distanceTo(ik.start),.28);
 near(point(b.Arm_2_L).distanceTo(target),.23);
 const frame=limb(chain,new Vector3(0,0,-1)),old=point(b.Arm_2_L);
 frame.solve(target,{swivel:Math.PI/3});
 close(point(b.Wrist_L),target);equalRotation(angle(b.Wrist_L),before);
 assert(point(b.Arm_2_L).distanceTo(old)>.08);
 frame.solve(new Vector3(11,15,-98));near(point(b.Wrist_L).distanceTo(frame.start),.51);
 frame.solve(frame.start);near(point(b.Wrist_L).distanceTo(frame.start),.05,.00001);
 assert(rig.controls.has('Wrist_R'));
});
test('A straight knee bends forward without jumping when the drag changes direction',()=>{
 const {bones:b}=setup(),chain=[b.Leg_1_L,b.Leg_2_L,b.Ankle_L];
 const f=limb(chain,new Vector3(0,0,1));
 const target=f.end.clone().add(new Vector3(.001,.17,0));f.solve(target);
 const a=point(b.Leg_2_L);assert(a.z>.1);
 target.x-=.002;f.solve(target);
 assert(point(b.Leg_2_L).distanceTo(a)<.005);
});
test('IK, FK and mirror work in a turned, scaled scene. Drag cancellation restores the entire pose',()=>{
 const {rig,character,bones:b}=setup();
 character.rotation.set(.1,.71,-.12);character.scale.setScalar(1.7);character.position.set(-.5,1.1,.32);
 const c=rig.controls.get('Wrist_L'),rest=point(b.Wrist_L),before=point(b.Wrist_R);
 const edit=beginPoseEdit(rig,c,{}, {},{mirror:true});
 const delta=new Vector3(-.15,-.16,.04).applyQuaternion(character.quaternion);
 const joints=edit.drag(delta);
 close(point(b.Wrist_L),rest.clone().add(delta));
 const left=character.worldToLocal(point(b.Wrist_L)),right=character.worldToLocal(point(b.Wrist_R));
 close(left.setX(-left.x),right);
 assert(joints.Wrist_L&&joints.Wrist_R);
 edit.restore();close(point(b.Wrist_L),rest);close(point(b.Wrist_R),before);
 rig.apply(joints);
 const beforeRing=point(b.Wrist_L),held=angle(b.Wrist_L);
 const fk=beginPoseEdit(rig,c,joints,{}, {rotate:true});
 const updated=fk.ring(new Vector3(0,1,0),.4);
 close(point(b.Wrist_L),beforeRing);near(angle(b.Wrist_L).angleTo(held),.4);
 const reset=resetJoint(rig,c,updated,{mirror:true});
 assert.deepEqual(reset,{});
});
test('Mirroring accounts for different local bind axes and is its own inverse',()=>{
 const {rig}=setup(),a=rig.controls.get('Arm_1_L'),b=rig.controls.get('Arm_1_R');
 a.parentBind.setFromAxisAngle(new Vector3(0,1,0),.36);
 b.parentBind.setFromAxisAngle(new Vector3(1,0,0),2.25);
 b.bind.setFromAxisAngle(new Vector3(0,0,1),.32);
 a.bone.rotation.set(.1,.33,.5);
 b.bone.quaternion.copy(mirrorRotation(a,b));
 equalRotation(a.bone.quaternion,mirrorRotation(b,a));
});
test('Pelvis can move while both planted feet stay at the same world pose',()=>{
 const {rig,bones:b}=setup();
 const c=rig.controls.get('Skl_Root'),p=point(b.Ankle_L),q=angle(b.Ankle_R);
 const edit=beginPoseEdit(rig,c,{}, {},{pin:true});
 const j=edit.field('vertical',-12);
 near(point(b.Skl_Root).y,.88);close(point(b.Ankle_L),p);equalRotation(angle(b.Ankle_R),q);
 rig.apply(j);close(point(b.Ankle_L),p);assert(point(b.Leg_2_L).z>0);
});
test('Slider edits are relative to the chosen preset and a single reset preserves unrelated edits',()=>{
 const {rig,bones:b}=setup();
 const c=rig.controls.get('Head');
 const base=b.Head.quaternion.clone();
 const start={Gaze_L:[.2,.3,0]};
 const edit=beginPoseEdit(rig,c,start,{});
 const j1=edit.field('turn',33);
 edit.field('turn',66);const j2=edit.field('turn',33);assert.deepEqual(j1,j2);
 near(b.Head.quaternion.angleTo(base),MathUtils.degToRad(33));
 assert.equal(poseFields(rig,c,j2).find(f=>f.name==='turn').value,33);
 assert.deepEqual(resetJoint(rig,c,j2),start);
 const arm=beginPoseEdit(rig,rig.controls.get('Arm_2_L'),j2,{},{}).field('bend',60);
 const anchored=point(b.Wrist_L);
 const next=beginPoseEdit(rig,rig.controls.get('Arm_2_L'),arm,{},{}).field('swivel',39);
 close(point(b.Wrist_L),anchored);
 assert.equal(poseFields(rig,rig.controls.get('Wrist_L'),next).find(f=>f.name==='bend').value,60);
});
test('Both brow layers move together and face translations respect safe limits',()=>{
 const {rig,bones:b}=setup();
 const c=rig.controls.get('Head_Eyeblow_L');
 const edit=beginPoseEdit(rig,c,{}, {},{mirror:true});
 const j=edit.field('vertical',100);
 assert.deepEqual(j['@Head_Eyeblow_L'],[0,1.4,0]);
 close(point(b.Head_Eyeblow_L),point(b.Head_Eyeblow_L_1));
 near(b.Head_Eyeblow_R.position.y,.214);
});
test('Different hand skeletons, manual overrides and arm resets stay independent',()=>{
 for(const game of ['spl2','spl3']){
  const {rig}=setup(game),id=game==='spl2'?'fingerA1_L':'Finger_B_1_L';
  const b=rig.get(id);
  assert.equal(digitOf(id).index,1);
  rig.apply({}, {left:'fist'});assert(Math.abs(b.rotation.z)>.8);
  const j={Curl_1_L:[50,0,0],Curl_1_R:[75,0,0],Wrist_L:[8,0,0]};
  rig.apply(j);assert(Math.abs(b.rotation.z)>.45&&Math.abs(b.rotation.z)<.64);
  assert.deepEqual(clearFingers({...j,[id]:[1,2,3]},'L'),{Curl_1_R:j.Curl_1_R,Wrist_L:j.Wrist_L});
 }
});
test('Edited rest poses export as one current pose without touching the original rig',()=>{
 const {rig,bones:b,character}=setup();
 rig.apply({Head:[10,20,30],Wrist_L:[45,5,-5],'@Skl_Root':[0,-10,0]});
 const copy=character.clone(),source=b.Wrist_L.quaternion.clone();
 const [clip]=rig.tracksFor(copy);
 assert.equal(clip.name,'YY Current Pose');
 const track=clip.tracks.find(t=>t.name===copy.getObjectByName('Wrist_L').uuid+'.quaternion');
 equalRotation(new Quaternion().fromArray(track.values,4).normalize(),source);
 equalRotation(copy.getObjectByName('Wrist_L').quaternion,new Quaternion());
 equalRotation(b.Wrist_L.quaternion,source);
 near(copy.getObjectByName('Skl_Root').position.y,1);
 near(b.Skl_Root.position.y,.9);
});
test('Projects preserve dense rigs and legacy absolute rotation arrays',()=>{
 const p=project();const current=Object.fromEntries(Array.from({length:175},(_,i)=>['Joint'+i,[0,i,22]]));
 Object.assign(current,{'@Skl_Root':[3,-9,7],Blink_L:[66,0,0],Gaze_R:[0,.2,0],Head:[11,3,15]});
 p.actors[0].joints=current;
 assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))).actors[0].joints,current);
});
test('Crowded controls stay near their pivots and keep an accessible selection',()=>{
 const candidates=[[82,66],[98,70],[120,100],[81,105],[115,145],[77,147]].map((pivot,i)=>({id:'p'+i,pivot}));
 const list=layoutHandles(candidates,180,200,true);
 assert.equal(list.length,candidates.length);
 for(const item of list)assert(Math.hypot(...item.at.map((x,i)=>x-item.pivot[i]))<19);
});

test('Foot roll returns to the same position and orientation on a nonuniformly scaled rig',()=>{
 const {rig,bones:b}=setup();
 b.Leg_1_R.scale.x=1.018;b.Leg_1_R.scale.y=.985;b.Leg_2_R.scale.y=1.02;
 const control=rig.controls.get('Ankle_R');
 let j=beginPoseEdit(rig,control,{},{}).field('bend',47);
 const pos=point(b.Ankle_R),q=angle(b.Ankle_R);
 for(const amount of [33,-15,0]){
  j=beginPoseEdit(rig,control,j,{}).field('roll',amount);
  near(j.Roll_R[0],amount);
 }
 near(point(b.Ankle_R).distanceTo(pos),0,1e-5);equalRotation(q,angle(b.Ankle_R));
 assert(!resetJoint(rig,control,j,{rotate:true}).Roll_R);
 assert.deepEqual(resetJoint(rig,control,j),{});
});
test('Pulling the pelvis beyond reach with feet planted leaves both feet in place',()=>{
 const {rig,bones:b}=setup();
 const left=point(b.Ankle_L),right=point(b.Ankle_R);
 const edit=beginPoseEdit(rig,rig.controls.get('Skl_Root'),{},{},{pin:true});
 const j=edit.field('vertical',65);rig.apply(j);
 close(left,point(b.Ankle_L));close(right,point(b.Ankle_R));
});
test('Wrist grip starts at the selected pose, supports mirror and resets the correct hand',()=>{
 for(const game of ['spl3','spl2','raiders']){
  const {rig}=setup(game),c=rig.controls.get('Grip_L');
  const hands={left:'relaxed',right:'fist'},start={Head:[10,10,0]};
  rig.apply(start,hands);
  const value=poseFields(rig,c,start,false,hands)[0].value;
  assert(value>10&&value<50);
  const edit=beginPoseEdit(rig,c,start,hands,{mirror:true});
  const j=edit.swipe(0,26,new Quaternion());
  assert.equal(j.Curl_1_L[0],value+26);
  assert.deepEqual(j.Curl_1_R,j.Curl_1_L);
  assert.equal(Object.keys(j).length,game==='spl2'?7:11);
  assert(resetJoint(rig,c,j).Curl_1_R);
  assert.deepEqual(resetJoint(rig,c,j,{mirror:true}),start);
  edit.restore();assert.equal(poseFields(rig,c,start,false,hands)[0].value,value);
 }
});
test('A fixed gaze cancels head movement and mirror applies to the two eyelids',()=>{
 const {rig}=setup(),c={id:'Gaze_L',side:'L',mate:'Gaze_R',type:'gaze',group:'face'};
 rig.gaze={blink:true};
 rig.controls.set(c.id,c);rig.controls.set('Gaze_R',{...c,id:'Gaze_R',side:'R',mate:c.id});
 const start={Gaze_L:[.12,.06,0],Gaze_R:[-.12,.06,0]};
 const locked=rig.setLook(start,true);
 near(rig.resolveLook(locked).Gaze_L[0],.12);
 const moved=beginPoseEdit(rig,rig.controls.get('Head'),locked,{}).field('turn',18);
 assert(rig.resolveLook(moved).Gaze_L[0]<-.25);
 const mirrored=beginPoseEdit(rig,c,moved,{},{mirror:true}).field('horizontal',23);
 near(rig.resolveLook(mirrored).Gaze_L[0],.23);near(rig.resolveLook(mirrored).Gaze_R[0],-.23);
 const blink=beginPoseEdit(rig,c,mirrored,{},{mirror:true}).field('blink',68);
 near(blink.Blink_L[0],68);near(blink.Blink_R[0],68);
 assert.deepEqual(resetJoint(rig,c,blink,{mirror:true}),{Head:moved.Head});
});
test('Touch ring labels stay individually selectable even with a fingertip offset',()=>{
 for(let i=0;i<65;i++){
  const q=new Quaternion().setFromEuler(new Euler(.177*i,.416*i,.201*i));
  const rings=rotationRings([146,96],q,58,[[30,30],[262,30]],292,192,true);
  for(const r of rings){
   for(const [dx,dy] of [[16,0],[-16,0],[0,-16],[0,16]]){
    assert.equal(pickRing(rings,[r.label[0]+dx,r.label[1]+dy],true),r);
   }
   for(const s of rings)if(s!==r)assert(Math.hypot(r.label[0]-s.label[0],r.label[1]-s.label[1])>=44);
  }
 }
});
test('Hair labels keep the final letter in Center and Scaler',()=>{
 const name=(id,side)=>jointName({group:'hair',id,side},0);
 assert.equal(name('Center'),'中束');
 assert.equal(name('Scaler'),'发量');
 assert.equal(name('Hair_2_R','R'),'右发束 2');
});

test('Reparented hair uses only weighted descendants of its mount on a unified skeleton',()=>{
 const {rig,bones}=setup('spl2',(character,b,bone)=>{
  const mount=bone(b.Head,'Hair_Mount');
  const root=bone(mount,'nw4f_root'),hair=bone(root,'hair'),front=bone(hair,'front_L',.04,.07);
  bone(root,'unused');
  const geometry=new BufferGeometry();
  geometry.setAttribute('skinIndex',new Uint16BufferAttribute([0,0,0,0,1,0,0,0],4));
  geometry.setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0,1,0,0,0],4));
  const mesh=new SkinnedMesh(geometry);mesh.name='base__M_TeamColor';
  mesh.skeleton=new Skeleton([b.Wrist_L,front]);character.add(mesh);
 });
 assert.deepEqual([...rig.controls.values()].filter(c=>c.group==='hair').map(c=>c.id),['hair','front_L']);
 assert.equal(rig.controls.get('Wrist_L').group,'body');
 const j=beginPoseEdit(rig,rig.controls.get('front_L'),{},{}).field('vertical',2);
 const c=rig.controls.get('front_L');
 const turned=beginPoseEdit(rig,c,j,{},{rotate:true}).field('Z',14);
 assert.deepEqual(resetJoint(rig,c,turned,{rotate:true}),j);
 assert.deepEqual(poseTargets(rig.controls).hair,['hair','front_L']);
 rig.visibility(true,false);assert(!rig.controls.has('front_L'));
 assert.deepEqual(poseTargets(rig.controls).hair,[]);
 rig.apply(j);rig.visibility(false,false);
 assert(rig.controls.has('front_L'));near(bones.front_L.position.y,.09);
});
test('Alternate hair maps have readable labels without their internal asset suffixes',()=>{
 const name=(id,side)=>jointName({id,side,group:'hair'},0);
 assert.equal(name('backB2_0103'),'后发 B2');
 assert.equal(name('Scaler_FR','R'),'右前发量');
 assert.equal(name('Tail_2_L','L'),'左发辫 2');
 assert.equal(name('front_top_0103'),'前额上方');
 assert.equal(name('Hair_all_0002'),'全部发束');
});

test('Primary widgets leave hidden helpers and legacy poses intact',()=>{
 for(const game of ['spl3','spl2','raiders']){
  const {rig,bones}=setup(game,(_,b,bone)=>{
   bone(b.Spine_3,'Neck');
   if(game==='spl2')bone(b.Head,'eyebrow');
   bone(b.Wrist_L,'Assist_Charm_L');
   bone(b.Arm_2_L,'Arm_2_sub_L');
   const index=game==='spl2'?'fingerA1_L':'Finger_B_1_L';
   bone(b[index],game==='spl2'?'fingerA2_L':'Finger_B_2_L');
  });
  const targets=poseTargets(rig.controls),fk=poseTargets(rig.controls,true);
  assert.equal(targets.body.length,13);
  assert.deepEqual(fk.body.filter(k=>!targets.body.includes(k)),['Leg_1_L','Leg_1_R']);
  assert(!targets.body.some(k=>/Neck|_sub_|Assist|Toe/.test(k)));
  assert.deepEqual(targets.L,[game==='spl2'?'fingerA1_L':'Finger_B_1_L','Grip_L']);
  assert.deepEqual(targets.face.sort(),game==='spl2'?['eyebrow']:['Head_Eyeblow_L','Head_Eyeblow_R']);
  const before={Neck:[22,0,0],Arm_2_sub_L:[0,12,0]};
  rig.apply(before);
  const edited=beginPoseEdit(rig,rig.controls.get('Head'),before,{}).field('nod',16);
  assert.deepEqual(resetJoint(rig,rig.controls.get('Head'),edited),before);
  near(bones.Neck.rotation.x,MathUtils.degToRad(22));
  near(bones.Arm_2_sub_L.rotation.y,MathUtils.degToRad(12));
 }
});

test('Curling a finger retains its manual twist without accumulating rotations',()=>{
 for(const game of ['spl3','spl2','raiders']){
  const {rig}=setup(game),c=rig.controls.get(game==='spl2'?'fingerA1_L':'Finger_B_1_L');
  const hands={left:'peace',right:'open'},start={Curl_1_L:[45,0,0],Head:[5,5,5]};
  rig.apply(start,hands);
  const changed=beginPoseEdit(rig,c,start,hands,{rotate:true}).field('X',-27);
  const original=c.bone.quaternion.clone();
  let j=changed;
  for(const v of [90,25,0,19,100,45]){
   j=rig.bendFingers(j,hands,'L',1,v);
   rig.apply(j,hands);
   assert.equal(poseFields(rig,c,j,true,hands).find(f=>f.name==='X').value,-27);
   assert.equal(j.Curl_1_L[0],v);
   assert.deepEqual(j.Head,start.Head);
  }
  equalRotation(c.bone.quaternion,original);
  assert.deepEqual(resetJoint(rig,c,j,{rotate:true}),start);
 }
});

test('Separate eyelid controls preserve the gaze and can mirror to the other eye',()=>{
 const {rig}=setup();
 for(const side of ['R','L']){
  const id='Blink_'+side;
  rig.controls.set(id,{id,side,group:'face',type:'blink',mate:side==='L'?'Blink_R':'Blink_L'});
 }
 const l=rig.controls.get('Blink_L'),j={Gaze_L:[.2,.15,0],Gaze_R:[-.2,.15,0],Blink_R:[25,0,0]};
 const one=beginPoseEdit(rig,l,j,{}).swipe(21,40,new Quaternion());
 assert.deepEqual(one,{...j,Blink_L:[60,0,0]});
 assert.deepEqual(resetJoint(rig,l,one),j);
 const both=beginPoseEdit(rig,l,j,{},{mirror:true}).field('blink',110);
 assert.deepEqual(both,{...j,Blink_R:[100,0,0],Blink_L:[100,0,0]});
});
