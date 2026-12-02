import assert from 'node:assert/strict';
import test from 'node:test';
import {deflateSync} from 'node:zlib';
import {decodeSharedLook,encodeSharedLook,sharedLookURL} from '../src/look-share-data.js';

const look = {
  id:'private-record-id',name:'海边 ☀️ 바다',game:'spl3',account:'private-account',
  state:{
    species:'squid',gender:'female',hair:'spl3:Har_SQD001',outfit:'spl3:Clt_TES000',
    headgear:'spl3:Hed_CAP001',headgearStyle:1,headgearAdjustment:'sample|0,2,0,0,15,0,115',
    color:'#56789a',skinPreset:null,eye:4,pose:'win15',weapon:'game/spl3/weapon-name',
    password:'private-value',unrelated:{hidden:true}
  }
};

test('shared look round-trips supported appearance and action data without account fields',async()=>{
  const token = await encodeSharedLook(look);
  const decoded = await decodeSharedLook(token);
  const {password,unrelated,...state} = look.state;
  assert.deepEqual(decoded,{game:look.game,name:look.name,state});
  const url = new URL(await sharedLookURL(look));
  assert.equal(url.search,'');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('look'),token);
});

test('accepts uncompressed versioned links and older appearances',async()=>{
  const state={species:'octopus',outfit:'Clt_AGL001'};
  const raw=Buffer.from(JSON.stringify([1,'章鱼',{0:state.species,3:state.outfit}])).toString('base64url');
  assert.deepEqual(await decodeSharedLook('r1.'+raw),{game:'raiders',name:'章鱼',state});
});

test('rejects invalid routes, unsupported encoding and oversized decoded snapshots',async()=>{
  for (const token of ['', 'r2.aaaa', 'z1.invalid', 'r1.'+'a'.repeat(1400)]) {
    await assert.rejects(decodeSharedLook(token));
  }
  const oversized=deflateSync(JSON.stringify({...look,name:'x'.repeat(5000)})).toString('base64url');
  await assert.rejects(decodeSharedLook('z1.'+oversized));
  await assert.rejects(encodeSharedLook({...look,game:'arbitrary'}));
});

test('new card links preserve the outfit while switching QR visibility',async()=>{
  const {cardLinkWithQR}=await import('../src/look-share-data.js');
  const full=await sharedLookURL(look);
  for(const enabled of [false,true]){
    const url=new URL(cardLinkWithQR(full,enabled));
    const params=new URLSearchParams(url.hash.slice(1));
    assert.equal(params.get('card'),enabled?'1':'0');
    assert.deepEqual(await decodeSharedLook(params.get('look')),await decodeSharedLook(await encodeSharedLook(look)));
  }
});
