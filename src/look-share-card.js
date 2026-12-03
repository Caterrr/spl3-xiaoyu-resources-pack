import {qrcode} from './vendor/qrcode-generator/qrcode.mjs';

import {loadCardFonts,drawCardLettering} from './look-card-lettering.js?v=b28c307a83a7';

const W = 670, H = 936, exportScale = 3;
const slope = 32 * Math.PI / 180;
const axisX = Math.cos(slope), axisY = Math.sin(slope);
const templates = new Map();
const finishes = {
  arceus: {height:718, center:459, travel:1, shine:1, band:152, rimGlint:[18,323]},
  glaceon: {height:690, center:454, travel:.85, shine:.84, band:118, rimGlint:[W-18,540]},
  mew: {height:609, center:459, travel:.78, shine:.88, band:168, rimGlint:[6,609]},
  gholdengo: {height:646, center:462, travel:.91, shine:.87, band:131, rimGlint:[13,420]},
  sylveon: {height:650, center:449, travel:.81, shine:.79, band:144, rimGlint:[W-5,550]},
  chiyu: {height:608, center:470, travel:.70, shine:.77, band:109, rimGlint:[W-12,650]}
};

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

function template(style) {
  if (!templates.has(style)) {
    const dir = style === 'arceus' ? '' : style + '/';
    const task = Promise.all(['foil',style==='mew'?'rim-en':'rim'].map(name =>
      loadImage(new URL('./assets/look-card/' + dir + name + '.webp', import.meta.url).href)
    )).then(([foil,rim]) => ({
      foil,
      drawRim:style==='arceus' ? prepareRim(rim) : ctx=>ctx.drawImage(rim,0,0,W,H),
      drawFlow:style==='arceus' ? null : prepareRimFlow(rim,style)
    }));
    templates.set(style, task);
    task.catch(() => templates.delete(style));
  }
  return templates.get(style);
}

async function cutout(blob) {
  const url = URL.createObjectURL(blob);
  let image;
  try { image = await loadImage(url); } finally { URL.revokeObjectURL(url); }
  const layer = surface(image.naturalWidth, image.naturalHeight);
  const ctx = layer.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(image, 0, 0);
  const {width, height} = layer;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < 12) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = y;
    }
  }
  if (right < left) throw Error('Empty character capture');
  return {image, left, top, width:right-left+1, height:bottom-top+1};
}

function drawPortrait(ctx, s, x, y, width, height) {
  ctx.drawImage(s.image, s.left, s.top, s.width, s.height, x, y, width, height);
}

// Bake a foil response from the actual portrait at card scale so the relief has the same
// weight for a small thumbnail and a large model capture. The original stays full resolution.
function prepareFoil(subject, width, height) {
  const pad = 4;
  const mask = surface(Math.ceil(width) + 2*pad, Math.ceil(height) + 2*pad);
  const ctx = mask.getContext('2d', {willReadFrequently:true});
  drawPortrait(ctx, subject, pad, pad, width, height);
  const {width:w, height:h} = mask;
  const source = ctx.getImageData(0, 0, w, h).data;
  const intensity = new Uint8Array(w*h);
  for (let p=0; p<intensity.length; p++) {
    const i=p*4;
    intensity[p] = (.22*source[i] + .69*source[i+1] + .09*source[i+2]) * source[i+3]/255;
  }
  const relief = ctx.createImageData(w,h);
  const glints = new Map();
  for (let y=pad; y<h-pad; y++) {
    for (let x=pad; x<w-pad; x++) {
      const p=y*w+x, i=p*4, alpha=source[i+3]/255;
      if (!alpha) continue;
      const l=intensity[p];
      const dx=intensity[p+2]-intensity[p-2], dy=intensity[p+2*w]-intensity[p-2*w];
      const bevel=Math.min(1, (Math.abs(dx)+Math.abs(dy))/110);
      const rim=1-Math.min(source[(p-3)*4+3],source[(p+3)*4+3],
        source[(p-3*w)*4+3],source[(p+3*w)*4+3])/255;
      const gloss=Math.max(0,(l-60)/195);
      // The broad tinted surface, bevels and silhouette all feed the same moving light.
      const response=Math.min(1,.075 + .42*gloss*gloss + .95*bevel + .92*rim);
      relief.data[i]=relief.data[i+1]=relief.data[i+2]=255;
      relief.data[i+3]=255*alpha*response;
      if (alpha < .85 || (rim < .45 && (bevel < .5 || l < 130))) continue;
      const key=Math.floor(x/74)+':'+Math.floor(y/74);
      const strength=l/255 + bevel*.47 + Math.max(0,(dx-dy)/510)*.2;
      if (!glints.has(key) || glints.get(key).strength < strength) {
        glints.set(key,{x:x-pad,y:y-pad,strength});
      }
    }
  }
  ctx.putImageData(relief,0,0);
  const stars=[];
  for (const point of [...glints.values()].sort((a,b)=>b.strength-a.strength)) {
    if (stars.every(other=>Math.hypot(point.x-other.x,point.y-other.y)>71)) stars.push(point);
    if (stars.length===12) break;
  }
  return {mask,pad,stars};
}

function createSeal(url,top) {
  if (!url) return null;
  const qr=qrcode(0,'L');
  const alphanumeric=/^[0-9A-Z $%*+./:-]+$/.test(url);
  qr.addData(url,alphanumeric?'Alphanumeric':'Byte');
  qr.make();
  const count=qr.getModuleCount(), modules=count+8;
  // Keep whole pixels per module in the export and reserve room near the card rim.
  const cell=alphanumeric ? Math.floor(100*exportScale/(count+2))
    : Math.max(3,Math.min(2*exportScale,Math.floor(130*exportScale/modules)));
  const side=(count+2)*cell, size=side/exportScale;
  const stamp=surface(side,side), ctx=stamp.getContext('2d');
  // Keep contrast inside the code. Only the three finder marks need a separator
  // at the outside edge; the rest of the perimeter stays transparent.
  ctx.fillStyle='rgba(38,22,16,.60)';
  ctx.beginPath();
  ctx.rect(cell,cell,count*cell,count*cell);
  for (const [col,row] of [[0,0],[count-7,0],[0,count-7]]) {
    ctx.rect(col*cell,row*cell,9*cell,9*cell);
  }
  ctx.fill();
  ctx.fillStyle='#fff';
  for (let row=0;row<count;row++) for (let col=0;col<count;col++) {
    if (qr.isDark(row,col)) ctx.fillRect((col+1)*cell,(row+1)*cell,cell,cell);
  }
  return {stamp,size,x:W-34-size,y:top};
}

function drawSeal(ctx,{stamp,size,x,y}) {
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(stamp,x,y,size,size);
  ctx.restore();
}

// Sample the photographed spectrum midway across the foil. Sliding this palette
// leaves the die-cut corners, engraved lip and alpha mask fixed on the card.
function prepareRim(image) {
  const canvas=surface(W,H), ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,W,H);
  const original=ctx.getImageData(0,0,W,H), rgb=original.data;
  const result=ctx.createImageData(W,H);
  result.data.set(rgb);
  const inset=12, w=W-1-2*inset, h=H-1-2*inset, period=2*(w+h);
  const spectrum=new Uint8ClampedArray(period*3);
  for (let u=0;u<period;u++) {
    let x,y;
    if (u<w) {x=inset+u;y=inset;}
    else if (u<w+h) {x=inset+w;y=inset+u-w;}
    else if (u<2*w+h) {x=inset+2*w+h-u;y=inset+h;}
    else {x=inset;y=inset+period-u;}
    const p=4*(y*W+x);
    spectrum.set(rgb.subarray(p,p+3),u*3);
  }
  let pixels=0;
  for (let a=3;a<rgb.length;a+=4) if (rgb[a]) pixels++;
  const index=new Uint32Array(pixels), phase=new Uint16Array(pixels);
  const shiftX=new Float32Array(pixels), shiftY=new Float32Array(pixels), gain=new Float32Array(pixels);
  let k=0;
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
    const p=4*(y*W+x);
    if (!rgb[p+3]) continue;
    const right=W-1-x,bottom=H-1-y,edge=Math.min(x,y,right,bottom);
    let u;
    if (edge===y) u=x-inset;
    else if (edge===right) u=w+y-inset;
    else if (edge===bottom) u=w+h+right-inset;
    else u=period-y+inset;
    // Match the small diagonal offset of a stripe across the width of the rim.
    let best=0, error=Infinity;
    for (let d=-32;d<=32;d+=2) {
      const t=(u+d+period)%period, j=t*3;
      const dr=rgb[p]-spectrum[j],dg=rgb[p+1]-spectrum[j+1],db=rgb[p+2]-spectrum[j+2];
      const cost=dr*dr+dg*dg+db*db+.12*d*d;
      if (cost<error) {best=t;error=cost;}
    }
    index[k]=p;phase[k]=best;
    const j=best*3;
    const luminance=.22*rgb[p]+.69*rgb[p+1]+.09*rgb[p+2];
    const reference=.22*spectrum[j]+.69*spectrum[j+1]+.09*spectrum[j+2];
    gain[k]=Math.min(1.2,(luminance+4)/(reference+4));
    const nx=2*x/(W-1)-1, ny=2*y/(H-1)-1;
    shiftX[k]=318+108*ny;shiftY[k]=206*nx-113*ny;
    k++;
  }
  let lastX=NaN,lastY=NaN;
  return function drawRim(target,tiltX,tiltY) {
    if (!tiltX && !tiltY) {target.drawImage(image,0,0,W,H);return;}
    if (tiltX!==lastX || tiltY!==lastY) {
      for (let i=0;i<pixels;i++) {
        const pos=(period+phase[i]+shiftX[i]*tiltX+shiftY[i]*tiltY)%period;
        const lo=Math.floor(pos),hi=(lo+1)%period,mix=pos-lo;
        const p=index[i], base=3*phase[i];
        for (let c=0;c<3;c++) {
          const a=spectrum[3*lo+c], b=spectrum[3*hi+c];
          result.data[p+c]=rgb[p+c]+gain[i]*(a+(b-a)*mix-spectrum[base+c]);
        }
      }
      ctx.putImageData(result,0,0);
      lastX=tiltX;lastY=tiltY;
    }
    target.drawImage(canvas,0,0,W,H);
  };
}

// Rotate a soft spectrum around the photographed rim. Its own alpha clips the
// light to the metal, including the very thin edge of the English Mew frame.
function prepareRimFlow(image,style) {
  const mask=surface(W,H);
  mask.getContext('2d').drawImage(image,0,0,W,H);
  const wheel=surface(256,256), paint=wheel.getContext('2d');
  const finishes={
    glaceon:['#53ceffce','#bd99ff94','#dcffffe8',.33],
    mew:['#79ceffda','#f36addc9','#ffe0ffe8',-.39],
    gholdengo:['#ffce4de3','#ff8ec2ba','#fff3b3f2',.38],
    sylveon:['#6cddffe0','#ff86cfd9','#fff1ffe8',-.34],
    chiyu:['#f0914ad1','#cb6686b5','#ffdc79eb',.26]
  };
  const [cool,warm,peak,speed]=finishes[style];
  const spectrum=paint.createConicGradient(-Math.PI/2,128,128);
  for (const [at,color] of [
    [0,'transparent'],[.075,'transparent'],[.14,cool],[.17,peak],[.205,warm],[.29,'transparent'],
    [.46,'transparent'],[.54,warm],[.605,cool],[.67,'transparent'],
    [.77,'transparent'],[.825,cool],[.85,peak],[.89,warm],[.96,'transparent'],[1,'transparent']
  ]) spectrum.addColorStop(at,color);
  paint.fillStyle=spectrum;
  paint.fillRect(0,0,wheel.width,wheel.height);
  const layer=surface(W,H), light=layer.getContext('2d');
  const radius=Math.ceil(Math.hypot(W,H)/2);
  return (target,tiltX,tiltY,time)=>{
    const angle=time*speed+tiltX*1.1+tiltY*.65;
    light.clearRect(0,0,W,H);
    light.save();
    light.translate(W/2,H/2);light.rotate(angle);
    light.drawImage(wheel,-radius,-radius,radius*2,radius*2);
    light.restore();
    light.globalCompositeOperation='destination-in';
    light.drawImage(mask,0,0);
    light.globalCompositeOperation='source-over';
    target.save();
    target.globalCompositeOperation='screen';
    target.drawImage(layer,0,0,W,H);
    target.restore();
  };
}

function reflection(ctx, centerX, centerY, radius) {
  const dx=axisX*radius, dy=axisY*radius;
  const band=ctx.createLinearGradient(centerX-dx,centerY-dy,centerX+dx,centerY+dy);
  for (const [at,color] of [[0,'#7734fa00'],[.16,'#7855ff69'],[.29,'#6467f6d9'],
    [.38,'#ff5edcf5'],[.46,'#ffdc77'],[.505,'#ffffed'],[.55,'#fff3cf'],
    [.64,'#a0efff'],[.73,'#b28affec'],[.84,'#ff91b76b'],[1,'#ffcc8100']]) band.addColorStop(at,color);
  return band;
}

function diffractionSprite() {
  const s=48, sprite=surface(2*s,2*s), ctx=sprite.getContext('2d');
  ctx.translate(s,s);
  const halo=ctx.createRadialGradient(0,0,0,0,0,s);
  halo.addColorStop(0,'#fffbe5');halo.addColorStop(.1,'#fff2c8cc');
  halo.addColorStop(.32,'#ff9fe24f');halo.addColorStop(1,'#be83ff00');
  ctx.fillStyle=halo;ctx.fillRect(-s,-s,2*s,2*s);
  ctx.rotate(-.22);
  for (const length of [41,29]) {
    const ray=ctx.createLinearGradient(-length,0,length,0);
    ray.addColorStop(0,'#b5d5ff00');ray.addColorStop(.43,'#e7ddffba');
    ray.addColorStop(.5,'#fffde8');ray.addColorStop(.57,'#fff5bec9');ray.addColorStop(1,'#ffb87b00');
    ctx.fillStyle=ray;ctx.beginPath();ctx.moveTo(-length,0);ctx.lineTo(0,-2.3);
    ctx.lineTo(length,0);ctx.lineTo(0,2.3);ctx.closePath();ctx.fill();ctx.rotate(Math.PI/2);
  }
  return sprite;
}

// Two separable blur passes on a reduced light buffer. This also works in browsers
// without Canvas filter support. The unblurred emission remains sharp above the bloom.
function bloom(source, small, intermediate) {
  const w=small.width,h=small.height;
  const ctx=small.getContext('2d'), tmp=intermediate.getContext('2d');
  ctx.clearRect(0,0,w,h);ctx.drawImage(source,0,0,w,h);
  const taps=[[0,.38],[1.55,.245],[-1.55,.245],[3.55,.065],[-3.55,.065]];
  function blur(dst, image, horizontal) {
    dst.clearRect(0,0,w,h);dst.save();dst.globalCompositeOperation='lighter';
    for (const [offset,weight] of taps) {
      dst.globalAlpha=weight;dst.drawImage(image,horizontal?offset:0,horizontal?0:offset);
    }
    dst.restore();
  }
  blur(tmp,small,true);blur(ctx,intermediate,false);
}

export async function createShareCard({image,url,style="arceus",species="squid"}) {
  if (!Object.hasOwn(finishes,style)) style='arceus';
  const finish=finishes[style];
  const [{foil,drawRim,drawFlow},subject]=await Promise.all([template(style),cutout(image),loadCardFonts()]);
  const scale=Math.min(550/subject.width,finish.height/subject.height);
  const width=subject.width*scale,height=subject.height*scale;
  // Wide poses leave more space below the feet. Settle them a little further down.
  const lowerBy=.18*(finish.height-height);
  const pose={x:(W-width)/2,y:finish.center-height/2+lowerBy,width,height};
  const padding=.15*finish.travel;
  const backgroundWidth=W*(1+padding),backgroundHeight=H*(1+padding);
  const relief=prepareFoil(subject,width,height), sprite=diffractionSprite();
  const emission=surface(W,H),light=emission.getContext('2d');
  const glow=surface(Math.ceil(W/4),Math.ceil(H/4)), scratch=surface(glow.width,glow.height);
  const wideGlow=surface(Math.ceil(W/11),Math.ceil(H/11)), wideScratch=surface(wideGlow.width,wideGlow.height);
  const sealTop=(style==='mew'||style==='sylveon')?108:96;
  let seal=createSeal(url,sealTop);
  let base, lastX, lastY;
  function drawPortraitFoil(ctx,x,y,tiltX,tiltY,strength) {
    const cx=W*(.40+tiltX*.70+tiltY*.24), cy=H*.45;
    const radius=finish.band;
    const band=reflection(light,cx,cy,radius);
    light.clearRect(0,0,W,H);
    light.drawImage(relief.mask,x-relief.pad,y-relief.pad);
    light.globalCompositeOperation='source-in';light.fillStyle=band;
    light.fillRect(0,0,W,H);light.globalCompositeOperation='source-over';
    // Diffraction follows individual glints on the subject as they enter the light.
    for (const point of relief.stars) {
      const sx=x+point.x, sy=y+point.y;
      const distance=Math.abs((sx-cx)*axisX+(sy-cy)*axisY);
      if (distance>=radius*.65) continue;
      const power=(1-distance/(radius*.65))**2;
      light.globalAlpha=power;
      const size=18+34*power;
      light.drawImage(sprite,sx-size/2,sy-size/2,size,size);
    }
    light.globalAlpha=1;
    bloom(emission,glow,scratch);
    bloom(glow,wideGlow,wideScratch);
    ctx.save();ctx.globalCompositeOperation='screen';
    ctx.globalAlpha=.55*strength;ctx.drawImage(wideGlow,0,0,W,H);
    ctx.globalAlpha=.93*strength;ctx.drawImage(emission,0,0);
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.72*strength;ctx.drawImage(glow,0,0,W,H);
    ctx.restore();
  }
  function drawBase(canvas,tiltX,tiltY,portraitLight) {
    const ctx=canvas.getContext('2d');
    ctx.save();ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    ctx.clearRect(0,0,W,H);
    ctx.beginPath();ctx.roundRect(0,0,W,H,27);ctx.clip();
    ctx.drawImage(foil,(W-backgroundWidth)/2-tiltX*44*finish.travel,(H-backgroundHeight)/2-tiltY*48*finish.travel,
      backgroundWidth,backgroundHeight);
    const x=pose.x+tiltX*1.5,y=pose.y+tiltY;
    drawPortrait(ctx,subject,x,y,width,height);
    if (portraitLight > 0) drawPortraitFoil(ctx,x,y,tiltX,tiltY,portraitLight*finish.shine);
    drawCardLettering(ctx,style,species);
    drawRim(ctx,tiltX,tiltY);
    ctx.restore();
  }

  function draw(canvas,{showQR=true,tiltX=0,tiltY=0,time=0}={},cacheBase=true) {
    const ctx=canvas.getContext('2d');
    // In a front-on view the glint sits on the rim. Ease the portrait foil in as the card tilts.
    const tilt=Math.min(1,Math.hypot(tiltX,tiltY)/.45);
    const portraitLight=tilt*tilt*(3-2*tilt);
    if (cacheBase) {
      const resized=!base || base.width!==canvas.width || base.height!==canvas.height;
      if (resized) base=surface(canvas.width,canvas.height);
      if (resized || tiltX!==lastX || tiltY!==lastY) {
        drawBase(base,tiltX,tiltY,portraitLight);
        lastX=tiltX;lastY=tiltY;
      }
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(base,0,0);
    } else {
      drawBase(canvas,tiltX,tiltY,portraitLight);
    }
    ctx.save();
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    if (drawFlow) {
      ctx.beginPath();ctx.roundRect(0,0,W,H,27);ctx.clip();
      drawFlow(ctx,tiltX,tiltY,time);
    }
    ctx.globalCompositeOperation='screen';
    if (portraitLight < 1) {
      const [x,y]=finish.rimGlint;
      const pulse=(1+Math.cos(time*1.8))/2;
      const size=18+9*pulse;
      ctx.globalAlpha=(1-portraitLight)*(.16+.46*pulse);
      ctx.drawImage(sprite,x-size/2,y-size/2,size,size);
    }
    for (const [i,point] of relief.stars.entries()) {
      const px=pose.x+tiltX*1.5+point.x, py=pose.y+tiltY+point.y;
      if (py<80 || py>H*.84) continue;
      const phase=time*(2.05+.19*(i%4))+i*2.39996;
      const pulse=((1+Math.cos(phase))/2)**7;
      if (pulse*portraitLight<.035) continue;
      const size=18+(i%3===0?44:32)*pulse;
      ctx.globalAlpha=.88*pulse*portraitLight;
      ctx.drawImage(sprite,px-size/2,py-size/2,size,size);
    }
    ctx.restore();
    if (showQR && seal) {
      ctx.save();
      ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
      drawSeal(ctx,seal);
      ctx.restore();
    }
  }
  return {
    draw,
    setShareURL(next) {
      if(next!==url){seal=createSeal(next,sealTop);url=next;}
    },
    png(options) {
      const canvas=surface(W*exportScale,H*exportScale);
      draw(canvas,options,false);
      return new Promise((resolve,reject)=>canvas.toBlob(blob =>
        blob ? resolve(blob) : reject(Error('PNG unavailable')),'image/png'));
    }
  };
}
