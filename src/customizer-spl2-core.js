import * as THREE from './vendor/three/build/three.module.min.js';
import {arrangeMesh} from './hair-arrange-mesh.js';
import {clone} from './vendor/three/examples/jsm/utils/SkeletonUtils.js';
import {GLTFLoader} from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {GLTFExporter} from './vendor/three/examples/jsm/exporters/GLTFExporter.js';
import {loadModelFile} from './model-transport.mjs';
import {BASE_SKIN, SKIN_PRESETS, dispose, tintCharacter as tintBase, normalizeHairTip,
  normalizeSkinSelection, restoreSkinSave} from './customizer-core.js';
import {DEFAULT_HAIR_GRADIENT, hairGradientMaps, normalizeHairGradient} from './hair-gradient.js';
import {hairVisibility, hideEarsIndex, hideHairIndex, readHeadgearAdjustment,
  saveHeadgearAdjustment} from './customizer-headgear-adjustment.js';
import {avatarId, buildCatalog, defaults, fitSelections, sections} from './spl2-solo-catalog.mjs';
export {avatarId, supports, headgearAvailable} from './spl2-solo-catalog.mjs';
export {SKIN_PRESETS, dispose, restoreSkinSave};
export function tintCharacter(tints, state) {
  tintBase(tints, state);
  for (const layer of tints) {
    if (layer.material.userData?.spl2Ink?.specular) layer.material.specularColor.set(state.color);
  }
}

export const DEFAULTS = Object.freeze({...defaults, ...DEFAULT_HAIR_GRADIENT, skinColor:BASE_SKIN, skinPreset:null});
export function wearFlags() { return {}; }
export const headgearAdjustmentKey = (_, state) => state.headgear + '|0';
export function headgearRules(catalog, state) {
  const entry = catalog.headgear.find(item => item.id === state.headgear);
  return {fixedPlacement:entry.empty, hideHair:!!entry.fits.get(state.hair)?.profile?.hideHair,
    hideEars:entry.ears === 'Both' || entry.ears?.toLowerCase() === state.gender};
}
export function normalize(input, catalog) {
  const selected = fitSelections(input, catalog);
  const key = headgearAdjustmentKey(catalog, selected);
  return {...selected, headgearAdjustment:saveHeadgearAdjustment(key, readHeadgearAdjustment(input?.headgearAdjustment, key)),
    hairTipColor:normalizeHairTip(input?.hairTipColor), ...normalizeHairGradient(input), ...normalizeSkinSelection(input)};
}
export async function expandCatalog(data) {
  const catalogs = await Promise.all(sections.map(async section => {
    const response = await fetch(new URL('./catalog/spl2/' + section + '.json', import.meta.url));
    if (!response.ok) throw Error('喷2搭配目录加载失败');
    const catalog = await response.json();
    for (const item of catalog.items) {
      if (item.poster) item.poster = new URL(item.poster,import.meta.url).href;
    }
    return catalog;
  }));
  return buildCatalog(data, catalogs);
}

// Cache only verified bytes. Parsing again gives each in-flight outfit its own
// materials, bone transforms and texture lifetime, including during a rapid switch.
const sources = new Map();
async function load(entry) {
  const key = entry.glbSha256;
  if (!sources.has(key)) {
    const bytes = loadModelFile(entry, 'glb', {base:import.meta.url}).then(blob => blob.arrayBuffer())
      .catch(error => { sources.delete(key); throw error; });
    if (sources.size >= 14) sources.delete(sources.keys().next().value);
    sources.set(key, bytes);
  }
  const manager = new THREE.LoadingManager();
  let failed = false;
  manager.onError = () => { failed = true; };
  const bytes = await sources.get(key);
  const data = await new GLTFLoader(manager).parseAsync(bytes, '');
  if (failed) {
    dispose(data.scene);
    throw Error('喷2贴图读取失败');
  }
  try {
    let clothMaps;
    if (entry.surfaceProfile === 'spl3-showcase') {
      const {applyShowcase} = await import('./showcase.mjs');
      clothMaps = await applyShowcase(data.scene, bytes);
    }
    if (data.parser.json.materials?.some(m => m.extras?.spl2Ink)) {
      inkLayers.set(data.scene, await prepareClothInk(data, bytes, clothMaps));
    }
    // Buffer views belong to this GLB only. Combined exports contain the finished maps.
    for (const [material, ref] of data.parser.associations) {
      if (ref.materials == null) continue;
      for (const key of ['spl2Ink', 'spl3Surface']) {
        if (material.userData?.[key]) Object.defineProperty(material.userData, key, {enumerable:false});
      }
    }
  } catch (error) {
    dispose(data.scene);
    throw error;
  }
  // GLTFLoader makes names unique on import, even for the avatar's bundled
  // starter clothes. Keep the skeleton's original names for bone matching.
  for (const [node, ref] of data.parser.associations) {
    if (node.isBone && ref.nodes !== undefined) node.name = data.parser.json.nodes[ref.nodes].name;
  }
  return data.scene;
}

const images = new Map();
function image(name) {
  if (!images.has(name)) {
    const im = new Image();
    im.src = new URL('./assets/spl2-solo/' + name + '.png?v=1', import.meta.url);
    images.set(name, im.decode().then(() => im).catch(error => { images.delete(name); throw error; }));
  }
  return images.get(name);
}
function pixels(im, width, height, y = 0, blockWidth = width, blockHeight = height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(im, 0, y, blockWidth, blockHeight, 0, 0, width, height);
  return {canvas, ctx, pixels:ctx.getImageData(0, 0, width, height)};
}
function surface(material, width = material.map.image.width, height = material.map.image.height) {
  const prev = material.map;
  const result = pixels(prev.image, width, height, 0, prev.image.width, prev.image.height);
  const map = prev.clone();
  map.source = new THREE.Source(result.canvas);
  map.needsUpdate = true;
  material.map = map;
  prev.dispose();
  prev.image.close?.();
  return {material, ...result, original:result.pixels.data.slice()};
}
function redraw(target) {
  target.ctx.putImageData(target.pixels, 0, 0);
  target.material.map.needsUpdate = true;
}
function coverBody(material, atlas, masks) {
  const target = surface(material, 512, 256);
  const rgba = target.original;
  for (const mask of masks) {
    const coverage = pixels(atlas,512,256,mask * 256).pixels.data;
    for (let i = 0; i < rgba.length; i += 4) rgba[i+3] = Math.min(rgba[i+3], coverage[i]);
  }
  material.transparent = false;
  material.depthWrite = true;
  material.alphaTest = .5;
  material.needsUpdate = true;
  return target;
}
export function setSkinColor(skin, color = BASE_SKIN) {
  if (skin.last === color) return;
  const factors = [1,3,5].map(i => parseInt(color.slice(i,i+2),16) / parseInt(BASE_SKIN.slice(i,i+2),16));
  const bytes = skin.pixels.data;
  for (let i = 0; i < bytes.length; i += 4) {
    for (let c = 0; c < 3; c++) bytes[i+c] = skin.original[i+c] * factors[c];
    bytes[i+3] = skin.original[i+3];
  }
  // Player00–03 use the same const_color0 on the body and eyelid.
  skin.lid.color.setRGB(1,.48,.24).multiply(new THREE.Color(...factors.map(scale => scale ** 2.2)));
  redraw(skin);
  skin.last = color;
}
export function setEye(model, index) {
  const eye = model.eye;
  if (eye.last === index) return;
  const rgb = [1,3,5].map(i => parseInt(model.eyes[index].color.slice(i,i+2),16));
  const bytes = eye.pixels.data, src = eye.original;
  bytes.set(src);
  if (index) {
    for (let i = 0; i < src.length; i += 4) {
      // The supplied iris is blue. Preserve the sclera, pupil, shading and highlights.
      if (src[i+2] <= src[i] || src[i+1] < src[i]) continue;
      const coverage = (src[i+2] - src[i]) / 129;
      for (let c = 0; c < 3; c++) bytes[i+c] = src[i+c] + coverage * (rgb[c] - [35,119,164][c]);
    }
  }
  redraw(eye);
  eye.last = index;
}
const linear = Float32Array.from({length:256}, (_, i) => THREE.ColorManagement.colorSpaceToWorking(
  new THREE.Color(i/255,0,0), THREE.SRGBColorSpace).r);
const toByte = x => 255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1/2.4) - .055);
function pigment(material, entry, atlas, gradient) {
  const [y,w,h,reference] = entry;
  const result = surface(material);
  if (w !== result.canvas.width || h !== result.canvas.height) throw Error('喷2墨色材质尺寸不匹配');
  const weights = pixels(atlas,w,h,y).pixels.data;
  const base = result.original, black = base.slice(), white = base.slice();
  for (let i = 0; i < base.length; i += 4) {
    const a = weights[i]/255;
    for (let c = 0; c < 3; c++) {
      const orig = linear[base[i+c]], ink = linear[reference[c]];
      const weight = Math.min(a, orig/Math.max(ink, 1e-6));
      black[i+c] = toByte(orig - weight*ink);
      white[i+c] = toByte(orig + weight*(1-ink));
    }
  }
  return {...result, black, white, makeHairDepths:gradient};
}

// The portable GLB stores the white endpoint. Interpolate in linear RGB, as
// for the hair, keeping the cutout alpha and the untinted print intact.
const inkLayers = new WeakMap();
async function prepareClothInk(data, bytes, clothMaps) {
  const {readEmbeddedTexture, sceneEyeMaterials} = await import('./npc-eyes.mjs');
  const offset = 28 + new DataView(bytes).getUint32(12, true);
  const layers = [];
  async function layer(material, index) {
    const texture = await readEmbeddedTexture(bytes, offset, data.parser.json.bufferViews, index, THREE.SRGBColorSpace);
    try {
      const map = material.map;
      const {width, height} = map.image;
      if (width !== texture.image.width || height !== texture.image.height) throw Error('喷2服装墨色贴图尺寸不匹配');
      const result = pixels(map.image, width, height);
      const black = pixels(texture.image, width, height).pixels.data;
      const white = result.pixels.data.slice();
      const original = map.image;
      map.source = new THREE.Source(result.canvas);
      original.close?.();
      map.needsUpdate = true;
      layers.push({...result, material, black, white});
    } finally {
      texture.dispose();
    }
  }
  for (const material of sceneEyeMaterials(data.scene)) {
    const ink = material.userData?.spl2Ink;
    if (!ink) continue;
    await layer(material, ink.black);
    // Also tint the original color map used by the angle-dependent cloth shader.
    if (ink.originalBlack != null) await layer({map:clothMaps.get(material)}, ink.originalBlack);
  }
  return layers;
}

function meshes(node) {
  const list = [];
  node.traverse(child => { if (child.isMesh) list.push(child); });
  return list;
}
function removeEars(mesh) {
  const {index,attributes:{skinIndex,skinWeight}} = mesh.geometry;
  const earJoints = new Set(mesh.skeleton.bones.flatMap((bone,i) => /^ear_[LR]$/.test(bone.name) ? [i] : []));
  const ear = new Uint8Array(skinIndex.count);
  for (let v = 0; v < ear.length; v++) {
    for (let c = 0; c < 4; c++) {
      if (earJoints.has(skinIndex.getComponent(v,c)) && skinWeight.getComponent(v,c) > .999) ear[v] = 1;
    }
  }
  const keep = [];
  for (let i = 0; i < index.count; i += 3) {
    const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
    if (!(ear[a] || ear[b] || ear[c])) keep.push(a,b,c);
  }
  if (keep.length === index.count || !keep.length) throw Error('喷2耳朵网格未匹配');
  mesh.geometry.setIndex(keep);
  const cut = mesh.geometry.index;
  return hidden => mesh.geometry.setIndex(hidden ? cut : index);
}

// Standalone GLBs are in the attachment's rest space. Bind them to the actual
// avatar joints once, and keep garment-specific bones attached to their parent.
function wear(scene, character, bones, shoes) {
  const anchors = shoes ? ['leg2sub_L','leg2sub_R'] : ['joint_root'];
  for (const name of anchors) {
    const right = name.endsWith('_R');
    const part = shoes ? scene.getObjectByName(right ? 'Right' : 'Left') : scene;
    const anchor = bones.get(name).getWorldPosition(new THREE.Vector3());
    const matrix = new THREE.Matrix4().makeScale(right ? -1 : 1,1,1).setPosition(anchor);
    const remap = new Map();
    function bind(bone) {
      if (remap.has(bone)) return remap.get(bone);
      const key = bone.name.replace(/-Right$/, '');
      let target = bones.get(key);
      if (!target) {
        const parent = bone.parent.isBone ? bind(bone.parent) : bones.get(name);
        target = bone.clone(false);
        parent.add(target);
        target.updateWorldMatrix(true,false);
      }
      remap.set(bone, target);
      return target;
    }
    for (const mesh of meshes(part)) {
      // Left and right shoes often reference the very same geometry buffer.
      const geometry = mesh.geometry.clone().applyMatrix4(matrix);
      if (right) {
        const index = geometry.index;
        for (let i=0; i<index.count; i+=3) {
          const first = index.getX(i);
          index.setX(i,index.getX(i+1)); index.setX(i+1,first);
        }
        const tangent = geometry.getAttribute('tangent');
        if (tangent) for (let i=0; i<tangent.count; i++) tangent.setW(i,-tangent.getW(i));
      }
      const target = new THREE.SkinnedMesh(geometry, mesh.material);
      target.name = mesh.name;
      character.add(target);
      const joints = mesh.skeleton.bones.map(bind);
      target.bind(new THREE.Skeleton(joints));
      mesh.geometry.dispose();
      mesh.skeleton.dispose();
    }
  }
}
// Keep the meshes at character level. Parenting an already skinned mesh
// under the head applies the head translation a second time on GLB import.
function attach(character, head, asset, name) {
  const joint = new THREE.Bone();
  joint.name = name;
  head.add(joint);
  const anchor = head.getWorldPosition(new THREE.Vector3());
  const parts = meshes(asset);
  const roots = new Set();
  for (const part of parts) {
    for (const bone of part.skeleton.bones) if (!bone.parent.isBone) roots.add(bone);
  }
  for (const root of roots) {
    if (root.name === 'root') root.name = name + '_Root';
    joint.add(root);
  }
  joint.updateWorldMatrix(true,true);
  for (const part of parts) {
    const source = part.skeleton;
    character.add(part);
    part.geometry.translate(anchor.x, anchor.y, anchor.z);
    part.bind(new THREE.Skeleton(source.bones));
    source.dispose();
  }
  return joint;
}
// Export every part against one bind space. A second armature parented
// inside the first can otherwise inherit the head offset again in Blender.
function unifyRig(character, rig) {
  character.updateMatrixWorld(true);
  const bones = [];
  rig.traverse(node => { if (node.isBone) bones.push(node); });
  const skeleton = new THREE.Skeleton(bones);
  const index = new Map(bones.map((bone,i) => [bone,i]));
  for (const mesh of meshes(character)) {
    const original = mesh.skeleton;
    const remap = original.bones.map(bone => index.get(bone));
    if (remap.includes(undefined)) throw Error('喷2穿搭骨骼不完整');
    const local = mesh.geometry.attributes.skinIndex;
    const joined = new THREE.Uint16BufferAttribute(new Uint16Array(local.count*4),4);
    for (let i=0; i<local.count; i++) for (let c=0; c<4; c++) {
      if (mesh.geometry.attributes.skinWeight.getComponent(i,c) > 0) joined.setComponent(i,c,remap[local.getComponent(i,c)]);
    }
    mesh.geometry.setAttribute('skinIndex',joined);
    character.add(mesh);
    mesh.bind(skeleton,new THREE.Matrix4());
    original.dispose();
  }
}

// HairArrange records use the hairstyle's own joints and bind space.
// Hair03_01 contains five alternative caps that share one material and rig.
function fitHair(style, profile) {
  if (!profile) return;
  const parts = meshes(style);
  if (profile.shape) {
    const selected = parts.find(mesh => mesh.name.startsWith(profile.shape + '__'));
    if (!selected) throw Error('喷2发型与头饰不匹配');
    for (const part of parts) if (part !== selected) {
      part.removeFromParent();
      if (part.geometry !== selected.geometry) part.geometry.dispose();
    }
  }
  if (profile.hideHair || (!profile.hidden.length && !Object.keys(profile.bones).length)) return;
  for (const mesh of meshes(style)) {
    const original = mesh.geometry;
    arrangeMesh(mesh, profile);
    original.dispose();
    if (profile.collapse) {
      const {index,attributes:{position}} = mesh.geometry;
      const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), keep = [];
      for (let t=0; t<index.count; t+=3) {
        const x = index.getX(t), y = index.getX(t+1), z = index.getX(t+2);
        a.fromBufferAttribute(position,x);
        b.fromBufferAttribute(position,y).sub(a);
        c.fromBufferAttribute(position,z).sub(a);
        if (b.cross(c).lengthSq() > 1e-22) keep.push(x,y,z);
      }
      if (!keep.length) throw Error('喷2发型未正确装配');
      mesh.geometry.setIndex(keep);
    }
  }
}

// Public rig names used by the portrait camera, editor and export template.
// These are aliases on the original bones, with no replacement skeleton.
const jointNames = {
  joint_root:'Skl_Root', hip:'Waist', spine1:'Spine_1', spine2:'Spine_2', chest:'Spine_3',
  neck:'Neck', head:'Head', shoulder:'Clavicle', arm1:'Arm_1', arm1sub:'Arm_1_sub',
  arm2:'Arm_2', arm2sub:'Arm_2_sub', hand:'Wrist', leg1:'Leg_1', leg1sub:'Leg_1_sub',
  leg2:'Leg_2', leg2sub:'Leg_2_sub', foot:'Ankle', toe:'Toe'
};
function editorJoint(name) {
  const base = name.replace(/_[LR]$/, '');
  return Object.hasOwn(jointNames,base) ? jointNames[base] + name.slice(base.length) : name;
}
const rad = THREE.MathUtils.degToRad;
export async function assemble(catalog, input) {
  const state = normalize(input, catalog);
  const avatar = avatarId(state);
  const asset = (section, key) => catalog[section].find(e => e.id === state[key]).variants?.[state.gender];
  const hair = asset('hair','hair'), hat = asset('headgear','headgear');
  const clothes = asset('clothes','outfit'), pants = asset('bottoms','bottom'), shoes = asset('shoes','shoes');
  const character = new THREE.Group();
  character.name = avatar;
  const jobs = [catalog.avatars.find(x => x.source === avatar), hair, hat, clothes, pants, shoes];
  const results = await Promise.allSettled([...jobs.map(entry => entry && load(entry)),image('body'),image('ink')]);
  try {
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    const [base,style,cap,shirt,bottom,pair,masks,ink] = results.map(r => r.value);
    const rig = base.children.find(node => node.name === avatar);
    character.add(rig);
    dispose(base);
    character.updateMatrixWorld(true);
    const bones = new Map();
    rig.traverse(node => { if (node.isBone) bones.set(node.name,node); });
    const head = bones.get('head');
    const face = meshes(rig);
    const body = face.find(mesh => mesh.name.startsWith(avatar + '__M_Body'));
    const hideEars = removeEars(body);
    const skin = coverBody(body.material, masks, [clothes.mask,pants.mask,shoes.mask]);
    skin.lid = face.find(mesh => mesh.material.name === 'M_Eyelid').material;
    body.userData.role = 'body';
    // Loader variants can use different tangent attributes on the lips. All
    // M_Body surfaces share the very same live skin map, including on Octolings.
    for (const mesh of face) {
      const mat = mesh.material;
      if (mat !== body.material && mat.name === body.material.name) {
        mat.map = body.material.map;
        mat.transparent = false;
        mat.depthWrite = true;
        mat.alphaTest = body.material.alphaTest;
        mat.needsUpdate = true;
      }
    }
    const eyeMesh = face.find(mesh => mesh.material.name === 'M_Eye');
    eyeMesh.name = 'Eye_Model__M_Eye';
    const eye = surface(eyeMesh.material);
    const isInk = material => material?.name.startsWith('M_TeamColor');
    const fit = catalog.headgear.find(entry => entry.id === state.headgear).fits.get(state.hair);
    fitHair(style, fit.profile);
    const depth = hairGradientMaps(style, isInk);
    const tints = [...(inkLayers.get(shirt) || [])];
    for (const [group, source] of [[face,avatar],[meshes(style),hair.source]]) {
      for (const material of new Set(group.map(obj => obj.material).filter(isInk))) {
        tints.push(pigment(material, catalog.ink[source], ink, depth.get(material)));
      }
    }
    wear(shirt,character,bones,false);
    wear(bottom,character,bones,false);
    wear(pair,character,bones,true);
    const hideHair = hairVisibility(style);
    attach(character,head,style,'Hair_Mount');
    const slot = cap && attach(character,head,cap,'Headgear_Mount');
    unifyRig(character,rig);
    const rules = headgearRules(catalog,state), key = headgearAdjustmentKey(catalog,state);
    const adjustHeadgear = saved => {
      const v = readHeadgearAdjustment(saved,key);
      hideEars(rules.hideEars || v[hideEarsIndex] === 1);
      hideHair(rules.hideHair || v[hideHairIndex] === 1);
      if (slot) {
        slot.position.set(v[0]/10,v[1]/10,v[2]/10);
        slot.rotation.set(rad(v[3]),rad(v[4]),rad(v[5]),'YXZ');
        slot.scale.setScalar(v[6]/100);
        // ManualBindSRT values use the native head joint's decimetre units.
        if (fit.placement) {
          const [sx,sy,sz,rx,ry,rz,x,y,z] = fit.placement;
          slot.position.add(new THREE.Vector3(x,y,z));
          slot.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(rx),rad(ry),rad(rz),'YXZ')));
          slot.scale.multiply(new THREE.Vector3(sx,sy,sz));
        }
      }
      character.updateMatrixWorld(true);
    };
    const rest = [...bones].map(([name,bone]) => ({name,bone,position:bone.position.clone(),
      quaternion:bone.quaternion.clone(),scale:bone.scale.clone()}));
    for (const {name,bone} of rest) bone.name = editorJoint(name);
    const model = {game:'spl2', character, rig, head, skin, eye, eyes:catalog.eyes, tints, state, rest,
      poses:catalog.poses[avatar], adjustHeadgear};
    adjustHeadgear(state.headgearAdjustment);
    tintCharacter(tints,state);
    setEye(model,state.eye);
    setSkinColor(skin,state.skinColor);
    return model;
  } catch (error) {
    dispose(character);
    for (const result of results) if (result.value?.isObject3D && !result.value.parent) dispose(result.value);
    throw error;
  }
}

// These are still frames from each avatar's own Player0x_anim archive.
export const previewPoses = [
  {id:'stand',label:'站立',group:'基础姿势'},
  {id:'plaza',label:'广场待机',group:'基础姿势'},
  {id:'brave',label:'自信站姿',group:'基础姿势'},
  {id:'chair',label:'坐姿',group:'基础姿势'}
];
export async function loadPreviewPose(id) {
  if (id === 'rest' || previewPoses.some(pose => pose.id === id)) return id;
  throw Error('喷2姿势不可用');
}
export function setPreviewPose(model, id, transition = false) {
  const pose = model.poses[id] || {};
  const changed = [];
  for (const {name,bone,position,quaternion,scale} of model.rest) {
    const target = pose[name];
    const start = transition && [bone.position.clone(),bone.quaternion.clone(),bone.scale.clone()];
    if (target) {
      bone.position.fromArray(target);
      bone.quaternion.fromArray(target,3).normalize();
      if (target.length > 7) bone.scale.fromArray(target,7);
      else bone.scale.set(1,1,1);
    } else {
      bone.position.copy(position); bone.quaternion.copy(quaternion); bone.scale.copy(scale);
    }
    if (start) changed.push([bone,start,[bone.position.clone(),bone.quaternion.clone(),bone.scale.clone()]]);
  }
  model.character.updateMatrixWorld(true);
  model.character.traverse(mesh => {
    if (mesh.isSkinnedMesh) { mesh.computeBoundingBox(); mesh.computeBoundingSphere(); }
  });
  if (transition) return t => {
    for (const [bone,from,to] of changed) {
      bone.position.lerpVectors(from[0],to[0],t);
      bone.quaternion.slerpQuaternions(from[1],to[1],t);
      bone.scale.lerpVectors(from[2],to[2],t);
    }
    model.character.updateMatrixWorld(true);
  };
}
export async function exportCharacter(model, pose) {
  const copy = clone(model.character);
  const animations = [];
  try {
    if (pose?.tracksFor) animations.push(...pose.tracksFor(copy));
    else if (pose && pose !== 'rest') {
      const tracks = [];
      for (const {bone,position,quaternion,scale} of model.rest) {
        const target = copy.getObjectByName(bone.name);
        target.position.copy(position);
        target.quaternion.copy(quaternion);
        target.scale.copy(scale);
        for (const field of ['position','quaternion','scale']) {
          const Track = field === 'quaternion' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
          tracks.push(new Track(target.uuid+'.'+field,[0,1],[...target[field],...bone[field]]));
        }
      }
      copy.updateMatrixWorld(true);
      animations.push(new THREE.AnimationClip('YY Current Pose',-1,tracks));
    }
    copy.userData = {game:'Splatoon 2', customization:{...model.state}};
    return await new GLTFExporter().parseAsync(copy, {binary:true,onlyVisible:true,maxTextureSize:4096,animations});
  } finally {
    copy.traverse(node => node.skeleton?.dispose());
  }
}
