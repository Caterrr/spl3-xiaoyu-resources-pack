import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const bytes=Uint8Array.of(4,3,1,2);
const item={glb:'data:application/octet-stream;base64,BAMBAg==',glbBytes:4,
  glbSha256:createHash('sha256').update(bytes).digest('hex')};
let serial=0;
async function harness(t) {
  const workers=[];
  globalThis.document={querySelector:()=>({content:'https://example.test/'})};
  globalThis.Worker=class {
    tasks=[];
    constructor(){workers.push(this);}
    postMessage(message){this.tasks.push(message);}
    terminate(){this.terminated=true;}
    emit(id,type,extra){this.onmessage({data:{id,type,...extra}});}
  };
  t.after(()=>{delete globalThis.document;delete globalThis.Worker;});
  const {loadModelFile}=await import('../src/model-files.js?test='+ ++serial);
  return {workers,get:(options,row=item)=>loadModelFile(row,'glb',options)};
}

test('closing a preview does not cancel a download sharing the same transfer',async t=>{
  const {get,workers}=await harness(t);
  const a=new AbortController(),updates=[];
  const preview=get({signal:a.signal});
  const worker=workers[0],id=worker.tasks[0].id;
  worker.emit(id,'progress',{value:.25});
  const download=get({onProgress:p=>updates.push(p)});
  a.abort();
  await assert.rejects(preview,{name:'AbortError'});
  assert.equal(worker.tasks.length,1);
  worker.emit(id,'progress',{value:1});
  const blob=new Blob([bytes]);
  worker.emit(id,'ready',{blob});
  assert.equal(await download,blob);
  assert.deepEqual(updates,[.25,1]);
  assert.equal(await get(),blob);
  assert.equal(worker.tasks.length,1);
});

test('last unsubscribe cancels the job and ignores late replies after reopen',async t=>{
  const {get,workers}=await harness(t);
  const a=new AbortController(),b=new AbortController();
  const pa=get({signal:a.signal}),pb=get({signal:b.signal});
  const worker=workers[0],id=worker.tasks[0].id;
  a.abort();b.abort();
  const next=get();
  await Promise.all([pa,pb].map(p=>assert.rejects(p,{name:'AbortError'})));
  assert.deepEqual(worker.tasks[1],{id,type:'cancel'});
  const replacement=worker.tasks[2].id;
  assert.notEqual(id,replacement);
  worker.emit(id,'ready',{blob:new Blob(['old'])});
  worker.emit(replacement,'error',{name:'Error',message:'file_integrity'});
  await assert.rejects(next,/file_integrity/);
  const retry=get();
  const blob=new Blob([bytes]);
  worker.emit(worker.tasks[3].id,'ready',{blob});
  assert.equal(await retry,blob);
  assert.equal(await get(),blob);
  assert.equal(workers.length,1);
});

test('worker failure falls back with integrity checks and permits a fresh worker',async t=>{
  const {get,workers}=await harness(t);
  const ok=get(),bad=get({},{...item,glbSha256:'bad'});
  const check=assert.rejects(bad,/file_integrity/);
  workers[0].onerror();
  assert.equal(workers[0].terminated,true);
  assert.deepEqual(new Uint8Array(await (await ok).arrayBuffer()),bytes);
  await check;
  const other=get({},{...item,glb:item.glb+'#another'});
  assert.equal(workers.length,2);
  workers[1].emit(workers[1].tasks[0].id,'ready',{blob:new Blob([bytes])});
  assert.equal((await other).size,bytes.length);
});

test('consecutive downloads release their own URLs soon after dispatch and leave shared URLs alone',async t=>{
  await harness(t);
  const {saveModelFile}=await import('../src/model-files.js?test='+serial);
  const live=new Set(),calls=[],pending=[];
  let count=0;
  t.mock.method(URL,'createObjectURL',()=>{const url='blob:save'+ ++count;live.add(url);return url;});
  t.mock.method(URL,'revokeObjectURL',url=>{assert.ok(live.delete(url));});
  document.body={append(){}};
  document.createElement=()=>({
    click(){assert.ok(live.has(this.href)||this.href==='blob:external');calls.push(this.download);},
    remove(){this.removed=true;}
  });
  t.mock.method(globalThis,'setTimeout',(release,delay)=>{
    assert.ok(delay>0&&delay<=5000);
    pending.push(release);
  });
  for(const name of ['map.glb','map.blend'])saveModelFile(new Blob([bytes]),name);
  saveModelFile(new Blob([bytes]),'saved.glb',{url:'blob:external'});
  assert.deepEqual(calls,['map.glb','map.blend','saved.glb']);
  assert.equal(live.size,2);
  assert.equal(pending.length,2);
  pending.forEach(release=>release());
  assert.equal(live.size,0);
});
