import {viewerEyeMaterials} from './npc-eyes.mjs';
function flash(curve, frame) {
  const {frames, keys}=curve;
  let i=0;
  while(i+1<frames.length && frame>=frames[i+1]) i++;
  const t=i+1<frames.length?(frame-frames[i])/(frames[i+1]-frames[i]):0;
  const [a,b,c,d]=keys.slice(4*i,4*i+4);
  return a+t*(b+t*(c+t*d));
}
export function mountMotion(viewer,signal,clips) {
  if(signal.aborted || !viewer.model)return;
  const controls=document.createElement('div'),select=document.createElement('select'),frame=document.createElement('input'),play=document.createElement('button');
  const language=(new URL(location.href).searchParams.get('lang')||document.documentElement.lang||'zh').slice(0,2);
  const labels=({zh:['动作','帧','播放','暂停','休眠','跳跃','行走','警戒'],en:['Action','Frame','Play','Pause','Sleep','Jump','Walk','Warning'],ja:['モーション','フレーム','再生','一時停止','待機','ジャンプ','歩行','警戒'],ko:['동작','프레임','재생','일시 정지','대기','점프','걷기','경계']})[language]||['Action','Frame','Play','Pause','Sleep','Jump','Walk','Warning'];
  select.setAttribute('aria-label',labels[0]);frame.setAttribute('aria-label',labels[1]);frame.type='range';frame.min=0;frame.step=1;frame.style.width='5rem';play.type='button';
  ['Sleep','Jump','Walk','Warning'].forEach((name,i)=>{if(viewer.availableAnimations.includes(name))select.add(new Option(labels[4+i],name));});
  controls.id='spl2-bomb-motion';controls.style.cssText='pointer-events:auto;display:inline-flex;align-items:center;gap:.45rem;flex-wrap:wrap';controls.append(select,frame,play);document.querySelector('#model-title').after(controls);
  const materials=[...viewerEyeMaterials(viewer)].filter(m=>m.userData?.spl2WarningCurve);
  const facade=viewer.model.materials[0];let raf=0;
  function draw() {
    const f=Math.min(clips[select.value].frames,Math.max(0,viewer.currentTime*60));
    frame.value=Math.round(f);play.textContent=viewer.paused?labels[2]:labels[3];
    for(const m of materials){const strength=select.value==='Warning'?flash(m.userData.spl2WarningCurve,f):0;
      if(m.emissiveIntensity!==strength){m.emissiveIntensity=strength;facade.setDoubleSided(facade.getDoubleSided());}}
  }
  function update(){draw();if(!viewer.paused)raf=requestAnimationFrame(update);}
  function choose(){cancelAnimationFrame(raf);viewer.pause();viewer.animationCrossfadeDuration=0;viewer.animationName=select.value;viewer.currentTime=0;frame.max=clips[select.value].frames;draw();}
  select.onchange=choose;
  frame.oninput=()=>{const desired=Number(frame.value);viewer.pause();viewer.currentTime=desired/60;draw();};
  play.onclick=()=>{cancelAnimationFrame(raf);if(viewer.paused){if(Number(frame.value)>=Number(frame.max))viewer.currentTime=0;viewer.play({repetitions:clips[select.value].loops?Infinity:1});}else viewer.pause();update();};
  viewer.addEventListener('finished',draw,{signal});
  signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);controls.remove();},{once:true});choose();
}
export function restPose(T,asset){
  const sleep=asset.animations.find(a=>a.name==='Sleep');
  if(!sleep)return;
  const mixer=new T.AnimationMixer(asset.scene);
  mixer.clipAction(sleep).play();mixer.setTime(0);
}
