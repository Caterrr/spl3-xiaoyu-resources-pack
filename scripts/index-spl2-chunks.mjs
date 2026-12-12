// Run after exporting new Splatoon 2 models, before committing their manifests.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const src=fileURLToPath(new URL('../src/',import.meta.url));
const dir=join(src,'catalog/spl2');
let count=0;
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json'))) {
  for(const item of JSON.parse(readFileSync(join(dir,file))).items) {
    for(const fmt of ['blend','glb']) {
      const path=join(src,item[fmt]);
      const doc=JSON.parse(readFileSync(path));
      let changed=false;
      for(const part of doc.chunks) {
        if(!/^\.\/chunks\/[0-9a-f]{64}\.bin$/.test(part.url)) throw Error(item.id);
        const data=readFileSync(join(dirname(path),part.url));
        if(data.length!==part.bytes || createHash('sha256').update(data).digest('hex')!==part.sha256)
          throw Error('Damaged payload: '+item.id);
        const oid=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
        if(part.gitBlob!==oid) {part.gitBlob=oid;changed=true;}
        count++;
      }
      if(changed) writeFileSync(path,JSON.stringify(doc));
    }
  }
}
console.log('Indexed',count,'verified chunks');
