import {binary,normalizeProject} from './project.mjs?v=afe21ba5ecda';

// Keep generated images out of the project JSON, undo history and localStorage.
// Array keys cannot collide with the string IDs used for photos or imported GLBs.
const cacheKey=id=>['project-preview',id];
export async function previewStamp(project){
 const {actors,camera,lighting,wallpaper}=normalizeProject(project);
 const bytes=new TextEncoder().encode(JSON.stringify([1,actors,camera,lighting,wallpaper]));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}

export function createProjectPreviews({makeStage,drawBackground,currentStage,hasWebGL}){
 const jobs=new Map(),queue=[];
 let stage,working=false,release;
 const active=job=>jobs.get(job.canvas)===job&&job.canvas.isConnected;
 const observer=new IntersectionObserver(entries=>{
  for(const e of entries){
   if(!e.isIntersecting)continue;
   observer.unobserve(e.target);
   const job=jobs.get(e.target);
   if(job)void load(job);
  }
 },{rootMargin:'140px'});

 async function load(job){
  const {canvas,project:p}=job;
  try{
   const ctx=canvas.getContext('2d');
   drawBackground(ctx,p.wallpaper);
   const stamp=await previewStamp(p);
   const cached=await binary(cacheKey(p.id)).catch(()=>null);
   if(!active(job))return;
   if(cached?.stamp===stamp){
    const img=await createImageBitmap(cached.blob).catch(()=>null);
    if(img){
     if(active(job)){
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0);canvas.dataset.preview='cached';
     }
     img.close();return;
    }
   }
   if(!active(job))return;
   job.stamp=stamp;
   if(currentStage(p)||!p.actors.some(a=>!a.hidden))void paint(job).catch(()=>{canvas.dataset.preview='unavailable';});
   else{queue.push(job);void drain();}
  }catch{canvas.dataset.preview='unavailable';}
 }

 // Older projects share one temporary stage. Only the live project's visible
 // scene is read from the editor. Never switch projects just to obtain a cover.
 async function paint(job){
  const {canvas,project:p,stamp}=job,ctx=canvas.getContext('2d'),w=p.wallpaper;
  let complete=true;
  if(w.background==='photo'&&w.photo){
   const blob=await binary(w.photo).catch(()=>null);
   const img=blob&&await createImageBitmap(blob).catch(()=>null);
   if(img){try{drawBackground(ctx,w,img);}finally{img.close();}}
   else complete=false;
  }
  if(!active(job))return;
  if(p.actors.some(a=>!a.hidden)){
   const editor=currentStage(p);
   if(!editor){
    if(!hasWebGL())throw Error('WebGL');
    if(!stage){
     stage=makeStage(document.createElement('div'));
     stage.resize(canvas.width,canvas.height);
    }
    stage.retry();
    const result=await stage.sync(p.actors);
    if(!active(job)||result.stale)return;
    stage.setCamera(p.camera);stage.setupLight(p.lighting);
   }
   const source=editor||stage;
   // A failed model swap can leave the previous mesh on the stage. Never
   // draw that stale geometry into a different project's thumbnail.
   if(source.hasMissing()||!source.paintPreview(ctx))complete=false;
  }
  if(!active(job))return;
  canvas.dataset.preview=complete?'ready':'partial';
  if(!complete)return;
  const blob=await new Promise(done=>canvas.toBlob(done,'image/webp',.87));
  if(blob&&active(job))await binary(cacheKey(p.id),{stamp,blob}).catch(()=>{});
 }

 async function drain(){
  if(working)return;
  working=true;clearTimeout(release);
  try{
   while(queue.length){
    const job=queue.shift();if(!active(job))continue;
    try{await paint(job);}catch{job.canvas.dataset.preview='unavailable';}
   }
  }finally{
   working=false;
   release=setTimeout(()=>{stage?.destroy();stage=null;},1200);
  }
 }
 function watch(canvas,project){
  canvas.width=432;canvas.height=288;
  jobs.set(canvas,{canvas,project});observer.observe(canvas);
 }
 function clear(){
  observer.disconnect();jobs.clear();queue.length=0;
  if(working&&stage)void stage.sync([]);
 }
 function refresh(project){
  for(const job of [...jobs.values()]){
   if(job.project===project&&active(job))watch(job.canvas,project);
  }
 }
 return {watch,refresh,clear,forget:id=>binary(cacheKey(id),null).catch(()=>{})};
}
