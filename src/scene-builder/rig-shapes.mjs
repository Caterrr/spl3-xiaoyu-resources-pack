import {Vector3} from '../vendor/three/build/three.module.min.js';
import {distance} from './pose-handles.mjs';
import {point} from './limbs.mjs';

const mix=(a,b,t)=>a&&b?a.map((x,i)=>x+(b[i]-x)*t):a;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

// Keep the actual bone as the pivot for edits. Put the grab point on the
// palm, boot or forehead, rather than inside a sleeve or under the chin.
export function bodyAnchor(rig,c,at,project,rotate){
 const bone=at(c.id);
 if(!bone)return;
 if(c.id==='Head'){
  const offset=new Vector3(0,rig.s2?.31:.335,.08).applyQuaternion(rig.headOrientation());
  const pivot=project(point(c.bone).addScaledVector(offset,rig.character.getWorldScale(new Vector3()).x))||bone;
  return {pivot,span:clamp(distance(pivot,bone),24,78)};
 }
 let pivot=bone;
 if(!rotate&&c.type==='reach'){
  const tip=c.family==='leg'?'Toe_':rig.s2?'fingerB1_':'Finger_C_1_';
  pivot=mix(bone,at(tip+c.side),.55);
 }
 if(c.id==='Spine_3')pivot=mix(bone,at('Spine_2'),.35);
 return {pivot,origin:bone};
}

// The two pupils track their deformed UVs. Eyelids and the linked handle
// stay on the face when the user changes where the character is looking.
export function eyeHandles(eyes,blink,coarse){
 if(eyes.length!==2)return [];
 const [a,b]=eyes.map(e=>e.home);
 const span=distance(a,b),center=mix(a,b,.5);
 const [x,y]=span>1?[(b[0]-a[0])/span,(b[1]-a[1])/span]:[1,0];
 const shift=(p,dx,dy)=>[p[0]+dx*x-dy*y,p[1]+dx*y+dy*x];
 const crowded=span<(coarse?89:56);
 const nodes=eyes.map(e=>({id:e.spec[0],side:e.spec[0].at(-1),eyes:[e],pivot:e.at}));
 nodes.push({id:'Gaze',eyes,pivot:shift(center,0,crowded?-Math.max(span*.65,coarse?55:37):0)});
 if(blink)for(const e of eyes){
  const side=e.spec[0].at(-1);
  nodes.push({id:'Blink_'+side,side,pivot:shift(e.home,(side==='L'?1:-1)*span*.34,-span*.13)});
 }
 return nodes;
}

// Keep the head arrow readable side-on and clear of raised wrists.
export function headArc(hit,hits,coarse){
 const [x,y]=hit.at;
 let r=hit.span;
 for(const h of hits){
  if(h===hit||Math.abs(h.at[1]-y)>(coarse?29:21))continue;
  r=Math.min(r,Math.abs(h.at[0]-x)-(coarse?23:14));
 }
 if(r<17)return;
 const h=Math.min(9,r*.2);
 const arc=Array.from({length:17},(_,i)=>{
  const u=i/8-1;return [x+r*u,y+h*(2*u*u-1)];
 });
 return [arc,...[-1,1].map(s=>[[x+s*(r-8),y+h-1],[x+s*r,y+h],[x+s*(r-2),y+h-8]])];
}

// Ask the visible triangle which bones deform it. All fingers of a hand
// map to its wrist in Body. Individual digits remain in the hand tabs.
function bodyId(bone){
 for(let b=bone;b?.isBone;b=b.parent){
  const id=b.name,side=id.at(-1);
  if(/^(Wrist|Finger|thumb)/i.test(id))return 'Wrist_'+side;
  if(/^(Ankle|Toe)/.test(id))return 'Ankle_'+side;
  if(/^(Leg_|Knee_)/.test(id))return 'Leg_2_'+side;
  if(/^(Arm_2|Elbow)/.test(id))return 'Arm_2_'+side;
  if(/^(Arm_|Clavicle_)/.test(id))return 'Arm_1_'+side;
  if(/^(Head|Neck|Ear|Mouth|Eyebrow|Teeth)/i.test(id))return 'Head';
  if(/^(Spine_1|Waist|Skl_Root|crotch)/.test(id))return 'Skl_Root';
  if(/^Spine_/.test(id))return 'Spine_3';
 }
}
export function bodyPart(hit,rig){
 if(!hit?.object.isSkinnedMesh||!hit.face)return;
 const {object,face,barycoord}=hit;
 if(rig.hairMeshes.has(object))return 'Head';
 const {skinIndex,skinWeight}=object.geometry.attributes;
 const weights=new Map();
 for(const [i,v] of [face.a,face.b,face.c].entries()){
  for(let j=0;j<4;j++){
   const w=skinWeight.getComponent(v,j)*(barycoord?.getComponent(i)??1/3);
   if(w<=.001)continue;
   const id=bodyId(object.skeleton.bones[skinIndex.getComponent(v,j)]);
   if(id)weights.set(id,(weights.get(id)||0)+w);
  }
 }
 // A seam with two equally influential parts is not a safe drag target.
 for(const [id,w] of weights)if(w>.55)return id;
}
