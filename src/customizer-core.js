import {hairVisibility,hideEarsIndex,hideHairIndex,readHeadgearAdjustment,saveHeadgearAdjustment} from './customizer-headgear-adjustment.js';
import {DEFAULT_HAIR_GRADIENT, hairGradientMaps, hairGradientWeights, normalizeHairGradient} from './hair-gradient.js';
import * as THREE from './vendor/three/build/three.module.min.js';
import {GLTFLoader} from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {GLTFExporter} from './vendor/three/examples/jsm/exporters/GLTFExporter.js';
import {clone} from './vendor/three/examples/jsm/utils/SkeletonUtils.js';
import {exportPoseAnimations} from './customizer-spl3-poses.js';
export {previewPoses,loadPreviewPose,setPreviewPose} from './customizer-spl3-poses.js';

import {skinFrames, skinMasks, scatteringRate} from './customizer-skin-data.js';

export const BASE_SKIN = '#e3a686';
const baseChannels = [227, 166, 134];
const maskImages = new Map();

function nativeSkinScale(frame, face) {
  const base = (face && frame.faceBase) || frame.base;
  const scatter = (face && frame.faceScatter) || frame.scatter;
  // Bake a diffuse approximation of native skin scattering into the portable
  // PBR texture so the swatch, viewport and downloadable model agree.
  return base.map((value, c) => value + scatteringRate * (scatter[c] - value));
}

export const SKIN_PRESETS = Object.freeze(skinFrames.map(frame => {
  const scale = nativeSkinScale(frame, false);
  return '#' + baseChannels.map((value, c) =>
    srgb(toLinear(value) * scale[c]).toString(16).padStart(2, '0')).join('');
}));

export function normalizeHairTip(color) {
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : '';
}

export function normalizeSkinSelection(input) {
  const preset = input?.skinPreset;
  if (Number.isInteger(preset) && preset >= 0 && preset < skinFrames.length) {
    return {skinPreset:preset, skinColor:SKIN_PRESETS[preset]};
  }
  const color = input?.skinColor;
  return {skinPreset:null, skinColor:typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
    ? color.toLowerCase() : BASE_SKIN};
}

export function restoreSkinSave(input) {
  // The screenshot palette stored its fourth chip as the automatic default.
  if (input && !Object.hasOwn(input, 'skinPreset') && input.skinColor?.toLowerCase?.() === '#daae8c') {
    return {...input, skinColor:BASE_SKIN};
  }
  return input;
}

function loadSkinMask(key) {
  if (!maskImages.has(key)) {
    const pending = image(skinMasks[key]).catch(error => {maskImages.delete(key); throw error;});
    maskImages.set(key, pending);
  }
  return maskImages.get(key);
}

export async function prepareSkin(avatar, state, game, legwear = null) {
  const materials = new Set();
  avatar.traverse(mesh => {
    if (mesh.isMesh && /_M_(Body|Face)$/.test(mesh.material?.name)) materials.add(mesh.material);
  });
  const surfaces = [...materials].map(material => {
    const face = material.name.endsWith('_M_Face');
    const maskKey = face ? state.species :
      (game === 'raiders' && state.species === 'octopus' && state.gender === 'male' ? 'raidersOctopusMale' : state.gender);
    return {material, face, mask:loadSkinMask(maskKey)};
  });
  if (legwear) surfaces.push({material:legwear.material, face:false, mask:image(legwear.mask)});
  return Promise.all(surfaces.map(async ({material, face, mask}) => {
    const sourceMap = material.map;
    const surface = {material, face, mask:await mask, sourceMap, workingMap:null, color:BASE_SKIN, preset:null};
    material.addEventListener('dispose', () => {
      const inactive = material.map === sourceMap ? surface.workingMap : sourceMap;
      inactive?.dispose();
    });
    return surface;
  }));
}

function prepareSkinPixels(surface) {
  const {sourceMap, mask} = surface;
  const {canvas, ctx, pixels} = canvasImage(sourceMap.image);
  const maskPixels = canvasImage(mask, canvas.width, canvas.height).pixels.data;
  const coverage = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < coverage.length; i++) coverage[i] = maskPixels[i * 4];
  const workingMap = sourceMap.clone();
  workingMap.source = new THREE.Source(canvas);
  Object.assign(surface, {workingMap, ctx, pixels, coverage, original:pixels.data.slice()});
}

export function setSkinColor(surfaces, color = BASE_SKIN, preset = null) {
  for (const surface of surfaces) {
    if (surface.color === color && surface.preset === preset) continue;
    const {material, sourceMap} = surface;
    if (preset === null && color === BASE_SKIN) {
      material.map = sourceMap;
    } else {
      if (!surface.workingMap) prepareSkinPixels(surface);
      const {workingMap, ctx, pixels, coverage, original} = surface;
      const scale = preset === null
        ? baseChannels.map((base, c) => linear[parseInt(color.slice(1 + 2*c, 3 + 2*c), 16)] / linear[base])
        : nativeSkinScale(skinFrames[preset], surface.face);
      const channels = scale.map(factor => Uint8Array.from(linear, value => srgb(value * factor)));
      for (let p = 0, i = 0; p < coverage.length; p++, i += 4) {
        if (!coverage[p]) continue;
        const weight = coverage[p] / 255;
        for (let c = 0; c < 3; c++) {
          const value = original[i+c];
          pixels.data[i+c] = value + weight * (channels[c][value] - value);
        }
      }
      ctx.putImageData(pixels, 0, 0);
      workingMap.needsUpdate = true;
      material.map = workingMap;
    }
    surface.color = color;
    surface.preset = preset;
  }
}

export const DEFAULTS = Object.freeze({species:'squid',gender:'female',hair:'Har_SQD001_F',brow:1,outfit:'Clt_AGL001',eye:0,color:'#ff5d1c',hairTipColor:'',...DEFAULT_HAIR_GRADIENT,skinColor:BASE_SKIN,skinPreset:null});
export function headgearAdjustmentKey(catalog,state) {
  return 'raiders:'+state.outfit+'|0';
}
export function headgearRules(catalog,state) {
  const outfit=catalog.outfits.find(entry=>entry.id===state.outfit);
  return {fixedPlacement:true,hideHair:!!outfit?.hideHair,hideEars:!!outfit?.hideEars};
}
export function normalize(input, catalog) {
  const s={...DEFAULTS,...input};
  if(!['squid','octopus'].includes(s.species))s.species=DEFAULTS.species;
  if(!['female','male'].includes(s.gender))s.gender=DEFAULTS.gender;
  const hairs=catalog.hair.filter(x=>x.species===s.species);
  if(!hairs.some(x=>x.id===s.hair))s.hair=hairs[0].id;
  if(!catalog.outfits.some(x=>x.id===s.outfit))s.outfit=DEFAULTS.outfit;
  s.eye=Number.isInteger(Number(s.eye))?Math.max(0,Math.min(20,Number(s.eye))):0;
  s.brow=Number.isInteger(Number(s.brow))?Math.max(0,Math.min(3,Number(s.brow))):DEFAULTS.brow;
  if(!/^#[\da-f]{6}$/i.test(s.color))s.color=DEFAULTS.color;
  const key=headgearAdjustmentKey(catalog,s);
  const headgearAdjustment=saveHeadgearAdjustment(key,readHeadgearAdjustment(s.headgearAdjustment,key));
  return {species:s.species,gender:s.gender,hair:s.hair,brow:s.brow,outfit:s.outfit,headgearAdjustment,eye:s.eye,color:s.color.toLowerCase(),hairTipColor:normalizeHairTip(s.hairTipColor),...normalizeHairGradient(s),...normalizeSkinSelection(input)};
}
export function avatarId(s){return 'Player0'+(Number(s.species==='octopus')*2+Number(s.gender==='male'));}
export function browId(s){return `Eyb_${s.species==='octopus'?'OCT':'SQD'}00${s.brow}_${s.gender==='male'?'M':'F'}`;}

const cache=new Map();
let cachedBytes=0;
export async function assetBytes(entry) {
  if(cache.has(entry.id)){const hit=cache.get(entry.id);cache.delete(entry.id);cache.set(entry.id,hit);return hit;}
  const pending=(async()=>{
    const response=await fetch(entry.url,{signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw Error('模型下载失败，请重试');
    let bytes=await response.arrayBuffer();
    const head=new Uint8Array(bytes,0,Math.min(2,bytes.byteLength));
    if(head[0]===31&&head[1]===139)bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if(bytes.byteLength!==entry.bytes)throw Error('模型文件不完整，请重试');
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
    if(hash!==entry.sha256)throw Error('模型校验失败，请重试');
    pending.bytes=bytes.byteLength;
    if(cache.get(entry.id)===pending){cachedBytes+=bytes.byteLength;while(cachedBytes>64*1024*1024&&cache.size>1){const key=cache.keys().next().value;const value=cache.get(key);cache.delete(key);cachedBytes-=value.bytes||0;}}
    return bytes;
  })();
  cache.set(entry.id,pending);
  try{return await pending;}catch(e){cache.delete(entry.id);throw e;}
}

export async function loadAsset(entry){return new GLTFLoader().parseAsync(await assetBytes(entry),'');}

export function rigOf(scene){let found;scene.traverse(o=>{if(o.userData.canonicalRig)found=o;});if(!found)throw Error('角色骨骼缺失');return found;}
function allBones(root){const result=new Map();function visit(node){for(const child of node.children)if(child.isBone){result.set(child.name,child);visit(child);}}visit(root);return result;}
export function joinAsset(character,asset,rig) {
  character.add(asset);
  character.updateMatrixWorld(true);
  const source=rigOf(asset);
  const targets=allBones(rig),sources=allBones(source);
  // Some jackets add sleeve/waistcloth bones; retain their original hierarchy.
  for(const [name,bone] of sources)if(!targets.has(name)&&(bone.parent===source||targets.has(bone.parent?.name))){(bone.parent===source?(targets.get('nw4f_root')||rig):targets.get(bone.parent.name)).attach(bone);bone.traverse(child=>{if(child.isBone)targets.set(child.name,child);});}
  // Preserve accessory armatures below the corresponding body bone.
  for(const [name,bone] of sources){
    if(!targets.has(name))continue;
    for(const child of [...bone.children])if(!child.isBone)targets.get(name).attach(child);
  }
  const meshes=[];asset.traverse(o=>{if(o.isMesh)meshes.push(o);});
  for(const mesh of meshes){
    if(mesh.isSkinnedMesh){
      mesh.skeleton.bones=mesh.skeleton.bones.map(b=>sources.get(b.name)===b&&targets.has(b.name)?targets.get(b.name):b);
      mesh.skeleton.update();
    }
    if(mesh.parent===source)asset.attach(mesh);
  }
  source.removeFromParent();
  character.updateMatrixWorld(true);
}

export function dispose(root){
  if(!root)return;
  const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
  root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.skeleton)skeletons.add(o.skeleton);for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])materials.add(m);});
  for(const m of materials){for(const v of Object.values(m))if(v?.isTexture)textures.add(v);m.dispose();}
  for(const t of textures){t.dispose();if(typeof t.image?.close==='function')t.image.close();}
  for(const g of geometries)g.dispose();for(const s of skeletons)s.dispose();
}

export function canvasImage(image,w=image.width,h=image.height){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);return {canvas,ctx,pixels:ctx.getImageData(0,0,w,h)};}
export async function image(url){const im=new Image();im.src=url;await im.decode();return im;}
export function replaceMap(material,canvas){const previous=material.map;if(!previous)throw Error('角色贴图缺失');const map=previous.clone();map.source=new THREE.Source(canvas);map.needsUpdate=true;material.map=map;previous.dispose();material.needsUpdate=true;}

function toLinear(value){const c=value/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}
const linear=Float32Array.from({length:256},(_,i)=>toLinear(i));
function srgb(c){return Math.round(Math.min(1,Math.max(0,c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055))*255);}
async function prepareInkMask(material, mask) {
  const result = canvasImage(material.map.image);
  const {width, height} = result.canvas;
  const source = await image(mask.url);
  if (source.width !== width || source.height !== height) throw Error('墨色遮罩与材质尺寸不匹配');
  const data = canvasImage(source).pixels.data;
  const inkWeights = new Uint8Array(width * height);
  for (let i = 0; i < inkWeights.length; i++) inkWeights[i] = data[i * 4];
  const base = result.pixels.data.slice();
  replaceMap(material, result.canvas);
  return {material, base, inkWeights, ...result, usesOriginalAlbedo:mask.usesOriginalAlbedo};
}
export async function prepareTints(root, inkMasks, hairMaps, complementMaterials){
  const mats=new Set();root.traverse(o=>{for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])if(m.userData.tintBlack||inkMasks?.has(m))mats.add(m);});
  return Promise.all([...mats].map(async material=>{
    const mask=inkMasks?.get(material);
    if (mask) return prepareInkMask(material,mask);
    const [a,b]=await Promise.all([image(material.userData.tintBlack),image(material.userData.tintWhite)]);
    const black=canvasImage(a),white=canvasImage(b),result=canvasImage(a);
    replaceMap(material,result.canvas);
    return {material,makeHairDepths:hairMaps?.get(material),hueComplement:complementMaterials?.has(material),black:black.pixels.data,white:white.pixels.data,...result};
  }));
}
// Library headgear albedo was exported with this team color in its masked areas.
const bakedTeamColor = [255,93,28].map(channel=>linear[channel]);
function tintMasked(tint, rgb) {
  const {base, inkWeights, pixels, usesOriginalAlbedo} = tint;
  for (let pixel = 0; pixel < inkWeights.length; pixel++) {
    const weight = inkWeights[pixel] / 255;
    const offset = pixel * 4;
    for (let channel = 0; channel < 3; channel++) {
      const original = linear[base[offset + channel]];
      const previousInk = usesOriginalAlbedo ? original : bakedTeamColor[channel];
      pixels.data[offset + channel] = srgb(original + weight * (rgb[channel] - previousInk));
    }
  }
}
let gradientSRGB;

function tintGradient(surface, root, tip, start, length) {
  const {pixels, black, white, canvas} = surface;
  if (surface.gradientStart !== start || surface.gradientLength !== length) {
    surface.hairDepths ??= surface.makeHairDepths(canvas.width, canvas.height);
    surface.hairWeights = hairGradientWeights(surface.hairDepths, start, length, surface.hairWeights);
    surface.gradientStart = start;
    surface.gradientLength = length;
  }
  gradientSRGB ??= Uint8Array.from({length:65536}, (_,i)=>srgb(i/65535));
  const ramp = root.map((start, c) => Float32Array.from({length:256}, (_,i) => start + (tip[c]-start)*i/255));
  for (let p=0, i=0; p<surface.hairWeights.length; p++, i+=4) {
    const weight = surface.hairWeights[p];
    for (let c=0; c<3; c++) {
      const base = linear[black[i+c]];
      const light = base + (linear[white[i+c]]-base)*ramp[c][weight];
      pixels.data[i+c] = gradientSRGB[Math.round(light*65535)];
    }
  }
}

export function tintCharacter(tints, state) {
  tint(tints, state.color, state.hairTipColor, state);
}

export function tint(tints,color,hairTipColor='',range=DEFAULT_HAIR_GRADIENT){
  const rgb=[1,3,5].map(i=>linear[parseInt(color.slice(i,i+2),16)]);
  const tip=hairTipColor && hairTipColor!==color ? [1,3,5].map(i=>linear[parseInt(hairTipColor.slice(i,i+2),16)]) : null;
  const {hairGradientStart:start, hairGradientLength:length} = tip ? normalizeHairGradient(range) : DEFAULT_HAIR_GRADIENT;
  for(const t of tints){
    if(t.originalEmission) {
      t.material.emissive.setRGB(...rgb);
      continue;
    }
    const tipKey=t.makeHairDepths && tip ? hairTipColor : '';
    const sameRange = !tipKey || (t.gradientStart===start && t.gradientLength===length);
    if(t.lastColor===color && t.lastTip===tipKey && sameRange)continue;
    if(tipKey)tintGradient(t,rgb,tip,start,length);
    else if(t.inkWeights) tintMasked(t,rgb);
    else {
      // A half-turn in HSV keeps saturation/value. Work in linear RGB, as the
      // game's my_team_color_hue_complement does; this is not 1 - RGB.
      const sum = t.hueComplement && Math.max(...rgb) + Math.min(...rgb);
      const surfaceRGB = t.hueComplement ? rgb.map(channel => sum - channel) : rgb;
      const d=t.pixels.data;
      for(let i=0;i<d.length;i+=4)for(let c=0;c<3;c++)d[i+c]=srgb(linear[t.black[i+c]]+(linear[t.white[i+c]]-linear[t.black[i+c]])*surfaceRGB[c]);
    }
    t.ctx.putImageData(t.pixels,0,0);t.material.map.needsUpdate=true;
    t.lastColor=color;t.lastTip=tipKey;
  }
}
async function maskBody(mesh,url){
  const m=mesh.material,src=m.map.image,mask=await image(url);
  const base=canvasImage(src),alpha=canvasImage(mask,src.width,src.height).pixels.data;
  for(let i=3;i<base.pixels.data.length;i+=4)base.pixels.data[i]=alpha[i];
  base.ctx.putImageData(base.pixels,0,0);replaceMap(m,base.canvas);m.alphaTest=.5;m.transparent=false;m.needsUpdate=true;
}

export async function assemble(catalog,state){
  const id=avatarId(state),outfit=catalog.outfits.find(x=>x.id===state.outfit);
  const loaded=await Promise.allSettled([loadAsset(catalog.avatars.find(x=>x.id===id)),loadAsset(outfit),loadAsset(catalog.brows.find(x=>x.id===browId(state))),...(!outfit.hideHair?[loadAsset(catalog.hair.find(x=>x.id===state.hair))]:[])]);
  const failure=loaded.find(x=>x.status==='rejected');
  if(failure){for(const x of loaded)if(x.status==='fulfilled')dispose(x.value.scene);throw failure.reason;}
  const [body,wear,brow,hair]=loaded.map(x=>x.value),character=new THREE.Group();character.name='Raiders_Character';
  character.add(body.scene);
  try{
    const rig=rigOf(body.scene),roles={};body.scene.traverse(o=>{if(o.userData.role)roles[o.userData.role]=o;});
    if(!roles.body||!roles.eye||!roles.face||!roles.faceNoEars)throw Error('角色部件不完整');
    const hideHair=hairVisibility(hair?.scene);
    const key=headgearAdjustmentKey(catalog,state);
    const adjustHeadgear=saved=>{
      const values=readHeadgearAdjustment(saved,key);
      const hideEars=outfit.hideEars||values[hideEarsIndex]===1;
      roles.face.visible=!hideEars;roles.faceNoEars.visible=!!hideEars;
      hideHair(outfit.hideHair||values[hideHairIndex]===1);
    };
    adjustHeadgear(state.headgearAdjustment);
    const hairMaps=hairGradientMaps(hair?.scene);
    joinAsset(character,wear.scene,rig);joinAsset(character,brow.scene,rig);if(hair)joinAsset(character,hair.scene,rig);
    await maskBody(roles.body,wear.scene.userData.bodyMasks[id]);
    const eyeImages=await Promise.all(body.scene.userData.eyes.map(image));
    const eyeCanvas=canvasImage(eyeImages[state.eye]);replaceMap(roles.eye.material,eyeCanvas.canvas);
    const skin=await prepareSkin(body.scene,state,'raiders');setSkinColor(skin,state.skinColor,state.skinPreset);
    const tints=await prepareTints(character,null,hairMaps);tintCharacter(tints,state);
    character.updateMatrixWorld(true);
    return {game:'raiders',character,rig,tints,skin,adjustHeadgear,eyeImages,eyeCanvas,eyeMaterial:roles.eye.material,state:{...state}};
  }catch(e){dispose(character);if(!wear.scene.parent)dispose(wear.scene);if(!brow.scene.parent)dispose(brow.scene);if(hair&&!hair.scene.parent)dispose(hair.scene);throw e;}
}
export function setEye(model,index){const {canvas,ctx}=model.eyeCanvas;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(model.eyeImages[index],0,0,canvas.width,canvas.height);model.eyeMaterial.map.needsUpdate=true;model.state.eye=index;}

// Splatoon 3 and Raiders use the same skeleton and material export path.
export async function exportCharacter(model,pose=null,game='Splatoon Raiders'){
  const scene=clone(model.character), materials=new Map();
  function copy(material){
    if(!materials.has(material)){
      const next=material.clone();
      next.userData={};
      materials.set(material,next);
    }
    return materials.get(material);
  }
  try{
    const animations=pose?.tracksFor?.(scene)??exportPoseAnimations(model,scene,pose);
    scene.traverse(node=>{
      node.userData={};
      if(node.material)node.material=Array.isArray(node.material)?node.material.map(copy):copy(node.material);
    });
    scene.userData={game,customization:{...model.state}};
    return await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:true,maxTextureSize:4096,animations});
  }finally{
    for(const material of materials.values())material.dispose();
    scene.traverse(node=>node.skeleton?.dispose());
  }
}
