let profiles;
function getProfiles() {
  return profiles??=fetch(new URL('./materials.json',import.meta.url)).then(r=>{
    if(!r.ok) throw Error('Ink profiles unavailable');
    return r.json();
  }).catch(error=>{profiles=undefined;throw error;});
}
export async function inkProfile(item) {
  if (!item?.glbSha256 || !item.blendSha256) return;
  const value = item.inkProfile === undefined ? (await getProfiles())[item.id] : item.inkProfile;
  if (value?.glb === item.glbSha256 && value.blend === item.blendSha256) return value;
}

export function createWorker() {
  const worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
  const pending=new Map();let seq=0,failed;
  function rejectAll(error) {
    for(const job of pending.values())job.reject(error);
    pending.clear();
  }
  worker.onmessage=({data})=>{
    const job=pending.get(data.id);if(!job)return;
    pending.delete(data.id);
    if(data.error)job.reject(Error(data.error));else job.resolve(data.result);
  };
  worker.onerror=()=>{failed=Error('Ink worker failed');rejectAll(failed);};
  return {
    request(type,data) {
      if(failed)return Promise.reject(failed);
      const id=++seq;
      return new Promise((resolve,reject)=>{
        pending.set(id,{resolve,reject});worker.postMessage({type,id,...data});
      });
    },
    close(){worker.terminate();rejectAll(new DOMException('Cancelled','AbortError'));}
  };
}
