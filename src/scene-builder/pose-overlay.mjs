import {Plane,Raycaster,Vector2,Vector3,MathUtils} from '../vendor/three/build/three.module.min.js';
import {rotationRings,screenRing,pickRing,ringDrag} from './rotation-rings.mjs';
import {beginPoseEdit,isRotatable,poseTargets} from './pose-rig.mjs';
import {point,angle} from './limbs.mjs';
import {bodyAnchor,bodyPart,headArc,eyeHandles} from './rig-shapes.mjs';
import {jointChoice} from './joint-choice.mjs';
import {rigText} from './rig-text.mjs';
import {distance,layoutHandles,pickHandle,pickPivot} from './pose-handles.mjs';
export {layoutHandles};

const {clamp,radToDeg}=MathUtils;
const svg=(tag,attrs={})=>{
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 return el;
};
const line=([x1,y1],[x2,y2],attrs)=>svg('line',{x1,y1,x2,y2,...attrs});
const pathD=pts=>'M'+pts.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join('L');
const color=c=>c.group==='hair'?'hair':c.side||'center';

// Paint a short, translucent trace on the actual limb, including when
// its screen target was moved aside to make room for a finger.
function partPreview(c,hit,at,rotate){
 const pivot=hit.pivot;
 const chain=c.chain&&!rotate?c.chain.map(at):[];
 if(chain.length&&chain.every(Boolean)){
  if(c.type==='reach')chain.push(pivot);
  return svg('path',{d:pathD(chain),'data-part':c.id,'stroke-width':clamp(distance(chain[0],chain[1])*.45,12,32)});
 }
 const face=c.id==='Head';
 const [cx,cy]=face&&at('Head')?pivot.map((n,i)=>n*.63+at('Head')[i]*.37):pivot;
 return svg('circle',{cx,cy,r:face?hit.span||22:16,'data-part':c.id});
}

export function poseOverlay({canvas,surface,cam,current,draw,previewPose,select,commit,sample,zoom,frontHit}){
 const layer=svg('svg',{class:'sb-joint-overlay','aria-hidden':'true'});layer.style.display='none';surface.append(layer);
 const ray=new Raycaster(),coarse=matchMedia('(any-pointer:coarse)');
 let active=null,hits=[],rings=[],edit=null,pinch=null,options={id:'Head'};
 const touches=new Map(),stage=surface.closest('#stage-box');
 let buttonTouch=null;
 let folded=false,hover=null,chosenGroup=null;
 function highlight(hit){
  const id=hit?.id||null;
  canvas.toggleAttribute('data-over-joint',!!id);
  if(hover!==id){hover=id;paint();}
 }
 const choose=id=>{if(current()?.puppet?.controls.has(id))select?.(id);};
 const choice=jointChoice(canvas,surface,id=>{
  const group=hits.find(h=>h.members.some(m=>m.id===id));
  choose(id);
  chosenGroup=group?.members.length>1?group.members.map(m=>m.id).join(' '):null;
 });
 function buttons(){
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
    hover=null;folded=false;chosenGroup=null;layer.style.display='none';layer.replaceChildren();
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
  const nodes=[],lines=[],markers=[],feedback=[],seen=new Map();
  const at=k=>{if(!seen.has(k))seen.set(k,project(rig.get(k),w,h));return seen.get(k);};
  const toScreen=v=>{
   v.project(cam);
   if(v.z>=-1&&v.z<=1)return [(v.x+1)*w*.5,(1-v.y)*h*.5];
  };
  const add=key=>{
   const c=rig.controls.get(key);
   if(!c||c.type==='gaze'||c.type==='blink')return;
   if(c.group==='body'){
    const shape=bodyAnchor(rig,c,at,toScreen,rotate);
    if(shape)nodes.push({id:key,side:c.side,...shape});
    return;
   }
   let pivot=at(key);
   if(c.type==='grip'){
    pivot=at('Wrist_'+c.side);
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
    nodes.unshift(...eyeHandles(eyes,rig.gaze?.blink,coarseUI));
   }
  }
  if(rotate&&!folded&&at(id)){
   const pivot=at(id),orientation=cam.quaternion.clone().invert().multiply(angle(control.bone));
   const radius=Math.min(clamp(Math.min(w,h)*.19,coarseUI?58:48,76),Math.min(w,h)*.43);
   const margin=Math.min(radius+(coarseUI?22:11),Math.min(w,h)/2);
   const center=pivot.map((x,i)=>clamp(x,margin,(i?h:w)-margin));
   const blocked=obstacles.flatMap(([l,t,r,b])=>[[l,(t+b)/2],[(l+r)/2,(t+b)/2],[r,(t+b)/2]]);
   rings=edit?.rings||(options.axes?rotationRings(center,orientation,radius,blocked,w,h,coarseUI):
    [screenRing(center,orientation,radius,blocked)]);
   // Keep the whole control reachable near the canvas edge and visibly
   // tether it to the true pivot. Rotations still use the bone's own frame.
   const origin=rings[0].center;
   // Keep distant joints selectable, but never put a second control
   // underneath an axis label. Tap the centre to see the whole rig again.
   for(let i=nodes.length-1;i>=0;i--){
    if(distance(nodes[i].pivot,origin)<radius+(coarseUI?44:26))nodes.splice(i,1);
   }
   // The axis centre is fixed, never fed through the collision solver.
   if(distance(origin,pivot)>4)lines.push(line(pivot,origin,{'data-leader':''}));
   if(rings.length===1){
    const {radius:r,grip}=rings[0],[cx,cy]=origin;
    lines.push(svg('circle',{cx,cy,r,'data-ring':'screen'}));
    const [x,y]=edit?.grip||grip;
    markers.push(svg('circle',{cx:x,cy:y,r:coarseUI?8:6,'data-grip':''}));
   }else{
    for(const back of [true,false])for(const ring of rings){
     const pts=back?ring.points.slice(32):ring.points.slice(0,33);
     lines.push(svg('path',{'data-ring':ring.axis,d:pathD(pts),fill:'none',stroke:ring.color,
      'stroke-width':edit?.ring===ring?4:2.5,opacity:edit?.ring&&edit.ring!==ring?.15:back?.42:1}));
    }
    for(const ring of rings){
     const [x,y]=ring.label,label=svg('g',{'data-axis-label':ring.axis,opacity:edit?.ring&&edit.ring!==ring?.2:1});
     label.append(svg('circle',{cx:x,cy:y,r:coarseUI?15:11,style:'fill:'+ring.color}));
     const text=svg('text',{x,y:y+4,'text-anchor':'middle'});text.textContent=ring.axis;
     label.append(text);markers.push(label);
    }
   }
   if(edit?.ring&&edit.next){
    const [x,y]=edit.ring.center;
    const readout=svg('text',{x:clamp(x,34,w-34),y:clamp(y>radius+30?y-radius-14:y+radius+23,16,h-12),
     'text-anchor':'middle','data-angle':'',fill:edit.ring.axis?edit.ring.color:'#fff'});
    readout.textContent=(edit.ring.axis?edit.ring.axis+' ':'')+edit.degrees+'°';markers.push(readout);
   }
  }
  hits=layoutHandles(nodes,w,h,coarseUI,obstacles);
  if(rings.length){
   const pivot=rings[0].center,center={id,pivot,side:control.side};
   hits=hits.filter(h=>distance(h.at,pivot)>rings[0].radius+(coarseUI?44:26));
   hits.unshift({...center,at:pivot,members:[center]});
  }
  layer.toggleAttribute('data-rotating',!!rings.length);
  for(const hit of hits){
   // Selection never reorders the surrounding handles or moves a shared target.
   const picked=hit.members.find(m=>m.id===id);
   if(picked){hit.id=id;hit.pivot=picked.pivot;hit.eyes=picked.eyes;hit.span=picked.span;}
   const c=rig.controls.get(hit.id),[cx,cy]=hit.at;
   const crowded=hit.members.length>1,lit=(edit?.c?.id||hover)===hit.id;
   const attrs={'data-joint':hit.id,'data-zone':color(c),
    ...(picked?{'data-active':''}:{}),...(lit?{'data-lit':''}:{}),
    ...(crowded?{'data-nearby':hit.members.map(m=>m.id).join(' ')}:{})};
   if(lit&&!rings.length&&!crowded){
    if(!edit?.next&&hit.eyes?.length===2){
     for(const {at:[cx,cy]} of hit.eyes)feedback.push(svg('circle',{cx,cy,r:14,'data-part':hit.id}));
    }else if(!edit?.next||c.chain&&!rotate)feedback.push(partPreview(c,hit,at,rotate));
   }
   if(distance(hit.at,hit.pivot)>(coarseUI?10:6))lines.push(line(hit.pivot,hit.at,{'data-leader':''}));
   if(hit.span&&!crowded&&!rings.length)hit.contours=headArc(hit,hits,coarseUI);
   if(hit.contours){
    markers.push(svg('path',{d:hit.contours.map(pathD).join(''),'data-kind':'head',...attrs}));
   }else if(picked&&rings.length===1){
    markers.push(svg('circle',{cx,cy,r:coarseUI?6:5,'data-kind':'pivot',...attrs}));
   }else if(hit.id==='Gaze'&&!crowded){
    markers.push(svg('path',{d:'M'+(cx-2)+' '+cy+'h4m-4 0a5 5 0 1 1 -10 0a5 5 0 1 1 10 0m4 0a5 5 0 1 1 10 0a5 5 0 1 1 -10 0','data-kind':'pair',...attrs}));
   }else if(c.type==='blink'&&!crowded){
    markers.push(svg('path',{d:'M'+(cx-9)+' '+(cy-3)+'q9 12 18 0','data-kind':'lid',...attrs}));
   }else{
    const pupil=c.type==='gaze'&&!crowded;
    const r=pupil?9:crowded?10:(coarseUI?7.5:6)+(picked||lit?1.5:0);
    markers.push(svg('circle',{cx,cy,r,'data-kind':pupil?'eye':'point',...attrs}));
   }
   if(crowded)markers.push(svg('path',{'data-plus-mark':'',d:'M'+(cx-4)+' '+cy+'h8M'+cx+' '+(cy-4)+'v8'}));
  }
  layer.toggleAttribute('data-dragging',!!edit?.next);layer.replaceChildren(...feedback,...lines,...markers);
 }
 function pick(p,touch){
  const hit=pickHandle(hits,p,touch,{ambiguous:true});
  if(hit?.ambiguous)return hit;
  if(rings.length&&(!hit||distance(p,hit.at)>(touch?15:9))){
   const ring=pickRing(rings,p,touch);
   if(ring)return {id:active.id,ring};
   if(ring===undefined&&!hit)return {ambiguous:true};
  }
  if(rings.length||options.rotate||!hits.length)return hit;
  if(hit&&(hit.contours||distance(hit.at,p)<(touch?12:8)))return hit;
  if(options.zone==='face')return pickPivot(hits,p,touch)||hit;
  if(options.zone!=='body')return hit;
  const entry=current(),box=canvas.getBoundingClientRect();
  const front=frontHit(p[0]+box.left,p[1]+box.top);
  if(!front||front.id!==entry.spec.id)return hit;
  const id=bodyPart(front.hit,entry.puppet);
  const part=hits.find(h=>h.members.some(m=>m.id===id));
  // Long hair can fall all the way to the wrist. It should not turn the
  // head when the user is reaching for the hand or elbow underneath it.
  const hair=entry.puppet.hairMeshes.has(front.hit.object);
  if(!hair&&(id==='Head'||part?.id.startsWith('Wrist')||part?.id.startsWith('Ankle')))return part||hit;
  const near=pickPivot(hits,p,touch);
  if(near&&(hair||!part?.side||near.side===part.side))return near;
  if(hair&&part&&distance(p,part.pivot)>part.span*1.6)return hit;
  return part||hit;
 }
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
 function intersection(p,plane){
  ray.setFromCamera(new Vector2(p[0]*2/canvas.clientWidth-1,1-p[1]*2/canvas.clientHeight),cam);
  return ray.ray.intersectPlane(plane,new Vector3());
 }
 function cancel(){
  choice.close();clearHover();
  if(!edit)return;
  const g=edit;edit=null;
  if(g.operation&&g.entry.puppet===g.puppet){
   g.operation.restore();
   if(current()===g.entry&&options.id===g.c.id&&g.previous.id!==options.id)select?.(g.previous.id,g.previous);
   sample?.(g.entry.spec.joints);
  }
  draw();
 }
 // A pinch can start on the zoom/rotate buttons, or at the edge of
 // the canvas. A secondary pointer alone must never start a bone edit.
 function otherTouch(e){
  if(e.pointerType!=='touch'||e.target===canvas)return;
  if(e.type!=='pointerdown'){
   if(buttonTouch?.id===e.pointerId)buttonTouch=null;
   return;
  }
  if(e.isPrimary&&stage?.contains(e.target)&&current()?.puppet){
   buttonTouch={id:e.pointerId,p:local(e)};
  }else if(edit&&touches.size)cancel();
 }
 function down(e){
  const entry=current();if(!entry?.puppet||e.button!==0)return;
  const p=local(e);
  clearHover();
  if(e.pointerType==='touch'){
   const fromButton=!touches.size&&!e.isPrimary;
   if(fromButton){
    if(!buttonTouch){stop(e);return;}
    touches.set(buttonTouch.id,buttonTouch.p);
    canvas.setPointerCapture(buttonTouch.id);
    buttonTouch=null;
   }
   touches.set(e.pointerId,p);canvas.setAttribute('data-pose-touch','');
   if(touches.size>1){
    if(touches.size===2&&(fromButton||edit||pinch)){
     cancel();pinch=zoom([...touches.values()]);
    }
    if(pinch){
     if(touches.size===3)pinch(null);
     stop(e);canvas.setPointerCapture(e.pointerId);
    }
    return;
   }
  }
  if(edit){stop(e);return;}
  const hit=pick(p,e.pointerType==='touch'),c=hit&&entry.puppet.controls.get(hit.id);
  if(!c&&!hit?.ambiguous)return;
  const {puppet}=entry;
  const shared=hit.ambiguous||hit.members?.length>1&&
   (hit.id!==options.id||chosenGroup!==hit.members.map(m=>m.id).join(' '));
  const g={entry,puppet,id:e.pointerId,p,hit,c,ring:hit.ring,shared,previous:options};
  if(hit.ring){g.rings=rings;g.angle=ringDrag(hit.ring,p);}
  else if(!shared&&!['gaze','blink'].includes(c.type)){
   g.plane=new Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new Vector3()),point(c.bone));
   g.start=intersection(p,g.plane);if(!g.start)return;
  }
  stop(e);canvas.setPointerCapture(e.pointerId);
  choice.hideTip();
  // Wait for a real drag before changing the active joint. A tap, a pinch or
  // a cancelled contact must never move a neighboring bone.
  edit=g;paint();
 }
 let hoverFrame;
 function clearHover(){
  cancelAnimationFrame(hoverFrame);hoverFrame=null;
  choice.hideTip();highlight(null);
 }
 function preview(p){
  const entry=current(),hit=entry&&pick(p,false);
  highlight(hit);
  choice.showTip(hit?.id&&!hit.ring?hit:null,entry?.puppet,options.lang);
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
   if(!current()?.puppet||e.pointerType==='touch'||e.buttons)return;
   cancelAnimationFrame(hoverFrame);
   hoverFrame=requestAnimationFrame(()=>preview(p));
   return;
  }
  const g=edit;if(g.id!==e.pointerId)return;
  stop(e);
  if(!g.next&&distance(g.p,p)<(e.pointerType==='touch'?8:4))return;
  if(g.shared){g.moved=true;return;}
  if(current()!==g.entry||g.entry.puppet!==g.puppet){cancel();return;}
  const rotation=g.ring&&g.angle(p);
  if(g.ring&&!g.next&&Math.abs(rotation)<(e.pointerType==='touch'?.035:.008))return;
  if(!g.operation){
   if(options.id!==g.c.id)choose(g.c.id);
   const {joints,hands}=g.entry.spec;
   g.operation=beginPoseEdit(g.puppet,g.c,joints,hands,options);
  }
  const dx=p[0]-g.p[0],dy=p[1]-g.p[1];
  if(g.ring){
   if(g.ring.grip){
    const {center,radius}=g.ring,len=distance(p,center);
    if(len>=radius*.35)g.grip=p.map((n,i)=>center[i]+radius*(n-center[i])/len);
   }
   g.degrees=Math.round(radToDeg(rotation));g.next=g.operation.ring(g.ring.unit,rotation);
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
  const released=touches.delete(e.pointerId);
  if(released&&!touches.size)canvas.removeAttribute('data-pose-touch');
  if(pinch){
   if(!released)return;
   stop(e);if(touches.size<2)pinch(null);
   else if(touches.size===2)pinch=zoom([...touches.values()]);
   if(!touches.size)pinch=null;
   return;
  }
  if(edit?.id!==e.pointerId)return;
  stop(e);
  if(e.type!=='pointerup'||current()!==edit.entry){cancel();return;}
  const g=edit;edit=null;
  if(g.moved||g.hit.ambiguous){paint();return;}
  if(g.ring&&g.operation&&!g.degrees){
   g.operation.restore();sample?.(g.entry.spec.joints);
  }else if(g.next)commit(g.entry,g.next);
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
 function blur(){cancel();buttonTouch=null;touches.clear();canvas.removeAttribute('data-pose-touch');pinch?.(null);pinch=null;canvas.removeAttribute('data-over-joint');}
 const touchEvents=stage?['pointerdown','pointerup','pointercancel']:[];
 for(const type of touchEvents)document.addEventListener(type,otherTouch,true);
 const events={pointerleave:clearHover,pointerdown:down,pointermove:move,pointerup:finish,pointercancel:finish,lostpointercapture:finish};
 for(const [type,fn] of Object.entries(events))canvas.addEventListener(type,fn,true);
 window.addEventListener('keydown',key,true);
 window.addEventListener('blur',blur);
 return {paint,cancel,configure(value){
   const redraw=options.id!==value.id||options.zone!==value.zone||options.rotate!==value.rotate||options.axes!==value.axes||options.lang!==value.lang;
   if(redraw){clearHover();choice.close();folded=false;chosenGroup=null;}
   options={...value};if(redraw)draw();
  },
  destroy(){
   cancelAnimationFrame(hoverFrame);
   for(const type of touchEvents)document.removeEventListener(type,otherTouch,true);
   for(const [type,fn] of Object.entries(events))canvas.removeEventListener(type,fn,true);
   window.removeEventListener('keydown',key,true);window.removeEventListener('blur',blur);
   choice.destroy();layer.remove();
  },layer};
}
