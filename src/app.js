import {slicedPreview,useSlices,mapDepth} from './model-preview.mjs';
import {formOptions,formAsset,shapeWeapon,weaponLabel} from './weapon-forms.js';
import weaponDisplayNames from './weapon-display-names.js';
import {makeCatalogSearch,catalogResult} from './catalog-search.js';
import {frameWeaponPoster} from './weapon-poster.js';
import {bindCatalogLabel,catalogEnglish,interfaceText} from './customizer-language.js';
import {createCatalogFilter} from './catalog-filter.js';
import {weaponType, weaponTypeIcon, weaponTypeLabels} from './weapon-types.js';
import {createGearBrandFilter} from './gear-brand-filter.js';
import {loadingFailure} from './loading-failure.js';
import {listedModel,groupModels} from './catalog-visibility.mjs';
import {catalogCache} from './catalog-data.mjs';
import {siteModelUrls} from './site-model-urls.mjs';
const resourceBase=document.querySelector('meta[name=resource-base]')?.content||'';
const resourceUrl=path=>new URL(path,resourceBase||location.href).href;
const game=window.libraryGame;
const links=[...document.querySelectorAll('.navigation a[data-section]')].filter(link=>link.dataset.game===game.key);
const content=document.querySelector('#content');
// Keep legacy source IDs resolvable while presenting complete items in the gallery.
function completeGallery(rows,section,isSpl2){
 const complete=rows.filter(listedModel).map(row=>isSpl2?siteModelUrls(row):row);
 for(const row of complete){
  for(const format of ['glb','blend']){
   if(row[format]?.startsWith('./verified-downloads/'))row[format]=new URL(row[format],document.baseURI).href;
  }
 }
 const listed=groupModels(complete);
 if(!isSpl2||!['clothes','headgear','shoes'].includes(section))return listed;
 const bySource=new Map(listed.map(x=>[x.source,x])),seen=new Set(),groups=[];
 for(const x of listed){
  if(seen.has(x.id))continue;
  const base=x.source?.replace(/_[FM]$/,'');
  const female=bySource.get(base+'_F'),male=bySource.get(base+'_M');
  if(!base||base===x.source||!female||!male||!female.name.endsWith('（女款）')||
     female.name.slice(0,-4)+'（男款）'!==male.name){groups.push(x);continue;}
  seen.add(female.id);seen.add(male.id);
  const choices=[{label:'女款',item:female},{label:'男款',item:male}];
  groups.push({...female,name:female.name.slice(0,-4),mapVariants:choices,
   mapDefaultVariantId:female.id,variants:[female,male]});
 }
 return groups;
}
const galleryCatalog=catalogCache(async(key,section)=>{
 const early=window.libraryCatalogRequest;
 let data;
 if(early?.game===key&&early.section===section){
  window.libraryCatalogRequest=null;
  data=await early.promise;
 }else{
  const response=await fetch(window.libraryCatalogUrls[key+':'+section]);
  if(!response.ok)throw Error(response.status);
  data=await response.json();
 }
 return completeGallery(data.items,section,key==='spl2');
});
let renderVersion=0;
let pageObserver;
const fileRuntime=import('./model-files.js');
const modelDownloads=new Map();
const modelDialog=document.querySelector('#model-dialog');
const modelStage=document.querySelector('#model-stage');
const searchableSections=new Set(['weapons','headgear','clothes','shoes','clothing','accessories']);
function namedPreview(element,item){
 const original=item.name||item.id;
 const display=weaponDisplayNames[game.key+'/'+original]||original;
 bindCatalogLabel(element,item,game.key);
 element.dataset.localizedModel=display;
 if(element.dataset.englishModel===original)element.dataset.englishModel=display;
 return display;
}
const modelStatus=document.querySelector('#model-status');
const modelProgress=document.querySelector('#model-progress');
const modelVariant=document.querySelector('#model-variant');
const modelVariantControl=document.querySelector('#model-variant-control');
const modelBackground=document.querySelector('#model-background');
let inkSession;
let backgroundMaterials=[];
function setBackgroundMaterial({material,color,mode},visible){
 material.setAlphaMode(visible?mode:'BLEND');
 material.pbrMetallicRoughness.setBaseColorFactor(visible?color:[...color.slice(0,3),0]);
}
function setModelBackground(visible){
 for(const row of backgroundMaterials)setBackgroundMaterial(row,visible);
 const camera=activeItem?.previewCamera;
 const viewer=modelStage.querySelector('model-viewer');
 if(viewer&&(camera?.foreground||camera?.backgroundOrbit)){
  const view=!visible&&camera.foreground?camera.foreground:camera;
  viewer.minCameraOrbit=view.minOrbit;
  // The far limit also controls near clipping in wide scenes.
  viewer.maxCameraOrbit=view.maxOrbit||camera.maxOrbit;
  viewer.cameraTarget=view.target;
  viewer.cameraOrbit=visible&&camera.backgroundOrbit?camera.backgroundOrbit:view.orbit;
 }
 modelBackground.setAttribute('aria-pressed',String(visible));
 modelBackground.title=visible?'隐藏背景':'显示背景';
}
modelBackground.addEventListener('click',()=>setModelBackground(modelBackground.getAttribute('aria-pressed')!=='true'));
let modelTrigger,activeItem,activeGroup,modelRuntime,modelVersion=0,modelAbort,modelBlob,modelObjectUrl,analyticsPreview;
const metric=(method,...args)=>{try{return window.Spl3Metrics?.[method](...args);}catch{}};
const runtime=()=>modelRuntime??=import('./vendor/model-viewer.min.js').catch(error=>{modelRuntime=undefined;throw error;});
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
let warmupScheduled=false,webGLVerified=false;
function supportsModelPreview(){
 if(webGLVerified)return true;
 try{
  const probe=document.createElement('canvas').getContext('webgl2');
  if(!probe)return false;
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  return webGLVerified=true;
 }catch{return false;}
}
function showStaticModelPreview(item){
 const image=document.createElement('img');
 image.className='model-static-preview';
 bindCatalogLabel(image,item,game.key);
 image.alt=item.name+' 缩略图';
 image.addEventListener('error',()=>image.remove(),{once:true});
 frameWeaponPoster(image,item.poster);
 image.src=resourceUrl(item.poster);
 modelStage.replaceChildren(image);
}
function warmupViewer(){
 if(warmupScheduled||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||''))return;
 warmupScheduled=true;
 const warm=()=>{if(!document.hidden&&!modelDialog.open&&supportsModelPreview())runtime().catch(()=>{});};
 if('requestIdleCallback'in window)requestIdleCallback(warm,{timeout:5000});else setTimeout(warm,1800);
}

function size(bytes){return bytes>=1073741824?(bytes/1073741824).toFixed(1)+' GB':bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':Math.ceil(bytes/1024)+' KB';}
let tools,viewForm,exposure,inkColor,frame,posed;
function prepareWeapon(item){
 tools?.remove();tools=null;viewForm=inkColor=frame=undefined;posed=false;
 const section=item.section||new URL(location.href).searchParams.get('section')||game.defaultSection;
 exposure=item.previewCamera?.exposure??0.85;
 if(section!=='weapons')return;
 const options=formOptions(item.id);
 const normal=exposure=Math.max(1.15,exposure);
 tools=document.createElement('div');tools.className='weapon-view';
 if(options.length){
  const group=document.createElement('div');group.setAttribute('role','group');
  group.setAttribute('aria-label',weaponLabel('form'));group.className='weapon-forms';
  viewForm=options[0];
  for(const form of options){
   const button=document.createElement('button');
   button.type='button';button.textContent=weaponLabel(form);button.dataset.form=form;
   button.setAttribute('aria-pressed',String(form===viewForm));
   button.onclick=()=>{
    if(form===viewForm)return;
    const viewer=modelStage.querySelector('model-viewer');
    if(viewer?.loaded){
     const {theta,phi}=viewer.getCameraOrbit();
     frame=theta+'rad '+phi+'rad 105%';
    }
    inkColor=inkSession?.color()??inkColor;
    viewForm=form;
    for(const el of group.children)el.setAttribute('aria-pressed',String(el===button));
    loadModel(item);
   };
   group.append(button);
  }
  tools.append(group);
 }
 const label=document.createElement('label'),range=document.createElement('input'),reset=document.createElement('button');
 label.textContent=weaponLabel('brightness');range.type='range';range.min='0.35';range.max='3';range.step='0.01';range.value=normal;
 reset.type='button';reset.textContent='↺';reset.title=weaponLabel('reset');reset.setAttribute('aria-label',reset.title);reset.disabled=true;
 range.oninput=()=>{
  exposure=Number(range.value);
  const viewer=modelStage.querySelector('model-viewer');
  if(viewer)viewer.exposure=exposure;
  reset.disabled=exposure===normal;
 };
 reset.onclick=()=>{range.value=normal;range.oninput();};
 const light=document.createElement('div');light.className='weapon-exposure';
 label.append(range);light.append(label,reset);tools.append(light);
 document.querySelector('.model-downloads').before(tools);
}
function releasePreview(){
 modelAbort?.abort();modelAbort=inkSession=undefined;
 backgroundMaterials=[];modelBackground.hidden=true;
 document.querySelector('#weapon-ink').hidden=true;
 document.querySelector('#model-frame-actions').hidden=true;
 modelStage.querySelector('model-viewer')?.removeAttribute('src');
 modelStage.replaceChildren();
 if(modelObjectUrl)URL.revokeObjectURL(modelObjectUrl);
 modelBlob=modelObjectUrl=undefined;
}
async function loadModel(item){
 const version=++modelVersion;
 analyticsPreview?.cancel();
 const attempt=analyticsPreview=metric('previewStart',item,game.key+':'+(links.find(link=>link.getAttribute('aria-current')==='page')?.dataset.section||game.defaultSection));
 releasePreview();
 modelAbort=new AbortController();
 const signal=modelAbort.signal;
 modelDialog.dataset.state='loading';
 if(viewForm)document.querySelector('#download-glb').setAttribute('aria-disabled','true');
 modelStatus.textContent='加载模型…';
 modelProgress.style.setProperty('--progress',0);
 modelProgress.setAttribute('aria-valuenow','0');
 try{
  await nextPaint();
  if(signal.aborted||version!==modelVersion||!modelDialog.open)return;
  if(!supportsModelPreview()){
   attempt?.error('viewer');
   showStaticModelPreview(item);
   showModelError('当前浏览器无法开启三维预览，仍可下载模型');
   return;
  }
  let lastProgress=-1;
  // Load the matching shader code alongside the GLB, before revealing its first frame.
  const eyes=item.eyeProfile==='spl2-eye-highlight-v1';
  const raster=item.rasterProfile==='spl2-additive-lens'||item.rasterProfile==='spl2-depth';
  const showcase=item.surfaceProfile==='spl3-showcase';
  const materials=showcase?import('./showcase.mjs'):eyes?import('./npc-eyes.mjs'):raster?import('./layout-materials.mjs'):null;
  const asset=formAsset(item,viewForm);
  const [effects,runtimeModule,source]=await Promise.all([materials,runtime(),fileRuntime.then(({loadModelFile})=>loadModelFile(asset,'glb',{signal,onProgress:fraction=>{
   if(version!==modelVersion)return;
   const progress=Math.round(fraction*70);if(progress===lastProgress)return;lastProgress=progress;modelProgress.style.setProperty('--progress',progress/100);modelProgress.setAttribute('aria-valuenow',String(progress));modelStatus.textContent='加载模型 '+progress+'%';
  }}))]);
  if(version!==modelVersion||!modelDialog.open)return;
  const blob=await shapeWeapon(source,item,viewForm);
  if(signal.aborted||version!==modelVersion||!modelDialog.open)return;
  posed=asset!==item||blob!==source;
  const section=item.section||new URL(location.href).searchParams.get('section')||game.defaultSection;
  const preview=useSlices(item,section)?await slicedPreview(blob,signal,runtimeModule?.activeMaps):blob;
  if(signal.aborted||version!==modelVersion||!modelDialog.open)return;
  modelBlob=blob;modelObjectUrl=URL.createObjectURL(preview);
  if(tools){
   document.querySelector('#download-glb').removeAttribute('aria-disabled');
   document.querySelector('#download-glb-size').textContent=size(blob.size);
   document.querySelector('#download-blend-size').textContent=posed?weaponLabel('original'):size(item.blendBytes);
  }
  customElements.get('model-viewer').modelCacheSize=0;
  const viewer=document.createElement('model-viewer');
  bindCatalogLabel(viewer,item,game.key);
  viewer.setAttribute('alt',item.name+'，可拖动旋转和缩放的三维模型');
  viewer.setAttribute('camera-controls','');
  viewer.setAttribute('touch-action','none');
  viewer.setAttribute('interaction-prompt','none');
  viewer.setAttribute('camera-orbit',item.previewCamera?.orbit||'35deg 70deg 105%');
  viewer.setAttribute('min-camera-orbit',item.previewCamera?.minOrbit||'auto 0deg 40%');
  viewer.setAttribute('max-camera-orbit',item.previewCamera?.maxOrbit||'auto 180deg 600%');
  if(item.previewCamera?.target)viewer.setAttribute('camera-target',item.previewCamera.target);
  if(item.previewCamera){
   viewer.setAttribute('max-field-of-view','45deg');
   viewer.setAttribute('field-of-view','45deg');
  }
  // An even environment keeps the studio's rectangular lights out of panoramic skies.
  const diffuseSky=item.previewCamera?.environment==='diffuse';
  viewer.setAttribute('environment-image',diffuseSky?'./assets/sky-diffuse.hdr':'./assets/studio-neutral.hdr');
  viewer.setAttribute('tone-mapping','neutral');
  viewer.setAttribute('exposure',String(exposure));
  if(frame)viewer.setAttribute('camera-orbit',frame);
  viewer.setAttribute('shadow-intensity',item.previewCamera?.shadow===false?'0':'0.55');
  viewer.setAttribute('shadow-softness','0.75');
  viewer.setAttribute('loading','eager');
  viewer.addEventListener('progress',event=>{
   if(version!==modelVersion||modelDialog.dataset.state!=='loading')return;
   const progress=70+Math.round(event.detail.totalProgress*30);
   modelProgress.style.setProperty('--progress',progress/100);
   modelProgress.setAttribute('aria-valuenow',String(progress));
   modelStatus.textContent=progress<100?'加载模型 '+progress+'%':'准备预览…';
  });
  if(effects)viewer.style.opacity='0';
  viewer.addEventListener('model-visibility',event=>{if(version===modelVersion&&modelDialog.open&&event.detail.visible&&modelDialog.dataset.state==='ready')attempt?.ready();});
  let pickerStarted=false;
  // A slow decode can finish after the element's disconnect cleanup. Reset
  // the reactive property on that viewer so it releases the late cache entry.
  viewer.addEventListener('load',async()=>{
   if(signal.aborted||version!==modelVersion){viewer.src=null;return;}
   if(item.nativeBombMotions)import('./bomb-motion.mjs').then(m=>m.mountMotion(viewer,signal,item.nativeBombMotions));
   if(effects){
    try{
     if(showcase){
      if(section==='maps'||section==='scenes')mapDepth(viewer,signal);
      await effects.applyShowcase(viewer,blob,signal);
     }
     else if(eyes)await effects.applyNpcEyes(effects.viewerEyeMaterials(viewer),await blob.arrayBuffer(),signal);
     else effects.applyViewerLayoutBlend(viewer);
     if(signal.aborted||version!==modelVersion||!modelDialog.open)return;
     const first=viewer.model.materials[0];
     if(first)first.setDoubleSided(first.getDoubleSided());
     await nextPaint();
     await nextPaint();
    }catch(error){
     if(!signal.aborted&&version===modelVersion){attempt?.error('viewer');showStaticModelPreview(item);showModelError();}
     return;
    }
    if(signal.aborted||version!==modelVersion||!modelDialog.open||modelDialog.dataset.state==='error')return;
    viewer.style.removeProperty('opacity');
   }
   if(section==='characters'){
    const actions=document.querySelector('#model-frame-actions'), dice=document.querySelector('#model-dice');
    actions.hidden=false;
    const clips=viewer.availableAnimations||[];
    dice.hidden=!clips.length;
    dice.addEventListener('click',()=>{
     const choices=clips.length>1?clips.filter(name=>name!==viewer.animationName):clips;
     viewer.animationName=choices[Math.floor(Math.random()*choices.length)];
     viewer.currentTime=0;viewer.play();
    },{signal});
    document.querySelector('#model-reset').addEventListener('click',()=>{
     if(clips.length){viewer.pause();viewer.animationName=clips[0];viewer.currentTime=0;}
     viewer.cameraOrbit=item.previewCamera?.orbit||'35deg 70deg 105%';
     viewer.cameraTarget=item.previewCamera?.target||'auto auto auto';
     viewer.fieldOfView=item.previewCamera?'45deg':'auto';
     viewer.jumpCameraToGoal();
    },{signal});
   }
   if(!pickerStarted && ['sub-special','weapons'].includes(section)){
    pickerStarted=true;
    import('./weapon-ink/picker.mjs').then(({enableInk})=>enableInk({
     item:{...asset,glbBytes:blob.size,form:posed?viewForm:''},signal,original:blob,size,initial:inkColor,sourceLabel:posed?weaponLabel('original'):'',
     links:{blend:document.querySelector('#download-blend'),glb:document.querySelector('#download-glb')},
     loadBlend:()=>fileRuntime.then(({loadModelFile})=>loadModelFile(item,'blend',{signal})),
     viewer,
     ready(session){if(!signal.aborted&&version===modelVersion)inkSession=session;}
    })).catch(()=>{});
   }
   backgroundMaterials=(viewer.model?.materials||[]).filter(material=>(item.previewHideMaterialPrefixes||[]).some(prefix=>material.name.startsWith(prefix))).map(material=>({material,color:[...material.pbrMetallicRoughness.baseColorFactor],mode:material.getAlphaMode()}));
   modelBackground.hidden=!backgroundMaterials.length;
   if(backgroundMaterials.length){
    const prefixes=item.previewHiddenMaterialPrefixes||(item.previewBackgroundVisible?[]:item.previewHideMaterialPrefixes||[]);
    let allVisible=true;
    for(const row of backgroundMaterials){const visible=!prefixes.some(prefix=>row.material.name.startsWith(prefix));setBackgroundMaterial(row,visible);allVisible&&=visible;}
    modelBackground.setAttribute('aria-pressed',String(allVisible));modelBackground.title=allVisible?'隐藏背景':'显示背景';
   }
   modelDialog.dataset.state='ready';modelStatus.textContent='';
   window.modelMotion?.ready();
   requestAnimationFrame(()=>requestAnimationFrame(()=>{if(version===modelVersion&&modelDialog.open&&viewer.modelIsVisible)attempt?.ready();}));
  });
  viewer.addEventListener('error',()=>{
   if(signal.aborted||version!==modelVersion){viewer.src=null;return;}
   attempt?.error('viewer');showModelError();
  });
  viewer.src=modelObjectUrl;
  modelStage.append(viewer);
 }catch(error){if(version===modelVersion&&error.name!=='AbortError'){attempt?.error('load');showModelError();}}
}
function showModelError(message='预览加载失败，仍可尝试下载模型。'){
 document.querySelector('#model-frame-actions').hidden=true;
 window.modelMotion?.ready();
 if(viewForm&&!modelBlob){
  document.querySelector('#download-glb').removeAttribute('aria-disabled');
  for(const kind of ['blend','glb'])document.querySelector('#download-'+kind+'-size').textContent=weaponLabel('original');
 }
 modelDialog.dataset.state='error';
 modelStatus.textContent=loadingFailure(message);
}
function openModel(item,trigger,showName){
 modelTrigger=trigger;activeGroup=item;
 modelDialog.toggleAttribute('data-show-model-name',showName);
 modelVariant.replaceChildren();
 modelVariantControl.hidden=!item.mapVariants?.length;
 for(const variant of item.mapVariants||[]){
  const option=document.createElement('option');option.value=variant.item.id;option.textContent=variant.label;modelVariant.append(option);
 }
 if(item.mapVariants?.length)modelVariant.value=item.mapDefaultVariantId;
 const show=()=>{modelDialog.showModal();document.body.classList.add('model-open');selectModelVariant();};
 if(window.modelMotion)window.modelMotion.open(trigger,show);else show();
}
function selectModelVariant(){
 const item=activeGroup.mapVariants?.find(variant=>variant.item.id===modelVariant.value)?.item||activeGroup;
 activeItem=item;
 prepareWeapon(item);
 const title=document.querySelector('#model-title');
 title.textContent=namedPreview(title,activeGroup);
 for(const format of ['blend','glb']){
  const link=document.querySelector('#download-'+format);link.dataset.downloadKey=item.id+':'+format;link.removeAttribute('aria-busy');link.removeAttribute('aria-disabled');
  const downloadResource=resourceUrl(item[format]);
  link.href=downloadResource+(downloadResource.includes('?')?'&':'?')+'download='+encodeURIComponent(item.id+'.'+format);link.download=item.id+'.'+format;
  link.onclick=event=>{
   event.preventDefault();
   if(format==='glb'&&viewForm&&!modelBlob&&modelDialog.dataset.state!=='error')return;
   if(inkSession?.selected()){
    if(link.getAttribute('aria-busy')==='true')return;
    const name=link.download,download=metric('downloadClick',item,format,analyticsPreview);
    inkSession.download(format).then(async output=>{
     if(!output){download?.cancel?.();return;}
     const {saveModelFile}=await fileRuntime;
     saveModelFile(output,name);download?.ready();
    }).catch(()=>download?.error('save'));
    return;
   }
   if(format==='glb'&&activeItem?.id===item.id&&modelBlob){const blob=modelBlob;const download=metric('downloadClick',item,format,analyticsPreview);fileRuntime.then(({saveModelFile})=>{saveModelFile(blob,item.id+(posed?'-'+viewForm:'')+'.glb');download?.ready();}).catch(()=>download?.error('save'));}
   else downloadModel(item,format,link);
  };
  document.querySelector('#download-'+format+'-size').textContent=size(item[format+'Bytes']);
 }
 const note=document.querySelector('#model-note');
 note.textContent=[item.layoutNote,item.notes].filter(Boolean).join('\n');note.hidden=!note.textContent;
 loadModel(item);
}
modelVariant.addEventListener('change',selectModelVariant);
async function downloadModel(item,format,link){
 const key=item.id+':'+format;if(modelDownloads.has(key))return;
 const download=metric('downloadClick',item,format,analyticsPreview);
 const label=document.querySelector('#download-'+format+'-size');
 const update=text=>{if(link.dataset.downloadKey===key)label.textContent=text;};
 const task=(async()=>{
  link.setAttribute('aria-busy','true');update('准备下载');
  try{const {loadModelFile,saveModelFile}=await fileRuntime;const blob=await loadModelFile(item,format,{onProgress:p=>update(Math.round(p*100)+'%')});saveModelFile(blob,item.id+'.'+format);download?.ready();update(size(item[format+'Bytes']));}
  catch(error){download?.error('fetch');update('下载失败，重试');}
  finally{modelDownloads.delete(key);if(link.dataset.downloadKey===key)link.removeAttribute('aria-busy');}
 })();modelDownloads.set(key,task);
}
async function renderSection(){
 const version=++renderVersion;
 pageObserver?.disconnect();pageObserver=undefined;
 const requested=new URL(location.href).searchParams.get('section');
 const active=links.find(link=>link.dataset.section===requested)||links.find(link=>link.dataset.section===game.defaultSection)||links[0];
 for(const link of links){if(link===active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
 const section=active?.dataset.section||(game.sections.some(([key])=>key===requested)?requested:game.defaultSection);
 const label=game.sections.find(([key])=>key===section)?.[1]||'模型库';
 content.setAttribute('aria-label',label);document.title=label+' · '+game.name+'模型库';
 content.replaceChildren();
 const status=document.createElement('p');status.className='library-status';status.setAttribute('role','status');status.textContent=interfaceText('加载中');content.append(status);
 try{
  const searchable=game.key==='spl2'||searchableSections.has(section);
  const rows=await galleryCatalog(game.key,section);
  if(version!==renderVersion)return;
  status.remove();
  const gallery=document.createElement('div');gallery.className='model-list';gallery.setAttribute('role','list');content.append(gallery);
  const sentinel=document.createElement('div');sentinel.className='load-sentinel';sentinel.setAttribute('aria-hidden','true');
  let items=[];
  let cursor=0;
  const columns=innerWidth>=1440?7:innerWidth>=1280?6:innerWidth>=1080?5:innerWidth>=760?4:innerWidth>=600?3:2;
  const eagerCount=columns*Math.max(1,Math.ceil((innerHeight-120)/((innerWidth-60)/columns+28)));
  function addPage(){
   if(version!==renderVersion||cursor>=items.length)return;
   const fragment=document.createDocumentFragment();
   for(const item of items.slice(cursor,cursor+60)){
    const entry=document.createElement('div');entry.className='model-entry';entry.setAttribute('role','listitem');
    const button=document.createElement('button');button.type='button';button.className='model-card';button.setAttribute('aria-label','预览 '+item.name);button.title=item.name;button.setAttribute('aria-haspopup','dialog');
    bindCatalogLabel(button,item,game.key);
    const image=document.createElement('img');image.alt=item.name;image.loading=cursor+fragment.childElementCount<eagerCount?'eager':'lazy';image.decoding='async';image.width=360;image.height=360;image.fetchPriority=cursor+fragment.childElementCount<2?'high':'auto';image.src=resourceUrl(item.poster);
    frameWeaponPoster(image,item.poster);
    button.append(image);button.addEventListener('click',()=>openModel(item,button,searchable));
    if(item.notes){const flag=document.createElement('span');flag.className='model-note';flag.textContent='i';flag.setAttribute('aria-label',item.notes);flag.title=item.notes;button.append(flag);}
    entry.append(button);fragment.append(entry);
   }
   cursor=Math.min(cursor+60,items.length);gallery.append(fragment);
   if(cursor>=items.length){pageObserver?.disconnect();sentinel.remove();}
  }
  function drawItems(visibleItems){
   pageObserver?.disconnect();pageObserver=undefined;sentinel.remove();
   gallery.replaceChildren();
   items=visibleItems;cursor=0;
   addPage();
   Promise.all([...gallery.querySelectorAll('img[loading="eager"]')].map(image=>image.decode().catch(()=>{}))).then(()=>requestAnimationFrame(warmupViewer));
   if(cursor<items.length){
    content.append(sentinel);
    if('IntersectionObserver'in window){
     const observer=new IntersectionObserver(entries=>{if(observer===pageObserver&&entries.some(entry=>entry.isIntersecting))addPage();},{rootMargin:'800px 0px'});
     pageObserver=observer;observer.observe(sentinel);
    }
    else while(cursor<items.length)addPage();
   }
  }
  if(!rows.length){status.textContent=game.emptyMessage||'暂无模型';content.append(status);return;}
  let search;
  const refreshFilter=()=>{
   if(version!==renderVersion)return;
   const filtered=filter?filter.filter(rows,section):rows;
   const query=search?.query()||'';
   const aliases=(item,label)=>[weaponDisplayNames[game.key+'/'+item.name],catalogEnglish(item,game.key),label&&interfaceText(label)];
   const visible=query?filtered.map(x=>catalogResult(query,x,aliases)).filter(Boolean):filtered;
   search?.report(visible.length);drawItems(visible);
  };
  const filter=section==='weapons'?createCatalogFilter({
   label:'按武器类型筛选',all:'全部武器',labels:weaponTypeLabels,keyFor:weaponType,iconFor:weaponTypeIcon
  },refreshFilter):game.key==='spl3'&&['headgear','clothes','shoes'].includes(section)?createGearBrandFilter(refreshFilter):null;
  if(searchable){
   const label=!searchableSections.has(section)?interfaceText('搜索'):section==='weapons'?interfaceText('搜索武器'):interfaceText('搜索服装');
   search=makeCatalogSearch({label,changed:refreshFilter});
   const tools=document.createElement('div');tools.className='catalog-tools';
   if(filter)tools.append(filter.select);tools.append(search.wrapper);gallery.before(tools,search.status);
  }else if(filter)gallery.before(filter.select);
  refreshFilter();
 }catch{
  if(version!==renderVersion)return;
  const retry=document.createElement('button');
  retry.type='button';retry.textContent=interfaceText('重试');
  retry.addEventListener('click',renderSection,{once:true});
  status.replaceChildren(interfaceText('模型列表加载失败。'),retry);
  content.replaceChildren(status);
 }
}
const closeModel=()=>window.modelMotion?window.modelMotion.close():modelDialog.close();
document.querySelector('#model-close').addEventListener('click',closeModel);
modelDialog.addEventListener('cancel',event=>{event.preventDefault();closeModel();});
document.querySelector('#model-retry').addEventListener('click',()=>{if(activeItem)selectModelVariant();});
modelDialog.addEventListener('close',()=>{
 window.modelMotion?.cleanup();
 analyticsPreview?.cancel();analyticsPreview=undefined;
 ++modelVersion;
 releasePreview();
 tools?.remove();tools=null;
 activeItem=activeGroup=undefined;
 for(const format of ['blend','glb'])document.querySelector('#download-'+format).onclick=null;
 document.body.classList.remove('model-open');
 modelTrigger?.focus({preventScroll:true});modelTrigger=undefined;
});
for(const link of links){
  link.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    if(location.href===link.href)return;
    history.pushState(null,'',link.href);
    window.changeLibrarySection(async()=>{window.scrollTo(0,0);await renderSection();});
  });
}
window.addEventListener('popstate',()=>{if(modelDialog.open)modelDialog.close();window.changeLibrarySection(renderSection);});
renderSection();
