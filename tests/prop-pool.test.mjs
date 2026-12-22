import test from 'node:test';
import assert from 'node:assert/strict';
import {propPool} from '../src/scene-builder/prop-pool.mjs';

function fixture() {
  const loads=[], released=[], rigs=[];
  const copy=source=>{
    const rig={dispose(){rigs.push(this);}};
    return {source,rig,traverse(fn){fn({skeleton:rig});fn({skeleton:rig});fn({});}};
  };
  const pool=propPool(copy, (source,close)=>{assert.equal(close,true); released.push(source);});
  const open=(ctrl,key='one')=>pool(key,ctrl.signal,signal=>new Promise((resolve,reject)=>{
    loads.push({resolve,reject,signal});
  }));
  return {loads, released, rigs, open};
}

test('Copies share only the source and stay independent after the first is removed',async()=>{
  const {open,loads,released,rigs}=fixture();
  const a=new AbortController(),b=new AbortController(),c=new AbortController();
  const x=open(a), y=open(b);
  assert.equal(loads.length,1);
  const model={};
  loads[0].resolve(model);
  const [u,v]=await Promise.all([x,y]);
  assert.notEqual(u.scene,v.scene);
  assert.equal(u.scene.source,model);
  assert.equal(u.scene.source,v.scene.source);
  // A new selection can abort the request before replacing the visible mesh.
  a.abort();u.release();u.release();
  assert.deepEqual(rigs,[u.scene.rig]);
  assert.equal(released.length,0);
  assert.equal(loads[0].signal.aborted,false);
  const w=await open(c);
  assert.equal(loads.length,1);
  v.release();w.release();
  assert.equal(loads[0].signal.aborted,true);
  assert.deepEqual(rigs,[u.scene.rig,v.scene.rig,w.scene.rig]);
  assert.deepEqual(released,[model]);
  const again=open(c);
  assert.equal(loads.length,2);
  loads[1].resolve({});
  (await again).release();
  assert.equal(released.length,2);
});

test('Canceling a waiting copy keeps the other request alive',async()=>{
  const {open,loads,released}=fixture();
  const a=new AbortController(),b=new AbortController();
  const x=open(a),y=open(b);a.abort();
  assert.equal(loads[0].signal.aborted,false);
  loads[0].resolve({});
  await assert.rejects(x,{name:'AbortError'});
  const v=await y;
  assert.equal(released.length,0);
  v.release();assert.equal(released.length,1);
});

test('Abandoned load cannot release its replacement, even when it resolves late',async()=>{
  const {open,loads,released}=fixture();
  const a=new AbortController(),b=new AbortController();
  const x=open(a);a.abort();
  assert.equal(loads[0].signal.aborted,true);
  const y=open(b);assert.equal(loads.length,2);
  loads[1].resolve('replacement');const alive=await y;
  loads[0].resolve('stale');await assert.rejects(x,{name:'AbortError'});
  assert.deepEqual(released,['stale']);
  const second=await open(b);assert.equal(second.scene.source,'replacement');
  second.release();alive.release();assert.deepEqual(released,['stale','replacement']);
});

test('An error stays isolated to its file and does not block retry',async()=>{
  const {open,loads,released}=fixture();
  const a=new AbortController();
  const bad=open(a),good=open(a,'other'),another=open(a);
  loads[0].reject(new Error('decode'));
  await Promise.all([assert.rejects(bad,/decode/),assert.rejects(another,/decode/)]);
  assert.equal(loads[0].signal.aborted,true);
  const retry=open(a);
  assert.equal(loads.length,3);
  loads[2].resolve('fixed');loads[1].resolve('other');
  (await good).release();(await retry).release();
  assert.deepEqual(released,['other','fixed']);
  a.abort();
  await assert.rejects(open(a),{name:'AbortError'});
  assert.equal(loads.length,3);
});


test('A clone failure leaves the current copy intact and releases a failed first load',async()=>{
  let fail=true,loads=0;
  const released=[];
  const pool=propPool(source=>{
    if(fail)throw Error('clone');
    return {source,traverse(){}};
  },source=>released.push(source));
  const open=()=>pool('same',new AbortController().signal,async()=>++loads);
  await assert.rejects(open(),/clone/);
  assert.deepEqual(released,[1]);
  fail=false;
  const first=await open();
  fail=true;
  await assert.rejects(open(),/clone/);
  assert.deepEqual(released,[1]);
  assert.equal(first.scene.source,2);
  fail=false;
  const last=await open();
  assert.equal(last.scene.source,2);
  assert.equal(loads,2);
  first.release();
  last.release();
  assert.deepEqual(released,[1,2]);
});

test('Cancel after parsing but before attaching closes the unused model once',async()=>{
  const {loads,released,open}=fixture();
  const a=new AbortController();
  const pending=open(a);
  loads[0].resolve('parsed');
  await Promise.resolve();
  a.abort();
  await assert.rejects(pending,{name:'AbortError'});
  assert.deepEqual(released,['parsed']);
});
