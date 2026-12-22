import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {queueMapImages} from '../scripts/map-preview.mjs';
import {loadModelFile} from '../src/model-transport.mjs';
import {createHash} from 'node:crypto';

test('matches the bundled model-viewer texture loader once', () => {
  const source = readFileSync(new URL('../src/vendor/model-viewer.min.js', import.meta.url), 'utf8');
  const prepared = queueMapImages(source);
  assert.equal(prepared.split('catalogImage(t,e){').length - 1, 1);
  assert.equal(prepared.split('loadImageSource(t,e){').length - 1, 1);
});

test('limits a large batch and frees a slot even if an image fails', async () => {
  const source = 'export default class {loadImageSource(t,e){const i=this,n=this.json,r=this.options;return e(t)}}';
  const {default:Loader,activeMaps} = await import('data:text/javascript,'+encodeURIComponent(queueMapImages(source)));
  const loader = new Loader();
  loader.json = {images:Array(1202)};
  let inFlight = 0, peak = 0;
  async function decode(i) {
    peak = Math.max(++inFlight, peak);
    await Promise.resolve();
    --inFlight;
    if (i===9) throw Error('bad image');
    return i;
  }
  const results = await Promise.allSettled(Array.from({length:1202}, (_,i) => loader.loadImageSource(i,decode)));
  assert.equal(results.filter(row => row.status==='rejected').length,1);
  assert.equal(results[1201].value,1201);
  assert.equal(peak,16);
  assert.equal(inFlight,0);
  loader.json = {images:[1]};
  assert.equal(loader.loadImageSource(0, () => 42),42);
  loader.json = {asset:{extras:{catalogMap:true}},buffers:[{uri:'blob:a'}],images:[1]};
  activeMaps.add('blob:a');
  assert.equal(await loader.loadImageSource(0, () => 42),42);
  const stale=loader.loadImageSource(0,()=>assert.fail('decoder ran after close'));
  activeMaps.delete('blob:a');
  await assert.rejects(stale,{name:'AbortError'});
});

test('checks map download integrity and preserves original bytes',async () => {
  const bytes = new Uint8Array([4,3,1,2]);
  const item = {glb:'data:application/octet-stream;base64,BAMBAg==',glbBytes:4,
    glbSha256:createHash('sha256').update(bytes).digest('hex'),previewHideMaterialPrefixes:['Sky_']};
  const file = await loadModelFile(item,'glb');
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()),bytes);
  await assert.rejects(loadModelFile({...item,glbSha256:'bad'},'glb'),/file_integrity/);
  await assert.rejects(loadModelFile({...item,glbBytes:128*1024*1024},'glb'),/file_integrity/);
});

import {resolveObjectURL} from 'node:buffer';
import {useSlices,slicedPreview,parsePreview,mapDepth} from '../src/model-preview.mjs';

function fixture(extension='KHR_materials_specular',extra={}){
  // Mesh data spans both sides of an image. Preserve accessor order and alignment.
  const data=Buffer.from([1,2,0,0,3,4,5,6,7,8,9,10]);
  const body=JSON.stringify({
    asset:{version:'2.0'},extensionsUsed:[extension],buffers:[{byteLength:data.length}],
    bufferViews:[{buffer:0,byteLength:2},{buffer:0,byteOffset:4,byteLength:4},{buffer:0,byteOffset:8,byteLength:4}],
    accessors:[{bufferView:2},{bufferView:0}],images:[{bufferView:1,mimeType:'image/png'}],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],...extra
  });
  const json=body.padEnd(Math.ceil(body.length/4)*4);
  const words=(...v)=>new Uint32Array(v);
  return new Blob([words(0x46546c67,2,28+json.length+data.length,json.length,0x4e4f534a),json,
    words(data.length,0x004e4942),data],{type:'model/gltf-binary'});
}

test('sliced previews keep mesh and image bytes intact and revoke every temporary URL',async()=>{
  const file=fixture(),source=await file.arrayBuffer(),controller=new AbortController(),active=new Set();
  const result=await slicedPreview(file,controller.signal,active);
  const json=JSON.parse(await result.text()),geo=json.buffers[0].uri,pic=json.images[0].uri;
  assert.equal(active.has(geo),true);
  assert.equal(resolveObjectURL(pic).type,'image/png');
  assert.deepEqual([...new Uint8Array(await resolveObjectURL(pic).arrayBuffer())],[3,4,5,6]);
  assert.deepEqual([...new Uint8Array(await resolveObjectURL(geo).arrayBuffer())],[1,2,0,0,7,8,9,10]);
  assert.deepEqual(json.accessors.map(a=>json.bufferViews[a.bufferView].byteOffset),[4,0]);
  controller.abort();
  assert.equal(active.size,0);
  for(const url of [geo,pic])assert.equal(resolveObjectURL(url),undefined);
  assert.deepEqual(await file.arrayBuffer(),source);
});

test('unsupported layouts and custom material readers keep the original GLB',async()=>{
  const big={glbBytes:100*1024*1024};
  assert.equal(useSlices(big,'maps'),true);
  assert.equal(useSlices({...big,surfaceProfile:'spl3-showcase'},'props'),false);
  assert.equal(useSlices(big,'weapons'),false);
  assert.equal(useSlices(undefined,'maps'),false);
  const file=fixture('EXT_meshopt_compression');
  assert.equal(await slicedPreview(file,new AbortController().signal),file);
});

test('a failed editor parse cleans up slices and skips queued decodes after cancellation',async()=>{
  const controller=new AbortController();
  let register,geometry,image,calls=0;
  const loader={
    register(fn){register=fn;},
    async parseAsync(bytes){
      const json=JSON.parse(new TextDecoder().decode(bytes));
      geometry=json.buffers[0].uri;image=json.images[0].uri;
      assert(resolveObjectURL(geometry));
      const queue=register({loadTexture(){calls++;controller.abort();}});
      await Promise.all(Array.from({length:90},(_,i)=>queue.loadTexture(i)));
      throw Error('stopped');
    }
  };
  await assert.rejects(parsePreview(loader,fixture(),{glbBytes:20*1024*1024},'maps',controller.signal),/stopped/);
  assert.equal(calls,1);
  for(const url of [geometry,image])assert.equal(resolveObjectURL(url),undefined);
});

test('projected maps keep the embedded shader views and fallback atlas out of the geometry buffer',async()=>{
  const item={surfaceProfile:'spl3-showcase',glbBytes:60*1024*1024};
  assert(useSlices(item,'maps')&&useSlices(item,'scenes'));
  assert(!useSlices({...item,eyeProfile:'special'},'maps'));
  const ext='KHR_materials_diffuse_transmission';
  const surface={kind:'jelly',views:{base:1,coat:3},samplers:{},transmission:{rate:.6}};
  const file=fixture(ext,{
    bufferViews:[{buffer:0,byteLength:2},{buffer:0,byteOffset:4,byteLength:4},{buffer:0,byteOffset:8,byteLength:4},{buffer:0,byteOffset:2,byteLength:2}],
    materials:[{extras:{spl3Surface:surface},pbrMetallicRoughness:{baseColorTexture:{index:0}},extensions:{[ext]:{}}}]
  });
  const original=await file.arrayBuffer(),urls=[];
  const loader={register(){},async parseAsync(bytes){
    const json=JSON.parse(new TextDecoder().decode(bytes));
    const m=json.materials[0];
    assert.equal(json.bufferViews.length,2);
    assert.equal(json.buffers[0].byteLength,8);
    assert.deepEqual(m.extras.spl3Surface.views,surface.views);
    assert.equal(m.pbrMetallicRoughness.baseColorTexture,undefined);
    assert.equal(m.extensions[ext],undefined);
    urls.push(json.images[0].uri,json.buffers[0].uri);
    return {scene:{}};
  }};
  const {data}=await parsePreview(loader,file,item,'maps',new AbortController().signal);
  assert.equal(data,file);
  assert.deepEqual(await data.arrayBuffer(),original);
  assert.equal(urls.length,2);
  for(const url of urls)assert.equal(resolveObjectURL(url),undefined);
});

test('a far horizon does not clip nearby map details and closing the viewer stops updates',()=>{
  const viewer=new EventTarget(),ctrl=new AbortController();
  let radius=300,count=0;
  const camera={near:7.2,far:7200,updateProjectionMatrix(){count++}};
  viewer[Symbol('scene')]={camera};
  viewer.getCameraOrbit=()=>({radius});
  const move=r=>{radius=r;viewer.dispatchEvent(new Event('camera-change'));};
  mapDepth(viewer,ctrl.signal);
  move(3);
  assert(camera.near>0&&camera.near<.3);
  move(3);
  move(300);
  assert.equal(camera.near,7.2);
  assert.equal(camera.far,7200);
  ctrl.abort();
  move(1);
  assert.equal(count,2);
});

test('wide map zoom is reversible at close range, including the optical limit',()=>{
  const viewer=new EventTarget(),ctrl=new AbortController();
  const camera={near:1,far:7200,updateProjectionMatrix(){}};
  const native=[];
  let resets=0;
  class Orbit {
    options={minimumRadius:.8,maximumRadius:3600,maximumFieldOfView:45};
    goalSpherical={radius:17};
    goalLogFov=Math.log(45);
    resetRadius(){resets++;}
    adjustOrbit(x,y,d){native.push([x,y,d]);}
    setOrbit(x,y,r){
      assert.equal(x,undefined);
      assert.equal(y,undefined);
      this.goalSpherical.radius=Math.min(this.options.maximumRadius,Math.max(this.options.minimumRadius,r));
    }
    setFieldOfView(f){this.goalLogFov=Math.log(Math.min(45,Math.max(12,f)));}
  }
  const orbit=new Orbit();
  viewer[Symbol('scene')]={camera};
  viewer[Symbol('controls')]=orbit;
  viewer.getCameraOrbit=()=>orbit.goalSpherical;
  const span=()=>orbit.goalSpherical.radius*Math.tan(Math.exp(orbit.goalLogFov)*Math.PI/360);
  const zoom=(d,n=1)=>{for(let i=0;i<n;i++)orbit.adjustOrbit(0,0,d);};
  mapDepth(viewer,ctrl.signal);
  const original=span();
  zoom(-.07,5);
  assert(span()<original*.8&&span()>original*.45);
  zoom(.07,5);
  assert(Math.abs(span()-original)<1e-6);
  zoom(-.07,30);
  assert.equal(orbit.goalSpherical.radius,.8);
  assert(Math.exp(orbit.goalLogFov)<40);
  zoom(.07,30);
  assert(Math.abs(span()-original)<1e-6);
  zoom(100);
  assert(span()<original*2);
  zoom(-100);
  assert(Math.abs(span()-original)<1e-6);
  orbit.adjustOrbit(2,3,0);
  orbit.adjustOrbit(-1,1,.01);
  // Lifting one finger after pinching keeps the original pivot. A pan still
  // re-centers when both contacts move the same distance in the same direction.
  orbit.pointers=[{},{}];
  zoom(.12);
  orbit.pointers.pop();
  orbit.resetRadius();
  assert.equal(resets,0);
  orbit.pointers.push({});
  zoom(.05);zoom(-.05);
  orbit.pointers.pop();
  orbit.resetRadius();
  assert.equal(resets,1);
  orbit.options.maximumRadius=12;
  zoom(.05);
  ctrl.abort();
  assert.equal(orbit.adjustOrbit,Orbit.prototype.adjustOrbit);
  assert.equal(orbit.resetRadius,Orbit.prototype.resetRadius);
  assert.deepEqual(native,[[2,3,0],[-1,1,0],[0,0,.05]]);
});

test('two simultaneous map previews share the editor image budget',async()=>{
  let active=0,peak=0,finished=0;
  const run=()=>{
    let register;
    const loader={register(fn){register=fn},async parseAsync(){
      const plugin=register({async loadTexture(){
        peak=Math.max(++active,peak);
        await new Promise(resolve=>setImmediate(resolve));
        active--;finished++;
      }});
      await Promise.all(Array.from({length:45},(_,i)=>plugin.loadTexture(i)));
      return {};
    }};
    return parsePreview(loader,fixture(),{glbBytes:30*1024*1024},'maps',new AbortController().signal);
  };
  await Promise.all([run(),run()]);
  assert.equal(finished,90);
  assert.equal(peak,16);
});

test('editor uploads unambiguous textures before closing, keeping shared pixels when required',async t=>{
  const previous=globalThis.ImageBitmap;
  globalThis.ImageBitmap=class {
    width=8;
    close(){this.width=0;}
  };
  t.after(()=>{if(previous)globalThis.ImageBitmap=previous;else delete globalThis.ImageBitmap;});
  const run=async({other,ext,samplers=[0],def={},contextLost=false,fail=false,omit=false}={})=>{
    const json={textures:samplers.map(sampler=>({source:0,sampler})),
      materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0,...def}},...other}]};
    const file=fixture(ext||'KHR_texture_transform',json),events=[];
    const tex={image:new ImageBitmap(),dispose(){events.push('dispose')}};
    const renderer={getContext:()=>({isContextLost:()=>contextLost}),initTexture(v){
      assert.equal(v.image.width,8);events.push(v.colorSpace);
    }};
    let register;
    const loader={register(fn){register=fn},async parseAsync(bytes){
      const parser={json:JSON.parse(new TextDecoder().decode(bytes)),textureLoader:{isImageBitmapLoader:true},
        async loadTexture(){return tex}};
      const plugin=register(parser);
      for(const i of samplers.keys())await plugin.loadTexture(i);
      if(fail)throw Error('parse failed');
      return {scene:{traverse(fn){fn({material:omit?{}:{map:tex}})}}};
    }};
    const task=parsePreview(loader,file,{glbBytes:80*1024*1024},'maps',new AbortController().signal,renderer);
    if(fail)await assert.rejects(task,/parse failed/);
    else assert.equal((await task).streamed,!tex.image.width);
    if(tex.image.width)assert.equal(events.length,0);
    return events;
  };
  assert.deepEqual(await run({samplers:[0,0],other:{emissiveTexture:{index:1}}}),['srgb']);
  for(const [ext,slots] of [
    ['KHR_materials_sheen',['sheenColorTexture','sheenRoughnessTexture']],
    ['KHR_materials_transmission',['transmissionTexture']],
    ['KHR_materials_ior',[]]
  ]){
    assert.deepEqual(await run({ext}),['srgb']);
    for(const slot of slots){
      const other={extensions:{[ext]:{[slot]:{index:0}}}};
      assert.deepEqual(await run({ext,other}),[]);
    }
  }
  assert.deepEqual(await run({fail:true}),['srgb','dispose']);
  assert.deepEqual(await run({omit:true}),['srgb','dispose']);
  for(const sample of [{ext:'KHR_materials_specular'},{samplers:[0,1]},{contextLost:true},
    {other:{normalTexture:{index:0}}},{def:{texCoord:1}},{def:{extensions:{KHR_texture_transform:{}}}}]){
    assert.deepEqual(await run(sample),[]);
  }
});
