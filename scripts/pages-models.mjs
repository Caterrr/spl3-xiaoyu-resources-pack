// Pages hosts the thumbnails. Serve the binary payloads from the exact public
// repository revision that built the page, retaining the loader's hash checks.
import {readFileSync, writeFileSync, readdirSync, unlinkSync, rmdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join, relative, dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// A sparse Pages checkout omits the model bytes. Verify each reference against
// its committed blob ID. Normal checkouts still verify all payload bytes.
function indexBlobs(source) {
  const entries = execFileSync('git',['ls-files','--stage','-z','--',
    'model-assemblies/spl2-*/chunks/*.bin','character-assemblies/spl2-*/chunks/*.bin'],
    {cwd:source,encoding:'utf8',maxBuffer:16*1024*1024});
  const index = new Map();
  for(const entry of entries.split('\0')) {
    const match = /^100644 ([0-9a-f]{40}) 0\t(.+)$/.exec(entry);
    if(match) index.set(match[2],match[1]);
  }
  return index;
}

export function publishSpl2Catalogs(dist, source, repository, revision, sparse=false) {
  const blobs = sparse ? indexBlobs(source) : null;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^[0-9a-f]{40}$/.test(revision))
    throw new Error('Missing Pages source revision');
  const base = new URL('https://raw.githubusercontent.com/'+repository+'/'+revision+'/src/');
  const page = join(dist,'library.html');
  let html = readFileSync(page,'utf8');
  const dir = join(dist,'catalog/spl2');
  const manifests = new Set();
  const secondaryPosters = new Set();
  for (const file of readdirSync(dir).filter(name=>name.endsWith('.json'))) {
    const path = join(dir,file);
    const catalog = JSON.parse(readFileSync(path,'utf8'));
    for (const [position,row] of catalog.items.entries()) {
      // Keep four desktop rows on Pages. Further thumbnails share the
      // same pinned revision as their models and load on demand.
      const poster = row.poster;
      if (!/^\.\/(character|model)-assemblies\/spl2-[\w-]+\/[a-f0-9]+\.webp$/.test(poster))
        throw new Error('Unexpected poster for '+row.id);
      const thumb = join(dist,poster);
      const image = readFileSync(thumb);
      if (image.length!==row.posterBytes || sha(image)!==row.posterSha256)
        throw new Error('Invalid poster for '+row.id);
      if (position>=28) {
        row.poster = new URL(poster,base).href;
        secondaryPosters.add(thumb);
      }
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
          if (chunk.url!=='./chunks/'+chunk.sha256+'.bin' || offset!==chunk.offset ||
              !Number.isSafeInteger(chunk.bytes) || chunk.bytes<=0)
            throw new Error('Invalid chunk layout for '+row.id);
          if (sparse) {
            const oid=blobs.get(relative(source,part));
            if (!oid || oid!==chunk.gitBlob) throw new Error('Missing or changed blob for '+row.id);
          } else {
            const data = readFileSync(part);
            const oid = createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
            if (sha(data)!==chunk.sha256 || data.length!==chunk.bytes || oid!==chunk.gitBlob)
              throw new Error('Invalid chunk for '+row.id);
            payload.update(data);
          }
          offset += chunk.bytes;
        }
        if ((!sparse && payload.digest('hex')!==row[format+'Sha256']) || manifest.sha256!==row[format+'Sha256'] ||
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
  for (const path of secondaryPosters) {
    unlinkSync(path);
    const folder = dirname(path);
    if (!readdirSync(folder).length) rmdirSync(folder);
  }
}
