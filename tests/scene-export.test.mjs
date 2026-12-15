import test from 'node:test';
import assert from 'node:assert/strict';
import {imageSettings,modelFormats} from '../src/scene-builder/output.mjs';
import {initialWallpaper,limits,outputSize} from '../src/scene-builder/project.mjs';

test('Transparency forces PNG without replacing the saved opaque format',()=>{
 const w=Object.freeze({...initialWallpaper,format:'jpeg'});
 assert.equal(imageSettings(w).format,'png');
 assert.equal(imageSettings({...w,background:'gradient'}).format,'jpeg');
 assert.equal(w.format,'jpeg');
});

test('Every reference pass preserves the chosen framing and uses a transparent PNG',()=>{
 const w=Object.freeze({...initialWallpaper,background:'photo',format:'jpeg',preset:'custom',width:320,height:640,landscape:true,scale:1.5});
 for(const pass of ['lineart','depth','normal','clay']){
  const image=imageSettings(w,pass);
  assert.equal(image.background,'transparent');
  assert.equal(image.format,'png');
  assert.deepEqual(outputSize(image),{width:960,height:480,limited:false});
 }
 assert.deepEqual(imageSettings(w),w);
});

test('The final size respects both the edge and pixel limits at high resolutions',()=>{
 const w={...initialWallpaper,preset:'custom',scale:4};
 for(const [width,height] of [[8192,700],[8100,8150]]){
  const image=imageSettings({...w,width,height});
  const size=outputSize(image);
  assert.ok(size.limited);
  assert.ok(Math.max(size.width,size.height)<=limits.dimension);
  assert.ok(size.width*size.height<=limits.area);
  assert.deepEqual(outputSize({...image,landscape:true}),{...size,width:size.height,height:size.width});
 }
});

test('Show only downloadable formats for the selected model',()=>{
 const ready={ready:true};
 assert.deepEqual(modelFormats({kind:'character'},ready),['glb','vrm','blend']);
 assert.deepEqual(modelFormats({kind:'import'},ready),['glb']);
 const formats=item=>modelFormats({kind:'prop'},{...ready,item});
 assert.deepEqual(formats({glb:'a.glb',blend:'a.blend'}),['glb','blend']);
 assert.deepEqual(formats({glb:'a.glb'}),['glb']);
 assert.deepEqual(formats({}),[]);
 assert.deepEqual(formats({glb:'a.glb',catalogHold:true}),[]);
 assert.deepEqual(formats({glb:'a.glb',assemblyPartOf:'another'}),[]);
});

test('An empty selection, a missing asset and a pending rebuild offer no files',()=>{
 assert.deepEqual(modelFormats(null,{ready:true}),[]);
 for(const entry of [undefined,{}, {ready:true,pending:true},{ready:true,error:'missing'}]){
  assert.deepEqual(modelFormats({kind:'character'},entry),[]);
 }
});
