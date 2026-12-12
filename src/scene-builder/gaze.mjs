import {Vector3} from '../vendor/three/build/three.module.min.js';

// The two irises share a skinned mesh, but not vertices. Pose values are
// normalized displacements in each eye's UV frame (right, down, unused).
const center=[0,0,0];
export function gazeVector(x,y){
 const length=Math.max(1,Math.hypot(x,y));
 return [x/length,y/length,0];
}

export function createGaze(character){
 let eyes,mask;
 character.traverse(o=>{
  if(!o.isMesh||!o.geometry.attributes.uv)return;
  if(o.userData.role==='eye')eyes=o;
  if(o.material?.name==='0732_M_AMB010other')mask=o;
 });
 const mesh=mask||eyes;
 if(!mesh)return null;
 const {position,uv}=mesh.geometry.attributes,index=mesh.geometry.index;
 const groups=[[],[]],triangles=[[],[]],sides=[];
 const scale=mask?[14/384,16/384]:[.13,.10];
 // Fresh Fish has two separate eye islands on the same atlas as its fins.
 const centers=mask?[[238/384,51/384],[328/384,53/384]]:[[.5,.5],[.5,.5]];
 for(let i=0;i<uv.count;i++){
  const u=uv.getX(i),v=uv.getY(i);
  if(mask&&(u<.49||v>.32))continue;
  const side=mask?Number(u>.74):Number(position.getX(i)>0);
  const [cx,cy]=centers[side];
  const falloff=mask?Math.min(1,Math.max(0,(1-Math.hypot((u-cx)*384/39,(v-cy)*384/48))*1.85)):1;
  groups[side].push({i,u,v,falloff});sides[i]=side;
 }
 for(let i=0;i<(index?.count??uv.count);i+=3){
  const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
  const side=sides[a];
  if(side!==undefined&&side===sides[b]&&side===sides[c])triangles[side].push([a,b,c]);
 }
 if(triangles.some(t=>!t.length))return null;
 const controls=groups.map((entries,side)=>{
  const name=side?'Gaze_L':'Gaze_R';
  let value=center;
  function set(p){
   const next=gazeVector(p[0],p[1]);
   if(next[0]===value[0]&&next[1]===value[1])return;
   value=next;
   for(const {i,u,v,falloff} of entries)uv.setXY(i,u-next[0]*scale[0]*falloff,v-next[1]*scale[1]*falloff);
   uv.needsUpdate=true;
  }
  // Locate the pupil on the deformed surface, including head and gear transforms.
  function point(u,v){
   for(const [a,b,c] of triangles[side]){
    const ax=uv.getX(a),ay=uv.getY(a),bx=uv.getX(b)-ax,by=uv.getY(b)-ay,cx=uv.getX(c)-ax,cy=uv.getY(c)-ay;
    const det=bx*cy-by*cx;
    if(Math.abs(det)<1e-10)continue;
    const j=((u-ax)*cy-(v-ay)*cx)/det,k=(bx*(v-ay)-by*(u-ax))/det;
    if(j<-.0001||k<-.0001||j+k>1.0001)continue;
    const pt=mesh.getVertexPosition(a,new Vector3()).multiplyScalar(1-j-k);
    pt.addScaledVector(mesh.getVertexPosition(b,new Vector3()),j);
    pt.addScaledVector(mesh.getVertexPosition(c,new Vector3()),k);
    return pt.applyMatrix4(mesh.matrixWorld);
   }
  }
  function project(cam,w,h){
   const [u,v]=centers[side],p=point(u,v),q=point(u+.006,v);
   if(!p||!q)return null;
   p.project(cam);q.project(cam);
   if(p.z>1||p.z< -1)return null;
   const dx=(q.x-p.x)*w/2,dy=(p.y-q.y)*h/2,len=Math.hypot(dx,dy);
   if(len<1e-5)return null;
   const at=[(1+p.x)*w/2,(1-p.y)*h/2],radius=Math.max(24,len*scale[0]/.006);
   const start=value;
   const drag=(x,y)=>gazeVector(start[0]+(x*dx+y*dy)/len/radius,start[1]+(y*dx-x*dy)/len/radius);
   return {at,spec:[name],drag};
  }
  return {name,set,project};
 });
 function apply(from={},to=from,t=0){
  for(const c of controls){
   const a=from[c.name]||center,b=to[c.name]||center;
   c.set([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
  }
 }
 return {controls,apply};
}
