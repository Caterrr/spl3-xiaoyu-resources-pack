import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve,sep} from 'node:path';

// Only local, literal paths. Leave external URLs, generated model paths and the
// Three.js import map alone so all modules share the same Three.js instance.
const reference=/(["'\x60])(\.{1,2}\/(?:[\w./-]+\.(?:m?js|css|json|blend\.gz)|assets\/[\w-]+\.(?:ico|png|webp)))(?:\?v=[\w.-]+)?\1/g;

export function versionAssets(directory){
  const root=resolve(directory);
  const versions=new Map();
  const vendor=join(root,'vendor')+sep;

  // Finalize children first. A changed worker or catalog invalidates its
  // importers all the way up to the HTML page that requests them.
  function version(file){
    if(versions.has(file)){
      if(!versions.get(file))throw Error('Circular asset reference: '+file);
      return versions.get(file);
    }
    versions.set(file,null);
    let data=readFileSync(file);
    if(!file.startsWith(vendor)&&/\.(?:html|m?js|css)$/.test(file)){
      const source=data.toString();
      data=source.replace(reference,(original,quote,path)=>{
        const target=resolve(dirname(file),path);
        if(!target.startsWith(root+sep))throw Error('Asset outside site: '+path);
        if(target.startsWith(vendor)&&target!==join(vendor,'model-viewer.min.js'))return original;
        return quote+path+'?v='+version(target)+quote;
      });
      if(data!==source)writeFileSync(file,data);
    }
    const hash=createHash('sha256').update(data).digest('hex').slice(0,12);
    versions.set(file,hash);
    return hash;
  }

  for(const file of readdirSync(root,{recursive:true})){
    if(file.endsWith('.html')&&!file.startsWith('vendor'+sep))version(join(root,file));
  }
}
