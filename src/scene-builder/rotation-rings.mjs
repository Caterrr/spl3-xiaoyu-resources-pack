import {Vector3,Quaternion} from '../vendor/three/build/three.module.min.js';

const axes = [
  ['X', new Vector3(1,0,0), '#ff656b'],
  ['Y', new Vector3(0,1,0), '#72e27c'],
  ['Z', new Vector3(0,0,1), '#6398ff']
];
const tau = 2*Math.PI;
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

// The simple dial turns in the plane of the screen, even for a bent
// wrist viewed from the side. The edit API takes an axis local to the bone.
export function screenRing(center,orientation,radius,blocked=[]){
  const unit=new Vector3(0,0,1).applyQuaternion(orientation.clone().invert());
  const at=t=>[center[0]+radius*Math.cos(t),center[1]-radius*Math.sin(t)];
  const grip=[0,4,6,2,7,5,1,3].map(i=>at(i*tau/8))
    .find(p=>blocked.every(b=>distance(p,b)>45))||at(0);
  return {axis:'',unit,center,radius,grip,u:{x:1,y:0},v:{x:0,y:1}};
}

// Orthographic overlay in CSS pixels. Each ring's first half faces the viewer.
// Keep a slight rim even when the camera looks straight along the ring plane.
export function rotationRings(center,orientation,radius,obstacles,width,height,touch=false) {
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
  // Choose all three labels together. Otherwise an early choice on the
  // X ring can leave no room for the other two on a phone.
  const gap=touch?45:26,edge=touch?20:13;
  const clearance=(p,q)=>Math.min(0,distance(p,q)-gap);
  const score=rings.map(r=>r.points.slice(0,64).flatMap((p,i)=>{
    if(i%2)return [];
    const [x,y]=p;
    const border=Math.min(0,x-edge,y-edge,width-x-edge,height-y-edge);
    const room=Math.min(clearance(p,center),...obstacles.map(o=>clearance(p,o)));
    let crossing=18;
    for(const other of rings)if(other!==r)for(const q of other.points)crossing=Math.min(crossing,distance(p,q));
    return [{p,value:12*border+6*room+crossing-(i>32?3:0)}];
  }).sort((a,b)=>b.value-a.value));
  const [xs,ys,zs]=score;
  let best=-Infinity;
  for(const x of xs){
    if(x.value+ys[0].value+zs[0].value<=best)break;
    for(const y of ys){
      const sum=x.value+y.value+8*clearance(x.p,y.p);
      if(sum+zs[0].value<=best)continue;
      for(const z of zs){
        if(sum+z.value<=best)break;
        const value=sum+z.value+8*(clearance(z.p,x.p)+clearance(z.p,y.p));
        if(value<=best)continue;
        best=value;
        rings[0].label=x.p;rings[1].label=y.p;rings[2].label=z.p;
      }
    }
  }
  return rings;
}

export function pickRing(rings,p,touch) {
  if(rings.length===1){
    const [r]=rings;
    return Math.abs(distance(p,r.center)-r.radius)<(touch?22:10)?r:null;
  }
  let label,threshold=touch?22:11;
  for(const ring of rings){
    const d=distance(p,ring.label);
    if(d<threshold){label=ring;threshold=d;}
  }
  if(label)return label;
  let min=Infinity,second=Infinity,hit=null;
  for(const r of rings){
   let best=Infinity;
   for(let i=0;i<64;i++) {
    const a=r.points[i],b=r.points[i+1],dx=b[0]-a[0],dy=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));
    const d=Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)+(i>=32?.65:0);
    best=Math.min(best,d);
   }
   if(best<min){second=min;min=best;hit=r;}
   else second=Math.min(second,best);
  }
  // Ring crossings should never choose an axis by array order.
  if(min>=(touch?11:6))return null;
  return second-min<(touch?3:1.25)?undefined:hit;
}

// Freeze the drag frame on pointer-down. A nearly edge-on ellipse is better
// controlled by sliding along its long axis than by dividing by its tiny width.
export function ringDrag({center,u,v,radius,grip},start) {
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
    // Pause inside the dial. Crossing the pivot in one pointer sample
    // must not flip the joint by half a turn, even at a low frame rate.
    if(Math.hypot(a,b)<(grip?radius*.35:7)){
      if(grip)previous=null;
      return angle;
    }
    const next=Math.atan2(b/minor,a);
    if(previous!==null){
      const d=next-previous,delta=Math.atan2(Math.sin(d),Math.cos(d));
      if(!grip||Math.abs(delta)<Math.PI*.8)angle+=delta;
    }
    previous=next;
    return angle;
  };
}

export function rotateJoint(bone,base,unit,angle) {
  bone.quaternion.copy(base).multiply(new Quaternion().setFromAxisAngle(unit,angle));
  bone.updateWorldMatrix(true,true);
  return [bone.rotation.x,bone.rotation.y,bone.rotation.z].map(x=>x*180/Math.PI);
}
