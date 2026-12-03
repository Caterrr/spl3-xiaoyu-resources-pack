// English foil-card lettering is painted after the portrait so it stays registered to the frame.
const editions = {
  arceus: {
    foil:'Gold Foil', accent:'#ffe274', evolution:'ex', moves:['Booyah Bomb','Super Jump'],
    descriptions:['Charge up with your teammates.','Leap to a teammate across the map.']
  },
  glaceon: {
    foil:'Ice Foil', accent:'#82efff', evolution:'ex', moves:['Squid Roll','Squid Surge'],
    descriptions:['Spring out of the ink while turning.','Charge in the ink and surge up a wall.']
  },
  mew: {
    foil:'Vortex Foil', accent:'#ff9fdf', evolution:'VMAX', moves:['Inkjet','Splashdown'],
    descriptions:['Take flight on twin jets of ink.','Land with a burst of ink.']
  },
  gholdengo: {
    foil:'Coin Foil', accent:'#ffdc68', evolution:'', moves:['Golden Egg','Egg Throw'],
    descriptions:['Collect a Golden Egg for your crew.','Send it flying toward the basket.'], firstY:600
  },
  sylveon: {
    foil:'Ribbon Foil', accent:'#ffacce', evolution:'VMAX', moves:['Squid Roll','Wave Breaker'],
    descriptions:['Twist through the ink.','Send three waves across the floor.'], firstY:633
  },
  chiyu: {
    foil:'Ember Foil', accent:'#ffd38a', evolution:'ex', moves:['Ink Storm','Firefin Splash'],
    descriptions:['Call down a drifting cloud of ink.','Burst through the golden light.'], firstY:648
  }
};

let fontsReady;
export function loadCardFonts() {
  fontsReady ??= Promise.all(['Splatoon1','Splatoon2'].map(async family=>{
    const url=new URL('./vendor/fonts/'+family+'-Latin.woff2',import.meta.url);
    const face=await new FontFace(family,'url("'+url.href+'")').load();
    document.fonts.add(face);
  })).catch(error=>{fontsReady=undefined;throw error;});
  return fontsReady;
}

export function drawCardLettering(ctx,style,species) {
  const {foil,accent,evolution,moves,descriptions,firstY=style==='mew'?633:599}=editions[style];
  const dark='#171525';
  const title=species==='octopus'?'OCTOPUS':'SQUID';
  ctx.save();
  ctx.lineJoin='round';
  ctx.textBaseline='alphabetic';
  function letters(label,x,y,size,family,fill,outline,weight) {
    ctx.font=size+'px '+family;
    if(weight){ctx.strokeStyle=outline;ctx.lineWidth=weight;ctx.strokeText(label,x,y);}
    ctx.fillStyle=fill;ctx.fillText(label,x,y);
    return ctx.measureText(label).width;
  }
  function strip(x,y,width,height,fill) {
    const cut=Math.min(10,height/3);
    ctx.beginPath();ctx.moveTo(x+cut,y);ctx.lineTo(x+width,y);
    ctx.lineTo(x+width-cut,y+height);ctx.lineTo(x,y+height);ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();
  }
  // The title and suffix follow the English ex / VMAX header proportions.
  const left=evolution==='VMAX'?49:39;
  const titleWidth=letters(title,left,87,59,'Splatoon1','#fff',dark,7);
  letters(evolution,left+titleWidth+8,85,evolution==='ex'?33:29,'Splatoon2',accent,dark,5);
  letters('INK',527,65,20,'Splatoon2','#fff',dark,3.5);
  for(let i=0;i<3;i++){
    strip(566+i*20,42,21,25,dark);
    strip(570+i*20,46,13,17,accent);
  }
  [firstY,firstY+109].forEach((y,i)=>{
    strip(40,y-16,26,19,accent);
    strip(45,y-13,15,12,dark);
    letters(moves[i],76,y+3,32,'Splatoon1','#fff',dark,4.8);
    letters(descriptions[i],76,y+34,20,'Splatoon2','#fff',dark,3.6);
  });
  // Keep the footer visually separate from the abilities and clear of the moving border.
  strip(42,850,586,42,'rgba(15,15,25,.88)');
  strip(50,856,6,29,accent);
  letters('SPLATOON',68,879,20,'Splatoon2','#fff');
  ctx.textAlign='right';letters(foil.toUpperCase(),606,879,19,'Splatoon2',accent);
  ctx.restore();
}
