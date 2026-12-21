import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutHandles,pickHandle,distance} from '../src/scene-builder/pose-handles.mjs';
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
