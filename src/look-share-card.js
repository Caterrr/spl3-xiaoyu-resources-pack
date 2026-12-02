import {qrcode} from './vendor/qrcode-generator/qrcode.mjs';

const W = 670, H = 936, exportScale = 3;
let templateTask;

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function loadImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function template() {
  templateTask ??= Promise.all(['foil','print','rim'].map(name =>
    loadImage(new URL('./assets/look-card/' + name + '.webp',import.meta.url).href)
  )).catch(error => { templateTask = undefined; throw error; });
  return templateTask;
}

// Trim the real transparent model capture, preserving the full pose, headgear and equipped weapon.
async function cutout(blob) {
  const url = URL.createObjectURL(blob);
  let image;
  try { image = await loadImage(url); } finally { URL.revokeObjectURL(url); }
  const {naturalWidth:w,naturalHeight:h} = image;
  const layer = surface(w,h);
  const ctx = layer.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const pixels = ctx.getImageData(0,0,w,h).data;
  let left=w, top=h, right=-1, bottom=-1;
  const rightEdge = new Int32Array(h).fill(-1);
  for (let y=0; y<h; y++) {
    for (let x=0; x<w; x++) {
      if (pixels[(y*w+x)*4+3]<12) continue;
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=y; rightEdge[y]=x;
    }
  }
  if (right<left) throw Error('Empty character capture');
  const width=right-left+1, height=bottom-top+1;
  const lines=surface(width,height), lineCtx=lines.getContext('2d');
  const mask=lineCtx.createImageData(width,height);
  const luminance=i=>(pixels[i]*.21+pixels[i+1]*.72+pixels[i+2]*.07);
  for (let y=0; y<height; y++) {
    for (let x=0; x<width; x++) {
      const i=4*((y+top)*w+x+left), p=4*(y*width+x);
      const a=pixels[i+3];
      if (!a) continue;
      const x1=Math.max(0,x+left-2), x2=Math.min(w-1,x+left+2);
      const y1=Math.max(0,y+top-2), y2=Math.min(h-1,y+top+2);
      const neighbors=[4*((y+top)*w+x1),4*((y+top)*w+x2),4*(y1*w+x+left),4*(y2*w+x+left)];
      let edge=0;
      for (const j of neighbors) {
        edge=Math.max(edge,(a-pixels[j+3])/255,(Math.abs(luminance(i)-luminance(j))-19)/105);
      }
      mask.data[p]=mask.data[p+1]=mask.data[p+2]=255;
      mask.data[p+3]=a*(.075+.925*Math.min(1,Math.max(0,edge)));
    }
  }
  lineCtx.putImageData(mask,0,0);
  return {image,left,top,width,height,lines,rightEdge};
}

function qrSeal(url) {
  const qr=qrcode(0,'M');
  qr.addData(url,'Byte');
  qr.make();
  const count=qr.getModuleCount();
  // Snap every module to whole export pixels and leave a four-module quiet zone on every side.
  const cell=Math.max(4,Math.floor(195*exportScale/(count+8)));
  const side=(count+8)*cell;
  const stamp=surface(side,side),ctx=stamp.getContext('2d');
  ctx.fillStyle='#fffdf5'; ctx.fillRect(0,0,side,side);
  ctx.fillStyle='#201a1c';
  for(let row=0;row<count;row++) for(let col=0;col<count;col++) {
    if(qr.isDark(row,col)) ctx.fillRect((col+4)*cell,(row+4)*cell,cell,cell);
  }
  return {stamp,size:side/exportScale};
}

function placement(subject, seal) {
  let scale=Math.min(550/subject.width,718/subject.height);
  const safeLeft=43;
  for (;;) {
    const width=subject.width*scale,height=subject.height*scale;
    const y=435-height/2;
    let x=(W-width)/2;
    if (!seal) return {x,y,width,height};
    const start=Math.max(0,Math.floor((102-y)/scale));
    const end=Math.min(subject.height,Math.ceil((126+seal.size-y)/scale));
    let right=-1;
    for(let i=start;i<end;i++) right=Math.max(right,subject.rightEdge[i+subject.top]);
    if(right>=subject.left) x=Math.min(x,622-seal.size-19-(right-subject.left)*scale);
    if(x>=safeLeft || scale<.04) return {x:Math.max(safeLeft,x),y,width,height};
    scale*=.95;
  }
}

function rounded(ctx,x,y,w,h,r) {
  ctx.beginPath(); ctx.roundRect(x,y,w,h,r);
}

function drawSeal(ctx,{stamp,size}) {
  const x=622-size, y=116;
  ctx.save();
  ctx.shadowColor='rgba(60,29,0,.38)';ctx.shadowBlur=5;ctx.shadowOffsetY=2;
  const metal=ctx.createLinearGradient(x,y,x+size,y+size);
  for(const [p,c] of [[0,'#885814'],[.24,'#fff3b0'],[.49,'#a56a23'],[.76,'#ffe6a0'],[1,'#91641f']]) metal.addColorStop(p,c);
  ctx.fillStyle=metal;rounded(ctx,x-5,y-5,size+10,size+10,8);ctx.fill();
  ctx.shadowColor='transparent';
  ctx.fillStyle='#fffdf5';rounded(ctx,x-2,y-2,size+4,size+4,5);ctx.fill();
  ctx.imageSmoothingEnabled=false;ctx.drawImage(stamp,x,y,size,size);
  ctx.restore();
}

export async function createShareCard({image,url}) {
  const [[foil,print,rim],subject]=await Promise.all([template(),cutout(image)]);
  let seal;
  const highlight=surface(W,H),light=highlight.getContext('2d');
  function draw(canvas,{showQR=true,tiltX=0,tiltY=0}={}) {
    if (showQR && !seal) seal=qrSeal(url);
    const p=placement(subject,showQR && seal);
    const ctx=canvas.getContext('2d');
    ctx.save();
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    ctx.clearRect(0,0,W,H);
    rounded(ctx,0,0,W,H,27);ctx.clip();
    ctx.drawImage(foil,-18-tiltX*10,-19-tiltY*8,W+36,H+38);

    const x=p.x+tiltX*5, y=p.y+tiltY*4;
    ctx.drawImage(subject.image,subject.left,subject.top,subject.width,subject.height,x,y,p.width,p.height);
    light.clearRect(0,0,W,H);
    light.drawImage(subject.lines,x,y,p.width,p.height);
    light.globalCompositeOperation='source-in';
    // One broad reflection, angled 32 degrees. Only the pointer/view angle drives its phase.
    const angle=32*Math.PI/180, dx=Math.cos(angle)*96, dy=Math.sin(angle)*96;
    const cx=W*(.52+tiltX*.74+tiltY*.19), cy=H*.47;
    const band=light.createLinearGradient(cx-dx,cy-dy,cx+dx,cy+dy);
    for(const [at,color] of [[0,'transparent'],[.16,'#ffe9a24a'],[.37,'#a795ffc4'],
      [.45,'#ffe3c9'],[.50,'#fffbed'],[.56,'#ffd2ec'],[.7,'#b7baffae'],[.86,'#ffeb9a51'],[1,'transparent']]) band.addColorStop(at,color);
    light.fillStyle=band;light.fillRect(0,0,W,H);light.globalCompositeOperation='source-over';
    ctx.save();ctx.globalCompositeOperation='screen';
    ctx.shadowColor='#fff1cc';ctx.shadowBlur=3;
    ctx.drawImage(highlight,0,0);ctx.restore();
    ctx.drawImage(print,0,0,W,H);
    ctx.drawImage(rim,0,0,W,H);
    // The die-cut rim carries its own reflection; text and QR remain dry ink.
    light.clearRect(0,0,W,H);
    light.drawImage(rim,0,0,W,H);
    light.globalCompositeOperation='source-in';
    light.fillStyle=band;light.fillRect(0,0,W,H);light.globalCompositeOperation='source-over';
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=.48;
    ctx.drawImage(highlight,0,0);ctx.restore();
    if(showQR) drawSeal(ctx,seal);
    ctx.restore();
  }
  return {
    draw,
    png(options) {
      const canvas=surface(W*exportScale,H*exportScale);
      draw(canvas,options);
      return new Promise((resolve,reject)=>canvas.toBlob(blob =>
        blob ? resolve(blob) : reject(Error('PNG unavailable')),'image/png'));
    }
  };
}
