import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from '../src/vendor/three/build/three.module.min.js';
import {frameDistance} from '../src/scene-builder/framing.mjs';

test('full framing keeps the foreground visible at oblique and overhead angles',()=>{
 const center=new Vector3(-3,.6,7);
 for(const size of [[.91,1.15,1.09],[4,1,.4],[.1,.8,2],[8,.2,7]].map(v=>new Vector3(...v)))
 for(const view of [[.25,.38,3.8],[1,2,1],[3,-1,2],[0,4,.01]].map(v=>new Vector3(...v).normalize()))
 for(const aspect of [.52,1,1.8,2.4])for(const fov of [12,34,90]){
  const camera=new PerspectiveCamera(fov,aspect,.01,2000);
  camera.position.copy(center).add(view);
  camera.lookAt(center);
  const distance=frameDistance(size,camera);
  camera.position.copy(center).addScaledVector(view,distance);
  camera.updateMatrixWorld(true);
  let coverage=0;
  for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
   const corner=new Vector3(x,y,z).multiply(size).add(center).project(camera);
   coverage=Math.max(coverage,Math.abs(corner.x),Math.abs(corner.y));
   assert.ok(Math.abs(corner.z)<1);
  }
  assert.ok(coverage<.9 && coverage>.8, String(coverage));
 }
});
