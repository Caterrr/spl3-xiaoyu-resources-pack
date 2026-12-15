import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,PerspectiveCamera} from '../src/vendor/three/build/three.module.min.js';
import {createGaze} from '../src/scene-builder/gaze.mjs';
import {actor,normalizeProject,project} from '../src/scene-builder/project.mjs';

function pair(fish=false){
 const geometry=new BufferGeometry(),xyz=[],uv=[],indexes=[];
 for(const side of [0,1]){
  const i=xyz.length/3;
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   xyz.push((side?1:-1)*.15+x*.08,-y*.08,0);
   uv.push(...(fish?[(side?328:238)/384+x*.05,(side?53:51)/384+y*.05]:[.5+x*.25,.5+y*.25]));
  }
  indexes.push(i,i+1,i+2,i,i+2,i+3);
 }
 geometry.setAttribute('position',new Float32BufferAttribute(xyz,3));
 geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));geometry.setIndex(indexes);
 const mesh=new Mesh(geometry,new MeshBasicMaterial());
 if(fish)mesh.material.name='0732_M_AMB010other';
 else mesh.userData.role='eye';
 return mesh;
}
for(const fish of [false,true])test('Independent pupil drag, adjustment and reset '+(fish?'on Fresh Fish':'on avatar'),()=>{
 const obj=new Group(),face=pair();obj.add(face);
 const mesh=fish?pair(true):face;if(fish)obj.add(mesh);
 const cam=new PerspectiveCamera(35,1,.01,50);cam.position.z=3;cam.updateMatrixWorld();
 const gaze=createGaze(obj),[r,l]=gaze.controls;
 const hit=c=>c.project(cam,640,640),a=hit(l),b=hit(r);
 const original=Array.from(mesh.geometry.attributes.uv.array);
 const edits={Gaze_L:a.drag(120,0)};
 gaze.apply(edits);
 const moved=hit(l).at[0];assert(moved>a.at[0]);assert.deepEqual(hit(r).at,b.at);
 if(fish)assert.equal(face.geometry.attributes.uv.getX(0),.25);
 gaze.apply({Gaze_L:edits.Gaze_L.map(v=>v*.5)});
 assert(hit(l).at[0]>a.at[0]&&hit(l).at[0]<moved);
 gaze.apply({Gaze_R:b.drag(0,-40)});
 assert(hit(r).at[1]<b.at[1]);assert.deepEqual(hit(l).at,a.at);
 gaze.apply();assert.deepEqual(Array.from(mesh.geometry.attributes.uv.array),original);
});
test('Gaze follows the selected actor and its own saved pose',()=>{
 const p=project(),a=p.actors[0];p.actors.push(actor('raiders','Second'));
 a.joints.Gaze_R=[.5,-.2,0];
 p.animation={keys:[{poses:{[a.id]:{joints:a.joints}}}]};
 const copy=normalizeProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(copy.actors[0].joints,a.joints);assert.deepEqual(copy.actors[1].joints,{});
 assert.deepEqual(copy.animation.keys[0].poses[a.id].joints,a.joints);
});
