import {Plane,Raycaster,Vector2,Vector3,MathUtils} from '../vendor/three/build/three.module.min.js';
import {rotationRings,pickRing,ringDrag} from './rotation-rings.mjs';
import {beginPoseEdit,isRotatable} from './pose-rig.mjs';
import {point,angle} from './limbs.mjs';

const {clamp,radToDeg}=MathUtils;
const svg=(tag,attrs={})=>{
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 return el;
};
const line=([x1,y1],[x2,y2],attrs)=>svg('line',{x1,y1,x2,y2,...attrs});
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sides=['L','R'];
const limbs=sides.flatMap(side=>['Wrist_','Ankle_','Arm_2_','Leg_2_'].map(k=>k+side));
const body=['Head','Spine_3','Skl_Root',...limbs];
const detail=sides.flatMap(side=>['Arm_1_','Leg_1_','Toe_','Clavicle_'].map(k=>k+side)).concat('Spine_2','Neck');
const paths=[
 ['Head','Neck','Spine_3','Spine_2','Skl_Root'],
 ...sides.flatMap(s=>[['Spine_3','Clavicle_'+s,'Arm_1_'+s,'Arm_2_'+s,'Wrist_'+s],
  ['Skl_Root','Leg_1_'+s,'Leg_2_'+s,'Ankle_'+s,'Toe_'+s]])
];
const color=c=>c.group==='hair'?'hair':c.side||'center';

// Separate crowded touch targets without changing the 3D pivots. Short leaders
// connect displaced handles to the actual joints. Less important points are
// available through the picker even if there is no room to draw them.
export function layoutHandles(candidates,w,h,coarse){
 const gap=coarse?44:24,margin=coarse?17:12;
 const visible=[],bounds=p=>{
  p[0]=clamp(p[0],margin,w-margin);p[1]=clamp(p[1],margin,h-margin);
 };
 for(const hit of candidates){
  if(!hit||visible.some(v=>v.id===hit.id))continue;
  const [x,y]=hit.pivot;
  if(!Number.isFinite(x+y)||x<0||y<0||x>w||y>h)continue;
  const at=[x,y];bounds(at);
  if(hit.optional&&visible.some(p=>distance(p.at,at)<gap))continue;
  visible.push({...hit,at});
 }
 // Relax both neighbors in screen space. Moving only the later one can put
 // an ankle above a knee on a short screen. Keep the actual bone as anchor.
 const limit=coarse?16:9;
 for(let pass=0;pass<12;pass++){
  let overlap=false;
  for(let i=0;i<visible.length;i++){
   const a=visible[i];
   for(let j=i+1;j<visible.length;j++){
    const b=visible[j],d=distance(a.at,b.at);
    if(d>=gap-.05)continue;
    overlap=true;
    const x=d>.001?(a.at[0]-b.at[0])/d:(a.side==='R'?-1:1);
    const y=d>.001?(a.at[1]-b.at[1])/d:0;
    const shift=(gap-d)*.5;
    const share=a.id==='Head'?.15:b.id==='Head'?1.85:1;
    a.at[0]+=x*shift*share;a.at[1]+=y*shift*share;
    b.at[0]-=x*shift*(2-share);b.at[1]-=y*shift*(2-share);
   }
  }
  if(!overlap)break;
  for(const {id,at,pivot} of visible){
   const scale=Math.max(1,distance(at,pivot)/(id==='Head'?4:limit));
   for(let k=0;k<2;k++)at[k]=pivot[k]+(at[k]-pivot[k])/scale;
   bounds(at);
  }
 }
 return visible;
}

export function poseOverlay({canvas,surface,cam,current,draw,previewPose,select,commit,sample,zoom}){
 const layer=svg('svg',{class:'sb-joint-overlay','aria-hidden':'true'});layer.style.display='none';surface.append(layer);
 const ray=new Raycaster(),coarse=matchMedia('(pointer:coarse)');
 let active=null,hits=[],rings=[],edit=null,pinch=null,options={id:'Head'};
 const touches=new Map();
 const local=e=>{const box=canvas.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top];};
 function project(node,w,h){
  if(!node)return;
  const p=point(node).project(cam);
  if(p.z>=-1&&p.z<=1)return [(p.x+1)*w*.5,(1-p.y)*h*.5];
 }
 function paint(){
  const entry=current(),rig=entry?.puppet,w=canvas.clientWidth,h=canvas.clientHeight;
  const control=rig?.controls.get(options.id)??rig?.controls.get('Head');
  layer.style.display=control&&w&&h?'':'none';hits=[];rings=[];active=control;
  if(!control||!w||!h)return;
  const {group,id}=control,coarseUI=coarse.matches||w<460;
  layer.setAttribute('viewBox','0 0 '+w+' '+h);
  const nodes=[],lines=[],markers=[],seen=new Map();
  const at=k=>{if(!seen.has(k))seen.set(k,project(rig.get(k),w,h));return seen.get(k);};
  const add=(key,optional=false)=>{
   const c=rig.controls.get(key);
   let pivot=c&&at(c.type==='grip'?'Wrist_'+c.side:key);
   if(key==='Mouth_Joe'){
    const chin=at('Head'),l=at('Mouth_Corner_L'),r=at('Mouth_Corner_R');
    if(chin&&l&&r)pivot=chin.map((v,i)=>v*.68+(l[i]+r[i])*.16);
   }
   if(c?.anchor){
    const v=c.bone.localToWorld(c.anchor.clone()).project(cam);
    pivot=[(v.x+1)*w*.5,(1-v.y)*h*.5];
   }
   if(c&&pivot)nodes.push({id:key,pivot,side:c.side,optional});
  };
  if(group==='body'){
   const span=at('Head')&&at('Skl_Root')?distance(at('Head'),at('Skl_Root')):Infinity;
   const compact=span<(coarseUI?50:30);
   if(!body.includes(id)||compact)add(id);
   for(const k of body){
    if(k==='Skl_Root'&&['Spine_1','Waist'].includes(id))continue;
    if(!compact||k!=='Spine_3')add(k,span<34&&/^(Leg|Arm)_2/.test(k));
   }
   detail.forEach(k=>add(k,true));
   for(const path of paths)for(let i=1;i<path.length;i++){
    const a=at(path[i-1]),b=at(path[i]);if(a&&b)lines.push(line(a,b));
   }
  }else if(group==='face'){
   const eyes=rig.gaze?.controls.map(c=>c.project(cam,w,h)).filter(Boolean)||[];
   if(eyes.length===2&&id!=='Gaze_L'&&id!=='Gaze_R'){
    const [a,b]=eyes.map(e=>e.at);
    const pivot=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    nodes.push({id:'Gaze',eyes,pivot});
    lines.push(line(a,b,{'data-eye-link':''}));
    for(const [cx,cy] of [a,b])lines.push(svg('circle',{cx,cy,r:5,'data-eye':''}));
   }else for(const e of eyes)nodes.push({id:e.spec[0],pivot:e.at,eyes:[e]});
   if(control.type!=='gaze')add(id);
   for(const c of rig.controls.values())if(c.group===group&&c.type!=='gaze')add(c.id,/Ear|Cheek|Mouth_Joe|mouth00|eyebrow/i.test(c.id));
  }else{
   add(id);
   if(group!=='other')for(const c of rig.controls.values()){
    if(c.group!==group||group==='fingers'&&c.side!==control.side)continue;
    add(c.id,true);
    const p=c.bone.parent;
    if(c.type!=='grip'&&p?.isBone&&p!==rig.get('Head')&&nodes.at(-1)?.id===c.id){
     const a=project(p,w,h),b=at(c.id);if(a&&b)lines.push(line(a,b));
    }
   }
  }
  if(options.rotate&&isRotatable(control)&&at(id)){
   const center=at(id),orientation=cam.quaternion.clone().invert().multiply(angle(control.bone));
   const radius=clamp(Math.min(w,h)*.19,coarseUI?58:48,76);
   const obstacles=[[30,h-30],[w-30,h-30],[30,30],[w-30,30],[68,30],[w-68,30]];
   rings=edit?.rings||rotationRings(center,orientation,radius,obstacles,w,h,coarseUI);
   nodes.splice(0);add(id);
   lines.length=0;
   for(const back of [true,false])for(const ring of rings){
    const pts=back?ring.points.slice(32):ring.points.slice(0,33);
    lines.push(svg('path',{'data-ring':ring.axis,d:'M'+pts.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join('L'),
     fill:'none',stroke:ring.color,'stroke-width':edit?.ring===ring?4:2.5,opacity:back?.42:1}));
   }
   for(const ring of rings){
    const [x,y]=ring.label,label=svg('g',{'data-axis-label':ring.axis});
    label.append(svg('circle',{cx:x,cy:y,r:coarseUI?13:10,style:'fill:'+ring.color}));
    const text=svg('text',{x,y:y+4,'text-anchor':'middle'});text.textContent=ring.axis;
    label.append(text);markers.push(label);
   }
   if(edit?.ring&&edit.next){
    const [x,y]=edit.ring.center;
    const readout=svg('text',{x:clamp(x,34,w-34),y:clamp(y>radius+30?y-radius-14:y+radius+23,16,h-12),
     'text-anchor':'middle','data-angle':'',fill:edit.ring.color});
    readout.textContent=edit.ring.axis+' '+edit.degrees+'°';markers.push(readout);
   }
  }
  hits=layoutHandles(nodes,w,h,coarseUI);
  for(const hit of hits){
   const c=rig.controls.get(hit.id),chosen=c===control,[cx,cy]=hit.at;
   if(distance(hit.at,hit.pivot)>3)lines.push(line(hit.pivot,hit.at,{'data-leader':''}));
   const r=(coarseUI?7:5.5)+(chosen?1.5:0);
   if(chosen)markers.push(svg('circle',{cx,cy,r:r+4,'data-halo':'',...(hit.eyes?{'data-eye-halo':''}:{})}));
   markers.push(svg('circle',{cx,cy,r,'data-joint':hit.id,'data-zone':color(c),
    ...(chosen?{'data-active':''}:{}),...(hit.eyes?{'data-eye':''}:{})}));
  }
  layer.toggleAttribute('data-dragging',!!edit?.next);layer.replaceChildren(...lines,...markers);
 }
 function pick(p,touch){
  let best=touch?24:14,hit;
  for(const h of hits){
   const d=h.eyes?.length===2?Math.min(distance(p,h.at),...h.eyes.map(e=>distance(p,e.at))):distance(p,h.at);
   if(d<best){best=d;hit=h;}
  }
  if(rings.length&&(!hit||best>(touch?15:9))){
   const ring=pickRing(rings,p,touch);
   if(ring)return {id:active.id,ring};
  }
  return hit;
 }
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
 function intersection(p,plane){
  ray.setFromCamera(new Vector2(p[0]*2/canvas.clientWidth-1,1-p[1]*2/canvas.clientHeight),cam);
  return ray.ray.intersectPlane(plane,new Vector3());
 }
 function cancel(){
  if(!edit)return;
  const g=edit;edit=null;
  if(g.next){g.operation.restore();sample?.(g.entry.spec.joints);}
  draw();
 }
 function down(e){
  const entry=current();if(!entry||e.button!==0)return;
  const p=local(e);
  if(e.pointerType==='touch'){
   touches.set(e.pointerId,p);
   if(touches.size>1){
    if(edit&&touches.size===2){
     cancel();pinch=zoom([...touches.values()]);
    }
    if(pinch){stop(e);canvas.setPointerCapture(e.pointerId);}
    return;
   }
  }
  if(edit){stop(e);return;}
  const hit=pick(p,e.pointerType==='touch'),c=hit&&entry.puppet.controls.get(hit.id);
  if(!c)return;
  const {spec,puppet}=entry;
  const g={entry,puppet,id:e.pointerId,p,hit,c,ring:hit.ring};
  if(hit.ring){g.rings=rings;g.angle=ringDrag(hit.ring,p);}
  else if(c.type!=='gaze'){
   g.plane=new Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new Vector3()),point(c.bone));
   g.start=intersection(p,g.plane);if(!g.start)return;
  }
  stop(e);canvas.setPointerCapture(e.pointerId);
  if(options.id!==c.id){options={...options,id:c.id};select?.(c.id);}
  g.operation=beginPoseEdit(puppet,c,spec.joints,spec.hands,options);
  edit=g;draw();
 }
 function move(e){
  const p=local(e);
  if(touches.has(e.pointerId))touches.set(e.pointerId,p);
  if(pinch){
   stop(e);
   if(touches.size===2)pinch([...touches.values()]);
   return;
  }
  if(!edit){
   canvas.toggleAttribute('data-over-joint',!!(current()&&pick(p,false)));return;
  }
  const g=edit;if(g.id!==e.pointerId)return;
  stop(e);
  if(!g.next&&distance(g.p,p)<(e.pointerType==='touch'?5:3))return;
  if(current()!==g.entry||g.entry.puppet!==g.puppet){cancel();return;}
  const dx=p[0]-g.p[0],dy=p[1]-g.p[1];
  if(g.ring){
   const r=g.angle(p);g.degrees=Math.round(radToDeg(r));g.next=g.operation.ring(g.ring.unit,r);
  }else if(g.hit.eyes){
   g.next=g.operation.look(g.hit.eyes.map(h=>h.drag(dx,dy)));
  }else if(['grip','rotate','bend'].includes(g.c.type)||options.rotate){
   g.next=g.operation.swipe(dx,dy,cam.quaternion);
  }else{
   const target=intersection(p,g.plane);if(!target)return;
   const factor=g.c.type==='face'?.18:g.c.type==='hair'?.4:1;
   g.next=g.operation.drag(target.sub(g.start).multiplyScalar(factor));
  }
  sample?.(g.next);previewPose();
 }
 function finish(e){
  touches.delete(e.pointerId);
  if(pinch){
   stop(e);if(touches.size<2)pinch(null);
   if(!touches.size)pinch=null;
   return;
  }
  if(edit?.id!==e.pointerId)return;
  stop(e);
  if(e.type!=='pointerup'||current()!==edit.entry){cancel();return;}
  const g=edit;edit=null;
  if(g.next)commit(g.entry,g.next);
  draw();
 }
 function key(e){if(e.key==='Escape'&&edit){e.preventDefault();cancel();}}
 function blur(){cancel();touches.clear();pinch?.(null);pinch=null;canvas.removeAttribute('data-over-joint');}
 const events={pointerdown:down,pointermove:move,pointerup:finish,pointercancel:finish,lostpointercapture:finish};
 for(const [type,fn] of Object.entries(events))canvas.addEventListener(type,fn,true);
 window.addEventListener('keydown',key);
 window.addEventListener('blur',blur);
 return {paint,cancel,configure(value){
   const redraw=options.id!==value.id||options.rotate!==value.rotate;
   options={...value};if(redraw)draw();
  },
  destroy(){
   for(const [type,fn] of Object.entries(events))canvas.removeEventListener(type,fn,true);
   window.removeEventListener('keydown',key);window.removeEventListener('blur',blur);
   layer.remove();
  },layer};
}
