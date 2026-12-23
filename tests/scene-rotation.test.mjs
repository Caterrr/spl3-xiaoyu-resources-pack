import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Bone,Euler,Quaternion,Vector3} from '../src/vendor/three/build/three.module.min.js';
import {rotationRings,screenRing,pickRing,ringDrag,rotateJoint} from '../src/scene-builder/rotation-rings.mjs';
import {project,normalizeProject} from '../src/scene-builder/project.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const ringSet=(q=new Quaternion())=>rotationRings([160,140],q,50,[[166,85],[155,170]],320,280);

test('the default dial turns around the screen normal regardless of the bone and camera frames',()=>{
 for(let i=0;i<21;i++){
  const frame=new Quaternion().setFromEuler(new Euler(i/3,i/5,-i/8));
  const ring=screenRing([125,110],frame,63,[[188,110]]);
  close(ring.unit.clone().applyQuaternion(frame).distanceTo(new Vector3(0,0,1)),0);
  assert.notDeepEqual(ring.grip,[188,110]);
  const sample=i=>[125+63*Math.cos(i*Math.PI/32),110-63*Math.sin(i*Math.PI/32)];
  for(let i=0;i<64;i++)assert.equal(pickRing([ring],sample(i),false),ring);
  assert.equal(pickRing([ring],[207,110],true),ring);
  assert.equal(pickRing([ring],[207,110],false),null);
  assert.equal(pickRing([ring],ring.center,true),null);
  const turn=ringDrag(ring,sample(0));
  for(let j=1;j<=64;j++)close(turn(sample(j)),j*Math.PI/32);
  close(turn(sample(48)),1.5*Math.PI);
 }
});

test('crossing the dial centre pauses rotation and never adds a half turn',()=>{
 const ring=screenRing([90,90],new Quaternion(),60);
 const turn=ringDrag(ring,[150,90]);
 close(turn([90,30]),Math.PI/2);
 close(turn([88,94]),Math.PI/2);
 close(turn([90,150]),Math.PI/2);
 close(turn([90,30]),Math.PI/2);
 close(turn([150,90]),0);
});

test('X, Y and Z remain individually accessible on touch and desktop at varying view angles',()=>{
 for(let i=0;i<50;i++){
  const rings=ringSet(new Quaternion().setFromEuler(new Euler(i*.16,i*.07,i*.1)));
  for(const touch of [false,true])for(const r of rings){
   assert.equal(pickRing(rings,r.label,touch)?.axis,r.axis);
   assert(r.points.some(p=>pickRing(rings,p,touch)?.axis===r.axis));
  }
  assert.equal(pickRing(rings,[10,10],true),null);
 }
});

test('drag is continuous across the seam, reverses cleanly, and works edge-on',()=>{
 const [x,y,z]=ringSet();
 for(const r of [x,y]){
  const angle=ringDrag(r,r.points[16]);
  close(angle(r.points[32]),1);
  close(angle(r.points[0]),-1);
 }
 const angle=ringDrag(z,z.points[48]);
 for(let i=1;i<=80;i++)close(angle(z.points[(48+i)%64]),i*Math.PI/32);
 close(angle(z.center),80*Math.PI/32);
 for(let i=79;i>=0;i--)close(angle(z.points[(48+i)%64]),i*Math.PI/32);
});

test('local rotation leaves the parent and pivot fixed, moves the child, and round-trips through pose keys',()=>{
 const arm=new Bone(),wrist=new Bone(),finger=new Bone();
 arm.add(wrist);wrist.add(finger);arm.rotation.set(.7,.3,-.2);
 wrist.position.x=.35;wrist.rotation.set(.1,-.4,.2);finger.position.set(.03,.07,.10);
 const base=wrist.quaternion.clone(),parent=arm.quaternion.clone();
 const pos=b=>b.getWorldPosition(new Vector3());
 const pivot=pos(wrist);
 for(const ring of ringSet()){
  wrist.quaternion.copy(base);
  const old=pos(finger),p=project(),a=p.actors[0];
  const degrees=rotateJoint(wrist,base,ring.unit,Math.PI/4);
  close(arm.quaternion.angleTo(parent),0);close(pos(wrist).distanceTo(pivot),0);
  assert(pos(finger).distanceTo(old)>.01);
  a.joints.Wrist_L=degrees;
  const loaded=normalizeProject(JSON.parse(JSON.stringify(p)));
  const saved=loaded.actors[0].joints.Wrist_L;
  const restored=new Quaternion().setFromEuler(new Euler(...saved.map(n=>n*Math.PI/180)));
  close(restored.angleTo(wrist.quaternion),0);
  close(base.clone().invert().multiply(restored).angleTo(new Quaternion().setFromAxisAngle(ring.unit,Math.PI/4)),0);
 }
});
