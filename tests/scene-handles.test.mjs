import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutHandles,pickHandle,pickPivot,distance} from '../src/scene-builder/pose-handles.mjs';
import {headArc,eyeHandles,bodyPart} from '../src/scene-builder/rig-shapes.mjs';
import {jointName} from '../src/scene-builder/rig-text.mjs';

test('a dense projected rig keeps each visible joint reachable exactly once',()=>{
 const main=['Head','Skl_Root','Wrist_R','Wrist_L','Ankle_L','Ankle_R','Spine_3'];
 const nodes=main.map((id,i)=>({id,pivot:[148+3*i,116+6*i]}));
 for(let i=0;i<120;i++)nodes.push({id:'Finger_'+i,pivot:[80+i%16,120+i%10],optional:true});
 nodes.push({id:'HairRoot',pivot:[275,12],optional:true});
 const input=[...nodes,nodes[0],{id:'outside',pivot:[311,104]},{id:'bad',pivot:[NaN,120]}];
 const original=structuredClone(input);
 for(const coarse of [false,true]){
  const hits=layoutHandles(input,310,248,coarse,[[242,0,310,48]]);
  assert.deepEqual(hits.flatMap(h=>h.members.map(n=>n.id)).sort(),nodes.map(n=>n.id).sort());
  const gap=coarse?44:26;
  for(const [i,h] of hits.entries()){
   const [x,y]=h.at;
   assert(Math.min(x,310-x,y,248-y)>=gap/2);
   assert(Math.hypot(Math.max(0,242-x),Math.max(0,y-48))>=gap/2);
   assert.equal(pickHandle(hits,h.at,coarse),h);
   for(const other of hits.slice(i+1))assert(distance(h.at,other.at)>=gap);
  }
  assert.deepEqual(layoutHandles(input,310,248,coarse,[[242,0,310,48]]),hits);
 }
 assert.deepEqual(input,original);
});

test('taps between neighbors do not depend on drawing order, even with mixed input',()=>{
 for(const gap of [26,44]){
  const a={at:[30,50]},b={at:[30+gap,50]};
  for(const controls of [[a,b],[b,a]]){
   for(const touch of [true,false]){
    assert(!pickHandle(controls,[30+gap/2,50],touch));
    assert(!pickHandle(controls,[10,10],touch));
    assert.equal(pickHandle(controls,[39,50],touch),a);
    assert.equal(pickHandle(controls,[30+gap-9,50],touch),b);
   }
   assert(!pickHandle(controls,[31+gap/2,50],true));
  }
 }
});

test('the picker distinguishes helpers, sides, mouth variants and all hair',()=>{
 const name=(id,side)=>jointName({id,side,group:'other'},0);
 assert.equal(name('Leg_2_sub_R','R'),'右小腿辅助');
 assert.equal(name('Assist_Pouch_3_L','L'),'左腰包辅助 3');
 assert.notEqual(name('mouth01'),name('mouth02'));
 assert.equal(jointName({id:'HairRoot',group:'hair'},0),'全部头发');
 assert.equal(name('new_bone'),'new_bone');
});

test('The compact landscape rig respects the corner controls and keeps each hip on its own side',()=>{
 const nodes=[['Head',144,33],['Spine_3',142,92],['Skl_Root',141,111],
  ['Arm_1_L',155,81],['Arm_2_L',159,105],['Wrist_L',167,129],['Leg_1_L',151,125],['Leg_2_L',157,155],['Ankle_L',162,181],
  ['Arm_1_R',132,79],['Arm_2_R',124,102],['Wrist_R',113,125],['Leg_1_R',130,124],['Leg_2_R',126,154],['Ankle_R',123,181]
 ].map(([id,x,y])=>({id,pivot:[x,y],side:id.match(/_([LR])$/)?.[1]}));
 const corners=[[7,163,51,207],[229,163,273,207],[8,8,52,52],[220,8,272,96]];
 const hits=layoutHandles(nodes,280,214,true,corners);
 assert.equal(hits.length,13);
 for(const [i,h] of hits.entries()){
  for(const other of hits.slice(i+1))assert(distance(h.at,other.at)>=44);
  for(const [l,t,r,b] of corners)assert(Math.hypot(Math.max(0,l-h.at[0],h.at[0]-r),Math.max(0,t-h.at[1],h.at[1]-b))>=22);
  if(h.members.length>1)assert.deepEqual(h.members.map(m=>m.id),['Leg_2_'+h.side,'Leg_1_'+h.side]);
 }
 assert.equal(hits.flatMap(h=>h.members).length,15);
});

test('on a short phone the knee targets leave space for both real palms and shoes',()=>{
 const pairs=[['Head',142,34],['Spine_3',142,94],['Skl_Root',141,119],
  ['Arm_1_L',154,91],['Arm_2_L',158,116],['Wrist_L',168,147],['Leg_2_L',155,162],['Ankle_L',159,188],
  ['Arm_1_R',133,90],['Arm_2_R',125,113],['Wrist_R',112,143],['Leg_2_R',127,161],['Ankle_R',125,188]];
 const nodes=pairs.map(([id,x,y])=>({id,pivot:[x,y],side:id.match(/_([LR])$/)?.[1]}));
 const hits=layoutHandles(nodes,280,214,true,[[7,163,51,207],[229,163,273,207],[8,8,52,52],[220,8,272,96]]);
 assert.equal(hits.length,13);
 for(const h of hits){
  for(const [dx,dy] of [[0,11],[0,-11],[11,0],[-11,0]])assert.equal(pickHandle(hits,[h.at[0]+dx,h.at[1]+dy],true),h);
  if(h.id.startsWith('Leg_2_'))for(const p of [[169,160],[110,155],[160,178],[125,178]])assert(distance(p,h.at)>12);
 }
});

test('the head arc stays grabbable away from its centre and clears raised hands',()=>{
 const head={id:'Head',at:[120,81],span:61},hand={id:'Wrist_R',at:[75,79]};
 for(const touch of [true,false]){
  const hits=[hand,head];
  head.contours=headArc(head,hits,touch);
  for(const p of head.contours.flat())assert.equal(pickHandle(hits,p,touch),head);
  assert.equal(pickHandle(hits,hand.at,touch),hand);
  assert.equal(pickHandle(hits,[25,160],touch),undefined);
  assert.equal(headArc(head,[head,{at:[105,77]}],touch),undefined);
 }
});

test('a gesture in a narrow gap cannot fall through to a different body part',()=>{
 const blocked={},nodes=[{id:'A',at:[20,80],pivot:[40,80]},{id:'B',at:[64,80],pivot:[47,80]}];
 for(const hits of [nodes,[...nodes].reverse()]){
  for(const x of [40,41,42,43,44])assert.equal(pickHandle(hits,[x,80],true,blocked),blocked);
  assert.equal(pickHandle(hits,[41,115],true,blocked),undefined);
  assert.equal(pickPivot(hits,[43,80],true),undefined);
  assert.equal(pickPivot(hits,[40,80],true).id,'A');
  assert.equal(pickPivot(hits,[48,80],true).id,'B');
 }
});

test('pupils have stable, separate targets and moving them leaves lids anchored',()=>{
 const eyes=['R','L'].map((side,i)=>({spec:['Gaze_'+side],at:[80+i*74,117],home:[80+i*74,117]}));
 const nodes=eyeHandles(eyes,true,true);
 const hits=layoutHandles([...nodes,{id:'Head_Eyeblow_L',pivot:[160,92],side:'L'},{id:'Mouth_Corner_L',pivot:[140,156],side:'L'}],248,215,true);
 for(const e of eyes){
  const iris=hits.find(h=>h.id===e.spec[0]);
  assert.deepEqual(iris.at,e.at);
  assert.equal(pickHandle(hits,e.at,true).id,e.spec[0]);
 }
 assert.equal(hits.find(h=>h.id==='Gaze').eyes.length,2);
 for(const h of hits)for(const b of hits)if(h!==b)assert(distance(h.at,b.at)>=44);
 const fixed=a=>a.slice(2).map(h=>h.pivot);
 eyes[0].at=[94,105];eyes[1].at=[166,109];
 assert.deepEqual(fixed(eyeHandles(eyes,true,true)),fixed(nodes));
 assert.equal(eyeHandles(eyes,false,true).length,3);
});

test('skin weights resolve a palm, shoe and face to the right main control, never a helper',()=>{
 const bones=['Finger_C_2_L','Wrist_Assist_L','Toe_R','Ankle_Assist_R','Head_Cheek_L','thumb_R','fingerA2_R'].map(name=>({name,isBone:true}));
 const rig={hairMeshes:new Set()};
 const hit=(a,b,w)=>({
  face:{a:0,b:1,c:2},barycoord:{getComponent:i=>[.4,.35,.25][i]},
  object:{isSkinnedMesh:true,skeleton:{bones},geometry:{attributes:{
   skinWeight:{getComponent:(_,j)=>[w,1-w,0,0][j]},
   skinIndex:{getComponent:(_,j)=>[a,b][j]}
  }}}
 });
 assert.equal(bodyPart(hit(0,1,.5),rig),'Wrist_L');
 assert.equal(bodyPart(hit(2,3,.4),rig),'Ankle_R');
 assert.equal(bodyPart(hit(4,0,.9),rig),'Head');
 assert.equal(bodyPart(hit(5,6,.45),rig),'Wrist_R');
 assert.equal(bodyPart(hit(0,2,.5),rig),undefined);
 assert.equal(bodyPart({object:{}},rig),undefined);
});
