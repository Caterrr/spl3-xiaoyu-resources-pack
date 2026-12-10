import {createLookPreview} from '../look-preview.js?v=24c56649142b';

export function createScenePreviews({loadProfile,resource,hasWebGL}){
 const cache=new Map(), jobs=new WeakMap(), queue=[];
 let renderer,host,working=false,releaseTimer;
 const key=look=>JSON.stringify([look.game,Object.keys(look.state).sort().map(k=>[k,look.state[k]])]);
 function put(id,url){
  if(cache.size>=32){const oldest=cache.keys().next().value;URL.revokeObjectURL(cache.get(oldest));cache.delete(oldest);}
  cache.set(id,url);
 }
 function image(box,url,type){
  if(!box.isConnected||!url)return;
  const img=document.createElement('img');img.alt='';img.decoding='async';img.src=url;
  img.addEventListener('error',()=>{if(img.isConnected){img.remove();box.dataset.preview='unavailable';}},{once:true});
  box.replaceChildren(img);box.dataset.preview=type;
 }
 function stage(){
  if(renderer)return renderer;
  host=document.createElement('div');host.className='sb-preview-renderer';host.setAttribute('aria-hidden','true');
  const status=document.createElement('span');status.setAttribute('role','status');host.append(status);document.body.append(host);
  renderer=createLookPreview(host,loadProfile);return renderer;
 }
 async function fallback(job){
  if(job.kind!=='outfit'||!job.box.isConnected)return;
  const {core,catalog}=await loadProfile(job.look.game);
  const n=core.normalize(job.look.state,catalog);
  const row=(catalog.clothes||catalog.outfits||[]).find(x=>x.id===n.outfit)
       ||(catalog.hair||[]).find(x=>x.id===n.hair);
  const pick=row?.variants?.[n.gender]?.poster||row?.poster;
  if(pick)image(job.box,resource(pick),'item');
 }
 async function drain(){
  if(working)return;
  working=true;clearTimeout(releaseTimer);
  try {
   while(queue.length){
    const job=queue.shift();if(!job.box.isConnected)continue;
    try{
     const id=key(job.look), cached=cache.get(id);
     if(cached){image(job.box,cached,'rendered');continue;}
     await fallback(job);
     if(!job.box.isConnected||!hasWebGL())continue;
     const p=stage();
     if(!await p.show(job.look)||!job.box.isConnected)continue;
     const blob=await p.capture({width:144,height:180});
     const url=URL.createObjectURL(blob);put(id,url);image(job.box,url,'rendered');
    }catch{if(!job.box.querySelector('img'))job.box.dataset.preview='unavailable';}
   }
  }finally{working=false;releaseTimer=setTimeout(()=>{renderer?.stop();host?.remove();renderer=host=null;},1500);}
 }
 const observer=new IntersectionObserver(rows=>{
  for(const entry of rows)if(entry.isIntersecting){
   const node=entry.target;observer.unobserve(node);const job=jobs.get(node);jobs.delete(node);
   if(job)queue.push(job);
  }
  void drain();
 },{rootMargin:'140px'});
 return {observe(box,look,kind){jobs.set(box,{box,look,kind});observer.observe(box);}};
}
