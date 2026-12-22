const base=document.querySelector('meta[name=resource-base]')?.content||location.href;
const pending=new Map(),cached=new Map(),workerJobs=new Map();
const CACHE_LIMIT=24*1024*1024;let cacheBytes=0,sequence=0,worker;
const aborted=()=>new DOMException('Aborted','AbortError');
function remember(key,blob){
 if(blob.size>CACHE_LIMIT/2)return;
 cached.set(key,blob);cacheBytes+=blob.size;
 while(cached.size>2||cacheBytes>CACHE_LIMIT){const first=cached.keys().next().value;cacheBytes-=cached.get(first).size;cached.delete(first);}
}
// Keep the shared worker outside any request's closure. Otherwise its listeners
// can retain the first viewer, progress callback and full model until navigation.
function getWorker(){
 if(worker||typeof Worker==='undefined')return worker;
 const next=new Worker(new URL('./model-file-worker.js',import.meta.url),{type:'module'});
 next.onmessage=({data})=>{
  const job=workerJobs.get(data.id);if(!job)return;
  if(data.type==='progress'){job.onProgress(data.value);return;}
  job.cleanup();
  if(data.type==='ready')job.resolve(data.blob);
  else{const error=new Error(data.message);error.name=data.name;job.reject(error);}
 };
 next.onerror=next.onmessageerror=()=>{
  if(worker!==next)return;
  next.terminate();worker=undefined;
  for(const job of workerJobs.values()){job.cleanup();job.fallback();}
 };
 return worker=next;
}
function background(item,format,signal,onProgress){
 const direct=()=>import('./model-transport.mjs').then(m=>m.loadModelFile(item,format,{base,signal,onProgress}));
 let channel;
 try{channel=getWorker();}catch{return direct();}
 if(!channel)return direct();
 return new Promise((resolve,reject)=>{
  const id=++sequence;
  const cleanup=()=>{workerJobs.delete(id);signal.removeEventListener('abort',cancel);};
  const cancel=()=>{cleanup();reject(aborted());channel.postMessage({id,type:'cancel'});};
  if(signal.aborted){reject(aborted());return;}
  const fallback=()=>direct().then(resolve,reject);
  workerJobs.set(id,{resolve,reject,onProgress,cleanup,fallback});
  signal.addEventListener('abort',cancel,{once:true});
  try{channel.postMessage({id,type:'load',base,item,format});}
  catch{cleanup();fallback();}
 });
}
// One verified transfer can serve a preview and an early download independently.
export function loadModelFile(item,format,{signal,onProgress=()=>{}}={}){
 if(signal?.aborted)return Promise.reject(aborted());
 const key=[new URL(item[format],base).href,item[format+'Sha256'],item[format+'Bytes']].join(':');
 if(cached.has(key)){const blob=cached.get(key);cached.delete(key);cached.set(key,blob);onProgress(1);return Promise.resolve(blob);}
 let task=pending.get(key);
 if(!task){
  task={controller:new AbortController(),subscribers:new Set(),progress:0};pending.set(key,task);
  background(item,format,task.controller.signal,p=>{
   task.progress=p;for(const sub of task.subscribers)sub.progress(p);
  }).then(blob=>{
   if(pending.get(key)===task)pending.delete(key);
   if(!task.controller.signal.aborted)remember(key,blob);
   for(const sub of task.subscribers){sub.cleanup();sub.resolve(blob);}task.subscribers.clear();
  },error=>{
   if(pending.get(key)===task)pending.delete(key);
   for(const sub of task.subscribers){sub.cleanup();sub.reject(error);}task.subscribers.clear();
  });
 }
 return new Promise((resolve,reject)=>{
  const sub={resolve,reject,progress:onProgress,cleanup:()=>signal?.removeEventListener('abort',cancel)};
  const cancel=()=>{
   sub.cleanup();task.subscribers.delete(sub);reject(aborted());
   if(!task.subscribers.size){if(pending.get(key)===task)pending.delete(key);task.controller.abort();}
  };
  task.subscribers.add(sub);signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted){cancel();return;}onProgress(task.progress);
 });
}

export function saveModelFile(blob,filename,{url:existingUrl}={}){
 const url=existingUrl||URL.createObjectURL(blob),link=document.createElement('a');
 try{
  link.href=url;link.download=filename;document.body.append(link);link.click();
 }finally{
  link.remove();
  // Allow the browser to start saving without pinning a minute of large maps.
  if(!existingUrl)setTimeout(()=>URL.revokeObjectURL(url),5000);
 }
}
