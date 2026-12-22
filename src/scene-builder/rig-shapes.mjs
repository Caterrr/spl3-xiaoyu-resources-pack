import {Vector3} from '../vendor/three/build/three.module.min.js';
import {wireDistance} from './pose-handles.mjs';
import {angle,point} from './limbs.mjs';

// The character-v1 Blender widgets, in centimetres. Convert Blender XYZ
// to the stage's X, up, depth before applying the posed bone's bind delta.
const loop=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i*2*Math.PI/n));
const closed=(...p)=>[...p,p[0]];
const oval=(a,b,z=0)=>loop(32,t=>[a*Math.cos(t),b*Math.sin(t),z]);
const hoop=(a,b=a)=>loop(24,t=>[a*Math.cos(t),0,b*Math.sin(t)]);
const head=[
 Array.from({length:33},(_,i)=>[-32*Math.cos(i*Math.PI/32),-2,25.2+15.5*Math.sin(i*Math.PI/32)]),
 ...[-1,1].map(s=>closed([32*s,-2,25.2],[35*s,-2,28.7],[38.4*s,-2,25.3]))
];
const pelvis=[closed([-24,-16,-4],[-17,-19,-7.5],[17,-19,-7.5],[24,-16,-4],[24,14,-4],[16,17,-4],[-16,17,-4],[-24,14,-4])];
const chest=[oval(21.5,16,-3.5)];
const fk=[hoop(5.7),closed([0,-5.1,4.1],[0,5.1,4.1],[0,5.1,-4.1],[0,-5.1,-4.1])];
const pole=[closed([-3.8,0,0],[0,0,4.8],[3.8,0,0],[0,0,-4.8]),
 closed([0,-3.9,0],[0,0,4.8],[0,3.9,0],[0,0,-4.8])];
const sole=[closed([-8.6,8.7,0],[8.1,8.7,0],[9.9,-17.5,0],[7.5,-24.7,0],[-6,-24.7,0],[-10.6,-16,0]),
 closed([-5.5,-19.7,0],[5.5,-19.7,0],[0,-23.7,0])];
const hand=[-4.3,4.3].map(z=>closed([-2,-6.6,z],[11,-6.6,z],[11,6.6,z],[-2,6.6,z]));
for(let i=0;i<4;i++)hand.push([hand[0][i],hand[1][i]]);
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));

function extents(paths){
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
 for(const path of paths)for(const [x,y] of path){
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
 }
 return {cx:(l+r)/2,cy:(t+b)/2,width:r-l,height:b-t};
}

// Project the actual wire cages. For a nearly edge-on ring keep a small
// visible rim and a comfortably sized, independent hit region.
export function bodyShape(rig,c,rotate,project,coarse,w){
 const {id,bone}=c;
 const outline=id==='Head'?head:id==='Skl_Root'?pelvis:id==='Spine_3'?chest:
  !rotate&&c.type==='bend'?pole:!rotate&&c.type==='reach'?(c.family==='arm'?hand:sole):fk;
 const scale=rig.character.getWorldScale(new Vector3()).x*.01;
 const frame=angle(bone).multiply(c.bind.clone().invert()).multiply(c.parentBind.clone().invert());
 const origin=point(bone),sign=(outline===hand||outline===sole)&&c.side==='R'?-1:1;
 // The web rig has a single torso control. Lower its ring below the
 // shoulders and place the foot outline at the boot, clear of the knee.
 const dz=outline===sole?-9.5:outline===pelvis&&rotate?(rig.s2?3.5:7.5):outline===chest&&rig.s2?-4.5:0;
 const p=(x,y,z)=>project(new Vector3(x*sign,z+dz,-y).multiplyScalar(scale).applyQuaternion(frame).add(origin));
 const paths=outline.map(path=>path.map(v=>p(...v)));
 if(paths.some(path=>path.some(v=>!v)))return;
 const {cx,cy,width,height}=extents(paths);
 if(!Number.isFinite(cx+cy))return;
 const central=!c.side;
 const span=Math.max(width,height,.01);
 const min=central?42:coarse?19:16;
 const max=central?Math.min(w*.63,outline===head?288:175):outline===sole||outline===hand?66:44;
 const factor=clamp(outline===fk?span*.8:span,min,max)/span;
 const sy=width>height?Math.max(factor,(central?12:10)/Math.max(.01,height)):factor;
 const sx=height>width?Math.max(factor,(central?12:10)/Math.max(.01,width)):factor;
 const shape=paths.map(path=>path.map(([x,y])=>[(x-cx)*sx,(y-cy)*sy]));
 return {pivot:[cx,cy],shape};
}

const arc=(x,y)=>loop(28,t=>[x*Math.cos(t),y*Math.sin(t)]);
export function widgetOutline(hit,c,hits,coarse){
 const [cx,cy]=hit.at;
 const paths=localShape();
 // A raised hand or crossed leg can sit right on another cage. Keep a
 // clear target at every joint without changing the actual bone pivot.
 let scale=1;
 if(hit.shape){
  const room=coarse?12:7;
  const {width,height}=extents(paths);
  const nearby=hits.filter(h=>h!==hit&&Math.abs(h.at[0]-cx)<width/2+room&&Math.abs(h.at[1]-cy)<height/2+room);
  // Test every neighbour again after shrinking. In a seated pose moving
  // away from the wrists can put the same loop on top of a shoulder.
  while(Math.max(width,height)*scale>room*2&&nearby.some(h=>
   wireDistance(paths,(h.at[0]-cx)/scale,(h.at[1]-cy)/scale)*scale<room
  ))scale*=.925;
 }
 return paths.map(path=>path.map(([x,y])=>[x*scale+cx,y*scale+cy]));
 function localShape(){
  if(hit.shape)return hit.shape;
  const s=coarse?11:9;
  if(c.id==='Gaze'){
   const eyes=hits.filter(h=>/^Gaze_/.test(h.id));
   const half=Math.max(s*2.25,...eyes.map(h=>Math.abs(h.at[0]-cx)+s+7));
   const v=s+7;
   return [closed([-half,-v],[half,-v],[half,v],[-half,v])];
  }
  if(c.type==='grip')return [closed([-13,-11],[13,-11],[13,0],[0,11],[-13,0])];
  if(c.type==='blink')return [closed([-12,-6],[0,-1],[12,-6],[12,-1],[0,6],[-12,-1])];
  if(/eyeb/i.test(c.id))return [closed([-15,5],[0,-5],[15,5],[0,1])];
  if(c.id==='Mouth_Joe')return [closed([-12,-5],[12,-5],[0,5])];
  if(c.type==='face')return [closed([-s,0],[0,-7],[s,0],[0,7])];
  if(c.digit)return [arc(s+1,s*.83)];
  if(c.group==='hair')return [arc(s+2,s+2)];
  return [arc(s,s)];
 }
}
