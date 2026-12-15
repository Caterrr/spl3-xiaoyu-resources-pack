import {arrangeTwinTails} from './twin-tail-hair.js?v=2483c0992c06';
import {DEFAULT_HAIR_GRADIENT, hairGradientMaps, normalizeHairGradient} from './hair-gradient.js?v=5f4c9ea7ffc2';
import * as THREE from './vendor/three/build/three.module.min.js';
import {GLTFExporter} from './vendor/three/examples/jsm/exporters/GLTFExporter.js';
import {clone} from './vendor/three/examples/jsm/utils/SkeletonUtils.js';
import {loadAsset,joinAsset,prepareTints,dispose,tint,tintCharacter,setEye,SKIN_PRESETS,BASE_SKIN,normalizeHairTip,normalizeSkinSelection,restoreSkinSave,prepareSkin,setSkinColor} from './customizer-core.js?v=b32f6b3159ae';
import {loadHeadgearFit,applyHeadgearFit,mountLibraryHeadgear,hasAlternateHeadgear,standardHeadgearPlacement,alternateHeadgearStyle,headgearPlacementMatrix,applyHeadgearPlacement,createHeadgearAdjustment} from './customizer-spl3-headgear.js?v=1ad62f5d6f0b';
import {defaultAdjustment,hairVisibility,hideEarsIndex,hideHairIndex,readHeadgearAdjustment,saveHeadgearAdjustment} from './customizer-headgear-adjustment.js?v=9bfcd2e8c46c';
import {exportPoseAnimations} from './customizer-spl3-poses.js?v=6289de83490a';
export {previewPoses,loadPreviewPose,setPreviewPose} from './customizer-spl3-poses.js?v=6289de83490a';
import libraryHeadgear from './customizer-spl3-extra-headgear.js?v=09aa8609ea99';
import {headgearInkMasks,headgearComplementMaterials} from './customizer-spl3-headgear-ink.js?v=a452b16c5219';
export {dispose,tint,tintCharacter,setEye,SKIN_PRESETS,setSkinColor,restoreSkinSave};

export const DEFAULTS=Object.freeze({species:'squid',gender:'female',hair:'spl3:Har_SQD001',brow:1,outfit:'spl3:Clt_TES000',bottom:'spl3:Btm_000',headgear:'spl3:none:headgear',headgearStyle:0,shoes:'spl3:Shs_SDL000',eye:0,color:'#ff5d1c',hairTipColor:'',...DEFAULT_HAIR_GRADIENT,skinColor:BASE_SKIN,skinPreset:null});
export function avatarId(s){return 'spl3:Player0'+(Number(s.species==='octopus')*2+Number(s.gender==='male'));}
export function browId(s){return `spl3:Eyb_${s.species==='octopus'?'OCT':'SQD'}00${s.brow}_${s.gender==='male'?'M':'F'}`;}
export function supports(entry,gender){return !!entry&&(entry.empty||!!entry.variants?.[gender]);}
export function headgearRule(entry,s){return entry?.fitByAvatar?.[avatarId(s)]||{};}
export function headgearAvailable(entry,state){return supports(entry,state.gender);}
// Splatoon 3 CoopSkinInfo pairs each work uniform with its original hat.
const salmonRunWorkwear = new Map(['COP001','COP002','COP003','COP004','COP005','COP006','COP007','COP008','COP009','COP010','COP011','COP012','COP013','COP014','COP015','COP016','COP017','COP018','COP019','COP020','COP021']
  .map(code => ['spl3:Hed_'+code, 'spl3:Clt_'+code]));
// These library meshes already face forward in Y-up space and share a head-local origin.
const uprightHeadMount = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,1.2523,0,1];
const freshFishPoster = new URL('./assets/headgear/fresh-fish-head.webp', import.meta.url).href;
const freshFishModel = {
  id:'spl3:Hed_AMB010', source:'Hed_AMB010', game:'spl3',
  url:new URL('./assets/headgear/fresh-fish-head.glb.gz', import.meta.url).href,
  bytes:779008, sha256:'a6c97881c4af34efe2149c7e3de115593570b655da5a3679b16dae4752ada535',
  headMount:uprightHeadMount
};
const freshFishHeadgear = {
  id:freshFishModel.id, name:'鱼奇奇头套', poster:freshFishPoster,
  variants:{female:freshFishModel, male:freshFishModel}
};

export function expandCatalog(catalog) {
  const headgear=[], outfitHeadgear=new Map();
  const allHeadgear=[...catalog.headgear, ...libraryHeadgear];
  if(!allHeadgear.some(entry=>entry.id===freshFishHeadgear.id))allHeadgear.push(freshFishHeadgear);
  const explicitPairs=new Map(catalog.clothes.filter(entry=>entry.pairedHeadgear).map(entry=>[entry.id,entry.pairedHeadgear]));
  for (const item of allHeadgear) {
    const outfitId=salmonRunWorkwear.get(item.id);
    if (outfitId&&!explicitPairs.has(outfitId)) outfitHeadgear.set(outfitId,item);
    else headgear.push(item);
  }
  for(const [outfitId,headgearId] of explicitPairs){
    const item=allHeadgear.find(entry=>entry.id===headgearId);
    if(item)outfitHeadgear.set(outfitId,item);
  }
  const storyAssetUrl = value => value?.startsWith('./assets/story-bottoms/')
    ? new URL(value, import.meta.url).href : value;
  const bottoms = catalog.bottoms.map(item => {
    if (!Object.values(item.variants || {}).some(variant => variant?.url?.startsWith('./assets/story-bottoms/'))) return item;
    return {...item, poster: storyAssetUrl(item.poster), variants: Object.fromEntries(
      Object.entries(item.variants).map(([gender, variant]) => [
        gender, {...variant, url: storyAssetUrl(variant.url), poster: storyAssetUrl(variant.poster)}]))};
  });
  return {...catalog, headgear, outfitHeadgear, bottoms};
}
export function normalize(input,catalog){
  if(catalog.game!=='spl3')throw Error('喷3搭配目录不匹配');
  const s={...DEFAULTS,...input};
  if(!['squid','octopus'].includes(s.species))s.species=DEFAULTS.species;
  if(!['female','male'].includes(s.gender))s.gender=DEFAULTS.gender;
  const hair=catalog.hair.filter(e=>e.species===s.species&&supports(e,s.gender));
  if(!hair.length)throw Error('发型资源不完整');
  if(!hair.some(e=>e.id===s.hair))s.hair=(hair.find(e=>e.id===DEFAULTS.hair)||hair[0]).id;
  for(const [key,entries] of [['outfit',catalog.clothes],['bottom',catalog.bottoms],['shoes',catalog.shoes],['headgear',catalog.headgear]]){
    const valid=entries.filter(e=>supports(e,s.gender));
    if(!valid.length)throw Error('服装资源不完整');
    if(!valid.some(e=>e.id===s[key]))s[key]=(valid.find(e=>e.id===DEFAULTS[key])||valid[0]).id;
  }
  const headgearStyle=s.headgearStyle===1&&hasAlternateHeadgear(variant(selectedHeadgear(catalog,s),s))?1:0;
  s.eye=Number.isInteger(Number(s.eye))?Math.max(0,Math.min(catalog.eyes.length-1,Number(s.eye))):0;
  s.brow=Number.isInteger(Number(s.brow))&&Number(s.brow)>=0&&Number(s.brow)<=3?Number(s.brow):DEFAULTS.brow;
  if(!/^#[\da-f]{6}$/i.test(s.color))s.color=DEFAULTS.color;
  s.headgearStyle=headgearStyle;
  const key=headgearAdjustmentKey(catalog,s);
  const headgearAdjustment=saveHeadgearAdjustment(key,readHeadgearAdjustment(s.headgearAdjustment,key));
  return {species:s.species,gender:s.gender,hair:s.hair,brow:s.brow,outfit:s.outfit,bottom:s.bottom,headgear:s.headgear,headgearStyle,headgearAdjustment,shoes:s.shoes,eye:s.eye,color:s.color.toLowerCase(),hairTipColor:normalizeHairTip(s.hairTipColor),...normalizeHairGradient(s),...normalizeSkinSelection(input)};
}
function selectedHeadgear(catalog,state) {
  return catalog.headgear.find(entry=>entry.id===state.headgear);
}
function outfitHeadgear(catalog,state) {
  const headgear=catalog.outfitHeadgear?.get(state.outfit);
  return supports(headgear,state.gender) ? headgear : undefined;
}
export function headgearAdjustmentKey(catalog,state) {
  const paired=outfitHeadgear(catalog,state);
  const entry=paired??selectedHeadgear(catalog,state);
  return entry ? entry.id+'|'+(paired ? 0 : state.headgearStyle) : '';
}
export function headgearRules(catalog,state) {
  const paired=outfitHeadgear(catalog,state);
  const entry=paired ?? selectedHeadgear(catalog,state);
  const gear=variant(entry,state);
  const hair=variant(catalog.hair.find(e=>e.id===state.hair),state);
  const style=!paired&&state.headgearStyle ? alternateHeadgearStyle(gear,hair) : null;
  return {fixedPlacement:!gear,hideHair:!!gear?.coversHair,hideEars:!!(style?.hideEars??headgearRule(entry,state).hideEars)};
}
export function wearFlags(catalog,state) {
  const flags=catalog.clothes.find(e=>e.id===state.outfit)?.variants?.[state.gender]?.flags;
  const integratedHeadgear=!!outfitHeadgear(catalog,state);
  return {...flags, integratedHeadgear,
    alternateHeadgear:!integratedHeadgear&&hasAlternateHeadgear(variant(selectedHeadgear(catalog,state),state))};
}
function rigOf(scene){let found;scene.traverse(o=>{if(o.userData.canonicalRig)found=o;});if(!found)throw Error('角色骨骼缺失');return found;}
async function load(entry){
  if(!entry||entry.game!=='spl3'||!entry.id.startsWith('spl3:'))throw Error('服装与角色必须来自喷3');
  const asset=await loadAsset(entry);
  if(!entry.headMount&&asset.scene.userData.game!=='spl3'){dispose(asset.scene);throw Error('模型游戏版本不匹配');}
  return asset;
}
function variant(entry,s){if(!entry||entry.empty)return null;const asset=entry.variants?.[s.gender];if(!asset)throw Error('缺少对应性别的模型');return asset;}
function canvasImage(image,w=image.width,h=image.height){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);return {canvas,ctx,pixels:ctx.getImageData(0,0,w,h)};}
async function image(url){const im=new Image();im.src=url;await im.decode();return im;}
function replaceMap(material,canvas){const previous=material.map;if(!previous)throw Error('角色贴图缺失');const map=previous.clone();map.source=new THREE.Source(canvas);map.needsUpdate=true;material.map=map;previous.dispose();material.needsUpdate=true;}
async function maskBody(mesh,urls){
  const base=canvasImage(mesh.material.map.image);
  const masks=await Promise.all(urls.filter(Boolean).map(image));
  for(const mask of masks){const alpha=canvasImage(mask,base.canvas.width,base.canvas.height).pixels.data;for(let i=3;i<base.pixels.data.length;i+=4)base.pixels.data[i]=Math.min(base.pixels.data[i],alpha[i]);}
  base.ctx.putImageData(base.pixels,0,0);replaceMap(mesh.material,base.canvas);mesh.material.alphaTest=.5;mesh.material.transparent=false;mesh.material.needsUpdate=true;
}
export async function assemble(catalog,input){
  const state=normalize(input,catalog),flags=wearFlags(catalog,state);
  const outfit=catalog.clothes.find(e=>e.id===state.outfit),shoe=catalog.shoes.find(e=>e.id===state.shoes);
  const headgear=outfitHeadgear(catalog,state) ?? selectedHeadgear(catalog,state);
  const rules=headgearRules(catalog,state);
  const bottom=catalog.bottoms.find(e=>e.id===state.bottom);
  const entries={body:catalog.avatars.find(e=>e.id===avatarId(state)),wear:variant(outfit,state),brow:catalog.brows.find(e=>e.id===browId(state))};
  if(!flags.hidePants)entries.bottom=variant(bottom,state);
  if(!flags.integratedShoes&&!shoe.empty)entries.shoes=variant(shoe,state);
  if(!headgear.empty)entries.headgear=variant(headgear,state);
  entries.hair=variant(catalog.hair.find(e=>e.id===state.hair),state);
  const style=state.headgearStyle&&flags.alternateHeadgear?alternateHeadgearStyle(entries.headgear,entries.hair):null;
  const fitRequest=entries.headgear&&!style?loadHeadgearFit(entries.headgear,entries.hair):null;
  const keys=Object.keys(entries);
  const loaded=await Promise.allSettled([...keys.map(key=>load(entries[key])),fitRequest]);
  const fit=loaded.pop();
  const failure=fit.status==='rejected'?fit:loaded.find(r=>r.status==='rejected');
  if(failure){for(const r of loaded)if(r.status==='fulfilled')dispose(r.value.scene);throw failure.reason;}
  const assets=Object.fromEntries(keys.map((key,i)=>[key,loaded[i].value]));
  const character=new THREE.Group();character.name='Splatoon3_Character';character.add(assets.body.scene);
  try{
    arrangeTwinTails(assets.hair.scene, entries.hair.source, entries.headgear?.source, Boolean(style));
    const hairMaps=hairGradientMaps(assets.hair.scene);
    const rig=rigOf(assets.body.scene),roles={};assets.body.scene.traverse(o=>{if(o.userData.role)roles[o.userData.role]=o;});
    if(!roles.body||!roles.eye||!roles.face||!roles.faceNoEars)throw Error('角色部件不完整');
    // A few story legwear shapes overlap the avatar's separate standard inner.
    // Hide it under closed trousers; preserve coverage under the skirt.
    const innerFit=entries.bottom?.baseInnerFit;
    if (innerFit) {
      let inner;
      assets.body.scene.traverse(node=>{if(node.isSkinnedMesh&&node.name==='Body_Model__M_Inner')inner=node;});
      if(!inner)throw Error('剧情下装内搭部件缺失');
      if(innerFit==='hide')inner.visible=false;
      else {
        const scale=innerFit.scaleXZ;
        if(!Number.isFinite(scale)||scale<.75||scale>1)throw Error('剧情下装内搭配置不匹配');
        const geometry=inner.geometry,positions=geometry.getAttribute('position');
        geometry.computeBoundingBox();
        const center=geometry.boundingBox.getCenter(new THREE.Vector3());
        for(let i=0;i<positions.count;i++)positions.setXYZ(i,center.x+(positions.getX(i)-center.x)*scale,positions.getY(i),center.z+(positions.getZ(i)-center.z)*scale);
        positions.needsUpdate=true;geometry.computeBoundingBox();geometry.computeBoundingSphere();
      }
    }
    const hideHair=hairVisibility(assets.hair.scene);
    function showEars(hidden) {
      roles.face.visible=!hidden;roles.faceNoEars.visible=!!hidden;
    }

    // Keep the existing web fitting for combinations adjusted for intact hairstyles.
    const nativePlacement=entries.headgear&&!fit.value
      ? (style?.placement ?? standardHeadgearPlacement(entries.headgear,entries.hair))
      : null;
    const headgearPlacement=headgearPlacementMatrix(rig,nativePlacement);
    const headgearMeshes=[];
    let legwearSkin=null;
    if(entries.bottom?.skinMask){
      assets.bottom.scene.traverse(mesh=>{
        if(mesh.isSkinnedMesh&&mesh.userData.role==='bottom')legwearSkin={material:mesh.material,mask:entries.bottom.skinMask};
      });
      if(!legwearSkin)throw Error('裤子肤色材质缺失');
    }
    let mountedHeadgear;
    for(const [key,asset] of Object.entries(assets)){
      if(key==='body')continue;
      if(key==='headgear'){
        asset.scene.traverse(mesh=>{if(mesh.isMesh)headgearMeshes.push(mesh);});
        if(entries.headgear.headMount){
          mountLibraryHeadgear(character,rig,asset.scene,entries.headgear,fit.value,headgearPlacement);
          mountedHeadgear=asset.scene;
          continue;
        }
        if(headgearPlacement)applyHeadgearPlacement(asset.scene,headgearPlacement);
        else applyHeadgearFit(fit.value,asset);
      }
      joinAsset(character,asset.scene,rig);
    }
    const maskFor=entry=>{const key=entry?.maskTexture;if(!key)return null;if(!catalog.masks[key])throw Error('服装遮罩缺失');return catalog.masks[key];};
    const masks=[maskFor(entries.wear)];
    if(entries.wear.extraMaskTexture){
      const mask=catalog.masks[entries.wear.extraMaskTexture];
      if(!mask)throw Error('套装鞋子遮罩缺失');
      masks.push(mask);
    }
    if(entries.bottom)masks.push(maskFor(entries.bottom));
    if(entries.shoes)masks.push(maskFor(entries.shoes));
    await maskBody(roles.body,masks);
    const eyeImages=await Promise.all(assets.body.scene.userData.eyes.map(image));
    const eyeCanvas=canvasImage(eyeImages[state.eye],Math.max(...eyeImages.map(im=>im.width)),Math.max(...eyeImages.map(im=>im.height)));replaceMap(roles.eye.material,eyeCanvas.canvas);
    const skin=await prepareSkin(assets.body.scene,state,'spl3',legwearSkin);setSkinColor(skin,state.skinColor,state.skinPreset);
    const inkMasks=headgearInkMasks(assets.headgear?.scene,entries.headgear);
    const complements=headgearComplementMaterials(assets.headgear?.scene,entries.headgear);
    const tints=await prepareTints(character,inkMasks,hairMaps,complements);tintCharacter(tints,state);character.updateMatrixWorld(true);
    const adjustmentKey=headgearAdjustmentKey(catalog,state);
    const applyAdjustment=entries.headgear&&createHeadgearAdjustment(headgearMeshes,mountedHeadgear);
    let currentAdjustment=defaultAdjustment;
    const adjustHeadgear=saved=>{
      if(!adjustmentKey)return;
      const values=readHeadgearAdjustment(saved,adjustmentKey);
      const offsets=values.slice(0,hideEarsIndex);
      if(applyAdjustment&&offsets.some((value,index)=>value!==currentAdjustment[index])){
        applyAdjustment(offsets.some((value,index)=>value!==defaultAdjustment[index]) ? offsets : null);
      }
      showEars(rules.hideEars||values[hideEarsIndex]===1);
      hideHair(rules.hideHair||values[hideHairIndex]===1);
      currentAdjustment=values;
      character.updateMatrixWorld(true);
    };
    adjustHeadgear(state.headgearAdjustment);
    return {game:'spl3',character,rig,tints,skin,eyeImages,eyeCanvas,eyeMaterial:roles.eye.material,state:{...state},flags,adjustHeadgear};
  }catch(error){dispose(character);for(const asset of Object.values(assets))if(!asset.scene.parent)dispose(asset.scene);throw error;}
}
export async function exportCharacter(model,pose=null){
  if(model.game!=='spl3')throw Error('只能导出喷3角色');
  const scene=clone(model.character),materials=new Map();
  const animations=exportPoseAnimations(model,scene,pose);
  scene.traverse(o=>{o.userData={};if(o.material){const copy=m=>{if(!materials.has(m)){const n=m.clone();n.userData={};materials.set(m,n);}return materials.get(m);};o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);}});
  scene.userData={game:'Splatoon 3',customization:{...model.state}};
  try{return await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:true,maxTextureSize:4096,animations});}
  finally{for(const m of materials.values())m.dispose();scene.traverse(o=>o.skeleton?.dispose());}
}
