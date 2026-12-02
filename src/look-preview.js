import {loadingFailure} from './loading-failure.js?v=69a02a24ac31';
import {lookAction} from './look-state.js?v=c019e1ae2f6c';
import {createWeaponMount} from './pose-weapons.js?v=e90b1a37dd74';
import * as THREE from './vendor/three/build/three.module.min.js';
import {OrbitControls} from './vendor/three/examples/jsm/controls/OrbitControls.js';
import {capturePng} from './customizer-png.js?v=39fec9bfe480';

export function createLookPreview(stage, assetsFor, {interactive=false}={}){
  const status=stage.querySelector('[role="status"]');
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera();
  scene.add(new THREE.HemisphereLight(0xffffff,0x6f737e,2.6));
  const key=new THREE.DirectionalLight(0xffffff,2.5);
  const fill=new THREE.DirectionalLight(0xaabfff,1.2);
  key.position.set(3,5,5);fill.position.set(-3,2,-3);scene.add(key,fill);

  const reset=stage.querySelector('#look-reset'), dice=stage.querySelector('#look-dice');
  const weaponMount=createWeaponMount();
  let renderer, controls, current, bounds, request=0;
  function setActionState(resetDisabled=true,diceDisabled=true) {
    if(reset)reset.disabled=resetDisabled;
    if(dice)dice.disabled=diceDisabled;
  }
  async function setPose(id, weapon=''){
    const entry=current, ticket=++request;
    setActionState();
    weaponMount.clear();
    try {
      const data=await entry.core.loadPreviewPose(id);
      if(ticket!==request)return;
      entry.core.setPreviewPose(entry.model,data);
      entry.pose=id;
      status.textContent='';
      try{
        await weaponMount.set(entry.model,id,weapon);
      }catch{
        if(ticket===request)status.textContent=loadingFailure('武器加载失败。');
      }
      if(ticket!==request)return;
      entry.weapon=weaponMount.equipped;
      updateBounds(entry.character);
      return status.textContent==='';
    }catch{
      if(ticket===request){
        entry.weapon='';
        updateBounds(entry.character);
        status.textContent=loadingFailure('姿势加载失败。');
      }
    }finally{
      if(ticket===request)setActionState(entry.pose===entry.saved.pose&&entry.weapon===entry.saved.weapon,!entry.core.previewPoses.length);
    }
  }
  if(reset)reset.onclick=()=>{
    if(current)setPose(current.saved.pose,current.saved.weapon);
  };
  if(dice)dice.onclick=()=>{
    if(!current)return;
    const choices=current.core.previewPoses.filter(p=>p.id!==current.pose);
    if(choices.length)setPose(choices[Math.floor(Math.random()*choices.length)].id);
  };
  function updateBounds(character){
    bounds=new THREE.Box3().setFromObject(character,true);
    if(bounds.isEmpty()){
      bounds=null;
      status.textContent=loadingFailure('搭配预览加载失败。');
      return;
    }
    if(controls){
      bounds.getCenter(controls.target);
      const center=controls.target;
      camera.position.set(center.x,center.y,bounds.max.z+3);
      camera.zoom=1;
      controls.update();
    }
    draw();
  }
  function frame(lens,width,height,orbit=false){
    const size=bounds.getSize(new THREE.Vector3()), center=bounds.getCenter(new THREE.Vector3());
    const aspect=width/height;
    const span=orbit ? Math.hypot(size.x,size.z) : size.x;
    const halfHeight=Math.max(size.y,span/aspect)*.56;
    lens.left=-halfHeight*aspect;lens.right=halfHeight*aspect;
    lens.top=halfHeight;lens.bottom=-halfHeight;
    if(!orbit){
      lens.position.set(center.x,center.y,bounds.max.z+3);
      lens.lookAt(center);
    }
    lens.updateProjectionMatrix();
  }
  function render(){
    if(renderer&&bounds)renderer.render(scene,camera);
  }
  function draw(){
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!renderer||!bounds||!width||!height)return;
    frame(camera,width,height,interactive);
    renderer.setSize(width,height,false);render();
    renderer.domElement.hidden=false;
  }
  async function capture(){
    const entry=current;
    if(!entry||!renderer||!bounds)throw Error('Look preview is not ready');
    if(entry.pose!==entry.saved.pose||entry.weapon!==entry.saved.weapon||status.textContent){
      const ready=await setPose(entry.saved.pose,entry.saved.weapon);
      if(!ready||entry!==current)throw Error('Look preview changed');
    }
    const width=1152,height=1440;
    const lens=new THREE.OrthographicCamera();
    frame(lens,width,height);
    const ratio=renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(width,height,false);
    try{
      return await capturePng(renderer,scene,lens,true);
    }finally{
      if(entry===current&&renderer){
        renderer.setPixelRatio(ratio);
        draw();
      }
    }
  }
  const resize=new ResizeObserver(draw);
  function releaseModel(){
    setActionState();
    weaponMount.clear();
    if(!current)return;
    scene.remove(current.character);current.dispose(current.character);
    current=bounds=null;
  }
  function stop(){
    ++request;
    releaseModel();
    resize.disconnect();
    controls?.dispose();
    controls=undefined;
    if(renderer){
      renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();renderer=null;
    }
  }
  async function show(look){
    const ticket=++request;
    releaseModel();
    if(renderer)renderer.domElement.hidden=true;
    status.textContent=look?'正在加载预览…':'暂无搭配可预览。';
    if(!look)return;
    try{
      const {core,catalog}=await assetsFor(look.game);
      if(ticket!==request)return;
      const state=core.normalize(core.restoreSkinSave(look.state)||look.state,catalog);
      const model=await core.assemble(catalog,state);
      const {character}=model;
      if(ticket!==request){core.dispose(character);return;}
      const saved=lookAction(look.state,core.previewPoses);
      current={model,core,character,saved,pose:'rest',weapon:'',dispose:core.dispose};
      scene.add(character);
      if(!renderer){
        renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
        renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        renderer.outputColorSpace=THREE.SRGBColorSpace;
        renderer.toneMapping=THREE.LinearToneMapping;
        renderer.domElement.setAttribute('role','img');
        renderer.domElement.setAttribute('aria-label','角色预览');
        renderer.domElement.hidden=true;
        stage.prepend(renderer.domElement);
        if(interactive){
          renderer.domElement.tabIndex=0;
          renderer.domElement.setAttribute('aria-label','角色三维预览，拖动旋转、滚轮或双指缩放，也可使用方向键平移');
          controls=new OrbitControls(camera,renderer.domElement);
          controls.minZoom=.6;controls.maxZoom=2.5;
          controls.listenToKeyEvents(renderer.domElement);
          controls.addEventListener('change',render);
        }
        resize.observe(stage);
      }
      return await setPose(saved.pose,saved.weapon);
    }catch{
      if(ticket!==request)return;
      releaseModel();
      status.textContent=loadingFailure('搭配预览加载失败。');
    }
  }
  return {show,stop,capture};
}
