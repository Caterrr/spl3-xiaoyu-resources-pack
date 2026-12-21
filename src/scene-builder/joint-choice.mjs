import {jointName,rigText} from './rig-text.mjs';

const clamp=(n,max)=>Math.max(6,Math.min(max-6,n));

// Temporary, local choice for joints sharing a screen target. Keep it outside
// the WebGL canvas so its buttons can scroll and focus normally on touch screens.
export function jointChoice(canvas,surface,select){
 const host=surface.closest('#stage-box')||surface;
 const tip=document.createElement('span'),menu=document.createElement('div');
 tip.className='sb-joint-tip';tip.setAttribute('aria-hidden','true');
 menu.className='sb-joint-choices';menu.setAttribute('role','group');
 tip.hidden=menu.hidden=true;
 host.append(tip,menu);
 let hovered;
 function hideTip(){tip.hidden=true;hovered=null;}
 function close(focus=false){
  hideTip();
  if(menu.hidden)return;
  menu.hidden=true;menu.replaceChildren();
  if(focus)canvas.focus({preventScroll:true});
 }
 function showTip(hit,rig,lang){
  if(!hit||!menu.hidden)return hideTip();
  if(hovered===hit)return;
  hovered=hit;
  const [x,y]=hit.at;
  tip.textContent=jointName(rig.controls.get(hit.id),lang);
  tip.hidden=false;
  tip.style.left=clamp(x-tip.offsetWidth/2,host.clientWidth-tip.offsetWidth)+'px';
  tip.style.top=(y>tip.offsetHeight+23?y-tip.offsetHeight-15:y+15)+'px';
 }
 function open(hit,rig,lang,keyboard,selected){
  close();
  const list=hit.members.map(n=>rig.controls.get(n.id)).filter(Boolean);
  if(list.length<2){select(hit.id);return;}
  const names=list.map(c=>jointName(c,lang));
  menu.setAttribute('aria-label',rigText('nearby',lang));
  menu.classList.toggle('sb-joint-grid',list.length>3);
  for(const [i,c] of list.entries()){
   const b=document.createElement('button');
   b.type='button';b.dataset.chooseJoint=c.id;
   b.textContent=names.indexOf(names[i])!==names.lastIndexOf(names[i])?names[i]+' · '+c.id:names[i];
   b.title=c.id;
   b.setAttribute('aria-pressed',String(c.id===selected));
   if(c.group==='other')b.className='sb-joint-aux';
   // Some mobile browsers send the opening tap's synthetic click to
   // a newly painted button. A real pointer choice must start on that button.
   let armed=false;
   b.addEventListener('pointerdown',()=>{armed=true;});
   b.addEventListener('pointercancel',()=>{armed=false;});
   b.addEventListener('click',e=>{
    if(e.detail&&!armed)return;
    close(keyboard);select(c.id);
   });
   menu.append(b);
  }
  const below=innerHeight-host.getBoundingClientRect().bottom;
  const useBelow=host.clientWidth<560&&below>174;
  menu.classList.toggle('sb-joint-below',useBelow);
  menu.style.maxHeight=useBelow?Math.min(300,below-18)+'px':'';
  menu.hidden=false;
  const [x,y]=hit.at,w=menu.offsetWidth,h=menu.offsetHeight;
  const right=host.clientWidth-x,left=x;
  const beside=Math.max(right,left)>w+28;
  const u=useBelow?(host.clientWidth-w)/2:beside?(right>left?x+22:x-w-22):x-w/2;
  const v=beside?y-h/2:y>host.clientHeight/2?y-h-22:y+22;
  menu.style.left=clamp(u,host.clientWidth-w)+'px';
  menu.style.top=(useBelow?host.clientHeight+5:clamp(v,host.clientHeight-h))+'px';
  menu.scrollTop=0;
  if(keyboard)(menu.querySelector('[aria-pressed=true]')||menu.firstElementChild).focus();
 }
 function outside(e){
  if(menu.hidden||menu.contains(e.target))return;
  close();
  if(e.target===canvas&&e.type==='pointerdown'){
   e.stopImmediatePropagation();e.preventDefault();
  }
 }
 menu.addEventListener('keydown',e=>{
  const cols=getComputedStyle(menu).gridTemplateColumns.split(' ').length;
  const dir={ArrowUp:-cols,ArrowLeft:-1,ArrowDown:cols,ArrowRight:1}[e.key];
  if(!dir)return;
  e.preventDefault();
  const a=[...menu.children];
  const i=a.indexOf(e.target),n=i+dir;
  // A short final row must not send the focus to a different column.
  if(Math.abs(dir)>1)a[n<0?i+Math.floor((a.length-1-i)/cols)*cols:n>=a.length?i%cols:n].focus();
  else a[(n+a.length)%a.length].focus();
 });
 const dismiss=()=>close();
 window.addEventListener('resize',dismiss);
 canvas.addEventListener('wheel',dismiss,{passive:true});
 document.addEventListener('pointerdown',outside,true);
 document.addEventListener('focusin',outside,true);
 canvas.addEventListener('pointerleave',hideTip);
 return {open,showTip,hideTip,close,visible:()=>!menu.hidden,destroy(){
  window.removeEventListener('resize',dismiss);
  canvas.removeEventListener('wheel',dismiss);
  document.removeEventListener('pointerdown',outside,true);
  document.removeEventListener('focusin',outside,true);
  canvas.removeEventListener('pointerleave',hideTip);
  menu.remove();tip.remove();
 }};
}
