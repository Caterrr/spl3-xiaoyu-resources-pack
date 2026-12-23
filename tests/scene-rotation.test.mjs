import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Bone,Euler,Quaternion,Vector3} from '../src/vendor/three/build/three.module.min.js';
import {rotationRings,pickRing,ringDrag,rotateJoint} from '../src/scene-builder/rotation-rings.mjs';
import {project,normalizeProject} from '../src/scene-builder/project.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const ringSet=(q=new Quaternion())=>rotationRings([160,140],q,50,[[166,85],[155,170]],320,280);

test('rotation exposes three local axes with separate touch targets, even in a short viewport',()=>{
 const obstacles=[[32,30],[250,30],[250,74],[250,184]];
 for(let i=0;i<48;i++){
  const frame=new Quaternion().setFromEuler(new Euler(i/3,i/5,-i/8));
  const rings=rotationRings([140,107],frame,58,obstacles,280,214,true);
  assert.deepEqual(rings.map(r=>r.axis),['X','Y','Z']);
  assert.deepEqual(rings.map(r=>r.unit.toArray()),[[1,0,0],[0,1,0],[0,0,1]]);
  for(const r of rings){
   for(const other of rings)if(other!==r)assert.ok(Math.hypot(r.label[0]-other.label[0],r.label[1]-other.label[1])>=44);
   const [x,y]=r.label;
   for(const [dx,dy] of [[0,0],[15,0],[-15,0],[0,15],[0,-15]])assert.equal(pickRing(rings,[x+dx,y+dy],true),r);
  }
 }
});

test('passing across a rotation pivot never adds an accidental half turn',()=>{
 const z=ringSet()[2];
 const turn=ringDrag(z,z.points[0]);
 close(turn(z.points[16]),Math.PI/2);
 close(turn(z.center),Math.PI/2);
 close(turn(z.points[48]),Math.PI/2);
 close(turn(z.points[16]),Math.PI/2);
 close(turn(z.points[0]),0);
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
