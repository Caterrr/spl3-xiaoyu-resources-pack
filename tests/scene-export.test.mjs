import test from 'node:test';
import assert from 'node:assert/strict';
import {imageSettings,modelFormats} from '../src/scene-builder/output.mjs';
import {initialWallpaper,limits,normalizeProject,outputSize,project,sizes,swapFrame} from '../src/scene-builder/project.mjs';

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

test('The canvas starts at 9:16 and each ratio can be swapped in either direction',()=>{
 const {wallpaper}=project();
 assert.deepEqual(outputSize(wallpaper),{width:1080,height:1920,limited:false});
 for(const preset of Object.keys(sizes)){
  assert.match(preset,/^[0-9]+:[0-9]+$/);
  const [x,y]=preset.split(':').map(Number);
  const w={...wallpaper,preset,scale:1.5},size=outputSize(w);
  assert.equal(size.width*y,size.height*x);
  const rotated={...w,...swapFrame(w)};
  assert.equal(rotated.preset,y+':'+x);
  assert.deepEqual(outputSize(rotated),{width:size.height,height:size.width,limited:false});
  assert.deepEqual({...rotated,...swapFrame(rotated)},w);
  assert.deepEqual(normalizeProject({actors:[],wallpaper:rotated}).wallpaper,rotated);
 }
});

test('Older device projects retain exact dimensions, orientation and scale on every load',()=>{
 const old={phone:[1206,2622],air:[1260,2736],max:[1320,2868],pad:[2064,2752],mini:[1488,2266]};
 for(const [preset,[x,y]] of Object.entries(old))for(const landscape of [true,false]){
  const saved={actors:[],wallpaper:{preset,landscape,scale:.5,width:100,height:200}};
  const migrated=normalizeProject(saved);
  const [width,height]=landscape?[y,x]:[x,y];
  assert.equal(migrated.wallpaper.preset,'custom');
  assert.deepEqual([migrated.wallpaper.width,migrated.wallpaper.height],[width,height]);
  assert.deepEqual(outputSize(migrated.wallpaper),{width:width/2,height:height/2,limited:false});
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(migrated))).wallpaper,migrated.wallpaper);
 }
});

test('Legacy ratio names and custom widths survive a project round trip without a second rotation',()=>{
 for(const [preset,expected] of [['wide','9:16'],['square','1:1'],['portrait','16:9'],['custom','custom']]){
  const w={preset,width:380,height:570,landscape:true,scale:2};
  const scene=normalizeProject({actors:[],wallpaper:w});
  assert.equal(scene.wallpaper.preset,expected);
  assert.deepEqual(outputSize(normalizeProject(scene).wallpaper),outputSize(w));
  if(preset==='custom')assert.deepEqual(swapFrame(scene.wallpaper),{width:380,height:570});
 }
});
