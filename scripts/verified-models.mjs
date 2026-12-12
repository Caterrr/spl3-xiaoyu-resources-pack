import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prefix='./verified-downloads/';

// Validate content-addressed manifests before publishing. Keep thumbnails on
// Pages and pin the larger files to the same revision as the gallery.
export function publishVerifiedModels(dist,source,repository,revision) {
  if(!/^[\w.-]+\/[\w.-]+$/.test(repository)||!/^[0-9a-f]{40}$/.test(revision))
    throw Error('Missing source revision');
  const base='https://raw.githubusercontent.com/'+repository+'/'+revision+'/src/';
  const page=join(dist,'library.html');
  let html=readFileSync(page,'utf8');
  const verified=new Set();
  function verify(row,format) {
    const ref=row[format];
    if(typeof ref!=='string'||!ref.startsWith(prefix))return;
    const sum=row[format+'Sha256'],size=row[format+'Bytes'];
    if(!row[format+'Manifest']||!/^[0-9a-f]{64}$/.test(sum)||
       ref!==prefix+sum+'.'+format+'.manifest.json'||!Number.isSafeInteger(size)||size<1)
      throw Error('Invalid verified model reference for '+row.id);
    if(!verified.has(ref)){
      const data=JSON.parse(readFileSync(join(source,ref),'utf8'));
      if(data.version!==1||data.sha256!==sum||data.bytes!==size||!data.chunks?.length)
        throw Error('Invalid verified model manifest for '+row.id);
      const hash=createHash('sha256');
      let offset=0;
      for(const part of data.chunks){
        if(!/^[0-9a-f]{64}$/.test(part.sha256)||part.url!=='./chunks/'+part.sha256+'.bin'||
           part.offset!==offset||!Number.isSafeInteger(part.bytes)||part.bytes<1)
          throw Error('Invalid verified chunk layout for '+row.id);
        const raw=readFileSync(join(source,prefix,part.url));
        if(raw.length!==part.bytes||sha(raw)!==part.sha256)
          throw Error('Damaged chunk for '+row.id);
        hash.update(raw);
        offset+=raw.length;
      }
      if(offset!==size||hash.digest('hex')!==sum)
        throw Error('Verified payload mismatch for '+row.id);
      verified.add(ref);
    }else if(JSON.parse(readFileSync(join(source,ref),'utf8')).bytes!==size)
      throw Error('Conflicting size for '+row.id);
    row[format]=new URL(ref,base).href;
  }
  function visit(row) {
    verify(row,'glb');
    verify(row,'blend');
    for(const variant of row.mapVariants||[])visit(variant.item);
  }
  for(const game of ['spl3','phantom','raiders']){
    const folder=join(dist,'catalog',game);
    if(!existsSync(folder))continue;
    for(const file of readdirSync(folder).filter(f=>f.endsWith('.json'))){
      const path=join(folder,file),raw=readFileSync(path,'utf8');
      if(!raw.includes(prefix))continue;
      const data=JSON.parse(raw);
      for(const row of data.items)visit(row);
      const text=JSON.stringify(data);
      if(text.includes(prefix))throw Error('Unresolved download in '+file);
      const key='catalog/'+game+'/'+file+'?v=';
      const token=html.split(key)[1]?.match(/^[0-9a-f]+/)?.[0];
      if(!token)throw Error('Missing catalog URL for '+file);
      html=html.replaceAll(key+token,key+sha(text).slice(0,12));
      writeFileSync(path,text);
    }
  }
  writeFileSync(page,html);
}
