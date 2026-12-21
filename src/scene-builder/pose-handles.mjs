export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));

const rank=id=>id==='Head'?1:id==='Skl_Root'?2:/^Wrist_[LR]$/.test(id)?3:/^Ankle_[LR]$/.test(id)?4:/^Leg_2_/.test(id)?5:
  /^Arm_2_/.test(id)?6:id==='Spine_3'?7:id==='Gaze'?8:/^Ear_/i.test(id)?9:/^(HairRoot|Front_1|Hair_1_[LR])$/.test(id)?10:11;
const area=id=>/^(Finger|Grip|Wrist|Weapon|Arm|Elbow)/i.test(id)?'arm':
  /^(Ankle|Leg|Toe|Knee|crotch)/i.test(id)?'leg':/^(Hair|Front|Nape|Side)/.test(id)?'hair':
  /^(Gaze|Head_|Mouth|Ear|eye)/i.test(id)?'face':'body';

// Settle the main joints close to their pivots. Small joints never push the
// body out of place. A point that cannot fit joins its nearest visible target.
export function layoutHandles(candidates,w,h,coarse,obstacles=[]){
 if(!(w>0&&h>0))return [];
 const gap=coarse?44:26,margin=Math.min(gap/2,w/2,h/2),limit=coarse?16:9;
 const gap2=gap*gap;
 const used=new Set(),points=[],main=[],handles=[];
 const bounded=([x,y])=>[clamp(x,margin,w-margin),clamp(y,margin,h-margin)];
 function safe([x,y]){
  return obstacles.every(([l,t,r,b])=>Math.hypot(x-clamp(x,l,r),y-clamp(y,t,b))>=margin);
 }
 for(const hit of candidates){
  if(!hit||used.has(hit.id))continue;
  const [x,y]=hit.pivot;
  if(!Number.isFinite(x+y)||x<0||y<0||x>w||y>h)continue;
  used.add(hit.id);
  const node={...hit,at:bounded(hit.pivot),priority:rank(hit.id),area:area(hit.id)};
  points.push(node);
  if(!node.optional&&(!coarse||node.id!=='Spine_3'))main.push(node);
 }
 for(let pass=0;pass<20;pass++){
  let overlap=false;
  for(let i=0;i<main.length;i++){
   const a=main[i];
   for(let j=i+1;j<main.length;j++){
    const b=main[j],d=distance(a.at,b.at);
    if(d>=gap+.1)continue;
    overlap=true;
    const dx=d>.001?(a.at[0]-b.at[0])/d:(a.side==='R'?-1:1);
    const dy=d>.001?(a.at[1]-b.at[1])/d:0;
    const shift=(gap+.2-d)*.5,share=a.id==='Head'?.15:b.id==='Head'?1.85:1;
    a.at[0]+=dx*shift*share;a.at[1]+=dy*shift*share;
    b.at[0]-=dx*shift*(2-share);b.at[1]-=dy*shift*(2-share);
   }
  }
  if(!overlap)break;
  for(const node of main){
   const {id,at,pivot,side}=node;
   const scale=Math.max(1,distance(at,pivot)/(id==='Head'?4:coarse&&side?33:id==='Skl_Root'?7:limit));
   node.at=bounded(at.map((x,k)=>pivot[k]+(x-pivot[k])/scale));
  }
 }
 const fits=at=>safe(at)&&handles.every(p=>(p.at[0]-at[0])**2+(p.at[1]-at[1])**2>=gap2);
 const pending=[];
 const spread=coarse?46:16;
 // On compact screens look in a small radius around the joint before
 // sharing a handle. Hands, feet and the center line get first choice.
 if(coarse)points.sort((a,b)=>a.priority-b.priority);
 const locate=node=>{
  const {pivot:[x,y],priority}=node;
  const s=node.side==='R'?-1:1;
  const max=priority===7?0:priority<=10?spread:node.optional?0:18;
  for(let r=0;r<=max;r+=3){
   for(let i=0;i<(r?16:1);i++){
    const angle=(i%2?i+1:-i)*Math.PI/16;
    const at=bounded([x+s*r*Math.cos(angle),y+r*Math.sin(angle)]);
    if(fits(at))return at;
   }
  }
 };
 for(const node of points){
  if(!fits(node.at)){
   const free=locate(node);
   if(!free){pending.push(node);continue;}
   node.at=free;
  }
  handles.push({...node,members:[node]});
 }
 if(!handles.length&&points.length){
  // The last visible joint can be behind a corner button when zoomed in.
  const first=points[0];
  handles.push({...first,at:[w/2,h/2],members:[first]});
 }
 for(const node of pending){
  if(node===handles[0]?.members[0])continue;
  let nearest,best=Infinity;
  for(const h of handles){
   const d=distance(node.pivot,h.pivot)+distance(node.pivot,h.at)*.22+
    (node.area!==h.area?27:0)+
    (node.side&&h.side!==node.side?10:0);
   if(d<best){nearest=h;best=d;}
  }
  nearest.members.push(node);
 }
 return handles;
}

// A gap between hit regions keeps a touch between neighbors from choosing
// either. Do not let a linked gaze handle steal touches near an individual eye.
export function pickHandle(hits,p,touch){
 let best=Infinity,second=Infinity,hit;
 for(const h of hits){
  const d=distance(p,h.at);
  if(d<best){second=best;best=d;hit=h;}
  else if(d<second)second=d;
 }
 // Mixed mouse/touch devices can get a touch on the more compact layout.
 // Ignore ambiguous taps instead of letting list order pick the joint.
 if(best<(touch?21:12)&&second-best>=(touch?5:2))return hit;
}
