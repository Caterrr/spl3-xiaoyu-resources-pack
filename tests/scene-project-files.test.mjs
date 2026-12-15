import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actor,project,limits} from '../src/scene-builder/project.mjs';
import {checkGLB,commitProject,configuration,openProjectFile,packageProject} from '../src/scene-builder/project-files.mjs';
import {pack} from '../src/scene-builder/project-zip.mjs';

function model(data={}){
  const json=JSON.stringify({asset:{version:'2.0'},scenes:[{}],...data});
  const body=json.padEnd(Math.ceil(json.length/4)*4,' ');
  const header=new DataView(new ArrayBuffer(20));
  [0x46546c67,2,20+body.length,body.length,0x4e4f534a].forEach((n,i)=>header.setUint32(4*i,n,true));
  return new File([header,body],'local.glb',{type:'model/gltf-binary'});
}
const zip=blob=>new File([blob],'项目.zip');
const item=id=>({...actor('spl3','模型'),kind:'import',assetId:id});

test('a portable scene deduplicates GLBs, preserves a Splatoon 2 outfit, and remaps file IDs',async()=>{
  const p=project('周末合照',false),character=actor('spl2','搭配');
  character.state={clothes:'spl2:Clt_FST002',hideHair:true};
  p.actors=[character,item('original'),item('original')];
  const file=model(),reads=[];
  const exported=await packageProject(p,id=>{reads.push(id);return file;});
  assert.deepEqual(reads,['original']);
  const incoming=await openProjectFile(zip(exported),()=>assert.fail('ZIP should be self-contained'));
  assert.equal(incoming.refs.length,1);
  const written=new Map();
  let result;
  await commitProject(incoming,x=>{result=x;},(id,b)=>written.set(id,b));
  const id=result.actors[1].assetId;
  assert.equal(written.size,1);
  assert.notEqual(id,'original');
  assert.notEqual(id,incoming.refs[0].id);
  assert.equal(id,result.actors[2].assetId);
  assert.deepEqual(await written.get(id).arrayBuffer(),await file.arrayBuffer());
  assert.equal(result.name,p.name);
  assert.equal(result.actors[0].game,'spl2');
  assert.deepEqual(result.actors[0].state,character.state);
  assert.equal(p.actors[2].assetId,'original');
});

test('a replaced background is omitted in both export formats',async()=>{
  const p=project();
  p.wallpaper.photo='private-photo';
  const blob=await packageProject(p,()=>assert.fail('inactive photo should not be read'));
  const incoming=await openProjectFile(zip(blob));
  assert.equal(incoming.refs.length,0);
  assert.equal(incoming.project.wallpaper.photo,null);
  assert.equal(JSON.parse(await configuration(p).text()).wallpaper.photo,null);
  assert.equal(p.wallpaper.photo,'private-photo');
});

test('a legacy JSON lists only missing files, without silently activating an incomplete project',async()=>{
  const p=project('旧项目',false),known=model();
  p.actors=[item('known'),item('missing'),item('missing')];
  Object.assign(p.wallpaper,{background:'photo',photo:'picture'});
  const read=id=>id==='known'?known:undefined;
  const incoming=await openProjectFile(new File([configuration(p)],'legacy.json'),read);
  assert.deepEqual(incoming.refs.filter(r=>!r.file).map(r=>r.id),['missing','picture']);
  assert.equal(incoming.refs[0].file,known);
  await assert.rejects(commitProject(incoming,()=>assert.fail(),()=>assert.fail()),/missingFiles/);
  await assert.rejects(packageProject(p,read),/missingFiles/);
});

test('failure to store a project rolls back only new files and leaves it ready to retry',async()=>{
  const p=project('abc',false);
  p.actors=[item('a'),item('b')];
  const incoming=await openProjectFile(zip(await packageProject(p,()=>model())));
  const files=new Map([['previous',model()]]);
  const write=(id,file)=>file?files.set(id,file):files.delete(id);
  const fail=()=>{throw Error('quota');};
  await assert.rejects(commitProject(incoming,fail,write),/quota/);
  assert.deepEqual([...files.keys()],['previous']);
  assert.deepEqual(incoming.project.actors.map(a=>a.assetId),incoming.refs.map(ref=>ref.id));
  await assert.rejects(commitProject(incoming,()=>assert.fail(),(id,b)=>{
    if(b&&files.size===2)fail();
    write(id,b);
  }),/quota/);
  assert.deepEqual([...files.keys()],['previous']);
  await commitProject(incoming,()=>{},write);
  assert.equal(files.size,3);
});

test('reject a damaged ZIP, missing or duplicate entry, invalid model, or oversized scene',async()=>{
  const p=project('迁移',false);
  p.actors=[item('model-01.glb')];
  const data=await packageProject(p,()=>model());
  const bytes=new Uint8Array(await data.arrayBuffer());
  bytes[55]^=1;
  await assert.rejects(openProjectFile(zip(bytes)),/invalidArchive/);
  const entry=['project.json',configuration(p)];
  for(const items of [[entry],[entry,entry],[entry,['background.png',model()]]]){
    await assert.rejects(openProjectFile(zip(await pack(items))),/invalidArchive/);
  }
  await assert.rejects(checkGLB(new File(['bad'],'bad.glb')),/invalidGLB/);
  await assert.rejects(checkGLB(model({images:[{uri:'external.png'}]})),/embeddedOnly/);
  p.actors=Array.from({length:limits.actors+1},()=>actor('spl2','x'));
  await assert.rejects(openProjectFile(new File([configuration(p)],'large.json')),/invalidProject/);
});

test('a byte-only IndexedDB still round-trips models and stamped previews without masking quota errors',async t=>{
  const {binary}=await import('../src/scene-builder/project.mjs?byte-store');
  const files=new Map(),previous=globalThis.indexedDB;
  t.after(()=>{if(previous===undefined)delete globalThis.indexedDB;else globalThis.indexedDB=previous;});
  let failure='QuotaExceededError',attempts=0;
  const db={
    close(){},
    transaction(){
      const tx={objectStore:()=>({
        get:id=>request(()=>files.get(id)),
        delete:id=>request(()=>files.delete(id)),
        put:(value,id)=>request(()=>{
          attempts++;
          if((value.blob??value) instanceof Blob)throw new DOMException('store',failure);
          files.set(id,value);
          return id;
        })
      })};
      function request(fn){
        const req={};
        queueMicrotask(()=>{
          try{req.result=fn();tx.oncomplete();}
          catch(e){tx.error=e;tx.onabort();}
        });
        return req;
      }
      return tx;
    }
  };
  globalThis.indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
  const file=model();
  await assert.rejects(binary('model',file),{name:'QuotaExceededError'});
  assert.equal(attempts,1);
  failure='UnknownError';
  await binary('model',file);
  const restored=await binary('model');
  assert.equal(restored.name,file.name);
  assert.equal(restored.type,file.type);
  assert.deepEqual(await restored.arrayBuffer(),await file.arrayBuffer());
  const img=new Blob(['demo'],{type:'image/webp'});
  await binary('preview',{stamp:'p1',blob:img});
  const cached=await binary('preview');
  assert.equal(cached.stamp,'p1');
  assert.equal(cached.blob.type,img.type);
  assert.equal(await cached.blob.text(),'demo');
  await binary('model',null);
  assert.equal(await binary('model'),undefined);
});
