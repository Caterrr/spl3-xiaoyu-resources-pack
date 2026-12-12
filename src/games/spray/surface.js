(function(){
'use strict';
const PI=Math.PI, sin=Math.sin,cos=Math.cos,abs=Math.abs,max=Math.max,min=Math.min;
function unpack(a){
 const s=atob(a.join('')),v=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)v[i]=s.charCodeAt(i);
 return v.buffer
}
const starts=[[-1.13,.27,.12],[-.51,.32,-.24],[-.56,.24,-.75],[-.63,.48,.1],[.54,.31,.24],[-.91,.52,-.12],[-1.12,.26,-.67],[-1.27,.31,-.45]];
const field=new Float32Array(32768);
let seed=83911;
for(let i=0;i<field.length;i++){seed=seed*16807%2147483647;field[i]=seed/2147483647}
function noise(x,y,z){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
 x-=i;y-=j;z-=k;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);
 const a=i&31,b=(i+1)&31,c=(j&31)*32,d=((j+1)&31)*32,e=(k&31)*1024,f=((k+1)&31)*1024;
 return ((field[a+c+e]*(1-x)+field[b+c+e]*x)*(1-y)+(field[a+d+e]*(1-x)+field[b+d+e]*x)*y)*(1-z)
 +((field[a+c+f]*(1-x)+field[b+c+f]*x)*(1-y)+(field[a+d+f]*(1-x)+field[b+d+f]*x)*y)*z
}
function pack(r,g,b){return (255<<24)|(min(255,b)<<16)|(min(255,g)<<8)|min(255,r)}
const V=2097152, mask=V-1;
// Split only curved edges. An edge shared by separate UV islands gets the same midpoint.
function refine(source,index,tan){
 const v=Array.from(source),t=Array.from(tan),edges=new Map(),faces=[],count=v.length/9;
 const keys=[];
 for(let i=0;i<count;i++)keys.push([0,1,2].map(k=>Math.round(v[9*i+k]*30000)).join(','));
 const key=(a,b)=>keys[a]<keys[b]?keys[a]+':'+keys[b]:keys[b]+':'+keys[a];
 function bend(i,j){
  const a=i*9,b=j*9;
  let c=0,l=0,d=0,e=0;
  for(let k=0;k<3;k++){
   const dx=v[b+k]-v[a+k];l+=dx*dx;
   c+=v[a+k+3]*v[b+k+3];d+=dx*v[a+k+3];e+=dx*v[b+k+3]
  }
  if(c<.51||c>.99998||l>.32||l<.000002||d*e>=0||Math.abs(d+e)>.2*Math.sqrt(l))return;
  const pos=[];
  for(let k=0;k<3;k++)pos.push((v[a+k]+v[b+k])*.5+(e*v[b+3+k]-d*v[a+3+k])*.125);
  edges.set(key(i,j),pos)
 }
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2];bend(a,b);bend(b,c);bend(c,a)
 }
 const done=new Map();
 function mid(a,b){
  const pos=edges.get(key(a,b));if(!pos)return -1;
  const id=Math.min(a,b)*65536+Math.max(a,b);
  if(done.has(id))return done.get(id);
  const j=v.length/9;done.set(id,j);
  v.push(pos[0],pos[1],pos[2]);
  for(let i=3;i<9;i++)v.push((v[a*9+i]+v[b*9+i])*.5);
  for(let i=0;i<4;i++)t.push((t[a*4+i]+t[b*4+i])*.5);
  return j
 }
 function emit(a,b,c,x,y,z){
  if(x<0){faces.push(a,b,c);return}
  if(y<0){faces.push(a,x,c,x,b,c);return}
  if(z<0){faces.push(a,x,c,x,y,c,x,b,y);return}
  faces.push(a,x,z,b,y,x,c,z,y,x,y,z)
 }
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2],x=mid(a,b),y=mid(b,c),z=mid(c,a);
  if(x>=0&&(y>=0||z<0))emit(a,b,c,x,y,z);
  else if(y>=0&&(z>=0||x<0))emit(b,c,a,y,z,x);
  else emit(c,a,b,z,x,y)
 }
 return [new Float32Array(v),new Uint16Array(faces),new Int8Array(t)]
}

function Surface(input,tool){
 const mini=tool==='mini';if(mini)tool=false;
 const id=tool?0:input;
 const obj=tool?input:window.meshes[id],count=obj.count,raw=window.decodeGeometry(new Uint8Array(unpack(obj.blob)));
 const bytes=new Uint8Array(count*18),tan=new Int8Array(count*4);
 for(let k=0;k<18;k++)for(let i=0;i<count;i++)bytes[i*18+k]=raw[k*count+i];
 const data=new DataView(bytes.buffer);
 const delta=new DataView(raw.buffer,raw.byteOffset+count*18,raw.length-count*18);
 let faces=new Uint16Array(delta.byteLength/2);
 for(let i=0,n=0;i<faces.length;i++){n+=delta.getInt16(i*2,true);faces[i]=n}
 const tex=tool?new Uint16Array(window.decodeGeometry(new Uint8Array(unpack(obj.tool))).buffer):null;
 let verts=new Float32Array(count*9);const clean=tool||mini?null:new Uint8Array(V),track=tool||mini?null:new Uint8Array(V);
 for(let i=0;i<count;i++){
  const j=i*18,u=i*9;
  for(let k=0;k<3;k++){verts[u+k]=data.getInt16(j+k*2,true)/30000;verts[u+3+k]=data.getInt8(j+6+k)/127}
  verts[u+6]=data.getInt16(j+10,true)/32;verts[u+7]=data.getInt16(j+12,true)/32;verts[u+8]=data.getUint8(j+9);
  for(let k=0;k<4;k++)tan[i*4+k]=data.getInt8(j+14+k)
 }
 const mesh=refine(verts,faces,tan);
 const tint=this.tint=[255,93,28],sheets=this.sheets=[];
 this.maps=obj.maps;
 verts=mesh[0];faces=mesh[1];
 const p=new Float32Array(verts.length/9*7);
 this.mesh=mesh;this.clean=clean;this.id=id;this.noise=field;
 const defaults={Roller:[-.58,.31,-.25],Brush:[-.56,.25,-.72],Slosher:[-.72,.45,-.2],Saber:[-1.15,.23,-.63],Maneuver:[-.89,.42,-.32],Stringer:[-1.12,.26,-.67],Charger:[-1.22,.28,-.47]};
 const paint=[255,30,128],home=starts[id]||defaults[obj.group]||[-1.11,.27,-.22],dirs=[],views=[];
 let size=0,depth,ids,base,ink,out,pixels,used=0,total=0,left=0;
 function render(yaw,pitch,roll,N,sample,projectOnly){
  if(size!==N){
   size=N;const n=N*N;depth=new Float32Array(n);ids=new Uint32Array(n);base=new Uint32Array(n);
   ink=new Uint32Array(n);out=new Uint32Array(n);pixels=new Uint32Array(n)
  }
  depth.fill(0);ids.fill(0);out.fill(0);used=0;
  const C=cos(yaw),S=sin(yaw),A=cos(pitch),B=sin(pitch),U=cos(roll),T=sin(roll);
  const a=C*U-S*B*T,b=-A*T,c=S*U+C*B*T,d=C*T+S*B*U,e=A*U,f=S*T-C*B*U,g=-S*A,h=B,j=C*A;
  let x0=1,y0=1,x1=-1,y1=-1;
  for(let i=0,k=0;i<verts.length;i+=9,k+=7){
   const x=verts[i],y=verts[i+1],z=verts[i+2],w=4/(4-g*x-h*y-j*z),X=(a*x+b*y+c*z)*(mini?1:w),Y=-(d*x+e*y+f*z)*(mini?1:w);
   x0=min(x0,X);x1=max(x1,X);y0=min(y0,Y);y1=max(y1,Y);
   p[k]=X;p[k+1]=Y;p[k+2]=w;
   const l=verts[i+3],m=verts[i+4],n=verts[i+5];
   p[k+3]=a*l+b*m+c*n;p[k+4]=d*l+e*m+f*n;p[k+5]=g*l+h*m+j*n
  }
  const scale=mini?N/2.08:N*.94/max(1.49,x1-x0,y1-y0),ox=mini?N*.5:N*.5-scale*(x1+x0)*.5,oy=mini?N*.5:N*.5-scale*(y1+y0)*.5;
  this.matrix=[a,d,g,b,e,h,c,f,j];
  this.screen=[scale/N*2,ox/N*2-1,1-oy/N*2];
  this.floor=(oy+y1*scale)/N;
  if(tool){
   const z=obj.tip[2],y=obj.tip[1],w=4/(4-h*y-j*z);
   this.tip=[(ox+(b*y+c*z)*scale*w)/N,(oy-(e*y+f*z)*scale*w)/N,Math.atan2(-f,c)]
  }
  if(projectOnly)return;
  for(let k=0;k<p.length;k+=7){p[k]=p[k]*scale+ox;p[k+1]=p[k+1]*scale+oy}
  for(let tri=0;tri<faces.length;tri+=3){
   const I=faces[tri],J=faces[tri+1],K=faces[tri+2],i=I*7,q=J*7,r=K*7;
   const x=p[i],y=p[i+1],u=p[q]-x,v=p[q+1]-y,s=p[r]-x,t=p[r+1]-y,D=u*t-s*v;
   if(abs(D)<.0001)continue;
   const lo=max(0,Math.ceil(x+min(0,u,s))),hi=min(N-1,x+max(0,u,s))|0,top=max(0,Math.ceil(y+min(0,v,t))),end=min(N-1,y+max(0,v,t))|0;
   const dx=t/D,dy=-s/D,ex=-v/D,ey=u/D,L=I*9,M=J*9,H=K*9;
   for(let row=top;row<=end;row++){
    let beta=(lo-x)*dx+(row-y)*dy,gamma=(lo-x)*ex+(row-y)*ey;
    for(let col=lo,k=row*N+lo;col<=hi;col++,k++,beta+=dx,gamma+=ex){
     if(beta<-.00001||gamma<-.00001||beta+gamma>1.00001)continue;
     let l=(1-beta-gamma)*p[i+2],m=beta*p[q+2],n=gamma*p[r+2],w=l+m+n;
     if(w<=depth[k])continue;
     if(!depth[k])pixels[used++]=k;
     depth[k]=w;if(mini){l=1-beta-gamma;m=beta;n=gamma}else{l/=w;m/=w;n/=w}
     const X=l*verts[L]+m*verts[M]+n*verts[H],Y=l*verts[L+1]+m*verts[M+1]+n*verts[H+1],Z=l*verts[L+2]+m*verts[M+2]+n*verts[H+2];
     const nx=l*verts[L+3]+m*verts[M+3]+n*verts[H+3],ny=l*verts[L+4]+m*verts[M+4]+n*verts[H+4],nz=l*verts[L+5]+m*verts[M+5]+n*verts[H+5];
     const side=abs(nx)>abs(ny)&&abs(nx)>abs(nz)?(nx>0?1:2):abs(ny)>abs(nz)?(ny>0?3:4):(nz>0?5:6);
     const key=((64+62*X)|0)+(((64+62*Y)|0)<<7)+(((64+62*Z)|0)<<14)+side*V;
     const tx=9+id*2+X*4.6,ty=12+Y*4.6,tz=6+Z*4.6;
     const value=tool||mini?0:noise(tx,ty,tz)*.68+noise(tx*2.53,ty*2.53,tz*2.53)*.24+noise(tx*6,ty*6,tz*6)*.08;
     const dirty=value>.48;ids[k]=dirty?key:0;
     if(sample)continue;
     let R,G,Bb;
     const mat=verts[L+8],tu=l*verts[L+6]+m*verts[M+6]+n*verts[H+6],tv=l*verts[L+7]+m*verts[M+7]+n*verts[H+7];
     const coord=(Math.floor(tu)&255)+((Math.floor(tv)&255)<<8);
     if(tool){
      const code=tex[coord+mat*65536];
      R=(code&31)*8.22;G=((code>>5)&63)*4.04;Bb=(code>>11)*8.22
     }else if(sheets[mat]){
      const a=sheets[mat],at=coord*4,mix=min(1,(255-a[at+3])/191);
      R=a[at]+(tint[0]-a[at])*mix;G=a[at+1]+(tint[1]-a[at+1])*mix;Bb=a[at+2]+(tint[2]-a[at+2])*mix
     }else{R=G=Bb=155}
     let sx=a*nx+b*ny+c*nz,sy=d*nx+e*ny+f*nz,sz=g*nx+h*ny+j*nz;
     const len=(sz<0?-1:1)/Math.sqrt(.00001+sx*sx+sy*sy+sz*sz);
     sx*=len;sy*=len;sz*=len;
     const diff=.52+.57*max(0,-.51*sx+.72*sy+.46*sz)+.12*sy;
     const rim=(1-sz)*(1-sz)*(35+max(0,sx)*95);
     const spec=max(0,-.31*sx+.44*sy+.842*sz),glint=spec*spec*spec*spec,shine=glint*glint*glint*glint;
     const band=max(0,1-abs(sy-.36+sx*.13)*12),sideLight=max(0,1-abs(sx-.74)*6);
     const bounce=max(0,-sy-.23)*26;
     const light=shine*shine*82+glint*13+band*band*24+sideLight*sideLight*22+bounce;
     base[k]=pack(R*diff*1.12+light+rim*.52,G*diff*1.09+light+rim*.9+3,Bb*diff*1.12+light+rim+7);
     if(dirty){
      const edge=min(1,(value-.48)*58),lume=diff*(.82+.17*edge)+max(0,value-.5)*.24;
      const gloss=light+shine*shine*shine*66+band*band*33+(1-edge)*max(0,sy+.24)*84;
      ink[k]=pack(paint[0]*lume+gloss+rim*.6,paint[1]*lume+gloss+rim*.86,paint[2]*lume+gloss+rim)
     }
    }
   }
  }
  if(!sample&&N>320){
   const radius=Math.max(2,Math.round(N*.009)),step=radius*N;
   const offsets=[radius,step,step+radius,step-radius,2*radius,2*step];
   for(let i=0;i<used;i++){
    const k=pixels[i],z=depth[k];
    let ao=0;
    for(let j=0;j<6;j++){
     const u=depth[k+offsets[j]]-z,v=depth[k-offsets[j]]-z;
     if(u>.003&&u<.075&&v>-.5)ao+=Math.min(1,u*125,Math.max(0,(u+v)*124));
     if(v>.003&&v<.075&&u>-.5)ao+=Math.min(1,v*125,Math.max(0,(u+v)*124))
    }
    if(ao>.01){
     const level=1-ao*.051;
     const c=base[k];base[k]=pack((c&255)*level,((c>>8)&255)*level,((c>>16)&255)*level);
     if(ids[k]){
      const col=ink[k];ink[k]=pack((col&255)*level,((col>>8)&255)*level,((col>>16)&255)*level)
     }
    }
   }
  }
  return composite()
 }
 function composite(){
  for(let i=0;i<used;i++){
   const k=pixels[i],key=ids[k];
   out[k]=key&&left&&!(clean[key&mask]&(1<<(key>>>21)))?ink[k]:base[k]
  }
  return out
 }
 function wash(x,y,r){
  if(!left)return 0;
  const before=left,N=size;
  for(let j=max(0,Math.ceil(y-r));j<=min(N-1,y+r);j++){
   const w=Math.sqrt(r*r-(j-y)*(j-y));
   for(let i=max(0,Math.ceil(x-w)),end=min(N-1,x+w);i<=end;i++){
    const key=ids[j*N+i];if(!key)continue;
    const k=key&mask,bit=1<<(key>>>21);
    if(clean[k]&bit)continue;
    for(let m=0;m<7;m++){
     const h=k+(m===0?0:m===1?1:m===2?-1:m===3?128:m===4?-128:m===5?16384:-16384);
     if(clean[h]&bit)continue;
     clean[h]|=bit;if(track[h]&bit)left--
    }
   }
  }
  if(left<total*.065)left=0;
  return before-left
 }
 function target(){
  const bins=new Uint32Array(256);
  let most=0,spot=0;
  for(let i=0;i<used;i++){
   const k=pixels[i],key=ids[k];
   if(!key||clean[key&mask]&(1<<(key>>>21)))continue;
   const x=k%size,y=(k/size)|0,b=(x*16/size|0)+16*(y*16/size|0);
   const score=++bins[b];
   if(score>most){most=score;spot=k}
  }
  return most?[(spot%size)/size,Math.floor(spot/size)/size]:[.5,.5]
 }
 function hint(){
  let best=-1,dir=home;
  views.forEach((keys,i)=>{
   let remaining=0;
   for(let j=0;j<keys.length;j++){const k=keys[j];if(!(clean[k&mask]&(1<<(k>>>21))))remaining++}
   if(remaining>best){best=remaining;dir=dirs[i]}
  });
  return dir
 }
 if(tool||mini){this.render=render;return}
 for(let i=0;i<4;i++)dirs.push([home[0]+i*PI/2,home[1],home[2]]);
 for(let i=0;i<4;i++)dirs.push([home[0]+(.5+i)*PI/2,-.55,home[2]]);
 dirs.push([0,1.48,0],[0,-1.48,0]);
 dirs.forEach(dir=>{
  render.call(this,dir[0],dir[1],dir[2],126,true);
  const seen=new Set();
  for(let i=0;i<used;i++){
   const k=ids[pixels[i]];if(!k)continue;
   seen.add(k);
   const a=k&mask,b=1<<(k>>>21);if(!(track[a]&b)){track[a]|=b;total++}
  }
  views.push(Array.from(seen))
 });
 left=total;this.paint=paint;this.home=home;this.render=render;this.composite=composite;this.wash=wash;this.hint=hint;this.target=target;
 this.progress=()=>left?min(99,Math.floor(100*(total-left)/(.935*total))):100;
 this.reset=()=>{clean.fill(0);left=total};
 this.hit=(x,y)=>!!depth[(y|0)*size+(x|0)]
}
window.Surface=Surface;
window.loadMaterial=function(scene,notify){
 const imgs={},atlases={};
 const jobs=[];
 scene.maps.forEach(([k])=>{
  if(!atlases[k]){
   const img=atlases[k]=new Image();
   jobs.push(new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=window.asset(k+'.webp')}))
  }
 });
 scene.images=imgs;
 scene.ready=Promise.all(jobs).then(()=>{
  const sheet=document.createElement('canvas');sheet.width=sheet.height=256;
  const c=sheet.getContext('2d');
  scene.maps.forEach(([k,side,normal],m)=>{
   const tile=atlases[k];
   function crop(y,w){
    const plane=document.createElement('canvas');plane.width=plane.height=w;
    plane.getContext('2d').drawImage(tile,0,y,w,w,0,0,w,w);return plane
   }
   imgs[k]=[crop(0,side),crop(side,normal)];
   c.clearRect(0,0,256,256);c.drawImage(imgs[k][0],0,0,256,256);
   scene.sheets[m]=c.getImageData(0,0,256,256).data
  });
  notify();return true
 }).catch(()=>false)
}
})();