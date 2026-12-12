// Pages hosts the thumbnails. Serve the binary payloads from the exact public
// repository revision that built the page, retaining the loader's hash checks.
import {readFileSync, writeFileSync, readdirSync, unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function publishSpl2Catalogs(dist, source, repository, revision) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^[0-9a-f]{40}$/.test(revision))
    throw new Error('Missing Pages source revision');
  const base = new URL('https://raw.githubusercontent.com/'+repository+'/'+revision+'/src/');
  const page = join(dist,'library.html');
  let html = readFileSync(page,'utf8');
  const dir = join(dist,'catalog/spl2');
  const manifests = new Set();
  for (const file of readdirSync(dir).filter(name=>name.endsWith('.json'))) {
    const path = join(dir,file);
    const catalog = JSON.parse(readFileSync(path,'utf8'));
    for (const row of catalog.items) {
      for (const format of ['blend','glb']) {
        const ref = row[format];
        if (!row[format+'Manifest'] || !/^\.\/(character|model)-assemblies\/spl2-[\w-]+\/[a-f0-9]+\.(glb|blend)\.manifest\.json$/.test(ref))
          throw new Error('Unexpected source for '+row.id);
        const manifest = JSON.parse(readFileSync(join(dist,ref),'utf8'));
        const payload = createHash('sha256');
        let offset = 0;
        for (const chunk of manifest.chunks) {
          if (!/^\.\/chunks\/[0-9a-f]{64}\.bin$/.test(chunk.url)) throw new Error('Invalid chunk path');
          const part = join(source,ref,'..',chunk.url);
          const data = readFileSync(part);
          if (sha(data)!==chunk.sha256 || offset!==chunk.offset || data.length!==chunk.bytes)
            throw new Error('Invalid chunk for '+row.id);
          payload.update(data);
          offset += data.length;
        }
        if (payload.digest('hex')!==row[format+'Sha256'] || manifest.sha256!==row[format+'Sha256'] ||
            offset!==manifest.bytes || offset!==row[format+'Bytes']) throw new Error('Invalid model '+row.id);
        manifests.add(join(dist,ref));
        row[format] = new URL(ref,base).href;
      }
    }
    const json = JSON.stringify(catalog);
    writeFileSync(path,json);
    const key = 'catalog/spl2/'+file+'?v=';
    if (!html.includes(key)) throw new Error('Missing library entry for '+file);
    const token = html.split(key)[1].match(/^[0-9a-f]+/)[0];
    html = html.replaceAll(key+token,key+sha(json).slice(0,12));
  }
  writeFileSync(page,html);
  for (const path of manifests) unlinkSync(path);
}
