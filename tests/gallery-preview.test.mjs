import {useSlices,mapDepth} from '../src/model-preview.mjs';
import {catalogCache} from '../src/catalog-data.mjs';
import {listedModel,groupModels} from '../src/catalog-visibility.mjs';
import {formAsset,formOptions,shapeWeapon} from '../src/weapon-forms.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {loadingFailure} from '../src/loading-failure.js';

const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const item={id:'item',name:'Sample',poster:'./model.webp',blend:'./file.blend',glb:'./file.glb',glbBytes:42,blendBytes:42};

function gallery({hasWebGL=true}={}){
 const elements=new Map(), events=[], calls={transfers:[],runtime:0,released:0,revoked:[]};
 class Element extends EventTarget {
  dataset={};children=[];attributes={};open=true;style={setProperty(){}};classList={remove(){}};
  setAttribute(key,val){this.attributes[key]=val;}
  removeAttribute(key){delete this.attributes[key];}
  replaceChildren(...nodes){this.children=nodes;}
  append(...nodes){this.children.push(...nodes);} before(...nodes){this.previous=nodes;} remove(){}
  querySelector(tag){return this.children.find(el=>el.tag===tag);}
 }
 const document={
  body:new Element(),
  querySelector(key){if(!elements.has(key))elements.set(key,new Element());return elements.get(key);},
  querySelectorAll(query){return query.includes('navigation')?[{dataset:{section:'weapons',game:'spl3'},getAttribute(){return 'page';},setAttribute(){},addEventListener(){}}]:[];},
  createElement(tag){const el=new Element();el.tag=tag;if(tag==='canvas')el.getContext=()=>hasWebGL?{getExtension:()=>({loseContext:()=>calls.released++})}:null;return el;}
 };
 const URLMock=class extends URL{static createObjectURL(){return 'blob:test';}static revokeObjectURL(url){calls.revoked.push(url);}};
 const context=vm.createContext({
  useSlices,mapDepth,catalogCache,listedModel,groupModels,interfaceText:s=>s,loadingFailure,formOptions,formAsset,shapeWeapon,weaponLabel:key=>key, weaponDisplayNames:{}, bindCatalogLabel(){}, frameWeaponPoster(){},
  document,window:{libraryCatalogUrls:{'spl3:weapons':'/test.json'},libraryGame:{key:'spl3',defaultSection:'weapons',sections:[['weapons','武器']]},addEventListener(){},Spl3Metrics:{previewStart:()=>({error:e=>events.push(e),ready:()=>events.push('ready'),cancel(){}})}},
  location:{href:'https://example.test/library.html'},URL:URLMock,AbortController,setTimeout,requestAnimationFrame:fn=>fn(),
  customElements:{get:()=>({})}, runtimeModule:()=>{calls.runtime++;return Promise.resolve();},
  fileModule:Promise.resolve({loadModelFile:async (_item,format)=>{calls.transfers.push(format);return new Blob(['asset']);},saveModelFile(){}}),
  fetch:async()=>({ok:true,json:async()=>({items:[]})})
 });
 vm.runInContext(source.replace(/^import .* from .*;$/gm,'').replace("import('./model-files.js')",'fileModule').replace("import('./vendor/model-viewer.min.js')",'runtimeModule()'),context);
 return {calls,events,read:src=>vm.runInContext(src,context),get:key=>document.querySelector(key),select:(model=item)=>{context.item=model;return vm.runInContext('activeGroup=item; selectModelVariant();',context);},setWebGL:v=>{hasWebGL=v;}};
}

test('unsupported WebGL shows the correct poster and keeps both formats downloadable',async()=>{
 const app=gallery({hasWebGL:false});
 await app.select();
 await new Promise(resolve=>setTimeout(resolve,15));
 const image=app.get('#model-stage').children[0];
 assert.equal(app.get('#model-dialog').dataset.state,'error');
 assert.match(app.get('#model-status').textContent,/仍可下载模型/);
 assert.equal(image.src,'https://example.test/model.webp');
 assert.deepEqual(app.events,['viewer']);
 assert.equal(app.calls.runtime,0);
 assert.deepEqual(app.calls.transfers,[]);
 for(const format of ['glb','blend']){
  const link=app.get('#download-'+format);
  assert.match(link.href,new RegExp('file\\.'+format));
  link.onclick({preventDefault(){}});
 }
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(app.calls.transfers,['glb','blend']);
});

test('retry after WebGL becomes available keeps the regular interactive 3D path',async()=>{
 const app=gallery({hasWebGL:false});
 await app.select();
 await new Promise(resolve=>setTimeout(resolve,15));
 app.setWebGL(true);
 app.get('#model-retry').dispatchEvent(new Event('click'));
 await new Promise(resolve=>setTimeout(resolve,15));
 const viewer=app.get('#model-stage').children[0];
 assert.equal(viewer.tag,'model-viewer');
 assert.equal(viewer.attributes['camera-controls'],'');
 viewer.modelIsVisible=true;
 viewer.dispatchEvent(new Event('load'));
 assert.equal(app.get('#model-dialog').dataset.state,'ready');
 assert.deepEqual(app.events,['viewer','ready']);
 assert.deepEqual(app.calls.transfers,['glb']);
 assert.equal(app.calls.released,1);
});

test('ordinary maps and scenes adjust their near plane without a custom shader',async()=>{
 for(const section of ['maps','scenes','props']){
  const app=gallery();
  await app.select({...item,section});
  await new Promise(r=>setTimeout(r,15));
  const viewer=app.get('#model-stage').children[0];
  const camera={near:7.2,far:7200,updateProjectionMatrix(){}};
  let radius=17;
  viewer[Symbol('scene')]={camera};
  viewer.getCameraOrbit=()=>({radius});
  viewer.dispatchEvent(new Event('load'));
  assert.equal(camera.near,section==='props'?7.2:1.02);
  radius=1;
  viewer.dispatchEvent(new Event('camera-change'));
  assert.equal(camera.near,section==='props'?7.2:.06);
  app.get('#model-dialog').dispatchEvent(new Event('close'));
  radius=300;
  viewer.dispatchEvent(new Event('camera-change'));
  assert.equal(camera.near,section==='props'?7.2:.06);
 }
});

test('close releases the viewer, file and material references even when load finishes late',async()=>{
 const app=gallery();
 await app.select();
 await new Promise(r=>setTimeout(r,15));
 const stage=app.get('#model-stage'),dialog=app.get('#model-dialog');
 const viewer=stage.children[0],signal=app.read('modelAbort.signal');
 app.read('inkSession={};backgroundMaterials=[{}];modelBackground.hidden=false');
 dialog.open=false;
 dialog.dispatchEvent(new Event('close'));
 assert(signal.aborted);
 assert.equal(stage.children.length,0);
 assert.equal(app.read('!inkSession && !backgroundMaterials.length && !modelBlob && !activeItem && !modelObjectUrl'),true);
 assert.equal(app.get('#model-background').hidden,true);
 for(const format of ['glb','blend'])assert.equal(app.get('#download-'+format).onclick,null);
 assert.deepEqual(app.calls.revoked,['blob:test']);
 viewer.dispatchEvent(new Event('load'));
 assert.equal(viewer.src,null);
 assert.deepEqual(app.events,[]);
});

test('a late failure in a replaced viewer only clears its own src',async()=>{
 const app=gallery();
 await app.select();
 await new Promise(r=>setTimeout(r,15));
 const stage=app.get('#model-stage'),first=stage.children[0];
 await app.select();
 await new Promise(r=>setTimeout(r,15));
 const next=stage.children[0];
 first.dispatchEvent(new Event('error'));
 assert.equal(first.src,null);
 assert.equal(next.src,'blob:test');
 assert.equal(app.get('#model-dialog').dataset.state,'loading');
 next.modelIsVisible=true;next.dispatchEvent(new Event('load'));
 assert.equal(app.get('#model-dialog').dataset.state,'ready');
 assert.deepEqual(app.events,['ready']);
});
