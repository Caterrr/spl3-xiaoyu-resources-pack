import {loadingFailure} from './loading-failure.js?v=69a02a24ac31';
import {lookAction} from './look-state.js?v=2325b638f3a0';
import {createWeaponMount} from './pose-weapons.js?v=83118b594dc1';
import * as THREE from './vendor/three/build/three.module.min.js';

export function createLookPreview(stage, assetsFor){
  const status=stage.querySelector('[role="status"]');
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera();
  scene.add(new THREE.HemisphereLight(0xffffff,0x6f737e,2.6));
  const key=new THREE.DirectionalLight(0xffffff,2.5);
  const fill=new THREE.DirectionalLight(0xaabfff,1.2);
  key.position.set(3,5,5);fill.position.set(-3,2,-3);scene.add(key,fill);

  const reset=stage.querySelector('#look-reset'), dice=stage.querySelector('#look-dice');
  const weaponMount=createWeaponMount();
  let renderer, current, bounds, request=0;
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
    draw();
  }
  function draw(){
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!renderer||!bounds||!width||!height)return;
    const size=bounds.getSize(new THREE.Vector3()), center=bounds.getCenter(new THREE.Vector3());
    const aspect=width/height;
    const halfHeight=Math.max(size.y,size.x/aspect)*.56;
    camera.left=-halfHeight*aspect;camera.right=halfHeight*aspect;
    camera.top=halfHeight;camera.bottom=-halfHeight;
    camera.position.set(center.x,center.y,bounds.max.z+3);
    camera.lookAt(center);camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);renderer.render(scene,camera);
    renderer.domElement.hidden=false;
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
        resize.observe(stage);
      }
      await setPose(saved.pose,saved.weapon);
    }catch{
      if(ticket!==request)return;
      releaseModel();
      status.textContent=loadingFailure('搭配预览加载失败。');
    }
  }
  return {show,stop};
}
