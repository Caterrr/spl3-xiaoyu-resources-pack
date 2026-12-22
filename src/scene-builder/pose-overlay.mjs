import {Plane,Raycaster,Vector2,Vector3,MathUtils} from '../vendor/three/build/three.module.min.js';
import {rotationRings,pickRing,ringDrag} from './rotation-rings.mjs';
import {beginPoseEdit,isRotatable,poseTargets} from './pose-rig.mjs';
import {point,angle} from './limbs.mjs';
import {bodyShape,widgetOutline} from './rig-shapes.mjs';
import {jointChoice} from './joint-choice.mjs';
import {rigText} from './rig-text.mjs';
import {distance,layoutHandles,pickHandle,wireDistance} from './pose-handles.mjs';
export {layoutHandles};

const {clamp,radToDeg}=MathUtils;
const svg=(tag,attrs={})=>{
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 return el;
};
const line=([x1,y1],[x2,y2],attrs)=>svg('line',{x1,y1,x2,y2,...attrs});
const color=c=>c.group==='hair'?'hair':c.side||'center';

export function poseOverlay({canvas,surface,cam,current,draw,previewPose,select,commit,sample,zoom}){
 const layer=svg('svg',{class:'sb-joint-overlay','aria-hidden':'true'});layer.style.display='none';surface.append(layer);
 const ray=new Raycaster(),coarse=matchMedia('(any-pointer:coarse)');
 let active=null,hits=[],rings=[],edit=null,pinch=null,options={id:'Head'};
 const touches=new Map();
 let folded=false;
 const choose=id=>{if(current()?.puppet?.controls.has(id))select?.(id);};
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
    folded=false;layer.style.display='none';layer.replaceChildren();
    canvas.removeAttribute('aria-description');choice.close();
   }
   return;
  }
  const zone=options.zone||'body',targets=poseTargets(rig.controls,options.rotate)[zone];
  const {id}=control,coarseUI=coarse.matches||w<460;
  const rotate=options.rotate&&isRotatable(control);
  const obstacles=buttons();
  layer.style.display='';
  canvas.setAttribute('aria-description',rigText('keys',options.lang));
  layer.setAttribute('viewBox','0 0 '+w+' '+h);
  const nodes=[],lines=[],markers=[],seen=new Map();
  const at=k=>{if(!seen.has(k))seen.set(k,project(rig.get(k),w,h));return seen.get(k);};
  const toScreen=v=>{
   v.project(cam);
   if(v.z>=-1&&v.z<=1)return [(v.x+1)*w*.5,(1-v.y)*h*.5];
  };
  const add=key=>{
   const c=rig.controls.get(key);
   if(!c||c.type==='gaze')return;
   if(c.group==='body'){
    const shape=bodyShape(rig,c,rotate,toScreen,coarseUI,w);
    if(shape)nodes.push({id:key,side:c.side,...shape});
    return;
   }
   let pivot=at(key);
   if(c.type==='grip'){
    pivot=at('Wrist_'+c.side);
   }else if(c.type==='blink'){
    const head=rig.get('Head');
    const offset=new Vector3(c.side==='L'?.33:-.33,.245,.24)
     .applyQuaternion(rig.headOrientation()).multiplyScalar(rig.character.getWorldScale(new Vector3()).x);
    pivot=toScreen(point(head).add(offset));
   }else if(key==='HairRoot'){
    const offset=new Vector3(0,.46,0).applyQuaternion(rig.headOrientation()).multiplyScalar(rig.character.getWorldScale(new Vector3()).x);
    pivot=toScreen(point(c.bone).add(offset));
   }else if(c.digit){
    // One target at the end of the digit drives all of its knuckles.
    let end=c;
    for(const joint of rig.controls.values()){
     if(joint.side===c.side&&joint.digit?.index===c.digit.index&&joint.digit.segment>end.digit.segment)end=joint;
    }
    const tip=at(end.id);
    if(tip)pivot=tip;
   }else if(key==='Mouth_Joe'){
    const chin=at('Head'),l=at('Mouth_Corner_L'),r=at('Mouth_Corner_R');
    if(chin&&l&&r)pivot=chin.map((v,i)=>v*.68+(l[i]+r[i])*.16);
   }else if(c.anchor)pivot=toScreen(c.bone.localToWorld(c.anchor.clone()));
   if(pivot)nodes.push({id:key,pivot,side:c.side});
  };
  if(!rotate||folded||zone==='body'){
   for(const k of targets)if(!rotate||folded||k!==id)add(k);
   if(zone==='face'){
    const eyes=rig.gaze?.controls.map(c=>c.project(cam,w,h)).filter(Boolean)||[];
    if(eyes.length===2){
     const [a,b]=eyes.map(e=>e.at);
     // Place the linked gaze frame above the face, as in the Blender rig.
     // Both irises remain visible even when editing a single eye.
     const span=clamp(distance(a,b),coarseUI?94:70,Math.min(w*.53,178));
     const cx=(a[0]+b[0])/2,cy=Math.max(24,(a[1]+b[1])/2-span*.99);
     const points=eyes.map(e=>({id:e.spec[0],side:e.spec[0].at(-1),eyes:[e],
      pivot:[cx+Math.sign(e.at[0]-cx)*span*.5,cy]}));
     nodes.unshift({id:'Gaze',eyes,pivot:[cx,cy]},...points);
    }
   }
  }
  if(rotate&&!folded&&at(id)){
   const pivot=at(id),orientation=cam.quaternion.clone().invert().multiply(angle(control.bone));
   const radius=Math.min(clamp(Math.min(w,h)*.19,coarseUI?58:48,76),Math.min(w,h)*.43);
   const center=pivot.map((x,i)=>clamp(x,radius+2,(i?h:w)-radius-2));
   const blocked=obstacles.flatMap(([l,t,r,b])=>[[l,(t+b)/2],[(l+r)/2,(t+b)/2],[r,(t+b)/2]]);
   rings=edit?.rings||rotationRings(center,orientation,radius,blocked,w,h,coarseUI);
   // Keep the whole control reachable near the canvas edge and visibly
   // tether it to the true pivot. Rotations still use the bone's own frame.
   const origin=rings[0].center;
   // Keep distant FK rings selectable, but never put a second control
   // underneath an axis label. Tap the centre to see the whole rig again.
   for(let i=nodes.length-1;i>=0;i--){
    if(distance(nodes[i].pivot,origin)<radius+(coarseUI?37:23))nodes.splice(i,1);
   }
   // The axis centre is fixed, never fed through the collision solver.
   if(distance(origin,pivot)>4)lines.push(line(pivot,origin,{'data-leader':''}));
   for(const back of [true,false])for(const ring of rings){
    const pts=back?ring.points.slice(32):ring.points.slice(0,33);
    lines.push(svg('path',{'data-ring':ring.axis,d:'M'+pts.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join('L'),
     fill:'none',stroke:ring.color,'stroke-width':edit?.ring===ring?4:2.5,opacity:back?.42:1}));
   }
   for(const ring of rings){
    const [x,y]=ring.label,label=svg('g',{'data-axis-label':ring.axis});
    label.append(svg('circle',{cx:x,cy:y,r:coarseUI?15:11,style:'fill:'+ring.color}));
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
  hits=layoutHandles(nodes,w,h,coarseUI,obstacles);
  if(rings.length){
   const pivot=rings[0].center,center={id,pivot,side:control.side};
   hits=hits.filter(h=>distance(h.at,pivot)>rings[0].radius+(coarseUI?37:23)
    &&(!h.shape||wireDistance(h.shape,pivot[0]-h.at[0],pivot[1]-h.at[1])>rings[0].radius+(coarseUI?22:12)));
   hits.unshift({...center,at:pivot,members:[center]});
  }
  layer.toggleAttribute('data-rotating',!!rings.length);
  for(const hit of hits){
   // Selection never reorders the surrounding handles or moves a shared target.
   const picked=hit.members.find(m=>m.id===id);
   if(picked){hit.id=id;hit.pivot=picked.pivot;hit.eyes=picked.eyes;hit.shape=picked.shape;}
   const c=rig.controls.get(hit.id),chosen=!!picked,[cx,cy]=hit.at;
   const crowded=hit.members.length>1;
   if(distance(hit.at,hit.pivot)>(coarseUI?11:6))lines.push(line(hit.pivot,hit.at,{'data-leader':''}));
   hit.contours=widgetOutline(hit,c,hits,coarseUI);
   const d=hit.contours.map(path=>'M'+path.map(([x,y])=>x.toFixed(1)+' '+y.toFixed(1)).join('L')).join('');
   markers.push(svg('path',{d,'data-joint':hit.id,'data-zone':color(c),
    ...(chosen?{'data-active':''}:{}),...(crowded?{'data-nearby':hit.members.map(m=>m.id).join(' ')}:{})}));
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
   if(ring===undefined&&!hit)return {ambiguous:true};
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
  const entry=current();if(!entry?.puppet||e.button!==0)return;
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
  if(hit?.ambiguous){stop(e);return;}
  if(!c)return;
  const {puppet}=entry;
  const shared=hit.members?.length>1&&hit.id!==options.id;
  const g={entry,puppet,id:e.pointerId,p,hit,c,ring:hit.ring,shared};
  if(hit.ring){g.rings=rings;g.angle=ringDrag(hit.ring,p);}
  else if(!['gaze','blink'].includes(c.type)){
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
   if(e.pointerType==='mouse'&&!e.buttons)choice.showTip(hit?.id&&!hit.ring?hit:null,entry?.puppet,options.lang);
   return;
  }
  const g=edit;if(g.id!==e.pointerId)return;
  stop(e);
  if(g.shared)return;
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
  }else if(['grip','blink','rotate','bend'].includes(g.c.type)||options.rotate){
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
  else if(options.rotate&&!g.ring&&g.hit.members.length===1&&g.c.id===options.id)folded=!folded;
  else if(!g.ring&&!g.operation)choice.open(g.hit,g.puppet,options.lang,false,options.id);
  draw();
 }
 function key(e){
  if(e.key==='Escape'&&(edit||choice.visible())){
   e.preventDefault();e.stopPropagation();
   if(choice.visible())choice.close(true);else cancel();
   return;
  }
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||edit||!active||!current()?.puppet)return;
  if(e.target.closest?.('input,textarea,select,[contenteditable],dialog')||document.querySelector('dialog[open]'))return;
  const shortcut=e.key.toLowerCase();
  if(isRotatable(active)&&(shortcut==='g'||shortcut==='r'||e.key==='Escape'&&options.rotate)){
   e.preventDefault();e.stopPropagation();
   if(shortcut==='r'&&folded){folded=false;draw();return;}
   document.getElementById(shortcut==='r'?'rig-rotate':'rig-drag')?.click();
   return;
  }
  if(e.target!==canvas||!hits.length)return;
  if(rings.length){
   if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.key)){
    const list=poseTargets(current().puppet.controls,true)[options.zone];
    const step=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1;
    e.preventDefault();choose(list[(list.indexOf(options.id)+step+list.length)%list.length]);
   }
   return;
  }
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
   const redraw=options.id!==value.id||options.zone!==value.zone||options.rotate!==value.rotate||options.lang!==value.lang;
   if(redraw){choice.close();folded=false;}
   options={...value};if(redraw)draw();
  },
  destroy(){
   for(const [type,fn] of Object.entries(events))canvas.removeEventListener(type,fn,true);
   window.removeEventListener('keydown',key,true);window.removeEventListener('blur',blur);
   choice.destroy();layer.remove();
  },layer};
}
