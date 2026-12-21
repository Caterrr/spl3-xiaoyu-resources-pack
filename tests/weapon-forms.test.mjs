import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import index from '../src/weapon-form-index.js';
import closed from '../src/closed-brellas.js';
import {selection,weaponKey,resolveForm,shapeWeapon,formOptions} from '../src/weapon-forms.js';
import {project,normalizeProject} from '../src/scene-builder/project.mjs';
import {readGlb,packGlb} from '../src/weapon-ink/model.mjs';
import {inkProfile} from '../src/weapon-ink/profile.mjs';
import {encodeSharedLook,decodeSharedLook,qrLookURL} from '../src/look-share-data.js';
import {applyForm} from '../src/weapon-ink/shape.mjs';

const read=path=>readFileSync(new URL('../src/'+path,import.meta.url));
test('Every weapon form matches one catalog model and a verified variant or transformation',()=>{
 const items=['spl2','spl3','raiders','phantom'].flatMap(game=>JSON.parse(read('catalog/'+game+'/weapons.json')).items);
 const recipes=JSON.parse(read('weapon-ink/forms.json'));
 for(const [id,[hash,base,...forms]] of Object.entries(index)){
  const matches=items.filter(i=>i.id===id);
  assert.equal(matches.length,1,id);
  assert.ok(matches[0].glbSha256.startsWith(hash),id);
  assert.ok(forms.length&&new Set([base,...forms]).size===forms.length+1,id);
  if(base==='open')assert.deepEqual(forms,['closed']);
  else for(const f of forms)assert.ok(Object.keys(recipes[id][f]).length,id);
 }
 for(const [id,item] of Object.entries(closed)){
  assert.ok(formOptions(id).includes('closed'),id);
  assert.equal(createHash('sha256').update(read(item.glb)).digest('hex'),item.glbSha256,id);
 }
});
test('Automatic umbrella pose, manual override, fill alone and project round-trip',()=>{
 const id='01-Wmn_Shelter_Normal-7f8f97ad',key='Shelter/spl3/'+id,pose='Emote_Win_Shlt01_EdWait';
 assert.equal(weaponKey(selection(key)),key);
 assert.equal(resolveForm(id,'',pose),'closed');
 assert.equal(resolveForm(id,'open',pose),'open');
 assert.equal(resolveForm(id,'','rest'),'open');
 assert.equal(resolveForm(id,'','ToHumanStandby_Shlt00'),'open');
 assert.equal(resolveForm(id,'','Shop_Wait_Shlt'),'closed');
 assert.equal(resolveForm(id,'open','Shop_Wait_Shlt'),'open');
 assert.deepEqual(selection(key+'~invalid~9'),{key,id,form:'',light:0});
 assert.deepEqual(formOptions('constructor'),[]);
 const p=project();
 for(const value of [key+'~~2',key+'~open~3',key+'~closed']){
  p.actors[0].weapon=weaponKey(selection(value));
  assert.equal(normalizeProject(p).actors[0].weapon,value);
 }
});
test('Static deformation updates bounds, keeps the original intact and rejects mismatched topology',async()=>{
 const doc={nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{componentType:5126,type:'VEC3',bufferView:0,count:2}],bufferViews:[{buffer:0,byteLength:24}],buffers:[{byteLength:24}]};
 const src=packGlb(doc,[new Float32Array([0,0,0,1,1,1])],24);
 const pose={vertices:{0:[[[1,0,0,2,0,1,0,0,0,0,1,0],[1,2]]]}};
 const shaped=await applyForm(src,pose);
 const unpack=async blob=>readGlb(new Uint8Array(await blob.arrayBuffer())).doc;
 assert.deepEqual((await unpack(shaped)).accessors[0].max,[3,1,1]);
 assert.equal((await unpack(src)).accessors[0].max,undefined);
 pose.vertices[0][0][1][1]=3;
 await assert.rejects(applyForm(src,pose),/topology/);
 const id=Object.keys(index).find(id=>index[id][1]!=='open');
 assert.equal(await shapeWeapon(src,{id,glbSha256:'changed'},index[id][2]),src);
});

test('Updated weapon downloads stay linked to ink, forms and the legacy listing',()=>{
 const catalog=name=>JSON.parse(read('catalog/spl3/'+name+'.json')).items;
 const profiles=JSON.parse(read('weapon-ink/materials.json'));
 for(const item of catalog('weapons')){
  if(!item.glbManifest || !item.blendManifest)continue;
  if(index[item.id])assert.ok(item.glbSha256.startsWith(index[item.id][0]));
  const profile=item.inkProfile===undefined ? profiles[item.id] : item.inkProfile;
  if(item.id==='02-Wmn_Brush_Heavy_Cstm02-85534c9b'){
   assert.ok(profile?.paint?.length && profile.graph);
   assert.equal(item.surfaceProfile,'spl3-showcase');
   assert.deepEqual(formOptions(item.id),['vertical','press','side']);
   assert.deepEqual(catalog('new').find(old=>old.id===item.id),{...item,section:'new'});
  }
  if(profile){
   assert.equal(profile.glb,item.glbSha256,item.id);
   assert.equal(profile.blend,item.blendSha256,item.id);
  }
 }
});

test('Independent ink survives project and look sharing without breaking old weapon keys',async()=>{
 const id='01-Wmn_Shelter_Normal-7f8f97ad',key='Shelter/spl3/'+id;
 for(const suffix of ['','~~3','~closed','~~~123abc','~open~1~abcdef','~~3~bbbccc']){
  const weapon=key+suffix;
  assert.equal(weaponKey(selection(weapon)),weapon);
  const scene=project();
  scene.actors[0].weapon=weapon;
  assert.equal(normalizeProject(scene).actors[0].weapon,weapon);
  const look={name:'伞',game:'spl3',state:{species:'squid',outfit:'spl3:Clt_TES000',pose:'Shop_Wait_Shlt',weapon,color:'#ddeeff'}};
  const token=await encodeSharedLook(look);
  assert.deepEqual(await decodeSharedLook(token),look);
  const link='https://example.org/wardrobe/shared-look.html#look='+token+'&card=1';
  const qr=new URL(qrLookURL(look,link,new URL(link).origin));
  assert.deepEqual(await decodeSharedLook(qr.hash.slice(1)),look);
 }
 assert.equal(weaponKey(selection(key+'~open~3~12x456')),key+'~open~3');
 assert.equal(weaponKey({...selection(key),ink:'#123ABC'}),key+'~~~123abc');
 assert.equal(weaponKey({...selection(key+'~~~ffffff'),ink:''}),key);
});

test('Only the correct GLB and Blender pair can enable an ink profile',async()=>{
 const ink={glb:'a',blend:'b'};
 const item={glbSha256:'a',blendSha256:'b',inkProfile:ink};
 assert.equal(await inkProfile(item),ink);
 for(const patch of [{glbSha256:'old'},{blendSha256:'old'},{inkProfile:null}]){
  assert.equal(await inkProfile({...item,...patch}),undefined);
 }
});
