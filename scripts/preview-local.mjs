// Local branch preview. The asset host allows the production Pages origin, so relay only its public library files.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {Readable} from 'node:stream';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../dist/',import.meta.url)).replace(/\/$/,'');
const cdn='https://ink-armory-aisaka-1010.cater-dcy.chatgpt.site';
const liveGear='https://caterrr.github.io/spl3-xiaoyu-resources-pack/gear-materials/';
const originPath='/__models/library/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml',
  '.ico':'image/x-icon','.woff2':'font/woff2','.webm':'video/webm','.mp4':'video/mp4'};
await stat(resolve(root,'customizer.html'));
const server=createServer(async(req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}
  try {
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(path.startsWith(originPath)){
      const target=new URL('/library/'+path.slice(originPath.length),cdn);
      if(target.origin!==cdn||!target.pathname.startsWith('/library/')){res.writeHead(404).end();return;}
      const remote=await fetch(target,{method:req.method,redirect:'error',signal:AbortSignal.timeout(60000)});
      res.writeHead(remote.status,{'Content-Type':remote.headers.get('content-type')||'application/octet-stream',
        'Cache-Control':remote.ok?'private,max-age=86400':'no-store'});
      if(!remote.body){res.end();return;}
      Readable.fromWeb(remote.body).on('error',()=>res.destroy()).pipe(res);return;
    }
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(root+sep)){res.writeHead(404).end();return;}
    const info=await stat(file);
    if(!info.isFile()){res.writeHead(404).end();return;}
    const ext=extname(file);
    res.setHeader('Content-Type',mime[ext]||'application/octet-stream');
    if(req.method==='HEAD'){res.end();return;}
    if(['.js','.mjs','.json','.html'].includes(ext)){
      const local='http://127.0.0.1:'+server.address().port;
      res.end((await readFile(file,'utf8')).replaceAll(cdn+'/library/',local+originPath).replaceAll(liveGear,local+'/gear-materials/'));return;
    }
    createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  }catch(err){
    if(!res.headersSent)res.writeHead(err.code==='ENOENT'?404:502);
    res.end();
  }
});
const port=Number(process.argv[2]||43417);
server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/customizer.html?game=spl3'));
