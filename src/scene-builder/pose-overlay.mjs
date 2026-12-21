import {Plane,Raycaster,Vector2,Vector3,MathUtils} from '../vendor/three/build/three.module.min.js';
import {rotationRings,pickRing,ringDrag} from './rotation-rings.mjs';
import {beginPoseEdit,isRotatable} from './pose-rig.mjs';
import {point,angle} from './limbs.mjs';
import {jointChoice} from './joint-choice.mjs';
import {rigText} from './rig-text.mjs';
import {distance,layoutHandles,pickHandle} from './pose-handles.mjs';
export {layoutHandles};

const {clamp,radToDeg}=MathUtils;
const svg=(tag,attrs={})=>{
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 return el;
};
const line=([x1,y1],[x2,y2],attrs)=>svg('line',{x1,y1,x2,y2,...attrs});
const sides=['L','R'];
const limbs=sides.flatMap(side=>['Wrist_','Ankle_','Arm_2_','Leg_2_'].map(k=>k+side));
const body=['Head','Spine_3','Skl_Root',...limbs];
const detail=sides.flatMap(side=>['Arm_1_','Leg_1_','Toe_','Clavicle_'].map(k=>k+side)).concat('Spine_2','Neck');
const paths=[
 ['Head','Neck','Spine_3','Spine_2','Skl_Root'],
 ...sides.flatMap(s=>[['Spine_3','Clavicle_'+s,'Arm_1_'+s,'Arm_2_'+s,'Wrist_'+s],
  ['Skl_Root','Leg_1_'+s,'Leg_2_'+s,'Ankle_'+s,'Toe_'+s]])
];
const color=c=>['hair','other'].includes(c.group)?c.group:c.side||'center';

export function poseOverlay({canvas,surface,cam,current,draw,previewPose,select,commit,sample,zoom}){
 const layer=svg('svg',{class:'sb-joint-overlay','aria-hidden':'true'});layer.style.display='none';surface.append(layer);
 const ray=new Raycaster(),coarse=matchMedia('(any-pointer:coarse)');
 let active=null,hits=[],rings=[],edit=null,pinch=null,options={id:'Head'};
 const touches=new Map();
 const choose=id=>{if(current()?.puppet.controls.has(id))select?.(id);};
 const choice=jointChoice(canvas,surface,choose);
 function buttons(){
  const stage=surface.closest('#stage-box');
  if(!stage)return [];
  const box=canvas.getBoundingClientRect(),blocked=[];
  for(const b of stage.querySelectorAll('.sb-frame-actions button,.sb-rig-hud button')){
   const r=b.getBoundingClientRect();
   if(r.width&&r.height)blocked.push([r.left-box.left,r.top-box.top,r.right-box.left,r.bottom-box.top]);
  }
  return blocked;
 }
 const local=e=>{const box=canvas.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top];};
 function project(node,w,h){
  if(!node)return;
  const p=point(node).project(cam);
  if(p.z>=-1&&p.z<=1)return [(p.x+1)*w*.5,(1-p.y)*h*.5];
 }
 function paint(){
  const entry=current(),rig=entry?.puppet,w=canvas.clientWidth,h=canvas.clientHeight;
  const control=rig?.controls.get(options.id)??rig?.controls.get('Head');
  hits=[];rings=[];active=control;
  if(!control||!w||!h){
   if(layer.style.display!=='none'){
    layer.style.display='none';layer.replaceChildren();
    canvas.removeAttribute('aria-description');choice.close();
   }
   return;
  }
  const {id}=control,coarseUI=coarse.matches||w<460;
  const rotate=options.rotate&&isRotatable(control);
  const obstacles=buttons();
  layer.style.display='';
  canvas.setAttribute('aria-description',rigText('keys',options.lang));
  layer.setAttribute('viewBox','0 0 '+w+' '+h);
  const nodes=[],lines=[],markers=[],seen=new Map();
  const at=k=>{if(!seen.has(k))seen.set(k,project(rig.get(k),w,h));return seen.get(k);};
  const added=new Set();
  const add=(key,optional=true)=>{
   const c=rig.controls.get(key);
   if(!c||c.type==='gaze'||added.has(key))return;
   added.add(key);
   let pivot=at(c.type==='grip'?'Wrist_'+c.side:key);
   if(key==='Mouth_Joe'){
    const chin=at('Head'),l=at('Mouth_Corner_L'),r=at('Mouth_Corner_R');
    if(chin&&l&&r)pivot=chin.map((v,i)=>v*.68+(l[i]+r[i])*.16);
   }
   if(c.anchor){
    const v=c.bone.localToWorld(c.anchor.clone()).project(cam);
    if(v.z< -1||v.z>1)return;
    pivot=[(v.x+1)*w*.5,(1-v.y)*h*.5];
   }
   if(!pivot)return;
   nodes.push({id:key,pivot,side:c.side,optional});
   if((c.group==='hair'||c.digit)&&c.bone.parent?.isBone&&c.bone.parent!==rig.get('Head')){
    const from=project(c.bone.parent,w,h);
    if(from&&distance(from,pivot)>4)lines.push(line(from,pivot,{'data-link':''}));
   }
  };
  if(!rotate){
   for(const k of body)add(k,false);
   for(const path of paths)for(let i=1;i<path.length;i++){
    const a=at(path[i-1]),b=at(path[i]);if(a&&b)lines.push(line(a,b));
   }
   const eyes=rig.gaze?.controls.map(c=>c.project(cam,w,h)).filter(Boolean)||[];
   if(eyes.length===2){
    const [a,b]=eyes.map(e=>e.at);
    nodes.push({id:'Gaze',eyes,pivot:[(a[0]+b[0])/2,(a[1]+b[1])/2],optional:true});
    if(id==='Gaze')lines.push(line(a,b,{'data-eye-link':''}));
   }
   for(const e of eyes){
    const key=e.spec[0];
    nodes.push({id:key,pivot:e.at,eyes:[e],side:key.at(-1),optional:true});
   }
   for(const k of detail)add(k);
   for(const c of rig.controls.values())if(c.group!=='other')add(c.id);
   for(const c of rig.controls.values())if(c.group==='other')add(c.id);
  }
  if(rotate&&at(id)){
   const center=at(id),orientation=cam.quaternion.clone().invert().multiply(angle(control.bone));
   const radius=clamp(Math.min(w,h)*.19,coarseUI?58:48,76);
   const obstacles=[[30,h-30],[w-30,h-30],[30,30],[w-30,30],[68,30],[w-68,30]];
   rings=edit?.rings||rotationRings(center,orientation,radius,obstacles,w,h,coarseUI);
   add(id,false);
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
  hits=layoutHandles(nodes,w,h,coarseUI,rotate?[]:obstacles);
  for(const hit of hits){
   // Selection never reorders the surrounding handles or moves a shared target.
   const picked=hit.members.find(m=>m.id===id);
   if(picked){hit.id=id;hit.pivot=picked.pivot;hit.eyes=picked.eyes;}
   const c=rig.controls.get(hit.id),chosen=!!picked,[cx,cy]=hit.at;
   const crowded=hit.members.length>1;
   if(distance(hit.at,hit.pivot)>3)lines.push(line(hit.pivot,hit.at,{'data-leader':''}));
   const r=(coarseUI?8:6.5)+(chosen?1.5:0);
   if(chosen)markers.push(svg('circle',{cx,cy,r:r+4,'data-halo':'',...(hit.eyes?{'data-eye-halo':''}:{})}));
   markers.push(svg('circle',{cx,cy,r,'data-joint':hit.id,'data-zone':color(c),
    ...(chosen?{'data-active':''}:{}),...(hit.eyes?{'data-eye':''}:{}),
    ...(crowded?{'data-nearby':hit.members.map(m=>m.id).join(' ')}:{})}));
   if(crowded)markers.push(svg('path',{'data-plus-mark':'',...(hit.eyes?{'data-eye-mark':''}:{}),
    d:'M'+(cx-3.1)+' '+cy+'h6.2 M'+cx+' '+(cy-3.1)+'v6.2'}));
  }
  layer.toggleAttribute('data-dragging',!!edit?.next);layer.replaceChildren(...lines,...markers);
 }
 function pick(p,touch){
  const hit=pickHandle(hits,p,touch);
  if(rings.length&&(!hit||distance(p,hit.at)>(touch?15:9))){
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
  choice.close();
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
  const {puppet}=entry;
  const g={entry,puppet,id:e.pointerId,p,hit,c,ring:hit.ring};
  if(hit.ring){g.rings=rings;g.angle=ringDrag(hit.ring,p);}
  else if(c.type!=='gaze'){
   g.plane=new Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new Vector3()),point(c.bone));
   g.start=intersection(p,g.plane);if(!g.start)return;
  }
  stop(e);canvas.setPointerCapture(e.pointerId);
  choice.hideTip();
  // Wait for a real drag before changing the active joint. A tap, a pinch or
  // a cancelled contact must never move a neighboring bone.
  edit=g;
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
   const entry=current(),hit=entry&&pick(p,false);
   canvas.toggleAttribute('data-over-joint',!!hit);
   if(e.pointerType==='mouse'&&!e.buttons)choice.showTip(hit&&!hit.ring?hit:null,entry?.puppet,options.lang);
   return;
  }
  const g=edit;if(g.id!==e.pointerId)return;
  stop(e);
  if(!g.next&&distance(g.p,p)<(e.pointerType==='touch'?8:4))return;
  if(current()!==g.entry||g.entry.puppet!==g.puppet){cancel();return;}
  if(!g.operation){
   if(options.id!==g.c.id)choose(g.c.id);
   const {joints,hands}=g.entry.spec;
   g.operation=beginPoseEdit(g.puppet,g.c,joints,hands,options);
  }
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
  else if(!g.ring&&!g.operation)choice.open(g.hit,g.puppet,options.lang,false,options.id);
  draw();
 }
 function key(e){
  if(e.key==='Escape'&&(edit||choice.visible())){
   e.preventDefault();e.stopPropagation();
   if(choice.visible())choice.close(true);else cancel();
   return;
  }
  if(e.target!==canvas||e.altKey||e.ctrlKey||e.metaKey||!hits.length||edit||rings.length)return;
  const index=hits.findIndex(h=>h.id===options.id);
  if(e.key==='Enter'||e.key===' '){
   e.preventDefault();choice.open(hits[Math.max(0,index)],current().puppet,options.lang,true,options.id);
  }else if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.key)){
   const step=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1;
   e.preventDefault();choose(hits[(index+step+hits.length)%hits.length].id);
  }
 }
 function blur(){cancel();touches.clear();pinch?.(null);pinch=null;canvas.removeAttribute('data-over-joint');}
 const events={pointerdown:down,pointermove:move,pointerup:finish,pointercancel:finish,lostpointercapture:finish};
 for(const [type,fn] of Object.entries(events))canvas.addEventListener(type,fn,true);
 window.addEventListener('keydown',key,true);
 window.addEventListener('blur',blur);
 return {paint,cancel,configure(value){
   const redraw=options.id!==value.id||options.rotate!==value.rotate||options.lang!==value.lang;
   if(redraw)choice.close();
   options={...value};if(redraw)draw();
  },
  destroy(){
   for(const [type,fn] of Object.entries(events))canvas.removeEventListener(type,fn,true);
   window.removeEventListener('keydown',key,true);window.removeEventListener('blur',blur);
   choice.destroy();layer.remove();
  },layer};
}
