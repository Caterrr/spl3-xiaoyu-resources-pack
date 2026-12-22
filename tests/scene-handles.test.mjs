import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutHandles,pickHandle,distance} from '../src/scene-builder/pose-handles.mjs';
import {widgetOutline} from '../src/scene-builder/rig-shapes.mjs';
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
test('Wireframes respond far from the centre but ignore ambiguous crossings',()=>{
 const a={at:[100,50],contours:[[[35,30],[165,30],[165,70],[35,70],[35,30]]]};
 const b={at:[154,100],contours:[[[140,65],[155,100]]]};
 for(const coarse of [false,true]){
  for(const hits of [[a,b],[b,a]]){
   assert.equal(pickHandle(hits,[38,30],coarse),a);
   assert.equal(pickHandle(hits,[150,88],coarse),b);
   assert.equal(pickHandle(hits,[100,50],coarse),a);
   assert.equal(pickHandle(hits,[142,70],coarse),undefined);
   assert.equal(pickHandle(hits,[142,35],coarse),a);
  }
 }
});

test('A wide cage clears both wrists without moving the pivot or losing an edge',()=>{
 const waist={id:'Skl_Root',at:[116,150],shape:[[[-60,-10],[60,-10],[60,10],[-60,10],[-60,-10]]]};
 const handles=[waist,{id:'Wrist_R',at:[58,157]},{id:'Wrist_L',at:[164,145]}];
 const before=structuredClone(handles);
 waist.contours=widgetOutline(waist,waist,handles,true);
 for(const other of handles.slice(1))assert.equal(pickHandle(handles,other.at,true),other);
 for(const p of waist.contours.flat())assert.equal(pickHandle(handles,p,true),waist);
 assert.deepEqual(waist.at,before[0].at);
 assert.deepEqual(waist.shape,before[0].shape);
});
