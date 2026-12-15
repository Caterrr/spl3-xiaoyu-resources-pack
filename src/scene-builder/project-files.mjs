import {binary,copy,limits,normalizeProject,uuid} from './project.mjs?v=afe21ba5ecda';
import {pack,unpack} from './project-zip.mjs?v=bfd02dd33edd';

const MB=1024*1024,configLimit=2*MB,glbLimit=98*MB,photoLimit=24*MB;
const extensions={jpeg:'jpg',png:'png',webp:'webp',gif:'gif',bmp:'bmp',avif:'avif',heic:'heic',heif:'heif'};
const photoType=ext=>ext==='img'?'':('image/'+(ext==='jpg'?'jpeg':ext));
const entryLimit=name=>name==='project.json'?configLimit:/^model-\d{2}\.glb$/.test(name)?glbLimit:
  /^background\.(jpg|png|webp|gif|bmp|avif|heic|heif|img)$/.test(name)?photoLimit:0;

export async function checkGLB(file){
  if(!/\.glb$/i.test(file.name)||file.size>glbLimit)throw Error('modelSize');
  const h=new DataView(await file.slice(0,20).arrayBuffer());
  if(h.byteLength!==20||h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||
    h.getUint32(8,true)!==file.size||h.getUint32(16,true)!==0x4e4f534a)throw Error('invalidGLB');
  const end=20+h.getUint32(12,true);
  if(end>file.size||end>16*MB)throw Error('invalidGLB');
  let gltf;
  try{gltf=JSON.parse(await file.slice(20,end).text());}
  catch{throw Error('invalidGLB');}
  if(!gltf?.asset?.version?.startsWith?.('2.')||!Array.isArray(gltf.buffers||[])||!Array.isArray(gltf.images||[]))throw Error('invalidGLB');
  if([...(gltf.buffers||[]),...(gltf.images||[])].some(x=>x?.uri&&!(typeof x.uri==='string'&&x.uri.startsWith('data:'))))throw Error('embeddedOnly');
}

export async function checkPhoto(file){
  if(file.size>photoLimit)throw Error('photoSize');
  try{const img=await createImageBitmap(file);img.close();}
  catch{throw Error('invalidPhoto');}
}

// Share one file across copies of a model. Only include the active background:
// a photo that has since been replaced by another background stays private.
export function assets(project){
  const models=new Map();
  for(const a of project.actors){
    if(a.kind!=='import')continue;
    if(!models.has(a.assetId))models.set(a.assetId,{id:a.assetId,kind:'model',name:a.name,actors:[]});
    models.get(a.assetId).actors.push(a);
  }
  const refs=[...models.values()],w=project.wallpaper;
  if(w.background==='photo'&&w.photo)refs.push({id:w.photo,kind:'photo'});
  return refs;
}

function attach(project,ref,id){
  if(ref.kind==='photo')project.wallpaper.photo=id;
  else for(const actor of ref.actors)actor.assetId=id;
}

export async function localProject(input,read=binary){
  const project=copy(input),refs=assets(project);
  for(const ref of refs)ref.file=await read(ref.id);
  return {project,refs};
}

export function configuration(input){
  const data=copy(input);
  if(data.wallpaper.background!=='photo')data.wallpaper.photo=null;
  const blob=new Blob([JSON.stringify(data)],{type:'application/json'});
  if(blob.size>configLimit)throw Error('projectSize');
  return blob;
}

export async function packageProject(input,read=binary){
  const {project,refs}=await localProject(input,read);
  const files=[];
  for(const [index,ref] of refs.entries()){
    if(!ref.file)throw Error('missingFiles');
    const ext=extensions[ref.file.type.split('/')[1]]||'img';
    const name=ref.kind==='model'?'model-'+String(index+1).padStart(2,'0')+'.glb':'background.'+ext;
    if(ref.file.size>entryLimit(name))throw Error('projectSize');
    attach(project,ref,name);
    files.push([name,ref.file]);
  }
  return pack([['project.json',configuration(project)],...files]);
}

export async function openProjectFile(file,read=binary){
  const zip=/\.zip$/i.test(file.name);
  if(file.size>(zip?limits.actors*glbLimit+photoLimit+configLimit+MB:configLimit))throw Error('projectSize');
  let entries,project;
  try{
    if(zip)entries=await unpack(file,limits.actors+2,entryLimit);
    const data=JSON.parse(await (zip?entries.get('project.json'):file).text());
    if(!Array.isArray(data?.actors)||data.actors.length>limits.actors)throw Error();
    project=normalizeProject(data);
    if(project.actors.length!==data.actors.length)throw Error();
  }catch{throw Error(zip?'invalidArchive':'invalidProject');}
  if(!zip)return localProject(project,read);
  const refs=assets(project);
  if(refs.length+1!==entries.size)throw Error('invalidArchive');
  for(const ref of refs){
    const blob=entries.get(ref.id);
    if(!blob||entryLimit(ref.id)!==(ref.kind==='photo'?photoLimit:glbLimit))throw Error('invalidArchive');
    const type=ref.kind==='photo'?photoType(ref.id.split('.').pop()):'model/gltf-binary';
    ref.file=new File([blob],ref.id,{type});
    ref.fresh=true;
  }
  return {project,refs};
}

// Never overwrite a local ID from an imported document. Roll back staged blobs
// if storage runs out, if the dialog was dismissed, or if the project save fails.
export async function commitProject({project,refs},persist,write=binary){
  for(const ref of refs){
    if(!ref.file)throw Error('missingFiles');
    if(ref.fresh)await (ref.kind==='photo'?checkPhoto:checkGLB)(ref.file);
  }
  const staged=[];
  try{
    for(const ref of refs){
      if(!ref.fresh)continue;
      const id=uuid();
      await write(id,ref.file);
      staged.push(id);
      attach(project,ref,id);
    }
    await persist(project);
  }catch(error){
    await Promise.allSettled(staged.map(id=>write(id,null)));
    for(const ref of refs)if(ref.fresh)attach(project,ref,ref.id);
    throw error;
  }
}
