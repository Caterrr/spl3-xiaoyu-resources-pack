import {Vector3,Quaternion} from '../vendor/three/build/three.module.min.js';

const axes = [
  ['X', new Vector3(1,0,0), '#ff656b'],
  ['Y', new Vector3(0,1,0), '#72e27c'],
  ['Z', new Vector3(0,0,1), '#6398ff']
];
const tau = 2*Math.PI;
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

// Orthographic overlay in CSS pixels. Each ring's first half faces the viewer.
// Keep a slight rim even when the camera looks straight along the ring plane.
export function rotationRings(center,orientation,radius,obstacles,width,height) {
  const rings = axes.map(([axis,unit,color])=>{
    const normal=unit.clone().applyQuaternion(orientation);
    const horizontal=Math.hypot(normal.x,normal.y);
    const u=horizontal<1e-6 ? new Vector3(1,0,0) : new Vector3(-normal.y,normal.x,0).normalize();
    const v=normal.clone().cross(u);
    if(Math.abs(normal.z)<.16) v.set(-u.y,u.x,0).multiplyScalar(normal.z<0?-.16:.16);
    const point=t=>[
      center[0]+radius*(u.x*Math.cos(t)+v.x*Math.sin(t)),
      center[1]-radius*(u.y*Math.cos(t)+v.y*Math.sin(t))
    ];
    const points=Array.from({length:65},(_,i)=>point(i*tau/64));
    return {axis,unit,color,center,radius,u,v,points};
  });
  // Place the draggable axis letters away from joints and ring crossings.
  const avoid=[center,...obstacles];
  for(const r of rings) {
    let best=-Infinity;
    for(let i=0;i<64;i+=2) {
      const p=r.points[i], [x,y]=p;
      let score=Math.min(28,x,y,width-x,height-y,...avoid.map(q=>distance(p,q)));
      for(const other of rings)if(other!==r)for(const q of other.points)score=Math.min(score,distance(p,q)+6);
      if(i>32)score-=3;
      if(score>best){best=score;r.label=p;}
    }
    avoid.push(r.label);
  }
  return rings;
}

export function pickRing(rings,p,touch) {
  for(const ring of rings)if(distance(p,ring.label)<(touch?14:9))return ring;
  let min=touch?11:6,hit=null;
  for(const r of rings)for(let i=0;i<64;i++) {
    const a=r.points[i],b=r.points[i+1],dx=b[0]-a[0],dy=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));
    const d=Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)+(i>=32?.65:0);
    if(d<min){hit=r;min=d;}
  }
  return hit;
}

// Freeze the drag frame on pointer-down. A nearly edge-on ellipse is better
// controlled by sliding along its long axis than by dividing by its tiny width.
export function ringDrag({center,u,v,radius},start) {
  const coords=p=>{
    const dx=p[0]-center[0],dy=center[1]-p[1];
    return [dx*u.x+dy*u.y,dx*v.x+dy*v.y];
  };
  const minor=v.x*v.x+v.y*v.y;
  const [x,y]=coords(start);
  if(minor<.09) {
    const sign=y<0?1:-1;
    return p=>sign*(coords(p)[0]-x)/radius;
  }
  let previous=Math.atan2(y/minor,x),angle=0;
  return p=>{
    const [a,b]=coords(p);
    if(Math.hypot(a,b)<7)return angle;
    const next=Math.atan2(b/minor,a),delta=next-previous;
    angle+=Math.atan2(Math.sin(delta),Math.cos(delta));
    previous=next;
    return angle;
  };
}

export function rotateJoint(bone,base,unit,angle) {
  bone.quaternion.copy(base).multiply(new Quaternion().setFromAxisAngle(unit,angle));
  bone.updateWorldMatrix(true,true);
  return [bone.rotation.x,bone.rotation.y,bone.rotation.z].map(x=>x*180/Math.PI);
}
