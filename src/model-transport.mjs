
const digest=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');

// The same verified GLB is used for the viewer and the download.
export async function loadModelFile(item,format,{signal,onProgress=()=>{},base=globalThis.location?.href}={}){
 const resolve=path=>new URL(path,base).href;
 const expectedBytes=item[format+'Bytes'],expectedSha=item[format+'Sha256'];
 const type=format==='glb'?'model/gltf-binary':'application/octet-stream';
 let payload;
 if(item[format+'Manifest']){
  const response=await fetch(resolve(item[format]),{signal});if(!response.ok)throw Error('manifest');
  const manifest=await response.json();
  if(manifest.version!==1||manifest.bytes!==expectedBytes||manifest.sha256!==expectedSha||!Array.isArray(manifest.chunks)||!manifest.chunks.length)throw Error('manifest_contract');
  let total=0;
  for(const chunk of manifest.chunks){if(chunk.offset!==total||!Number.isSafeInteger(chunk.bytes)||chunk.bytes<=0)throw Error('chunk_layout');total+=chunk.bytes;}
  if(total!==expectedBytes)throw Error('file_size');
  const parts=manifest.chunks;
  // A one-part file has exactly the same bytes and hash as its only part.
  const single=parts.length===1;
  if(single&&parts[0].sha256!==expectedSha)throw Error('file_integrity');
  if(!single)payload=new Uint8Array(total);
  signal?.throwIfAborted();
  const transfer=new AbortController(),stop=()=>transfer.abort();
  signal?.addEventListener('abort',stop,{once:true});
  let cursor=0,received=0;
  async function next(){
   while(cursor<parts.length){
    const chunk=parts[cursor++],url=new URL(chunk.url,response.url);
    if(url.origin!==new URL(response.url).origin)throw Error('chunk_origin');
    const part=await fetch(url,{signal:transfer.signal});if(!part.ok)throw Error('chunk');
    const bytes=new Uint8Array(await part.arrayBuffer());
    transfer.signal.throwIfAborted();
    if(bytes.length!==chunk.bytes||await digest(bytes)!==chunk.sha256)throw Error('chunk_integrity');
    transfer.signal.throwIfAborted();
    if(single)payload=bytes;else payload.set(bytes,chunk.offset);
    received+=bytes.length;onProgress(received/total);
   }
  }
  try{await Promise.all(Array.from({length:Math.min(3,parts.length)},next));}
  catch(error){stop();throw error;} // Drop sibling requests after any failed part.
  finally{signal?.removeEventListener('abort',stop);}
  signal?.throwIfAborted();
  if(single)return new Blob([payload],{type});
 }else{
  const response=await fetch(resolve(item[format]),{signal});if(!response.ok)throw Error('model');
  // Let the browser back very large files with streamed Blob storage. Building
  // one large Blob from a JS array can exceed the cold-tab memory allowance.
  if(response.body&&expectedBytes>=64*1024*1024&&typeof TransformStream==='function'){
   let received=0;
   const body=response.body.pipeThrough(new TransformStream({transform(bytes,controller){
    received+=bytes.byteLength;
    if(received>expectedBytes)throw Error('file_size');
    onProgress(received/expectedBytes);
    controller.enqueue(bytes);
   }}),{signal});
   const source=await new Response(body,{headers:{'Content-Type':type}}).blob();
   signal?.throwIfAborted();
   if(received!==expectedBytes||source.size!==expectedBytes)throw Error('file_integrity');
   // A single read of a very large streamed Blob can fail in WebKit. Read
   // bounded slices, then verify the entire file with the same SHA-256.
   const bytes=new Uint8Array(expectedBytes),step=8*1024*1024;
   for(let offset=0;offset<expectedBytes;offset+=step){
    signal?.throwIfAborted();
    bytes.set(new Uint8Array(await source.slice(offset,offset+step).arrayBuffer()),offset);
   }
   signal?.throwIfAborted();
   if(await digest(bytes)!==expectedSha)throw Error('file_integrity');
   signal?.throwIfAborted();
   onProgress(1);
   return source;
  }
  if(response.body&&Number.isSafeInteger(expectedBytes)&&expectedBytes>0){
   payload=new Uint8Array(expectedBytes);let received=0;const reader=response.body.getReader();
   while(true){const {done,value}=await reader.read();if(done)break;if(received+value.length>expectedBytes){await reader.cancel();throw Error('file_size');}payload.set(value,received);received+=value.length;onProgress(received/expectedBytes);}
   if(received!==expectedBytes)throw Error('file_size');
  }else payload=new Uint8Array(await response.arrayBuffer());
 }
 signal?.throwIfAborted();
 if(payload.length!==expectedBytes||await digest(payload)!==expectedSha)throw Error('file_integrity');
 signal?.throwIfAborted();
 onProgress(1);
 return new Blob([payload],{type});
}
