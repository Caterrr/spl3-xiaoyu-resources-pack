import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalLookToken,qrLookURL,encodeSharedLook} from '../src/look-share-data.js';

globalThis.document={baseURI:'https://caterrr.github.io/ink-foil/',querySelector:()=>null};
globalThis.window=new EventTarget();
const memory=new Map();
globalThis.localStorage={
  getItem:key=>memory.get(key)??null,
  setItem:(key,value)=>memory.set(key,value),
};
const {saveNewLook,sameLook,readLookInput}=await import('../src/look-library.js');

const outfit={game:'spl3',name:'海风',state:{species:'squid',outfit:'spl3:Clt_TES000'}};

test('saving or importing the same outfit reuses the saved record, including legacy defaults',()=>{
  memory.clear();
  const {row,created}=saveNewLook(outfit);
  assert.equal(created,true);
  const result=saveNewLook({...outfit,state:{...outfit.state,pose:'rest',headgearAdjustment:''}});
  assert.equal(result.created,false);
  assert.equal(result.row.id,row.id);
  assert.equal(sameLook(row,{...outfit,state:{...outfit.state,pose:'win15'}}),false);
  assert.equal(saveNewLook({...outfit,name:'另一套'}).created,true);
});

test('all published share formats restore one snapshot and short codes only perform a lookup',async t=>{
  const token=canonicalLookToken(outfit);
  const full='https://caterrr.github.io/ink-foil/shared-look.html#look='+await encodeSharedLook(outfit)+'&card=0';
  const short='https://ikaqr.pages.dev/ABCDEF123456';
  const get=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,'https://ikaqr.pages.dev/api/outfits/ABCDEF123456');
    assert.equal(init.method??'GET','GET');
    return Response.json({token});
  });
  for(const input of [full,qrLookURL(outfit,full,new URL(full).origin)])assert.deepEqual(await readLookInput(input),outfit);
  for(const input of ['junk','https://example.org/shared-look.html#look='+token,short+'/other'])await assert.rejects(readLookInput(input));
  assert.equal(get.mock.callCount(),0);
  for(const input of [short+'?qr=0',' abcdef123456 '])assert.deepEqual(await readLookInput(input),outfit);
  assert.equal(get.mock.callCount(),2);
});
