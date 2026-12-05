import {capturePng} from './customizer-png.js?v=39fec9bfe480';
import * as THREE from './vendor/three/build/three.module.min.js';
import {clone} from './vendor/three/examples/jsm/utils/SkeletonUtils.js';
import {restoreExportPose, setPreviewPose, loadPreviewPose} from './customizer-spl3-poses.js?v=2cc0602d0e25';

const resolution = 1024;

// Offsets in character-facing coordinates, in the same units as the avatar rig.
const expressions = {
  neutral: {},
  smile: {corner:[.022,.027,0], cheek:[.004,.011,0], brow:[0,.007,0]},
  squint: {corner:[.023,.031,0], cheek:[.004,.013,0], brow:[0,-.004,0]},
  pout: {corner:[-.029,-.006,.014], cheek:[.012,.004,.008], brow:[-.006,-.009,0]},
  brow: {leftBrow:[0,.034,0], rightBrow:[0,-.010,0], leftCorner:[.013,.012,0]}
};

const eyelidFills = new WeakMap();
function closedEyeFill(eye, face, centers) {
  const existing = eyelidFills.get(eye);
  if (existing) return existing;
  const fill = eye.clone(false);
  fill.name = 'PhotoEyelidSkin';
  fill.userData = {};
  fill.geometry = eye.geometry.clone();
  fill.material = face.material;
  const facePosition = face.geometry.attributes.position;
  const faceUV = face.geometry.attributes.uv;
  const {position, uv} = fill.geometry.attributes;
  const point = new THREE.Vector3();
  const texture = face.material.map;
  const sample = document.createElement('canvas');
  sample.width = sample.height = 256;
  const ctx = sample.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(texture.image, 0, 0, 256, 256);
  const texels = ctx.getImageData(0, 0, 256, 256).data;
  const candidateUV = new THREE.Vector2();
  const cheekUVs = centers.map(({center,span}) => {
    const cheek = center.clone().add(new THREE.Vector3(0, -span.y * 1.13, 0));
    let closest = Infinity, index = 0;
    for (let i = 0; i < facePosition.count; i++) {
      texture.transformUv(candidateUV.fromBufferAttribute(faceUV, i));
      const x = THREE.MathUtils.clamp(Math.floor(candidateUV.x * 256), 0, 255);
      const y = THREE.MathUtils.clamp(Math.floor(candidateUV.y * 256), 0, 255);
      const pixel = (y * 256 + x) * 4;
      if (texels[pixel] <= texels[pixel + 1] + 4 || texels[pixel] <= texels[pixel + 2] + 8 || texels[pixel + 3] < 224) continue;
      const distance = point.fromBufferAttribute(facePosition, i).distanceToSquared(cheek);
      if (distance < closest) { closest = distance; index = i; }
    }
    return [faceUV.getX(index), faceUV.getY(index)];
  });
  for (let i = 0; i < position.count; i++) {
    const side = position.getX(i) < 0 ? 0 : 1;
    const {center} = centers[side];
    position.setXYZ(i, center.x + (position.getX(i) - center.x) * 1.21,
      center.y + (position.getY(i) - center.y) * 1.15, position.getZ(i) - .008);
    uv.setXY(i, ...cheekUVs[side]);
  }
  fill.visible = false;
  eye.parent.add(fill);
  eyelidFills.set(eye, fill);
  return fill;
}

function squintEyes(character) {
  const tracks = [];
  const eyes = character.getObjectByName('Eye_Model__M_Eye');
  let faceMesh;
  character.traverse(mesh => { if (mesh.userData.role === 'face' && mesh.isMesh) faceMesh = mesh; });
  if (!eyes?.isMesh || !faceMesh) return () => {};
  const eyePosition = eyes.geometry.attributes.position;
  const centers = [-1, 1].map(side => {
    const bounds = new THREE.Box3();
    for (let i = 0; i < eyePosition.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(eyePosition, i);
      if (Math.sign(point.x) === side) bounds.expandByPoint(point);
    }
    return {center:bounds.getCenter(new THREE.Vector3()), span:bounds.getSize(new THREE.Vector3())};
  });
  character.traverse(mesh => {
    if (!mesh.isMesh) return;
    const face = /^(face|faceNoEars)$/.test(mesh.userData.role);
    const eye = /^(Eye_Model|Eyelids_Model)__/.test(mesh.name);
    if (!face && !eye) return;
    const position = mesh.geometry.attributes.position;
    const base = position.array.slice();
    const closed = base.slice();
    for (let i = 0; i < base.length; i += 3) {
      const {center,span} = centers[base[i] < 0 ? 0 : 1];
      if (!span.x || !span.y) continue;
      const x = (base[i] - center.x) / span.x;
      const y = base[i + 1] - center.y;
      const curve = Math.max(0, 1 - 4 * x * x) * span.y * .22;
      const influence = face
        ? (1 - THREE.MathUtils.smoothstep(Math.abs(x), .26, .86))
          * (1 - THREE.MathUtils.smoothstep(Math.abs(y), span.y * .33, span.y * .92))
          * THREE.MathUtils.smoothstep(base[i + 2], .10, .17)
        : 1;
      closed[i + 1] += influence * (curve - y * (face ? .62 : .86));
      if (eye) closed[i + 2] += span.y * .09;
    }
    tracks.push({position, base, closed});
  });
  const eyeColor = eyes.material.color.clone();
  let closed = false;
  let lidSkin;
  return next => {
    if (closed === next) return;
    closed = next;
    lidSkin ??= closedEyeFill(eyes, faceMesh, centers);
    lidSkin.visible = closed;
    eyes.material.color.copy(eyeColor).multiplyScalar(closed ? .035 : 1);
    for (const track of tracks) {
      track.position.array.set(closed ? track.closed : track.base);
      track.position.needsUpdate = true;
    }
  };
}

function facialControls(character) {
  const tracked = [];
  const squint = squintEyes(character);
  character.traverse(object => {
    if (!object.isBone) return;
    // The separate eyebrow armature receives a numeric suffix from GLTFLoader.
    const match = /^(Mouth_Corner|Head_Cheek|Head_Eyeblow)_([LR])(?:_\d+)?$/.exec(object.name);
    if (!match) return;
    const part = {Mouth_Corner:'corner', Head_Cheek:'cheek', Head_Eyeblow:'brow'}[match[1]];
    const side = match[2] === 'L' ? 'left' : 'right';
    tracked.push({bone:object, start:object.position.clone(), part, side});
  });
  return expression => {
    const settings = expressions[expression] || expressions.neutral;
    squint(expression === 'squint');
    for (const {bone, start, part, side} of tracked) {
      bone.position.copy(start);
      const offset = settings[side + part[0].toUpperCase() + part.slice(1)] || settings[part];
      if (!offset) continue;
      const [out, up, forward] = offset;
      const world = bone.parent.localToWorld(start.clone());
      world.add(new THREE.Vector3(side === 'left' ? out : -out, up, forward));
      bone.position.copy(bone.parent.worldToLocal(world));
    }
    character.updateMatrixWorld(true);
  };
}

function portraitCameras(character) {
  const eyes = character.getObjectByProperty('name', 'Eye_Model__M_Eye');
  const face = new THREE.Box3().setFromObject(eyes, true).getCenter(new THREE.Vector3());
  const vertex = new THREE.Vector3();
  let top = face.y, halfWidth = 0;
  character.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      top = Math.max(top, vertex.y);
      if (vertex.y >= face.y - .06) halfWidth = Math.max(halfWidth, Math.abs(vertex.x - face.x));
    }
  });
  function cameraAbove(bone, margin) {
    const bottom = character.getObjectByName(bone).getWorldPosition(vertex).y - margin;
    const span = Math.max((top - bottom) / .91, 2 * halfWidth / .94);
    const middle = top + span * .07 - span / 2;
    const camera = new THREE.OrthographicCamera(-span/2, span/2, span/2, -span/2, .01, 12);
    camera.position.set(face.x, middle, face.z + 4);
    camera.lookAt(face.x, middle, face.z);
    return camera;
  }
  return {head:cameraAbove('Neck', .065), bust:cameraAbove('Waist', .085)};
}

function actionCamera(character,standCameras,framing,settings) {
  const {yaw,pitch,zoom,panX,panY}=settings;
  const az=THREE.MathUtils.degToRad(yaw),el=THREE.MathUtils.degToRad(pitch);
  const direction=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
  const right=new THREE.Vector3(Math.cos(az),0,-Math.sin(az));
  const up=direction.clone().cross(right);
  const eye=character.getObjectByName('Eye_Model__M_Eye');
  const face=new THREE.Box3().setFromObject(eye,true).getCenter(new THREE.Vector3());
  const headRadius=standCameras.head.top;
  let center=face.clone().addScaledVector(up,headRadius*.10), span=headRadius*2;
  if(framing==='bust') {
    let left=-headRadius,top=headRadius*1.10,bottom=-headRadius*.85,rgt=headRadius;
    character.traverse(bone=>{
      if(!bone.isBone || !/^(Waist|Spine\w*|Neck|Arm\w*|Hand\w*|Wrist\w*|Elbow\w*)(?:_[LR])?$/.test(bone.name))return;
      const point=bone.getWorldPosition(new THREE.Vector3()).sub(face);
      const x=point.dot(right),y=point.dot(up),pad=headRadius*.12;
      left=Math.min(left,x-pad);rgt=Math.max(rgt,x+pad);
      top=Math.max(top,y+pad);bottom=Math.min(bottom,y-pad);
    });
    span=Math.max(rgt-left,top-bottom)*1.08;
    center=face.clone().addScaledVector(right,(rgt+left)/2).addScaledVector(up,(top+bottom)/2);
  }
  span/=zoom;
  center.addScaledVector(right,-panX*span).addScaledVector(up,panY*span);
  const camera=new THREE.OrthographicCamera(-span/2,span/2,span/2,-span/2,.01,18);
  camera.up.copy(up);camera.position.copy(center).addScaledVector(direction,6);camera.lookAt(center);camera.updateMatrixWorld();
  return camera;
}

export function framedPng(renderer, scene, camera, restore, transparent=false, width=resolution, height=resolution) {
  const size = renderer.getSize(new THREE.Vector2());
  const ratio = renderer.getPixelRatio();
  try {
    renderer.setDrawingBufferSize(width, height, 1);
    return capturePng(renderer,scene,camera,transparent);
  } finally {
    renderer.setDrawingBufferSize(size.x, size.y, ratio);
    restore();
  }
}
const squarePng=framedPng;

export async function openPortrait({model, renderer, sourceScene, render, gameName, currentPose, poses, camera:editorCamera, initialShot}) {
  const dialog = document.querySelector('#portrait-dialog');
  const image = dialog.querySelector('img');
  const save = dialog.querySelector('[download]');
  const useAvatar = dialog.querySelector('[data-book-avatar]');
  const message = dialog.querySelector('[role=status]');
  const expression = dialog.querySelector('[name=expression]');
  const background = dialog.querySelector('[type=color]');
  if(initialShot){
    const faces=['neutral','smile','pout','brow'];
    if(/^[0-3]$/.test(initialShot.get('face')||''))expression.value=faces[Number(initialShot.get('face'))];
    const paper=initialShot.get('paper');
    if(/^#[0-9a-f]{6}$/i.test(paper||''))background.value=paper;
  }
  const events = new AbortController();
  const {signal} = events;
  const scene = new THREE.Scene();
  const poseSelect=dialog.querySelector('[name=photoPose]'), tools=dialog.querySelector('.portrait-pose-tools');
  const view=dialog.querySelector('.portrait-preview'), roll=dialog.querySelector('[data-roll]');
  const ranges=Object.fromEntries(['yaw','pitch','zoom'].map(key=>[key,dialog.querySelector('[name='+key+']')]));
  const posed=()=>dialog.querySelector('[name=shot]:checked').value==='pose';
  const dir=editorCamera.getWorldDirection(new THREE.Vector3()).negate();
  const initialYaw=Math.round(THREE.MathUtils.radToDeg(Math.atan2(dir.x,dir.z)));
  const initialPitch=Math.round(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(dir.y,-1,1))));
  let character, cameraBase, puppet, applyExpression, poseKey, photoURL, frame=0, revision=0;
  let panX=0,panY=0,drag=null;
  function centerFrame(){ranges.yaw.value=initialYaw;ranges.pitch.value=initialPitch;ranges.zoom.value=100;panX=panY=0;}
  centerFrame();
  const groups=new Map();
  poseSelect.replaceChildren(new Option('初始姿势','rest'));
  for(const pose of poses) {
    if(pose.id==='rest')continue;
    if(!groups.has(pose.group)){const group=document.createElement('optgroup');group.label=pose.group||'姿势';groups.set(pose.group,group);poseSelect.append(group);}
    groups.get(pose.group).append(new Option(pose.label||pose.id,pose.id));
  }
  poseSelect.value=currentPose||'rest';
  if(poseSelect.selectedIndex<0)poseSelect.value='rest';
  dialog.querySelector('[name=shot][value='+(initialShot||currentPose&&currentPose!=='rest'&&currentPose!=='stand'?'pose':'front')+']').checked=true;
  function changeMode(){tools.hidden=!posed();view.classList.toggle('free-framing',posed());}
  changeMode();
  let finish;
  const closed = new Promise(resolve => { finish = resolve; });
  const reset = () => {
    if (useAvatar) useAvatar.disabled = true;
    save.removeAttribute('href');
    save.setAttribute('aria-disabled','true');
  };
  function update() {
    const ticket = ++revision;
    reset();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(async () => {
      try {
        const framing = dialog.querySelector('[name=framing]:checked');
        const active=posed(), next=active?poseSelect.value:'stand';
        if(poseKey!==next) {
          const data=await loadPreviewPose(next);
          if(signal.aborted || ticket!==revision)return;
          if(applyExpression)applyExpression('neutral');
          setPreviewPose(puppet,data);
          applyExpression=facialControls(character);poseKey=next;
        }
        applyExpression(expression.value);
        scene.background.set(background.value);
        const camera=active?actionCamera(character,cameraBase,framing.value,{
          yaw:+ranges.yaw.value,pitch:+ranges.pitch.value,zoom:+ranges.zoom.value/100,panX,panY
        }):cameraBase[framing.value];
        const blob=await squarePng(renderer,scene,camera,render);
        if (signal.aborted || ticket !== revision) return;
        const previous = photoURL;
        photoURL = URL.createObjectURL(blob);
        image.src = save.href = photoURL;
        image.hidden = false;
        save.download = [gameName, model.state.species === 'squid' ? '鱿鱼' : '章鱼',
          framing.value === 'head' ? '头像' : '半身照', expression.selectedOptions[0].text].join('-') + '.png';
        save.removeAttribute('aria-disabled');
        if (useAvatar) useAvatar.disabled = false;
        message.textContent = '';
        if (previous) URL.revokeObjectURL(previous);
      } catch {
        if (signal.aborted || ticket !== revision) return;
        image.hidden = true;
        message.textContent = '照片生成失败，请关闭后重试。';
      }
    });
  }
  useAvatar?.addEventListener('click', async () => {
    const ticket = revision;
    try {
      await image.decode();
      if (signal.aborted || ticket !== revision) return;
      const thumb = document.createElement('canvas');
      thumb.width = thumb.height = 128;
      const ctx = thumb.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image,0,0,128,128);
      localStorage.setItem('ink-board-avatar', thumb.toDataURL('image/png'));
      localStorage.removeItem('ink-board-recipe');
      location.assign(new URL('./guestbook.html',import.meta.url));
    } catch { message.textContent = '头像保存失败，请重试。'; }
  }, {signal});
  reset();
  image.hidden = true;
  message.textContent = '正在取景…';
  dialog.addEventListener('close', () => {
    events.abort();
    cancelAnimationFrame(frame);
    image.removeAttribute('src');
    reset();
    if (photoURL) URL.revokeObjectURL(photoURL);
    // Skeletons belong to the copy. Materials and geometry belong to the editor.
    character?.traverse(object => object.skeleton?.dispose());
    finish();
  }, {once:true});
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close(), {signal});
  renderer.domElement.addEventListener('webglcontextlost', () => dialog.close(), {signal});
  dialog.showModal();
  async function prepare() {
    try {
      const standing = await loadPreviewPose('stand');
      if (signal.aborted) return;
      character = clone(model.character);
      restoreExportPose(model, character);
      puppet={character,state:model.state,game:model.game};setPreviewPose(puppet,standing);poseKey='stand';
      scene.add(character);
      sourceScene.children.filter(object => object.isLight).forEach(light => scene.add(light.clone()));
      scene.background = new THREE.Color();
      applyExpression = facialControls(character);
      cameraBase = portraitCameras(character);
      dialog.addEventListener('input',()=>{changeMode();update();},{signal});
      roll.addEventListener('click',()=>{
        const choices=poses.filter(p=>p.id!==poseSelect.value && p.id!=='rest');
        if(choices.length){poseSelect.value=choices[Math.floor(Math.random()*choices.length)].id;update();}
      },{signal});
      dialog.querySelector('[data-center]').addEventListener('click',()=>{centerFrame();update();},{signal});
      view.addEventListener('pointerdown',e=>{
        if(!posed()||e.button!==0)return;
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:panX,py:panY};
        view.setPointerCapture(e.pointerId);
      },{signal});
      view.addEventListener('pointermove',e=>{
        if(!drag||drag.id!==e.pointerId)return;
        const w=view.getBoundingClientRect().width||1;
        panX=THREE.MathUtils.clamp(drag.px+(e.clientX-drag.x)/w,-1,1);
        panY=THREE.MathUtils.clamp(drag.py+(e.clientY-drag.y)/w,-1,1);update();
      },{signal});
      view.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
      view.addEventListener('keydown',e=>{
        if(!posed()||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
        e.preventDefault();
        panX=THREE.MathUtils.clamp(panX+({ArrowLeft:-.025,ArrowRight:.025}[e.key]||0),-1,1);
        panY=THREE.MathUtils.clamp(panY+({ArrowUp:-.025,ArrowDown:.025}[e.key]||0),-1,1);update();
      },{signal});
      update();
    } catch {
      if (!signal.aborted) message.textContent = '角色取景失败，请关闭后重试。';
    }
  }
  prepare();
  await closed;
}

export {facialControls, portraitCameras, actionCamera, squarePng};
