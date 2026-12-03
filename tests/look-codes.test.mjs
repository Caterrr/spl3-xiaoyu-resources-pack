import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../share-codes/worker.mjs';
import {canonicalLookToken,decodeSharedLook,lookDigest} from '../src/look-share-data.js';

function fixture() {
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../share-codes/schema.sql',import.meta.url),'utf8'));
  const DB={
    prepare(sql){
      return {bind(...args){
        const statement=sqlite.prepare(sql);
        return {first:()=>statement.get(...args),all:()=>statement.all(...args)};
      }};
    },
    batch(queries){
      sqlite.exec('BEGIN');
      try{
        const rows=queries.map(q=>({results:q.all()}));
        sqlite.exec('COMMIT');
        return rows;
      }catch(error){sqlite.exec('ROLLBACK');throw error;}
    }
  };
  const request=(path,init)=>worker.fetch(new Request('https://ikaqr.pages.dev'+path,init),{DB});
  const register=(token,ip='192.0.2.1')=>request('/api/codes',{method:'POST',body:token,
    headers:{Origin:'https://caterrr.github.io','CF-Connecting-IP':ip}});
  return {sqlite,request,register};
}
const {qrcode}=await import('../src/vendor/qrcode-generator/qrcode.mjs');
const look={game:'spl3',name:'深海电波',state:{species:'squid',outfit:'spl3:Clt_TES000',hairTipColor:'#47aa76',hairGradientStart:38,hairGradientLength:0}};

test('lookups are read-only and concurrent registrations reuse one immutable card',async()=>{
  const {sqlite,request,register}=fixture();
  const token=canonicalLookToken({...look,account:'private',state:{...look.state,private:'no'}});
  const path='/api/codes/'+await lookDigest(token);
  assert.equal((await request(path)).status,204);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM outfits').get().n,0);
  const responses=await Promise.all(Array.from({length:6},()=>register(token)));
  const codes=await Promise.all(responses.map(async r=>{assert.equal(r.status,200);return (await r.json()).code;}));
  assert.equal(new Set(codes).size,1);
  const code=codes[0];
  assert.match(code,/^[A-F0-9]{12}$/);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM outfits').get().n,1);
  assert.deepEqual(await(await request(path)).json(),{code});
  const resolved=await request('/api/outfits/'+code);
  assert.deepEqual(await resolved.json(),{token});
  assert.equal(resolved.headers.get('access-control-allow-origin'),'https://caterrr.github.io');
  assert.equal((await request('/api/outfits/000000000000')).status,404);
  for(const qr of ['0','1']){
    const redirect=await request('/'+code+'?qr='+qr);
    assert.equal(redirect.status,302);
    const url=new URL(redirect.headers.get('location'));
    assert.equal(url.origin+url.pathname,'https://caterrr.github.io/spl3-xiaoyu-resources-pack/shared-look.html');
    const fragment=new URLSearchParams(url.hash.slice(1));
    assert.deepEqual(await decodeSharedLook(fragment.get('look')),look);
    assert.equal(fragment.get('card'),qr);
  }
  for(const skin of ['', 'G', 'M', 'D', 'S', 'C']){
    const suffix=skin?'/'+skin:'';
    const qr=qrcode(0,'L');
    qr.addData('HTTPS://IKAQR.PAGES.DEV/'+code+suffix,'Alphanumeric');
    qr.make();
    assert.equal(qr.getModuleCount(),25);
    for(const visible of ['0','1']){
      const result=await request('/'+code+suffix+'?qr='+visible);
      assert.equal(result.status,302);
      const destination=new URL(result.headers.get('location'));
      assert.equal(destination.searchParams.get('skin'),skin||null);
      assert.equal(new URLSearchParams(destination.hash.slice(1)).get('look'),token);
      assert.equal(new URLSearchParams(destination.hash.slice(1)).get('card'),visible);
    }
  }
  assert.equal((await request('/'+code+'/Z')).status,404);
  assert.equal((await request('/ABCDEF000000/missing')).status,404);
  assert.equal((await request('/api/codes',{method:'POST',body:token})).status,403);
  assert.equal((await register('https://example.com')).status,400);
  assert.equal((await register('a'.repeat(1500))).status,400);
  sqlite.close();
});

test('only distinct outfits count toward the write limit; other clients and later windows can create',async()=>{
  const {sqlite,register}=fixture();
  const sample=i=>canonicalLookToken({...look,name:'搭配 '+i});
  for(let i=0;i<20;i++)assert.equal((await register(sample(i))).status,200);
  assert.equal((await register(sample(20))).status,429);
  assert.equal((await register(sample(0))).status,200);
  assert.equal((await register(sample(20),'192.0.2.2')).status,200);
  sqlite.exec('UPDATE outfits SET bucket=0');
  assert.equal((await register(sample(21))).status,200);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM outfits WHERE source IS NULL').get().n,21);
  sqlite.close();
});
