(function(){
'use strict';
const $=id=>document.getElementById(id), names=window.meshes.map(o=>o.name);
const canvas=$('fx'),ctx=canvas.getContext('2d'),room=$('room'),view=$('view'),v=view.getContext('2d'),tile=document.createElement('canvas'),buf=tile.getContext('2d');
let locate=false,W,H,D,X,Y,dpr,N,im,pix,scene,idx=0,mode=0,hold=null,aim,angle,anim=null,frame=0,particles=[],dirty=true,fine=false,now=0,percent=0,finished=false;
let audio=null,noise=null,volume=null,filter=null,sound=true;
const tau=Math.PI*2;
const quiet=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function haptic(){if(navigator.vibrate)navigator.vibrate(12)}
let master=null,welcomed=false,airy=null;
function syncAudio(){
 if(!audio||!master)return;
 const live=sound&&!document.hidden;
 const t=audio.currentTime;
 master.gain.cancelScheduledValues(t);
 master.gain.setTargetAtTime(live?1:0,t,.012);
 if(!live||audio.state!=='running')return;
 if(!welcomed){
  welcomed=true;tone(510,.13,0,.032);tone(765,.22,.09,.026)
 }
 if(hold&&!hold.turn)flow(true)
}
function enableAudio(){
 if(!sound||document.hidden)return;
 try{
  if(!audio||audio.state==='closed'){
   const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
   audio=new Ctx();
   master=audio.createGain();master.connect(audio.destination);
   const track=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),raw=track.getChannelData(0);
   for(let i=0;i<raw.length;i++)raw[i]=Math.random()*2-1;
   noise=audio.createBufferSource();noise.buffer=track;noise.loop=true;volume=audio.createGain();volume.gain.value=0;
   filter=audio.createBiquadFilter();filter.type='bandpass';filter.Q.value=.68;
   noise.connect(filter);filter.connect(volume);volume.connect(master);
   // A soft water bed gives feedback before the first spray.
   const roomFilter=audio.createBiquadFilter();roomFilter.type='lowpass';roomFilter.frequency.value=780;
   airy=audio.createGain();airy.gain.value=.019;
   noise.connect(roomFilter);roomFilter.connect(airy);airy.connect(master);noise.start();
   audio.onstatechange=syncAudio
  }
  if(audio.state==='running'){syncAudio();return}
  if(audio.resume){
   const pending=audio.resume();
   if(pending&&pending.then)pending.then(syncAudio,()=>{})
  }
 }catch(e){if(audio)audio.onstatechange=null;audio=null;master=null;volume=null;filter=null}
}
function unlockAudio(){
 if(sound&&(!audio||audio.state!=='running'))enableAudio()
}
for(const type of ['pointerdown','pointerup','touchstart','touchend','click','keydown']){
 document.addEventListener(type,unlockAudio,{capture:true,passive:true})
}
window.addEventListener('pageshow',unlockAudio);
window.addEventListener('focus',unlockAudio);
function tone(hz,len,delay,strength){
 if(!sound||!audio||audio.state!=='running'||document.hidden)return;
 try{
  const at=audio.currentTime+delay,g=audio.createGain(),voice=audio.createOscillator();
  voice.type='sine';voice.frequency.setValueAtTime(hz,at);voice.frequency.exponentialRampToValueAtTime(hz*1.22,at+len*.35);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(strength||.05,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+len);
  voice.connect(g);g.connect(master);voice.start(at);voice.stop(at+len+.02)
 }catch(e){}
}
function flow(on){
 if(!audio||!volume)return;
 const t=audio.currentTime;volume.gain.cancelScheduledValues(t);
 volume.gain.setTargetAtTime(on&&sound ? .115:0,t,.033);
 if(on)filter.frequency.setTargetAtTime(1850,t,.052)
}
function wake(){if(!frame&&!document.hidden)frame=requestAnimationFrame(tick)}
const glCanvas=$('gl'),places=['秩序篇武器店','喷 3 武器店','喷 2 武器店'],pictures=['room.webp','shop3.webp','shop2.webp'];
let bg=null,panel='',zoom=1,slow=0,stamp=0,sceneSerial=0,toolBottom=0;
const gpu=window.makeGPU(glCanvas,()=>{dirty=true;wake()});
const records=new window.Records(names,()=>{if(scene)applyInk();updateBadge();chooseRoom(records.data.place);if(panel)open(panel)});
const data=records.data;
function chooseRoom(i){
 const img=new Image(),id=++sceneSerial;
 img.onload=function(){if(id!==sceneSerial)return;bg=img;backdrop();dirty=true;wake()};img.src=window.asset(pictures[i])
}
function backdrop(){
 if(!W||!H)return;
 const c=room.getContext('2d');
 if(bg){
  const z=Math.max(W/bg.width,H/bg.height);
  c.drawImage(bg,(W-bg.width*z)*.5,(H-bg.height*z)*.5,bg.width*z,bg.height*z)
 }else{c.fillStyle='#505050';c.fillRect(0,0,W,H)}
 const g=c.createLinearGradient(0,0,0,H);
 g.addColorStop(0,'rgba(0,0,0,.91)');g.addColorStop(.26,'rgba(0,0,0,.24)');g.addColorStop(.69,'rgba(0,0,0,.28)');g.addColorStop(1,'rgba(0,0,0,.94)');
 c.fillStyle=g;c.fillRect(0,0,W,H)
}
function resize(){
 const w=$('shop').clientWidth,h=$('shop').clientHeight;if(w<1||h<1)return;
 W=w;H=h;dpr=Math.min(1.5,window.devicePixelRatio||1,Math.sqrt(1900000/(w*h)));
 const top=$('top').getBoundingClientRect().bottom,bottom=$('bottom').getBoundingClientRect().top;
 toolBottom=bottom;
 D=Math.floor(Math.min(W*.985,Math.max(90,bottom-top-6),880));X=W*.5;Y=top+(bottom-top)*.47;
 aim={x:X,y:Y};
 [canvas,view,room].forEach(el=>{
  el.width=Math.floor(W*dpr);el.height=Math.floor(H*dpr);el.getContext('2d').setTransform(dpr,0,0,dpr,0,0)
 });
 Object.assign(glCanvas.style,{width:D+'px',height:D+'px',left:(X-D/2)+'px',top:(Y-D/2)+'px'});
 backdrop();dirty=true;wake()
}
function redraw(turning){
 gpu.attach(scene);
 const enhanced=gpu.available()&&bg;
 N=enhanced?296:Math.round(Math.min(turning?400:800,D*(turning?1.14:dpr*1.25)));
 if(tile.width!==N||!im){tile.width=tile.height=N;im=buf.createImageData(N,N);pix=new Uint32Array(im.data.buffer)}
 const result=scene.render(angle[0],angle[1],angle[2],N,!!enhanced,!!(enhanced&&turning));
 if(result&&!enhanced)pix.set(result);
 fine=!turning;dirty=false;show(false)
}
function show(changed){
 const using=gpu.draw(scene,bg,Math.min(1250,Math.round(D*dpr*zoom)),changed);
 if(canvas.hd!==using){canvas.hd=using;canvas.setAttribute('aria-label',(using?'高清':'兼容')+'三维冲洗台，单指冲洗，双指或鼠标右键拖动旋转，双击寻墨')}
 v.clearRect(0,0,W,H);
 const near=Y+D*(scene.floor-.5);
 window.studio.glow(v,X,Math.max(Y+D*.32,near+D*.06),D*.47,D*.082,'rgba(0,0,0,.67)','rgba(0,0,0,0)');
 if(!using){glCanvas.hidden=true;buf.putImageData(im,0,0);v.drawImage(tile,X-D/2,Y-D/2,D,D)}
}
function repaint(){
 if(!gpu.available()||!bg)pix.set(scene.composite());
 show(true)
}
function progress(){
 const n=scene.progress();$('pct').textContent=n+'%';$('meter').setAttribute('aria-valuenow',String(n));$('fill').style.width=n+'%';
 if(n===100&&percent<100){
  records.win(idx);
  haptic();tone(659,.19,0);tone(832,.2,.1);tone(990,.45,.21);
  if(!quiet)for(let i=0;i<60;i++)particles.push({x:X+(Math.random()-.5)*D*.93,y:Y+(Math.random()-.5)*D*.72,vx:Math.random()*3-1.5,vy:Math.random()*-3-1,life:22+Math.random()*40,c:i%2?'#ccc':'white',s:2+Math.random()*4,star:true});
  stop()
 }
 percent=n;finished=n===100;$('gestures').hidden=finished;$('finish').hidden=!finished;

 $('shop').className=finished?'rotate':'';updateBadge()
}
const palette=['#ff1e80','#ff5724','#ffdd14','#90e317','#00dac4','#28c4ff','#5144ff','#9834ff'];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const spillColors=palette.map(rgb);
function applyInk(fresh){
 const tint=rgb(data.inks[idx]||palette[(idx+1)%palette.length]);
 for(let k=0;k<3;k++)scene.tint[k]=tint[k];
 $('ink').className=window.meshes[idx].fixed?'fixed':'';
 $('ink').style.setProperty('--ink','rgb('+tint.join(',')+')');
 const distinct=c=>(c[0]-tint[0])**2+(c[1]-tint[1])**2+(c[2]-tint[2])**2>140*140;
 // A palette change or delayed save restore must never hide leftover ink.
 if(fresh||!distinct(scene.paint)){
  const options=spillColors.filter(distinct);
  const spill=options[Math.floor(Math.random()*options.length)];
  for(let k=0;k<3;k++)scene.paint[k]=spill[k]
 }
 dirty=true;wake()
}
function select(i){
 cancel();anim=null;particles=[];idx=i;locate=false;
 const fresh=scene=new window.Surface(i);angle=scene.home.slice();applyInk(true);
 window.loadMaterial(scene,()=>{if(scene===fresh){dirty=true;wake()}});
 $('title').textContent=names[idx];$('title').className=names[idx].length>8?'long':'';percent=0;progress();
 aim={x:X,y:Y};dirty=true;wake()
}
function seek(){
 if(finished)return;
 stop();const target=scene.hint();
 anim={start:performance.now(),from:angle.slice(),delta:target.map((v,i)=>Math.atan2(Math.sin(v-angle[i]),Math.cos(v-angle[i])))};
 aim={x:X,y:Y};wake()
}
function line(x,y,u,v,w,color){
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke()
}
function reticle(x,y,on){
 const r=on?Math.max(16,D*.06):11;
 ctx.beginPath();ctx.arc(x,y,r,0,tau);
 ctx.strokeStyle='rgba(0,0,0,.65)';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=1.45;ctx.stroke();
 if(!on){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,2,0,tau);ctx.fill()}
}
function position(x,y){return [(x-X)/D*N+N/2,(y-Y)/D*N+N/2]}
function jet(from,dt){
 const x=aim.x,y=aim.y;
 const r=Math.max(19,D*.065),p=position(x,y),last=hold.prev||aim;
 const steps=Math.min(45,Math.max(1,Math.ceil(Math.hypot(x-last.x,y-last.y)/(r*.41))));
 let removed=0;
 for(let i=1;i<=steps;i++){
  const q=position(last.x+(x-last.x)*i/steps,last.y+(y-last.y)*i/steps);
  removed+=scene.wash(q[0],q[1],r*N/D*(.89+.11*Math.random()))
 }
 hold.prev=aim;
 const hit=scene.hit(p[0],p[1])||removed;
 repaint();
 if(filter&&audio)filter.frequency.setTargetAtTime((hit?2700:1550)+Math.random()*250,audio.currentTime,.045);
 from.forEach(origin=>{
 const a=origin[0],b=origin[1],dist=Math.max(1,Math.hypot(x-a,y-b)),dx=(y-b)/dist,dy=(a-x)/dist;
 ctx.beginPath();ctx.moveTo(a-dx*3,b-dy*3);ctx.lineTo(x-dx*r,y-dy*r);ctx.lineTo(x+dx*r,y+dy*r);ctx.lineTo(a+dx*3,b+dy*3);
 ctx.fillStyle='rgba(176,237,255,.23)';ctx.fill();
 for(let i=0;i<24;i++){
  const l=(Math.random()-.5)*r*1.82,t=Math.random()*.77,u=Math.min(1,t+.1+Math.random()*.65);
  line(a+(x-a+dx*l)*t,b+(y-b+dy*l)*t,a+(x-a+dx*l)*u,b+(y-b+dy*l)*u,Math.random()*2+.55,'rgba(218,250,255,'+(.35+Math.random()*.64)+')')
 }
 line(a,b,x,y,2.6,'rgba(235,255,255,.82)');
 });
 window.studio.glow(ctx,x,y,r*1.55,r*1.55,hit?'rgba(231,255,255,.86)':'rgba(203,244,255,.45)','rgba(157,238,255,0)');
 for(let i=0;i<(quiet?2:hit?15:4);i++){
  const t=Math.random()*tau,spd=(Math.random()*4+.7)*D/400;
  particles.push({x:x+Math.cos(t)*r*.4,y:y+Math.sin(t)*r*.4,vx:Math.cos(t)*spd,vy:Math.sin(t)*spd-1,life:5+Math.random()*11,c:removed&&i%3===0?'rgb('+scene.paint.join(',')+')':i%2?'white':'#a1eeff',s:Math.random()*2+.55})
 }
 if(removed)progress()
}
function tick(t){
 frame=0;if(document.hidden||!scene||!D)return;
 const elapsed=t-now;const dt=Math.max(.3,Math.min(2.7,(t-now)/16.67));now=t;
 if(pending&&performance.now()-pending.t>132)startWash();
 if((hold||anim)&&elapsed<140){
  slow=Math.min(16,Math.max(0,slow+(elapsed>42?1:-1)));
  if(slow>11&&zoom>.76){zoom=.74;dirty=true}
 }
 if(anim){
  const f=quiet?1:Math.min(1,(t-anim.start)/465);
  for(let j=0;j<3;j++)angle[j]=anim.from[j]+anim.delta[j]*(.5-.5*Math.cos(f*Math.PI));
  if(f>=1){anim=null;locate=true}dirty=true
 }
 const turning=!!(anim||(hold&&hold.turn)),on=hold&&!hold.turn&&!finished;
 if(dirty||!turning&&!fine)redraw(turning);
 if(locate){
  const q=scene.target();aim={x:X+D*(q[0]-.5),y:Y+D*(q[1]-.5)};locate=false
 }
 ctx.clearRect(0,0,W,H);
 if(!finished&&!turning&&!mode){
  const from=window.studio.lance(ctx,W,toolBottom,aim.x,aim.y,D,on,t,data.cleaner);
  if(on)jet(from,dt);
  reticle(aim.x,aim.y,on)
 }
 for(let i=particles.length-1;i>=0;i--){
  const o=particles[i];o.life-=dt;if(o.life<=0){particles.splice(i,1);continue}
  o.x+=o.vx*dt;o.y+=o.vy*dt;o.vy+=(o.star ? .032:.27)*dt;
  ctx.globalAlpha=Math.min(1,o.life/10);
  if(o.star){
   line(o.x-o.s,o.y,o.x+o.s,o.y,1.7,o.c);line(o.x,o.y-o.s,o.x,o.y+o.s,1.7,o.c)
  }else line(o.x,o.y,o.x-o.vx*.84,o.y-o.vy*.84,o.s,o.c)
 }
 ctx.globalAlpha=1;
 if(pending||on||particles.length||anim||dirty)wake()
}
let fingers=new Map(),pending=null,lastTap=null,suspend=false,lastPair=null;
function stop(){if(hold){flow(false);hold=null;wake()}}
function cancel(){stop();pending=null;lastTap=null;suspend=false;lastPair=null;fingers.clear()}
function pair(){
 const f=Array.from(fingers.values()),a=f[0],b=f[1];
 return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,r:Math.atan2(b.y-a.y,b.x-a.x)}
}
function startWash(){
 if(!pending||suspend||hold||finished)return;
 const p=pending;pending=null;lastTap=null;hold={turn:false,prev:{x:p.x,y:p.y}};
 flow(true);wake()
}
function down(id,x,y,right){
 if(panel||fingers.size>=2)return;
 fingers.set(id,{x:x,y:y});anim=null;locate=false;
 if(fingers.size===2){
  stop();pending=null;lastTap=null;suspend=true;lastPair=pair();hold={turn:true};wake();return
 }
 if(suspend)return;
 if(right||finished){hold={turn:true,x:x,y:y};wake();return}
 const t=performance.now();
 if(lastTap&&t-lastTap.t<310&&Math.hypot(x-lastTap.x,y-lastTap.y)<34){lastTap=null;suspend=true;seek();return}
 unlockAudio();pending={x:x,y:y,t:t};aim={x:x,y:y};wake()
}
function move(id,x,y,hover){
 if(!fingers.has(id)){
  if(!panel&&hover&&!fingers.size&&!anim){aim={x:x,y:y};wake()}
  return
 }
 fingers.set(id,{x:x,y:y});
 if(hold&&hold.turn){
  const a=lastPair||hold,b=lastPair?pair():{x:x,y:y};
  angle[0]+=(b.x-a.x)*4.85/D;angle[1]+=(b.y-a.y)*4.85/D;
  if(lastPair){const dr=b.r-a.r;angle[2]-=Math.atan2(Math.sin(dr),Math.cos(dr));lastPair=b}
  else{hold.x=x;hold.y=y}
  dirty=true;wake();return
 }
 if(suspend)return;
 aim={x:x,y:y};
 if(pending&&Math.hypot(x-pending.x,y-pending.y)>7)startWash();wake()
}
function end(id){
 if(!fingers.has(id))return;
 fingers.delete(id);
 if(pending&&performance.now()-pending.t<250)lastTap={x:pending.x,y:pending.y,t:performance.now()};
 pending=null;
 if(hold&&!hold.turn&&!dirty&&N&&!finished){
  const p=position(aim.x,aim.y);scene.wash(p[0],p[1],Math.max(18,D*.061)*N/D);repaint();progress()
 }
 stop();lastPair=null;suspend=!!fingers.size;wake()
}
// Keep WebKit's page gestures separate from the game's pointer recognizer.
const shop=$('shop');
function blockZoom(e){if(e.cancelable)e.preventDefault()}
for(const type of ['dblclick','gesturestart','gesturechange']){
 shop.addEventListener(type,blockZoom,{capture:true,passive:false})
}
// Some WebViews still synthesize a zoom on touchend. Preserve native button
// clicks (including repeated additions) and the scrolling of the open sheet.
shop.addEventListener('touchend',e=>{
 if(!e.target.closest('button,#shade'))blockZoom(e)
},{capture:true,passive:false});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
if(window.PointerEvent){
 canvas.addEventListener('pointerdown',e=>{
  e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch(err){}
  down(e.pointerId,e.clientX,e.clientY,e.button===2||e.shiftKey)
 });
 canvas.addEventListener('pointermove',e=>move(e.pointerId,e.clientX,e.clientY,e.pointerType==='mouse'));
 window.addEventListener('pointerup',e=>end(e.pointerId));
 canvas.addEventListener('lostpointercapture',e=>{if(fingers.has(e.pointerId))cancel()});canvas.addEventListener('pointercancel',cancel)
}else{
 const touches=(type,fn)=>canvas.addEventListener(type,e=>{e.preventDefault();Array.prototype.forEach.call(e.changedTouches,t=>fn(t.identifier,t.clientX,t.clientY,false))},{passive:false});
 touches('touchstart',down);touches('touchmove',move);touches('touchend',end);canvas.addEventListener('touchcancel',cancel);
 canvas.addEventListener('mousedown',e=>down(1,e.clientX,e.clientY,e.button===2));
 canvas.addEventListener('mousemove',e=>move(1,e.clientX,e.clientY,true));window.addEventListener('mouseup',()=>end(1))
}
function updateBadge(){
 const n=data.cart.length;$('cart').setAttribute('aria-label','仓库，'+n+' 件');$('badge').hidden=!n;$('badge').textContent=n>99?'99+':n;
 $('advance').textContent=n?'下一件 · 余 '+n:'下一件'
}
const deck=[];
function drawRandom(previous){
 if(!deck.length){
  for(let i=0;i<names.length;i++)deck.push(i);
  for(let i=deck.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1)),tmp=deck[i];deck[i]=deck[j];deck[j]=tmp
  }
 }
 if(deck[deck.length-1]===previous&&names.length>1){
  if(deck.length===1){deck.pop();return drawRandom(previous)}
  const j=Math.floor(Math.random()*(deck.length-1));
  deck[deck.length-1]=deck[j];deck[j]=previous
 }
 return deck.pop()
}
function next(){
 close();if(!data.cart.length){select(drawRandom(idx));return}
 const i=data.cart.shift();records.save();select(i)
}
function node(parent,tag,cls,text){
 const el=document.createElement(tag);el.className=cls||'';
 if(text!==undefined)el.textContent=text;parent.appendChild(el);return el
}
function button(parent,label,fn,cls){
 const el=node(parent,'button',cls,label);el.onclick=fn;return el
}
function thumb(el,i){
 const img=node(el,'img');img.alt='';img.src=window.asset('thumb'+i+'.webp')
}
let stopCollection=null;
function clearCollection(){
 if(stopCollection){stopCollection();stopCollection=null}
 $('best').onclick=null
}
function close(){clearCollection();if(panel==='library')libraryY=$('content').scrollTop;panel='';$('shade').className='';$('shade').hidden=true;stamp++;wake()}
const groups={Shooter:'射击枪',Blaster:'爆破枪',Roller:'滚筒',Brush:'画笔',Charger:'蓄力狙击枪',Slosher:'泼桶',Spinner:'旋转枪',Maneuver:'机动枪',Shelter:'防空伞',Stringer:'猎鱼弓',Saber:'刮水刀'};
let category='',libraryY=0;
function open(name){
 if(name==='ink'&&window.meshes[idx].fixed)return;
 clearCollection();
 if(panel==='library')libraryY=$('content').scrollTop;
 cancel();$('shade').className=name==='ink'?'inks':'';panel=name;$('shade').hidden=false;
 const token=++stamp,tabs=$('tabs'),list=$('content'),action=$('action');
 $('heading').textContent={ink:'武器墨色',library:'武器库',cart:'仓库',stats:'我的统计',rank:'排行榜',weapon:'排行榜',place:'更换',room:'更换'}[name];
 const scroll=list.scrollTop;
 [tabs,list,action].forEach(el=>{el.textContent=''});list.className='';list.onscroll=null;tabs.className='';
 const note=s=>node(list,'p','note',s);
 function entry(i,label,n,order,target,person){
  const el=node(target||list,'div','entry');
  if(order)node(el,'i','',order);
  if(person){
   const first=person.nickname?Array.from(label.trim())[0]:'?';
   const face=node(el,'span','face',first||'?');face.setAttribute('aria-hidden','true')
  }
  if(i>=0)thumb(el,i);node(el,'span','',label);
  if(n!==null)node(el,'b','',n+' 件');return el
 }
 function ordered(arr,limit){
  return arr.map((n,i)=>({i:i,n:n})).filter(s=>s.n>0).sort((a,b)=>b.n-a.n||a.i-b.i).slice(0,limit)
 }
 function update(){
  updateBadge();records.save();haptic()
 }
 if(name==='ink'){
  list.className='swatches';
  const labels=['粉红','橙色','黄色','青绿','薄荷','天蓝','靛蓝','紫色'];
  const active='#'+scene.tint.map(c=>('0'+c.toString(16)).slice(-2)).join('');
  const colors=palette.slice();
  colors.forEach((hex,i)=>{
   const el=button(list,'',()=>{
    data.inks[idx]=hex;applyInk();records.save();haptic();close()
   },'swatch');
   el.style.backgroundColor=hex;
   el.setAttribute('aria-label',labels[i]);
   el.setAttribute('aria-pressed',String(active===hex))
  })
 }else if(name==='place'||name==='room'){
  const cleaners=name==='place';
  tabs.className='switches';
  for(const [key,label] of [['place','更换清洁枪'],['room','更换场景']]){
   const tab=button(tabs,label,()=>open(key),name===key?'chosen':'');
   tab.setAttribute('aria-pressed',String(name===key))
  }
  list.scrollTop=0;
  if(cleaners){
   list.className='grid cleaners';
   ['喷射清洁枪','双重清洁枪','鱿快洁α','喷射清洁枪 COBR'].forEach((s,i)=>{
    const active=data.cleaner===i;
    const el=button(list,'',()=>{
     if(i!==data.cleaner){data.cleaner=i;records.save();haptic()}
     close()
    },'pick'+(active?' added':''));
    el.setAttribute('aria-pressed',String(active));
    const img=node(el,'img');img.alt='';img.src=window.asset(['thumb46.webp','thumb24.webp','thumb23.webp','cobr.webp'][i]);
    node(el,'span','',s);
    if(active)node(el,'b','','使用中')
   })
  }else{
   places.forEach((s,i)=>{
    const el=button(list,s,()=>{data.place=i;chooseRoom(i);records.save();close()},'place'+(data.place===i?' chosen':''));
    el.style.backgroundImage='linear-gradient(90deg,#000000c9,#00000029),url("'+window.asset(pictures[i])+'")';
    if(i===data.place)node(el,'b','','使用中')
   })
  }
 }else if(name==='library'){
  list.className='grid';tabs.className='categories';
  const filters=[''].concat(Object.keys(groups));
  function filter(k){
   category=k;libraryY=0;list.scrollTop=0;
   controls.forEach((btn,i)=>{btn.className=filters[i]===k?'chosen':'';btn.setAttribute('aria-pressed',String(filters[i]===k))});
   list.textContent='';
   const selected=names.map((s,i)=>i).filter(i=>!k||window.meshes[i].group===k);
   let pos=0;
   function more(){
    const last=Math.min(selected.length,pos+14);
    while(pos<last){const i=selected[pos++];addCard(names[i],i)}
   }
   more();list.onscroll=()=>{if(list.scrollTop+list.clientHeight>=list.scrollHeight-270&&pos<selected.length)more()}
  }
  const controls=filters.map(k=>button(tabs,groups[k]||'全部 '+names.length,()=>filter(k)));
  const cart=button(action,'',()=>open('cart'));
  const start=button(action,'开始冲洗',next);
  function reflect(){
   cart.textContent='仓库 · '+data.cart.length;start.disabled=data.cart.length===0;
   if(!start.disabled&&percent>0&&!finished)start.textContent='换上第一件'
  }
  function addCard(s,i){
   const el=button(list,'',()=>{data.cart.push(i);update();mark();reflect()},'pick');
   el.setAttribute('aria-label',s+'，加入仓库');thumb(el,i);node(el,'span','',s);node(el,'small','add','＋ 加入仓库');const num=node(el,'b');
   function mark(){
    const n=data.cart.filter(o=>o===i).length;num.hidden=!n;num.textContent='×'+n;el.setAttribute('aria-label',s+'，加入仓库，已选 '+n+' 件');el.className=n?'pick added':'pick'
   }
   mark()
  }
  const restoreY=libraryY;filter(category);reflect();
  if(restoreY>0){for(let j=0;j<5&&list.scrollHeight-list.clientHeight<restoreY;j++){list.scrollTop=list.scrollHeight;list.onscroll()}list.scrollTop=restoreY}
  const active=controls[filters.indexOf(category)];tabs.scrollLeft=Math.max(0,active.offsetLeft-tabs.clientWidth/2+active.offsetWidth/2)
 }else if(name==='cart'){
  if(!data.cart.length)note('仓库是空的');
  Array.from(new Set(data.cart)).forEach(i=>{
   const row=entry(i,names[i],null);const qty=node(row,'div','qty');
   const change=d=>{if(d>0)data.cart.push(i);else data.cart.splice(data.cart.lastIndexOf(i),1);update();open('cart')};
   button(qty,'−',()=>change(-1)).setAttribute('aria-label','减少'+names[i]);node(qty,'b','',data.cart.filter(n=>n===i).length);button(qty,'+',()=>change(1)).setAttribute('aria-label','增加'+names[i])
  });
  button(action,data.cart.length?'继续选武器':'去武器库选武器',()=>open('library'));
  if(data.cart.length)button(action,'开始冲洗 · '+data.cart.length,next);list.scrollTop=scroll
 }else if(name==='stats'){
  $('shade').className='collection';
  const count=records.count(),title=$('heading');
  title.textContent='';node(title,'b',count>=10000?'long':'',String(count));node(title,'span','','件已洗干净');
  const tank=node(list,'div','vessel'),best=$('best');
  best.hidden=!count;
  best.setAttribute('aria-expanded','false');
  if(count){
   const favorites=node(list,'section','favorites');favorites.hidden=true;
   node(favorites,'h3','','最常洗的武器');
   ordered(data.counts,5).forEach((o,k)=>entry(o.i,names[o.i],o.n,k+1,favorites));
   best.onclick=()=>{favorites.hidden=!favorites.hidden;best.setAttribute('aria-expanded',String(!favorites.hidden))};
   const tints=names.map((_,i)=>rgb(data.inks[i]||palette[(i+1)%palette.length]));
   stopCollection=window.startCollection(tank,data.counts,tints,(v,i)=>{
    if(!quiet)tone(157+(i%7)*29,.088,0,Math.min(.016,.005*v))
   },quiet,bg)
  }else{
   const empty=node(tank,'div','emptyTank');
   empty.appendChild($('ink').querySelector('svg').cloneNode(true));
   node(empty,'span','','洗干净的武器会掉进这里');
   button(empty,'去冲洗',close)
  }
  if(records.offline())node(action,'p','note','当前环境无法存档，仅统计本次试玩。')
 }else{
  button(tabs,'数量榜',()=>open('rank'),name==='rank'?'chosen':'');
  button(tabs,'武器榜',()=>open('weapon'),name==='weapon'?'chosen':'');
  list.scrollTop=0;
  const people=name==='rank';
  list.className=people?'people':'weapons';
  const source=msg=>node(list,'p','rankSource',msg);
  function rows(items,draw){
   let pos=0;
   function more(){
    if(token!==stamp)return;
    const end=Math.min(items.length,pos+18);
    while(pos<end){draw(items[pos],pos);pos++}
    if(pos===items.length)list.onscroll=null
   }
   list.onscroll=()=>{if(list.scrollTop+list.clientHeight>=list.scrollHeight-300)more()};
   more()
  }
  function weapons(values,label){
   list.textContent='';list.onscroll=null;
   source(label);
   const all=names.map((name,i)=>({name:name,i:i,n:values[i]||0})).sort((a,b)=>b.n-a.n||a.i-b.i);
   rows(all,(o,k)=>entry(o.i,o.name,o.n,k+1))
  }
  function personal(){
   if(!people){weapons(data.counts,'我的记录 · 全部 '+names.length+' 款');return}
   source('我的记录 · 暂未连接玩家榜');
   entry(-1,'我',records.count(),null,null,{nickname:'我'})
  }
  note('正在读取榜单…');
  records.query().then(r=>{
   if(token!==stamp)return;
   list.textContent='';
   if(r.message){personal();button(action,'重试',()=>open(name));return}
   if(people){
    if(!r.players.length)note('暂时还没有上榜玩家。');else if(r.me)source('我的排名  '+r.me.rank+'　'+r.me.score+' 件');
    rows(r.players,(o,k)=>entry(-1,o.nickname+(o.mine?'（我）':''),o.score,o.rank||k+1,null,o))
   }else if(!r.sums){personal()}
   else weapons(r.sums,'网页榜 · 全部 '+names.length+' 款')
  })

 }
}
['library','cart','ink','stats','rank','place'].forEach(k=>{$(k).onclick=()=>open(k)});
$('closer').onclick=close;$('shade').onclick=e=>{if(e.target===$('shade'))close()};
$('advance').onclick=next;$('redo').onclick=()=>select(idx);
window.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
$('sound').onclick=function(){sound=!sound;this.setAttribute('aria-pressed',String(sound));if(sound){enableAudio();tone(620,.14,0)}else{flow(false);syncAudio()}};
window.addEventListener('resize',()=>{cancel();resize()});
window.addEventListener('blur',cancel);
document.addEventListener('visibilitychange',()=>{cancel();syncAudio();if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;flow(false);if(audio&&audio.state==="running"&&audio.suspend)audio.suspend().catch(()=>{})}else{unlockAudio();resize()}});
resize();chooseRoom(0);select(drawRandom(-1));redraw(false);records.load();
enableAudio();
$('shop').setAttribute('aria-busy','false');$('loading').hidden=true;
Array.prototype.forEach.call(document.querySelectorAll('button'),b=>{b.disabled=false});
})();
