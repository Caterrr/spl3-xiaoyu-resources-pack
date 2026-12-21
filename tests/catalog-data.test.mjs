import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalogCache,catalogData} from '../src/catalog-data.mjs';

test('the same section shares a pending read, while games and failed reads remain separate',async()=>{
 const calls=[];
 const load=catalogCache(async(game,section)=>{
  calls.push([game,section]);
  if(calls.length===1)throw Error('temporarily offline');
  return {game,section};
 });
 const first=load('spl3','weapons');
 assert.equal(first,load('spl3','weapons'));
 await assert.rejects(first,/offline/);
 const next=load('spl3','weapons');
 assert.equal((await next).game,'spl3');
 assert.equal(load('spl3','weapons'),next);
 assert.notEqual(load('spl2','weapons'),next);
 assert.notEqual(load('spl3','maps'),next);
 assert.equal(calls.length,4);
});

test('malformed and interrupted catalog responses can be retried, preserving site-local paths',async t=>{
 const file='./character-assemblies/spl2-kit/model.glb';
 const responses=[{ok:false},{ok:true,json:async()=>({})},{ok:true,json:async()=>({items:[{glb:file}]})}];
 t.mock.method(globalThis,'fetch',async url=>{
  assert.ok(url.pathname.endsWith('/catalog/spl2/characters.json'));
  return responses.shift();
 });
 const get=()=>catalogData('spl2','characters');
 await assert.rejects(get);
 await assert.rejects(get);
 const {items}=await get();
 assert.equal((await get()).items,items);
 assert.equal(items[0].glb,new URL('../src/'+file,import.meta.url).href);
 assert.equal(responses.length,0);
});
