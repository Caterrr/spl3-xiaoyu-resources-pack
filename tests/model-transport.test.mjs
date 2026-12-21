import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadModelFile} from '../src/model-transport.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
function fixture(t,count=4){
  const url='https://example.test/source.json';
  const parts=Array.from({length:count},(_,n)=>Buffer.from([n,255-n]));
  const bytes=Buffer.concat(parts);
  const manifest={version:1,bytes:bytes.length,sha256:sha(bytes),
    chunks:parts.map((p,i)=>({url:'./'+i,bytes:p.length,offset:i*2,sha256:sha(p)}))};
  const item={glb:url,glbManifest:true,glbBytes:bytes.length,glbSha256:sha(bytes)};
  const source={item,manifest,bytes,seen:[],read:async i=>new Response(parts[i])};
  t.mock.method(globalThis,'fetch',async(path,{signal})=>{
    if(path===url)return {ok:true,url,json:async()=>manifest};
    const index=Number(new URL(path).pathname.slice(1));
    source.seen.push(index);
    return source.read(index,signal);
  });
  return source;
}
for(const n of [1,4])test('validates every part and the complete download for '+n+' part(s)',async t=>{
  const {item,manifest,bytes}=fixture(t,n);
  const blob=await loadModelFile(item,'glb');
  assert.equal(blob.type,'model/gltf-binary');
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()),bytes);
  manifest.sha256=item.glbSha256=sha('bad');
  await assert.rejects(loadModelFile(item,'glb'),/file_integrity/);
  manifest.sha256=item.glbSha256=sha(bytes);
  manifest.chunks[0].sha256=sha('bad');
  await assert.rejects(loadModelFile(item,'glb'),/integrity/);
});
test('a failed part aborts sibling requests before fetching more data',async t=>{
  const f=fixture(t);
  const aborted=[];
  f.read=async(i,signal)=>{
    if(i===0)return new Response('corrupt');
    return new Promise((_,reject)=>signal.addEventListener('abort',()=>{
      aborted.push(i);reject(signal.reason);
    }));
  };
  await assert.rejects(loadModelFile(f.item,'glb'),/chunk_integrity/);
  assert.deepEqual(f.seen,[0,1,2]);
  assert.deepEqual(aborted,[1,2]);
});
test('an abandoned transfer stops even if the network response has already arrived',async t=>{
  const f=fixture(t);
  const controller=new AbortController();
  await assert.rejects(loadModelFile(f.item,'glb',{signal:controller.signal,onProgress:()=>controller.abort()}),{name:'AbortError'});
});
