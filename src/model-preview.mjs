// Map surfaces can read their authored views separately from the original Blob.
// Other custom readers, user imports and weapon controls keep the full GLB.
export function useSlices(item,section) {
  const projected=item?.surfaceProfile==='spl3-showcase' && (section==='maps'||section==='scenes');
  return item?.glbBytes>=16*1024*1024 && !item.eyeProfile && (!item.surfaceProfile||projected) &&
    !item.nativeBombMotions && ['maps','scenes','props','characters','enemies','decor'].includes(section);
}

const streamedExtensions = new Set([
  'KHR_materials_emissive_strength', 'KHR_texture_transform', 'KHR_materials_sheen',
  'KHR_materials_ior', 'KHR_materials_transmission'
]);

// Blender's large models store most of their bytes in embedded images.
// Give the loaders slices of the verified file so they need only the geometry
// in JS memory. The original Blob stays intact for either download path.
export async function slicedPreview(source,signal,activeMaps) {
  if(source.size<28)return source;
  signal.throwIfAborted();
  const header=new DataView(await source.slice(0,20).arrayBuffer());
  const word=i=>header.getUint32(i,true);
  const end=20+word(12), start=end+8;
  if(word(0)!==0x46546c67||word(4)!==2||word(8)!==source.size||word(16)!==0x4e4f534a||
      start>=source.size||end>32*1024*1024) return source;
  const json=JSON.parse(await source.slice(20,end).text());
  const bin=new DataView(await source.slice(end,start).arrayBuffer());
  signal.throwIfAborted();
  const {buffers,images,bufferViews,accessors}=json;
  if(bin.getUint32(4,true)!==0x004e4942||bin.getUint32(0,true)+start!==source.size||
      buffers?.length!==1||buffers[0].uri||buffers[0].byteLength>source.size-start||
      !images?.length||!bufferViews?.length||!accessors?.length||
      json.extensionsUsed?.some(k=>!streamedExtensions.has(k)&&k!=='KHR_materials_specular'&&k!=='KHR_materials_diffuse_transmission')) return source;

  const textures=new Set(images.map(i=>i.bufferView));
  // Keep the fixed-view atlas in the download. The map shader projects the
  // original colors, so decoding a second copy of the scene lighting is wasteful.
  for(const m of json.materials||[]){
    const surface=m.extras?.spl3Surface;
    if(surface?.kind!=='jelly'||!surface.samplers||!surface.transmission)continue;
    for(const index of Object.values(surface.views))textures.add(index);
    delete m.pbrMetallicRoughness.baseColorTexture;
    delete m.extensions?.KHR_materials_diffuse_transmission;
  }
  if(images.some(i=>i.uri||!bufferViews[i.bufferView]||!['image/png','image/jpeg'].includes(i.mimeType))||
      accessors.some(a=>a.sparse||!bufferViews[a.bufferView]||textures.has(a.bufferView))) return source;
  const chunks=[],views=[],indices=[];
  let parts=[],size=0;
  const slice=(v,type)=>source.slice(start+(v.byteOffset||0),start+(v.byteOffset||0)+v.byteLength,type);
  for(const [index,v] of bufferViews.entries()){
    const offset=v.byteOffset||0;
    if(v.buffer!==0||offset<0||offset+v.byteLength>buffers[0].byteLength) return source;
    if(textures.has(index))continue;
    // Each geometry URL must also be small enough for WebKit to read.
    if(size&&size+v.byteLength>16*1024*1024){
      chunks.push(new Blob(parts));parts=[];size=0;
    }
    indices[index]=views.length;
    views.push({...v,buffer:chunks.length,byteOffset:size});
    parts.push(slice(v));
    size+=v.byteLength;
    if(size%4){const pad=4-size%4;parts.push(new Uint8Array(pad));size+=pad;}
  }
  if(!size)return source;
  chunks.push(new Blob(parts));
  json.bufferViews=views;
  for(const a of accessors)a.bufferView=indices[a.bufferView];

  const urls=[];
  const url=blob=>{const u=URL.createObjectURL(blob);urls.push(u);return u;};
  const release=()=>{
    activeMaps?.delete(json.buffers[0].uri);
    for(const u of urls)URL.revokeObjectURL(u);
    urls.length=0;
  };
  try{
    for(const image of images){
      image.uri=url(slice(bufferViews[image.bufferView],image.mimeType));
      delete image.bufferView;
    }
    json.buffers=chunks.map(chunk=>({byteLength:chunk.size,uri:url(chunk)}));
    if(activeMaps){
      // The viewer's queue can skip images not yet started when a dialog closes.
      json.asset.extras={...json.asset.extras,catalogMap:true};
      activeMaps.add(json.buffers[0].uri);
    }
    const preview=new Blob([JSON.stringify(json)],{type:'model/gltf+json'});
    signal.addEventListener('abort',release,{once:true});
    return preview;
  }catch(error){release();throw error;}
}

// All large catalog props in an editor share a decode budget, including
// projects which open several different maps at once.
const slots=Array(16).fill(Promise.resolve());
function queueImage(load){
  const task=slots.shift().then(load);
  slots.push(task.then(()=>{},()=>{}));
  return task;
}

// Only release the CPU copy if this exact texture can be reused for every
// binding. Three clones transformed UVs and can share pixels across samplers.
function uploadable({textures,materials}){
  const colors=new Map(),samplers=new Map(),skip=new Set();
  for(const {source,sampler} of textures){
    if(samplers.has(source)&&samplers.get(source)!==sampler)skip.add(source);
    samplers.set(source,sampler);
  }
  for(const m of materials){
    // Extension textures can be cloned or shared with a standard material slot.
    const sheen=m.extensions?.KHR_materials_sheen;
    const glass=m.extensions?.KHR_materials_transmission;
    for(const def of [sheen?.sheenColorTexture,sheen?.sheenRoughnessTexture,glass?.transmissionTexture]){
      if(def)skip.add(textures[def.index].source);
    }
    const p=m.pbrMetallicRoughness||{};
    for(const [def,srgb] of [[p.baseColorTexture,true],[m.emissiveTexture,true],
      [p.metallicRoughnessTexture,false],[m.normalTexture,false],[m.occlusionTexture,false]]){
      if(!def)continue;
      const {source}=textures[def.index];
      if(def.texCoord||def.extensions||colors.has(source)&&colors.get(source)!==srgb)skip.add(source);
      colors.set(source,srgb);
    }
  }
  for(const id of skip)colors.delete(id);
  return colors;
}

function mapImages(parser,signal,renderer,uploaded,done){
  const g=parser.json;
  const colors=renderer&&parser.textureLoader?.isImageBitmapLoader&&g.materials&&g.textures&&
    !g.extensionsUsed?.some(k=>!streamedExtensions.has(k))
    ?uploadable(g):null;
  return {name:'mapImages',loadTexture(index){
    return queueImage(async()=>{
      if(signal.aborted||done.aborted)return null;
      const t=await parser.loadTexture(index);
      if(!colors||!t||signal.aborted||done.aborted)return t;
      const id=g.textures[index].source;
      if(!colors.has(id)||!(t.image instanceof ImageBitmap)||!t.image.width||renderer.getContext().isContextLost())return t;
      // assignTexture will set the same color space after this loader returns.
      if(colors.get(id))t.colorSpace='srgb';
      uploaded.add(t);
      renderer.initTexture(t);
      t.image.close();
      return t;
    });
  }};
}


export async function parsePreview(loader,source,item,section,signal,renderer) {
  signal.throwIfAborted();
  const uploaded=new Set();
  const slices=useSlices(item,section)?new AbortController():null;
  try{
    const preview=slices?await slicedPreview(source,slices.signal):source;
    signal.throwIfAborted();
    const data=await preview.arrayBuffer();
    signal.throwIfAborted();
    if(preview!==source){
      loader.register(parser=>mapImages(parser,signal,renderer,uploaded,slices.signal));
    }
    const asset=await loader.parseAsync(data,'');
    const streamed=uploaded.size>0;
    if(streamed)asset.scene.traverse(node=>{
      for(const m of [].concat(node.material||[])){
        for(const t of Object.values(m))uploaded.delete(t);
      }
    });
    return {asset,streamed,data:preview!==source&&item.surfaceProfile?source:data};
  }finally{
    slices?.abort();
    // A failed parse or an unused glTF scene may have no owner to dispose these.
    for(const t of uploaded)t.dispose();
  }
}

// For distant horizons the viewer ties each zoom step to the full camera range.
// Scale the visible span instead. Use optical zoom only inside the nearest orbit.
function mapZoom(controls,signal) {
  if(!controls?.options||!controls.goalSpherical||!Number.isFinite(controls.goalLogFov)||
     !['adjustOrbit','resetRadius','setOrbit','setFieldOfView'].every(k=>typeof controls[k]==='function')||
     Object.hasOwn(controls,'adjustOrbit')||Object.hasOwn(controls,'resetRadius'))return;
  const native=controls.adjustOrbit,reset=controls.resetRadius;
  let pinch=0;
  // Re-centering on a new surface at finger lift changes the next zoom's pivot.
  // Keep ordinary pans and taps native, including two-finger pans.
  const recenter=()=>{
    const zoomed=controls.pointers?.length===1&&Math.abs(pinch)>.02;
    pinch=0;
    if(!zoomed)reset.call(controls);
  };
  const adjust=(x,y,delta)=>{
    const {minimumRadius:min,maximumRadius:max,maximumFieldOfView:fov}=controls.options;
    if(!delta||!(min>0&&max>32*min&&fov>0&&fov<180))return native.call(controls,x,y,delta);
    if(controls.pointers?.length===2)pinch+=delta;
    if(x||y)native.call(controls,x,y,0);
    const half=Math.PI/360;
    const scale=Math.exp(Math.max(-.5,Math.min(.5,delta*1.6)));
    const span=controls.goalSpherical.radius*Math.tan(Math.exp(controls.goalLogFov)*half)*scale;
    const radius=Math.max(min,span/Math.tan(fov*half));
    controls.setOrbit(undefined,undefined,radius);
    controls.setFieldOfView(radius===min?Math.atan(span/min)/half:fov);
  };
  controls.adjustOrbit=adjust;
  controls.resetRadius=recenter;
  signal.addEventListener('abort',()=>{
    if(controls.adjustOrbit===adjust)delete controls.adjustOrbit;
    if(controls.resetRadius===recenter)delete controls.resetRadius;
  },{once:true});
}

// Distant scenery makes the default near plane cut through nearby objects.
// Keep the original depth range in the overview and tighten it when zooming in.
export function mapDepth(viewer,signal) {
  const keys=Object.getOwnPropertySymbols(viewer);
  const camera=viewer[keys.find(key=>key.description==='scene')]?.camera;
  if(!camera||signal.aborted)return;
  mapZoom(viewer[keys.find(key=>key.description==='controls')],signal);
  const adjust=()=>{
    const radius=viewer.getCameraOrbit().radius;
    const near=Math.min(camera.far/1000,Math.max(.02,radius*.06));
    if(near>0&&near!==camera.near){
      camera.near=near;
      camera.updateProjectionMatrix();
    }
  };
  adjust();
  viewer.addEventListener('camera-change',adjust,{signal});
}
