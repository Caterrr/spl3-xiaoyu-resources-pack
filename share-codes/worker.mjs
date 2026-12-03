// Pages advanced-mode Worker. Only immutable, canonical outfit snapshots can be stored.
import {canonicalLookToken,decodeSharedLook,lookDigest} from '../src/look-share-data.js';

import {styleFromCode} from '../src/look-card-styles.js';

const origin='https://caterrr.github.io';
const viewer=origin+'/spl3-xiaoyu-resources-pack/shared-look.html';
const codePattern=/^\/([A-F0-9]{12})(?:\/([A-Z]))?$/;
const lookupPattern=/^\/api\/codes\/([a-f0-9]{64})$/;
const maxPerWindow=20;
const headers={'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
const bad=(status,message)=>reply({error:message},status);

async function readToken(req) {
  if(req.headers.get('content-type')?.split(';')[0]!=='text/plain')return null;
  const reader=req.body?.getReader();
  if(!reader)return null;
  const chunks=[]; let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>1400){await reader.cancel();return null;}
    chunks.push(new TextDecoder().decode(value));
  }
  const token=chunks.join('');
  if(!/^r1\.[A-Za-z0-9_-]+$/.test(token))return null;
  try{return canonicalLookToken(await decodeSharedLook(token))===token?token:null;}
  catch{return null;}
}

async function register(req,db) {
  const token=await readToken(req);
  if(!token)return bad(400,'invalid_outfit');
  const digest=await lookDigest(token);
  const lookup=db.prepare('SELECT code FROM outfits WHERE digest=?').bind(digest);
  const found=await lookup.first();
  if(found)return reply(found);
  const bucket=Math.floor(Date.now()/300000);
  const source=await lookDigest(bucket+'|'+(req.headers.get('CF-Connecting-IP')||'unknown'));
  for(let attempt=0;attempt<4;attempt++){
    const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
    const quota='SELECT count(*) FROM outfits WHERE bucket=? AND source=?';
    const [, , result, usage]=await db.batch([
      db.prepare('UPDATE outfits SET bucket=NULL,source=NULL WHERE bucket<?').bind(bucket),
      db.prepare('INSERT INTO outfits(code,digest,token,bucket,source) SELECT ?,?,?,?,? WHERE ('+quota+')<? ON CONFLICT DO NOTHING')
        .bind(code,digest,token,bucket,source,bucket,source,maxPerWindow),
      lookup,
      db.prepare('SELECT ('+quota+') AS n').bind(bucket,source)
    ]);
    if(result.results.length)return reply(result.results[0]);
    if(usage.results[0].n>=maxPerWindow)return bad(429,'rate_limited');
    // An unrelated outfit already owns the random code. Retry without replacing it.
  }
  return bad(503,'retry');
}

export default {
  async fetch(req,env) {
    const {pathname,searchParams}=new URL(req.url);
    try{
      if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, HEAD, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
      if(req.method==='POST' && pathname==='/api/codes'){
        if(req.headers.get('Origin')!==origin)return bad(403,'origin');
        return await register(req,env.DB);
      }
      if(req.method!=='GET' && req.method!=='HEAD')return bad(405,'method');
      const known=lookupPattern.exec(pathname);
      if(known){
        const row=await env.DB.prepare('SELECT code FROM outfits WHERE digest=?').bind(known[1]).first();
        return row?reply(row):new Response(null,{status:204,headers});
      }
      const outfit=/^\/api\/outfits\/([A-F0-9]{12})$/.exec(pathname);
      if(outfit){
        const row=await env.DB.prepare('SELECT token FROM outfits WHERE code=?').bind(outfit[1]).first();
        return row?reply(row):bad(404,'not_found');
      }
      const code=codePattern.exec(pathname);
      if(!code || (code[2] && !styleFromCode(code[2])))return bad(404,'not_found');
      const row=await env.DB.prepare('SELECT token FROM outfits WHERE code=?').bind(code[1]).first();
      if(!row)return bad(404,'not_found');
      const target=viewer+(code[2]?'?skin='+code[2]:'')+'#look='+row.token+'&card='+(searchParams.get('qr')==='0'?'0':'1');
      return new Response(null,{status:302,headers:{Location:target,'Cache-Control':'public, max-age=86400'}});
    }catch{return bad(503,'unavailable');}
  }
};
