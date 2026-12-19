import {readGlb,packGlb} from './model.mjs';

// Static exports have no joints. The verified position accessor selects ranges sharing
// the same weighted bone transform, including the normal and tangent at each vertex.
function deform(doc,bin,attrs,groups){
 function stream(name){
  const a=doc.accessors[attrs[name]];
  if(!a)return;
  if(a.componentType!==5126||a.sparse)throw Error('Unexpected weapon vertex format');
  const view=doc.bufferViews[a.bufferView];
  const data=new Float32Array(bin.buffer,bin.byteOffset+(view.byteOffset||0)+(a.byteOffset||0),Math.floor((view.byteLength-(a.byteOffset||0))/4));
  return {a,data,stride:view.byteStride/4||(a.type==='VEC4'?4:3)};
 }
 const p=stream('POSITION'),n=stream('NORMAL'),t=stream('TANGENT');
 for(const [m,ranges] of groups){
  const [a,b,c,,d,e,f,,g,h,i]=m;
  const normal=[e*i-f*h,f*g-d*i,d*h-e*g,0,c*h-b*i,a*i-c*g,b*g-a*h,0,b*f-c*e,c*d-a*f,a*e-b*d,0];
  function apply(s,v,r,point=false){
   if(!s)return;
   const {stride,data}=s,k=v*stride,x=data[k],y=data[k+1],z=data[k+2];
   const X=x*r[0]+y*r[1]+z*r[2]+(point?r[3]:0),Y=x*r[4]+y*r[5]+z*r[6]+(point?r[7]:0),Z=x*r[8]+y*r[9]+z*r[10]+(point?r[11]:0);
   const length=point?1:Math.hypot(X,Y,Z)||1;
   data[k]=X/length;data[k+1]=Y/length;data[k+2]=Z/length;
  }
  for(let j=0;j<ranges.length;j+=2){
   if(ranges[j]<0||ranges[j+1]>p.a.count)throw Error('Weapon topology changed');
   for(let v=ranges[j];v<ranges[j+1];v++){apply(p,v,m,true);apply(n,v,normal);apply(t,v,m);}
  }
 }
 p.a.min=[Infinity,Infinity,Infinity];p.a.max=[-Infinity,-Infinity,-Infinity];
 for(let j=0;j<p.a.count;j++)for(let k=0;k<3;k++){
  const x=p.data[j*p.stride+k];p.a.min[k]=Math.min(p.a.min[k],x);p.a.max[k]=Math.max(p.a.max[k],x);
 }
}
export async function applyForm(blob,pose){
 const {doc,bin}=readGlb(new Uint8Array(await blob.arrayBuffer()));
 const done=new Set();
 for(const node of doc.nodes){
  const bone=pose.bones?.[node.name];
  if(Array.isArray(bone)){
   delete node.matrix;
   node.translation=bone.slice(0,3);node.rotation=bone.slice(3,7);node.scale=bone.slice(7);
  }
  if(node.mesh==null)continue;
  const name=node.name||'';
  const closed=/__M_Umbrella[A-Z]?_Close(?:\.\d+)?$/.test(name);
  if(pose.bare&&/^Case__M_Case/.test(name)||
     pose.canopy==='open'&&closed||
     pose.canopy==='closed'&&!closed&&!/^(?:Gun(?:_Body)?|bottlebody_1)__/.test(name)){
   delete node.mesh;delete node.skin;
   continue;
  }
  for(const {attributes} of doc.meshes[node.mesh].primitives){
   const key=attributes.POSITION,groups=pose.vertices?.[key];
   if(!groups||done.has(key))continue;
   deform(doc,bin,attributes,groups);done.add(key);
  }
 }
 if(pose.turn){
  const scene=doc.scenes[doc.scene||0],v=Math.SQRT1_2;
  const rotation=pose.turn==='z'?[0,0,v,v]:[0,v,0,v];
  // Rotate about the grip, inside the existing game-to-viewer coordinate frame.
  const outer=doc.nodes[scene.nodes[0]];
  if(pose.turn==='z'&&outer.children&&scene.nodes.length===1)outer.children=[doc.nodes.push({children:outer.children,rotation})-1];
  else scene.nodes=[doc.nodes.push({children:scene.nodes,rotation})-1];
 }
 return packGlb(doc,[bin],bin.length);
}
