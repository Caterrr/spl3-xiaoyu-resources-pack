import {loadingFailure} from './loading-failure.js?v=69a02a24ac31';
import * as THREE from './vendor/three/build/three.module.min.js';

export function createLookPreview(stage, assetsFor){
  const status=stage.querySelector('[role="status"]');
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera();
  scene.add(new THREE.HemisphereLight(0xffffff,0x6f737e,2.6));
  const key=new THREE.DirectionalLight(0xffffff,2.5);
  const fill=new THREE.DirectionalLight(0xaabfff,1.2);
  key.position.set(3,5,5);fill.position.set(-3,2,-3);scene.add(key,fill);

  let renderer, current, bounds, request=0;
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
      // Assemble a separate character in its bind pose, including all visible gear.
      const {character}=await core.assemble(catalog,state);
      if(ticket!==request){core.dispose(character);return;}
      current={character,dispose:core.dispose};
      scene.add(character);
      bounds=new THREE.Box3().setFromObject(character,true);
      if(bounds.isEmpty())throw Error('预览范围为空');
      if(!renderer){
        renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
        renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        renderer.outputColorSpace=THREE.SRGBColorSpace;
        renderer.toneMapping=THREE.LinearToneMapping;
        renderer.domElement.setAttribute('role','img');
        renderer.domElement.setAttribute('aria-label','全身 T 姿势预览');
        renderer.domElement.hidden=true;
        stage.prepend(renderer.domElement);
        resize.observe(stage);
      }
      draw();status.textContent='';
    }catch{
      if(ticket!==request)return;
      releaseModel();
      status.textContent=loadingFailure('搭配预览加载失败。');
    }
  }
  return {show,stop};
}
