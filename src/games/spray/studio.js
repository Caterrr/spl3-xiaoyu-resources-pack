(function(){
'use strict';
function box(c,x,y,w,h,s){c.fillStyle=s;c.fillRect(x,y,w,h)}
function glow(c,x,y,w,h,start,end){
 c.save();c.translate(x,y);c.scale(w,h);const gr=c.createRadialGradient(0,0,0,0,0,1);
 gr.addColorStop(0,start);gr.addColorStop(1,end);box(c,-1,-1,2,2,gr);c.restore()
}
// Keep only the selected set of rasterized poses alive.
let selected=-1,cache=[];
function tool(slot,pose,side){
 let item=cache[side];
 if(!item){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=selected===1?344:448;
  item=cache[side]={model:new window.Surface(slot,true),canvas:canvas,pose:-1}
 }
 if(item.pose!==pose){
  const g=item.canvas.getContext('2d'),n=item.canvas.width,im=g.createImageData(n,n);
  const yaw=(side?1:-1)*(2.01+pose*.09);
  new Uint32Array(im.data.buffer).set(item.model.render(yaw,.47,0,n,false));
  g.putImageData(im,0,0);item.pose=pose
 }
 return item
}
function lance(c,W,bottom,tx,ty,D,on,clock,which){
 if(which!==selected){selected=which;cache=[]}
 const dual=which===1,span=Math.min(W,dual?510:560),size=Math.min(span*(dual ? .425:.54),D*(dual ? .48:.6));
 const tips=[],slots=window.cleanerSets[which];
 for(let side=0;side<slots.length;side++){
  const x=W*.5+(side?-1:1)*(span*.5-size*(dual ? .36:.37)),y=bottom-size*.23;
  const dist=Math.hypot(tx-x,ty-y);
  const item=tool(slots[side],Math.min(4,Math.floor(dist/size*1.45)),side),tip=item.model.tip;
  const dir=Math.atan2(Math.max(size*.38,y-ty),Math.max(-size*.2,(x-tx)*(side?-1:1)));
  const angle=side?-dir:dir-Math.PI,rot=angle-tip[2];
  const kick=on?size*.011*(1+Math.sin(clock*.045+side*3)):0;
  const u=x-Math.cos(angle)*kick,v=y-Math.sin(angle)*kick;
  c.save();if(on&&dist<size*.84)c.globalAlpha=.25;c.translate(u,v);c.rotate(rot);
  c.drawImage(item.canvas,-size*.5,-size*.5,size,size);c.restore();
  const a=(tip[0]-.5)*size,b=(tip[1]-.5)*size;
  tips.push([u+a*Math.cos(rot)-b*Math.sin(rot),v+a*Math.sin(rot)+b*Math.cos(rot)])
 }
 return tips
}
window.studio={lance:lance,glow:glow}
})();
