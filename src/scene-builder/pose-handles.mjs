export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));

const rank=id=>/^Gaze_[LR]$/.test(id)?0:id==='Head'?1:id==='Skl_Root'?2:/^Wrist_[LR]$/.test(id)?3:/^Ankle_[LR]$/.test(id)?4:/^Leg_2_/.test(id)?5:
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
 const compact=coarse?clamp((268-h)/52,0,1):0;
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
  // On short touch screens the upper leg overlaps its knee. Share a
  // picker only when they are close, keeping the other targets stable.
  if(coarse&&h<270&&hit.id.startsWith('Leg_1_')){
   const knee=candidates.find(c=>c?.id==='Leg_2_'+hit.side);
   if(knee&&distance(knee.pivot,hit.pivot)<gap)node.knee=knee.id;
  }
  if(!node.optional&&!node.knee)main.push(node);
 }
 // Spread the two arms laterally on a phone before solving collisions.
 // A shoulder should not jump above the head or swap with its elbow.
 if(coarse){
  const chest=main.find(p=>p.id==='Spine_3');
  if(chest)for(const node of main){
   if(!/^(?:Arm_[12]|Wrist)_/.test(node.id))continue;
   const dx=node.at[0]-chest.at[0];
   const side=Math.sign(dx)||(node.side==='R'?-1:1);
   const room=node.id.startsWith('Wrist')?28:node.id.startsWith('Arm_2')?11:0;
   node.at[0]+=side*clamp(gap+compact*room-Math.abs(dx),0,25+compact*room);
  }
 }
 // In short landscapes seed the solver with two lanes on each side
 // of the torso. Only nearby joints follow these slots: raised or crossed
 // limbs keep their projected positions.
 if(coarse&&h>=270&&h<334&&main.some(n=>n.id.startsWith('Leg_1_'))){
  const hip=main.find(p=>p.id==='Skl_Root');
  // Leave a clear lane for each thigh between its wrist and the waist.
  const slots={Spine_3:[0,-45],Skl_Root:[0,0],Arm_1:[56,-52],Arm_2:[64,-8],Wrist:[81,34],Leg_1:[36,27],Leg_2:[30,71],Ankle:[30,116]};
  if(hip)for(const {id,at,pivot} of main){
   const slot=slots[id.replace(/_[LR]$/,'')];
   if(!slot)continue;
   const x=hip.pivot[0]+Math.sign(pivot[0]-hip.pivot[0])*slot[0],y=Math.min(h-139,hip.pivot[1])+slot[1];
   if(distance([x,y],pivot)>56)continue;
   at[0]=x;at[1]=y;
  }
 }
 if(compact){
  const center=main.find(p=>p.id==='Skl_Root');
  // Keep the knee markers clear of the actual palm and ankle. The
  // outermost lane fits between the top and bottom toolbars.
  const slots={Head:[0,25],Spine_3:[0,70],Skl_Root:[0,122],Arm_1:[45,58],Arm_2:[46,102.5],Wrist:[83.5,128],Leg_2:[47,155],Ankle:[22.25,192]};
  if(center)for(const {id,at,pivot,side} of main){
   const slot=slots[id.replace(/_[LR]$/,'')];
   if(!slot)continue;
   const mid=clamp(center.pivot[0],Math.min(w/2,140),Math.max(w/2,w-140));
   const x=mid+Math.sign(pivot[0]-center.pivot[0])*slot[0],y=slot[1]*h/214;
   if(distance([x,y],pivot)>(side?61:33))continue;
   at[0]+=(x-at[0])*compact;at[1]+=(y-at[1])*compact;
  }
 }
 for(let pass=0;pass<36;pass++){
  let overlap=false;
  for(let i=0;i<main.length;i++){
   const a=main[i];
   for(let j=i+1;j<main.length;j++){
    const b=main[j],d=distance(a.at,b.at);
    if(d>=gap+.1)continue;
    overlap=true;
    const dx=d>.001?(a.at[0]-b.at[0])/d:(a.side==='R'?-1:1);
    const dy=d>.001?(a.at[1]-b.at[1])/d:0;
    const shift=(gap+.2-d)*.5;
    const share=a.priority===b.priority?1:a.priority===0?0:b.priority===0?2:a.id==='Head'?.15:b.id==='Head'?1.85:1;
    a.at[0]+=dx*shift*share;a.at[1]+=dy*shift*share;
    b.at[0]-=dx*shift*(2-share);b.at[1]-=dy*shift*(2-share);
   }
  }
  if(!overlap)break;
  for(const node of main){
   const {id,at,pivot,side}=node;
   const scale=Math.max(1,distance(at,pivot)/(id==='Head'?6+14*compact:coarse&&side?39+18*compact:id==='Skl_Root'?9+11*compact:coarse?19+10*compact:limit));
   node.at=bounded(at.map((x,k)=>pivot[k]+(x-pivot[k])/scale));
  }
 }
 const fits=at=>safe(at)&&handles.every(p=>(p.at[0]-at[0])**2+(p.at[1]-at[1])**2>=gap2);
 const pending=[];
 const spread=coarse?46+compact*12:16;
 // On compact screens look in a small radius around the joint before
 // sharing a handle. Hands, feet and the center line get first choice.
 if(coarse||points.some(n=>n.priority===0))points.sort((a,b)=>a.priority-b.priority);
 const locate=node=>{
  const {at:[x,y],priority}=node;
  const s=node.side==='R'?-1:1;
  const max=priority===7?16+compact*13:priority<=10?spread:node.optional?0:coarse?38+compact*13:18;
  for(let r=0;r<=max;r+=3){
   for(let i=0;i<(r?16:1);i++){
    const angle=(i%2?i+1:-i)*Math.PI/16;
    const at=bounded([x+s*r*Math.cos(angle),y+r*Math.sin(angle)]);
    if(distance(at,node.pivot)<=max+gap*.2&&fits(at))return at;
   }
  }
 };
 for(const node of points){
  if(node.knee&&handles.some(k=>k.id===node.knee)){pending.push(node);continue;}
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
   if(h.id===node.knee){nearest=h;break;}
   const d=distance(node.pivot,h.pivot)+distance(node.pivot,h.at)*.22+
    (node.area!==h.area?27:0)+
    (node.side&&h.side!==node.side?10:0);
   if(d<best){nearest=h;best=d;}
  }
  nearest.members.push(node);
 }
 return handles;
}

// Distance to the visible head arc, including its arrowheads.
export function wireDistance(paths,x,y){
 let best=Infinity;
 for(const path of paths)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],dx=path[i][0]-a,dy=path[i][1]-b;
  const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
  best=Math.min(best,(x-a-t*dx)**2+(y-b-t*dy)**2);
 }
 return Math.sqrt(best);
}

// A gap between hit regions keeps a touch between neighbors from choosing
// either. Do not let a linked gaze handle steal touches near an individual eye.
export function pickHandle(hits,p,touch,blocked){
 let best=Infinity,second=Infinity,hit;
 for(const h of hits){
  const d=distance(p,h.at);
  if(d<best){second=best;best=d;hit=h;}
  else if(d<second)second=d;
 }
 // Mixed mouse/touch devices can get a touch on the more compact layout.
 // Ignore ambiguous taps instead of letting list order pick the joint.
 const margin=touch?5:2;
 const arc=hits.find(h=>h.contours);
 const edge=arc?wireDistance(arc.contours,...p):Infinity;
 if(edge<3)return arc;
 if(second-best<margin&&best<(touch?25:15))return blocked;
 if(best<(touch?21:12))return hit;
 if(edge<(touch?11:6))return arc;
}

// When handles spread apart, preserve the original anatomical target as
// well. A tight radius here leaves the space around crowded joints neutral.
export function pickPivot(hits,p,touch){
 let best=touch?10:7,second=Infinity,hit;
 for(const h of hits){
  const d=Math.min(distance(h.pivot,p),h.origin?distance(h.origin,p):Infinity);
  if(d<best){second=hit?best:second;best=d;hit=h;}
  else second=Math.min(second,d);
 }
 if(second-best>=(touch?4:2))return hit;
}
