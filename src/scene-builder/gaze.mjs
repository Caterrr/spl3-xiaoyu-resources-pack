import {Vector3,Source} from '../vendor/three/build/three.module.min.js';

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
  if(o.userData.role==='eye'||o.name==='Eye_Model__M_Eye')eyes=o;
  if(o.material?.name==='0732_M_AMB010other')mask=o;
 });
 const mesh=mask||eyes;
 if(!mesh)return null;
 const {position,uv}=mesh.geometry.attributes,index=mesh.geometry.index;
 const groups=[[],[]],triangles=[[],[]],sides=[];
 const spl2=!mask&&eyes.userData.role!=='eye';
 const scale=mask?[14/384,16/384]:spl2?[.15,.105]:[.13,.10];
 // Fresh Fish has two separate eye islands on the same atlas as its fins.
 const centers=mask?[[238/384,51/384],[328/384,53/384]]:spl2?[[.4375,.43],[.4375,.43]]:[[.5,.5],[.5,.5]];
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
 const blink=!mask&&mesh.material.map?makeLids(mesh.material):null;
 let packed=false;
 const controls=groups.map((entries,side)=>{
  const name=side?'Gaze_L':'Gaze_R';
  let value=center;
  function set(p,force=false){
   const next=gazeVector(p[0],p[1]);
   if(!force&&next[0]===value[0]&&next[1]===value[1])return;
   value=next;
   for(const {i,u,v,falloff} of entries){
    const x=u-next[0]*scale[0]*falloff;
    uv.setXY(i,packed?x*.25+.125+.5*side:x,v-next[1]*scale[1]*falloff);
   }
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
   const [x,v]=centers[side],u=packed?x*.25+.125+.5*side:x,p=point(u,v),q=point(u+(packed?.0015:.006),v);
   if(!p||!q)return null;
   p.project(cam);q.project(cam);
   if(p.z>1||p.z< -1)return null;
   const dx=(q.x-p.x)*w/2,dy=(p.y-q.y)*h/2,len=Math.hypot(dx,dy);
   if(len<1e-5)return null;
   const at=[(1+p.x)*w/2,(1-p.y)*h/2],radius=Math.max(24,len*scale[0]/.006);
   const start=value;
   const drag=(x,y)=>gazeVector(start[0]+(x*dx+y*dy)/len/radius,start[1]+(y*dx-x*dy)/len/radius);
   const neutral=value[0]||value[1]?point(u-value[0]*scale[0]*(packed?.25:1),v-value[1]*scale[1])?.project(cam):null;
   const home=neutral?[(1+neutral.x)*w/2,(1-neutral.y)*h/2]:at;
   return {at,home,spec:[name],drag};
  }
  return {name,set,project};
 });
 function apply(joints={}){
  const was=packed;
  packed=!!blink?.paint(['R','L'].map((side,i)=>{
   const value=gazeVector(...(joints['Gaze_'+side]||center));
   return [Math.min(1,Math.max(0,(joints['Blink_'+side]?.[0]||0)/100)),value[0]*scale[0],value[1]*scale[1],...centers[i]];
  }));
  for(const c of controls)c.set(joints[c.name]||center,was!==packed);
 }
 return {controls,apply,blink};
}

// The Blender rig closes the eye surface with curved upper and lower masks.
// Use a padded UV island per eye only while winking. This also carries the
// eyelids through the ordinary material exporter without a custom shader.
function makeLids(material){
 const maps=['map','normalMap','emissiveMap'].filter(k=>material[k]).map(k=>({k,source:material[k]}));
 let stamp='';
 function restore(){
  for(const {k,source} of maps)material[k]=source;
  stamp='';
 }
 function paint(pair){
  if(!pair.some(([blink])=>blink)){
   if(stamp)restore();
   return false;
  }
  const key=pair.join('|');
  if(stamp===key)return true;
  stamp=key;
  for(const entry of maps){
   const {k,source}=entry;
   if(!entry.map){
    const canvas=document.createElement('canvas');
    canvas.width=4*Math.max(256,source.image.width);canvas.height=Math.max(256,source.image.height);
    entry.map=source.clone();entry.map.source=new Source(canvas);
   }
   const map=material[k]=entry.map,ctx=map.image.getContext('2d'),{width,height}=map.image;
   ctx.clearRect(0,0,width,height);
   for(const [i,[blink,dx,dy,cx,cy]] of pair.entries()){
    ctx.save();ctx.translate((i+.25)*width/2,0);ctx.scale(width/4,height);
    ctx.beginPath();ctx.rect(-.5,0,2,1);ctx.clip();
    ctx.drawImage(source.image,0,0,1,1);
    for(const x of [0,1])ctx.drawImage(source.image,x*(source.image.width-1),0,1,source.image.height,x?1:-.5,0,.5,1);
    if(blink>0){
     ctx.translate(cx-dx,cy-dy);
     ctx.fillStyle=k==='map'?'#101017':k==='normalMap'?'#8080ff':'#000';
     const curve=(open,outer)=>{
      const y=open*(1-blink)+.095*blink;
      ctx.beginPath();ctx.moveTo(-1.5,outer);ctx.lineTo(-1.5,y-.9675*blink);
      ctx.quadraticCurveTo(0,y+.9675*blink,1.5,y-.9675*blink);ctx.lineTo(1.5,outer);
      ctx.closePath();ctx.fill();
     };
     curve(-.26,-1);curve(.39,1);
     if(blink>.92&&k==='map'){
      ctx.globalAlpha=Math.min(1,(blink-.92)/.07);ctx.strokeStyle='#f7f6fa';ctx.lineWidth=.014;
      ctx.beginPath();ctx.moveTo(-1,.095-.43);ctx.quadraticCurveTo(0,.095+.43,1,.095-.43);ctx.stroke();
     }
    }
    ctx.restore();
   }
   map.needsUpdate=true;
  }
  return true;
 }
 function dispose(){
  restore(); // The character owns the original maps, including their source images.
  for(const {map} of maps)map?.dispose();
 }
 return {paint,restore,dispose};
}
