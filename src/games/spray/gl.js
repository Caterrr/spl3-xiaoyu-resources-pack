(function(){
'use strict';
const vert=`attribute vec3 position,normal;
attribute vec2 texcoord;
attribute vec4 tangent;
uniform mat3 rot;
uniform vec3 screen;
varying vec3 pos,n;
varying vec4 tang;
varying vec2 uv;
void main(){
 pos=position;n=normal;tang=tangent;uv=texcoord/256.;
 vec3 q=rot*position;
 float w=1.-q.z*.25;
 gl_Position=vec4(q.xy*screen.x+screen.yz*w,-q.z*.6,w);
}`;
const frag=`precision highp float;
varying vec3 pos,n;
varying vec4 tang;
varying vec2 uv;
uniform sampler2D alb,nrm,orm,wash,field,env;
uniform vec3 color,tint;
uniform mat3 rot;
uniform float seed,part,done;
float grain(vec3 p){
 vec3 i=mod(floor(p),32.),f=smoothstep(vec3(0.),vec3(1.),fract(p));
 vec2 xy=i.xy+f.xy+.5;
 vec2 a=vec2(xy.x,(xy.y+i.z*33.))/vec2(33.,1056.);
 vec2 b=vec2(xy.x,(xy.y+mod(i.z+1.,32.)*33.))/vec2(33.,1056.);
 return mix(texture2D(field,a).r,texture2D(field,b).r,f.z);
}
vec3 light(vec3 N,vec3 V,vec3 L,vec3 base,float rough,float metal,vec3 radiance){
 vec3 H=normalize(V+L);
 float nv=max(.01,dot(N,V)),nl=max(0.,dot(N,L)),nh=max(0.,dot(N,H));
 float a=rough*rough,a2=a*a,d=1.+nh*nh*(a2-1.),k=(rough+1.)*(rough+1.)*.125;
 float dist=a2/(3.14159*d*d+.0001);
 float vis=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
 vec3 f0=mix(vec3(.044),base,metal);
 vec3 F=f0+(1.-f0)*pow(max(0.,1.-dot(V,H)),5.);
 return radiance*nl*((1.-metal)*(1.-F)*base+F*dist*vis);
}
void main(){
 vec3 key=floor(pos*62.+64.),ab=abs(n);
 float side=ab.x>ab.y&&ab.x>ab.z?(n.x>0.?1.:2.):ab.y>ab.z?(n.y>0.?3.:4.):(n.z>0.?5.:6.);
 vec2 address=vec2(key.x+128.*mod(key.y,16.),floor(key.y/16.)+8.*key.z);
 float bits=texture2D(wash,(address+.5)/vec2(2048.,1024.)).r*255.;
 float cleaned=max(done,mod(floor(floor(bits+.5)/exp2(side)),2.));
 vec3 q=pos*4.6+vec3(9.+seed*2.,12.,6.);
 float noiseVal=.68*grain(q)+.24*grain(2.53*q)+.08*grain(6.*q);
 float paint=(1.-cleaned)*smoothstep(.476,.484,noiseVal);
 vec2 coord=fract(uv);
 vec4 skin=texture2D(alb,coord),detail=texture2D(nrm,coord);
 vec3 albedo=mix(skin.rgb,tint,clamp((1.-skin.a)/.75,0.,1.));
 vec3 maps=vec3(1.,detail.b,clamp((1.-detail.a)/.75,0.,1.));
 vec3 nn=normalize(n),T=tang.xyz-dot(tang.xyz,nn)*nn;
 T=normalize(T+vec3(.00001));
 vec3 B=cross(nn,T)*sign(tang.w);
 vec2 bump=detail.rg*2.-1.;
 bump*=.89*(1.-.87*paint);
 vec3 N=normalize(rot*(nn*sqrt(max(.015,1.-dot(bump,bump)))+T*bump.x+B*bump.y));
 vec3 V=normalize(vec3(0.,0.,4.)-rot*pos);
 if(dot(N,V)<0.)N=-N;
 float wet=cleaned*smoothstep(.45,.5,noiseVal);
 float rough=mix(clamp(.24+.62*maps.g,.22,.87),.22,max(paint,wet*.81));
 float metal=maps.b*(1.-paint)*.82;
 vec3 base=pow(max(vec3(0.),mix(albedo,color,paint)),vec3(2.2));
 float occ=mix(.47,1.,maps.r);
 vec3 R=reflect(-V,N);
 vec3 refl=texture2D(env,vec2(.5+.434*R.x,.5-.43*R.y)).rgb;
 float edge=pow(1.-clamp(dot(N,V),0.,1.),3.);
 float strip=smoothstep(.87,.96,1.-abs(R.y-.48+R.x*.13));
 vec3 rgb=base*(vec3(.30,.34,.42)+N.y*.13+refl*.21)*occ;
 rgb+=light(N,V,normalize(vec3(-.6,.91,.67)),base,rough,metal,vec3(1.13,1.04,.97))*occ;
 rgb+=light(N,V,normalize(vec3(.92,.47,-.6)),base,rough,metal,vec3(.48,.73,1.));
 rgb+=light(N,V,normalize(vec3(.54,-.84,.45)),base,rough,metal,vec3(.25,.22,.24));
 rgb+=refl*refl*(.055+.43*edge+.57*metal+.07*wet)*(1.-.58*rough);
 rgb+=vec3(.82,.95,1.)*strip*(.12+metal*.35+.13*wet)*(1.-rough);
 rgb+=vec3(.26,.61,.78)*edge*.32;
 rgb+=paint*(1.-smoothstep(.48,.495,noiseVal))*.18*max(0.,N.y);
 gl_FragColor=vec4(pow(max(vec3(.0001),rgb),vec3(.454545)),1.);
}`;
window.makeGPU=function(canvas,notify){
 let gl,active=false,program,loc={},buffers=[],textures=[],current=null,serial=0,ready=false,failures=0,groups=[],envName='',environment=null;
 function fallback(){active=false;ready=false;canvas.hidden=true;serial++;notify()}
 function shader(kind,source){
  const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));gl.attachShader(program,s);gl.deleteShader(s)
 }
 function init(){
  try{
   gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:false});
   if(!gl||gl.getParameter(gl.MAX_TEXTURE_SIZE)<2048)return fallback();
   program=gl.createProgram();shader(gl.VERTEX_SHADER,vert);shader(gl.FRAGMENT_SHADER,frag);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('link');
   gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
   ['screen','rot','seed','part','done','color','tint','wash','field','alb','nrm','orm','env'].forEach(k=>loc[k]=gl.getUniformLocation(program,k));
   ['wash','field','alb','nrm','orm','env'].forEach((k,i)=>gl.uniform1i(loc[k],i));
   current=null;active=true;ready=false;buffers=[];textures=[];environment=null;envName=''
  }catch(e){fallback()}
 }
 function tex(unit,nearest){
  const t=gl.createTexture();textures.push(t);bind(unit,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,nearest?gl.NEAREST:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,nearest?gl.NEAREST:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return t
 }
 function bind(unit,t){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t)}
 function upload(unit,img){
  const t=tex(unit,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  if(!(img.width&(img.width-1))&&!(img.height&(img.height-1))){
   gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  }
  return t
 }
 function attach(scene){
  if(!active||current===scene)return;
  current=scene;ready=false;canvas.hidden=true;const token=++serial,id=scene.id;
  const [v,f,t]=scene.mesh;
  const parts=[],jobs=[];
  for(let j=0;j<f.length;j+=3){
   const m=v[f[j]*9+8]|0;
   if(!parts[m])parts[m]=[];parts[m].push(f[j],f[j+1],f[j+2])
  }
  const imgs=scene.images;
  scene.ready.then(ok=>{
   if(!ok)throw new Error('map');
   if(token!==serial||!active)return;
   textures.forEach(o=>gl.deleteTexture(o));buffers.forEach(o=>gl.deleteBuffer(o));textures=[];buffers=[];envName='';environment=null;
   function buffer(target,data){const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b}
   function attr(k,n,type,norm,stride,off){const x=gl.getAttribLocation(program,k);gl.enableVertexAttribArray(x);gl.vertexAttribPointer(x,n,type,norm,stride,off)}
   buffer(gl.ARRAY_BUFFER,v);attr('position',3,gl.FLOAT,false,36,0);attr('normal',3,gl.FLOAT,false,36,12);attr('texcoord',2,gl.FLOAT,false,36,24);
   buffer(gl.ARRAY_BUFFER,t);attr('tangent',4,gl.BYTE,true,4,0);
   tex(0,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,2048,1024,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,scene.clean);
   const table=new Uint8Array(33*33*32);
   for(let k=0;k<table.length;k++)table[k]=Math.round(255*scene.noise[(k%33&31)+((k/33%33&31)<<5)+((k/1089|0)<<10)]);
   tex(1,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,33,1056,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,table);
   groups=[];
   parts.forEach((indices,m)=>{
    groups.push({index:buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices)),count:indices.length,part:m,maps:imgs[scene.maps[m][0]].map((plane,j)=>upload(2+j,plane))})
   });
   if(gl.getError()!==gl.NO_ERROR)throw new Error('gpu');
   ready=true;notify()
  }).catch(()=>{if(token===serial)fallback()})
 }
 function draw(scene,bg,size,changed){
  try{
   if(!active||!ready||scene!==current||!bg||!bg.naturalWidth||document.hidden)return false;
   if(canvas.width!==size)canvas.width=canvas.height=size;
   gl.viewport(0,0,size,size);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   if(envName!==bg.src){
    if(environment){gl.deleteTexture(environment);textures.pop()}
    environment=upload(5,bg);envName=bg.src
   }
   if(changed){
    bind(0,textures[0]);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,2048,1024,gl.LUMINANCE,gl.UNSIGNED_BYTE,scene.clean)
   }
   gl.uniformMatrix3fv(loc.rot,false,scene.matrix);gl.uniform3fv(loc.screen,scene.screen);
   gl.uniform1f(loc.done,scene.progress()===100?1:0);gl.uniform1f(loc.seed,scene.id);
   gl.uniform3fv(loc.tint,scene.tint.map(v=>v/255));gl.uniform3fv(loc.color,scene.paint.map(v=>v/255));
   groups.forEach(g=>{
    gl.uniform1f(loc.part,g.part);g.maps.forEach((o,i)=>bind(i+2,o));gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.index);gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_SHORT,0)
   });
   if(gl.getError()!==gl.NO_ERROR)throw new Error('draw');
   canvas.hidden=false;return true
  }catch(e){fallback();return false}
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
 canvas.addEventListener('webglcontextrestored',()=>{if(++failures<=2){init();notify()}});
 init();return {attach:attach,draw:draw,available:()=>active&&ready}
}
})();
