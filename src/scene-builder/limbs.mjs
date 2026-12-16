import {Vector3,Quaternion,MathUtils} from '../vendor/three/build/three.module.min.js';

export const point=bone=>bone.getWorldPosition(new Vector3());
// Decomposing a sheared matrix after non-uniform limb scale accumulates
// errors on repeated twists. Compose the authored local rotations directly.
export function angle(bone){
 const q=new Quaternion();
 for(let p=bone;p;p=p.parent)q.premultiply(p.quaternion);
 return q.normalize();
}
const {clamp}=MathUtils;
const eps=1e-7;
function turn(bone,rotation){
 bone.quaternion.copy(angle(bone.parent).invert().multiply(rotation)).normalize();
 bone.updateWorldMatrix(false,true);
}
function aim(bone,end,target){
 const local=v=>bone.parent.worldToLocal(v).sub(bone.position);
 const from=local(point(end)),to=local(target.clone());
 if(from.lengthSq()<1e-14||to.lengthSq()<1e-14)return;
 bone.quaternion.premultiply(new Quaternion().setFromUnitVectors(from.normalize(),to.normalize())).normalize();
 bone.updateWorldMatrix(false,true);
}

// One frame at pointer-down. Transport the existing bend plane with the limb,
// so crossing the starting position cannot flip an elbow to the other side.
export function limb([upper,lower,tip],forward){
 const start=point(upper),middle=point(lower),end=point(tip),wrist=angle(tip);
 const a=middle.distanceTo(start),b=middle.distanceTo(end);
 if(Math.min(a,b)<1e-5)return null;
 const axis=end.clone().sub(start);
 if(axis.lengthSq()<eps)axis.copy(middle).sub(start);
 axis.normalize();
 const project=v=>v.addScaledVector(axis,-v.dot(axis));
 const pole=project(middle.clone().sub(start));
 if(pole.length()<Math.min(a,b)*.035){
  project(pole.copy(forward));
  if(pole.lengthSq()<eps)project(pole.set(0,-1,0));
  if(pole.lengthSq()<eps)project(pole.set(1,0,0));
 }
 pole.normalize();
 const bend=Math.acos(clamp((start.distanceToSquared(end)-a*a-b*b)/(2*a*b),-1,1));
 function solve(target,{swivel=0,flex,upperTwist=0,lowerTwist=0}={}){
  const dir=target.clone().sub(start);
  const reach=dir.length();
  if(dir.lengthSq()<eps)dir.copy(axis);else dir.normalize();
  const side=pole.clone().applyQuaternion(new Quaternion().setFromUnitVectors(axis,dir)).applyAxisAngle(dir,swivel);
  // Some game poses stretch a limb along just one axis. In that case its
  // effective span changes with the bend. Re-measure instead of stretching bones.
  let u=a,v=b;
  for(let pass=0;pass<7;pass++){
   const length=clamp(flex==null?reach:Math.sqrt(Math.max(0,u*u+v*v+2*u*v*Math.cos(flex))),
                      Math.abs(u-v)+Math.min(u,v)*1e-5,u+v);
   const along=(u*u-v*v+length*length)/(2*length);
   const joint=start.clone().addScaledVector(dir,along).addScaledVector(side,Math.sqrt(Math.max(0,u*u-along*along)));
   const goal=start.clone().addScaledVector(dir,length);
   aim(upper,lower,joint);
   if(!pass&&upperTwist)twist(upper,lower,upperTwist);
   aim(lower,tip,goal);
   const elbow=point(lower),nextU=elbow.distanceTo(start),nextV=elbow.distanceTo(point(tip));
   if(Math.abs(nextU-u)+Math.abs(nextV-v)<(a+b)*1e-7)break;
   u=nextU;v=nextV;
  }
  if(lowerTwist)twist(lower,tip,lowerTwist);
  turn(tip,wrist);
 }
 return {start,end,pole,axis,bend,solve};
}
function twist(bone,end,value){
 const axis=bone.parent.worldToLocal(point(end)).sub(bone.position).normalize();
 bone.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis,value));
 bone.updateWorldMatrix(false,true);
}

// The games use different local axes, and the two sides need not share
// the same bind rotation. Reflect a rest-relative change in character space.
export function mirrorRotation(source,target){
 const delta=source.parentBind.clone().multiply(source.bone.quaternion)
  .multiply(source.bind.clone().invert()).multiply(source.parentBind.clone().invert());
 delta.y*=-1;delta.z*=-1;
 return target.parentBind.clone().invert().multiply(delta).multiply(target.parentBind).multiply(target.bind).normalize();
}
