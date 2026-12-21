import {test} from 'node:test';
import assert from 'node:assert/strict';
import {byteCache,checkSelection} from '../src/character-assets.mjs';

test('the character cache budgets verified bytes across games in order of use',async()=>{
  const get=byteCache(6);
  const read=(key,n=2)=>get(key,()=>new ArrayBuffer(n));
  const a=await read('a'),b=await read('b');
  await read('c');
  assert.equal(await read('a'),a);
  await read('d');
  assert.equal(await read('a'),a);
  assert.notEqual(await read('b'),b);
  const large=await read('huge',7);
  assert.notEqual(await read('huge',7),large);
  assert.equal(await read('a'),a);
  await read('full',6);
  assert.notEqual(await read('a'),a);
});

test('eviction does not duplicate an in-flight transfer or cache a failure',async()=>{
  const get=byteCache(4);
  let finish,loads=0;
  const load=()=>get('shared',()=>new Promise(resolve=>{loads++;finish=resolve;}));
  const first=load();
  for(let i=0;i<8;i++)await get(i,()=>new ArrayBuffer(2));
  const last=load();
  finish(new ArrayBuffer(2));
  assert.equal(await first,await last);
  assert.equal(loads,1);
  await assert.rejects(get('bad',()=>{throw Error('verification');}),/verification/);
  assert.equal((await get('bad',()=>new ArrayBuffer(2))).byteLength,2);
});

test('only the obsolete selection stops before decoding shared data',()=>{
  assert.throws(()=>checkSelection(()=>true),{name:'AbortError'});
  checkSelection(()=>false);
  checkSelection();
});
