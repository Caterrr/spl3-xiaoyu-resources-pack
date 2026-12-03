import {sharedLookURL,cardLinkWithQR} from './look-share-data.js?v=89630afd86fc';
import {lookCode} from './look-code.js?v=08a17fdafa0c';

import {cardStyles} from './look-card-styles.js?v=c2d99cc5dd58';

let shareDialog;
const preference='ink-share-card-show-qr';

function showPhotoForSaving(png,signal) {
  const preview=document.createElement('dialog');
  preview.className='look-share-dialog';
  preview.setAttribute('aria-labelledby','look-photo-instruction');
  preview.innerHTML=`
    <header><p id="look-photo-instruction">长按图片，保存到相册。</p>
      <form method="dialog"><button class="look-share-close" aria-label="关闭" autofocus>×</button></form></header>
    <div class="look-card-stage"><img alt="穿搭闪卡"></div>`;
  const url=URL.createObjectURL(png);
  preview.querySelector('img').src=url;
  const close=()=>preview.close();
  signal.addEventListener('abort',close,{once:true});
  preview.addEventListener('close',()=>{
    signal.removeEventListener('abort',close);
    preview.remove();
    URL.revokeObjectURL(url);
  },{once:true});
  document.body.append(preview);
  preview.showModal();
}

function createDialog() {
  const dialog=document.createElement('dialog');
  dialog.className='look-share-dialog';
  dialog.setAttribute('aria-labelledby','look-share-title');
  dialog.innerHTML=`
    <header><h2 id="look-share-title">分享搭配</h2>
      <form method="dialog"><button class="look-share-close" aria-label="关闭" autofocus>×</button></form></header>
    <div class="look-card-stage">
      <canvas width="670" height="936" role="img" aria-label="穿搭闪卡" hidden></canvas>
    </div>
    <label class="look-card-style">卡面<select aria-label="卡面">
      ${Object.entries(cardStyles).map(([key,{name}])=>`<option value="${key}">${name}</option>`).join('')}
    </select></label>
    <div class="look-card-qr"><label for="look-card-qr-switch">显示分享二维码</label>
      <button type="button" data-generate hidden>生成分享码</button>
      <input id="look-card-qr-switch" type="checkbox" role="switch" checked></div>
    <div class="look-share-options">
      <button type="button" data-import-look hidden>添加到收藏</button>
      <button type="button" data-copy>复制搭配链接</button>
      <button type="button" data-card>保存卡片图片</button>
    </div>
    <input type="url" readonly hidden aria-label="搭配链接">
    <p role="status"></p>`;
  document.body.append(dialog);
  return dialog;
}

export async function openLookShare(look,image,{initialQR,initialStyle,onTry,onImport,isImported}={}) {
  const dialog=shareDialog??=createDialog();
  if(dialog.open) return;
  const copy=dialog.querySelector('[data-copy]'),save=dialog.querySelector('[data-card]');
  const importButton=dialog.querySelector('[data-import-look]');
  const status=dialog.querySelector('[role=status]'),fallback=dialog.querySelector('input[type=url]');
  const toggle=dialog.querySelector('input[type=checkbox]');
  const qrLabel=dialog.querySelector('.look-card-qr label');
  const generate=dialog.querySelector('[data-generate]');
  const stage=dialog.querySelector('.look-card-stage'),canvas=stage.querySelector('canvas');
  const session=new AbortController(),{signal}=session;
  const active=()=>dialog.open&&!signal.aborted;
  let model, url, frame=0, x=0, y=0;
  let shortURL, portraitTask, revision=0, waitingForCode=true;
  const picker=dialog.querySelector('.look-card-style select');
  picker.value=Object.hasOwn(cardStyles,initialStyle)?initialStyle:'arceus';
  let drag=null;
  let committedX=0,committedY=0,committedTime=0,loading=false;
  let idleTimer=0,lastPaint;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const listen=(target,event,fn)=>target.addEventListener(event,fn,{signal});
  const options=()=>({showQR:toggle.checked,tiltX:committedX,tiltY:committedY,time:committedTime});
  function paint(now) {
    frame=0;
    if(!active()||!model||document.hidden)return;
    committedX=reduced.matches?0:x; committedY=reduced.matches?0:y;
    committedTime=reduced.matches?0:committedTime+(lastPaint===undefined?0:(now-lastPaint)/1000);
    lastPaint=now;
    const pixels=Math.max(670,Math.min(1340,Math.round(stage.clientWidth*(window.devicePixelRatio||1))));
    if (canvas.width!==pixels) {
      canvas.width=pixels;
      canvas.height=Math.round(pixels*936/670);
    }
    model.draw(canvas,options());
    canvas.style.transform='rotateY('+committedX*22+'deg) rotateX('+(-committedY*16)+'deg)';
    if (!reduced.matches) idleTimer=setTimeout(schedule,34);
  }
  function schedule() {
    clearTimeout(idleTimer);
    if (!frame && !document.hidden) frame=requestAnimationFrame(paint);
  }
  function resetAngle() { x=y=0;schedule(); }
  function move(event) {
    if(reduced.matches||!model||!event.isPrimary)return;
    if(drag ? event.pointerId!==drag.id : event.pointerType==='touch')return;
    const box=stage.getBoundingClientRect();
    const clamp=v=>Math.max(-1,Math.min(1,v));
    const originX=drag?.x??box.left+box.width/2;
    const originY=drag?.y??box.top+box.height/2;
    x=clamp(2*(event.clientX-originX)/box.width);
    y=clamp(2*(event.clientY-originY)/box.height);
    schedule();
  }
  function startDrag(event) {
    if(!event.isPrimary||reduced.matches||!model)return;
    if(event.pointerType!=='mouse'){
      drag={id:event.pointerId,x:event.clientX,y:event.clientY};
      stage.setPointerCapture(event.pointerId);
    }
    move(event);
  }
  function endDrag(event) {
    if(event.pointerId!==drag?.id)return;
    drag=null;
    resetAngle();
  }
  function links() {
    const style=cardStyles[picker.value].code;
    if(shortURL){
      const short=shortURL+(style?'/'+style:'');
      return {qr:short.toUpperCase(),copy:short+(toggle.checked?'':'?qr=0')};
    }
    const copy=new URL(cardLinkWithQR(url,toggle.checked));
    if(style)copy.searchParams.set('skin',style);
    return {qr:null,copy:copy.href};
  }
  function updateLink() {
    const next=links();
    fallback.value=next.copy;
    model?.setShareURL(next.qr);
  }
  function applyCode(value) {
    shortURL=value;
    toggle.hidden=false;
    qrLabel.textContent='显示分享二维码';
    generate.hidden=true;
    updateLink();
    schedule();
  }
  async function findCode() {
    let value;
    try{value=await lookCode(look);}catch{}
    if(!active())return;
    waitingForCode=false;
    if(value)applyCode(value);
    else generate.hidden=false;
    if(model&&!loading)save.disabled=false;
  }
  async function loadCard(){
    const request=++revision;
    loading=true;save.disabled=true;copy.disabled=true;
    status.textContent='正在生成分享卡…';
    try {
      const [{createShareCard},portrait]=await Promise.all([import('./look-share-card.js?v=fbdfb78a009f'),portraitTask??=Promise.resolve().then(image).catch(error=>{portraitTask=null;throw error;})]);
      if(!active())return;
      const next=await createShareCard({image:portrait,url:links().qr,style:picker.value,species:look.state.species});
      if(!active())return;
      if(request!==revision)return;
      next.setShareURL(links().qr);
      model=next;
      x=y=committedX=committedY=committedTime=0;
      lastPaint=undefined;
      schedule();
      canvas.hidden=false;save.disabled=waitingForCode;toggle.disabled=generate.disabled=false;
      status.textContent='';
    }catch{
      if(active() && request===revision){
        canvas.hidden=true;model=undefined;
        status.textContent='分享卡生成失败，请重试。';
        save.textContent='重试';
        save.disabled=false;
      }
    }finally{if(active()&&request===revision){loading=false;copy.disabled=false;}}
  }

  try{ toggle.checked=initialQR ?? (localStorage.getItem(preference)!=='off'); }catch{toggle.checked=initialQR??true;}
  const title=dialog.querySelector('h2');
  title.hidden=Boolean(onTry);
  title.textContent=onTry?'穿搭闪卡':'分享搭配';
  copy.textContent=onTry?'试穿这套':'复制搭配链接';
  importButton.hidden=!onImport;
  function refreshImport(){
    if(!onImport)return;
    importButton.disabled=isImported();
    copy.textContent=importButton.disabled?'编辑搭配':'试穿这套';
    importButton.textContent=importButton.disabled?'已收藏':'添加到收藏';
  }
  refreshImport();
  listen(window,'ink-looks',refreshImport);
  listen(window,'ink-account',refreshImport);
  listen(importButton,'click',()=>{
    try{onImport();refreshImport();}
    catch{status.textContent='搭配保存失败，请检查浏览器的存储设置。';}
  });
  toggle.hidden=true;
  qrLabel.textContent='分享二维码';
  toggle.disabled=copy.disabled=save.disabled=true;
  generate.hidden=true;generate.disabled=true;
  save.textContent='保存卡片图片';status.textContent='正在生成分享卡…';
  fallback.hidden=canvas.hidden=true;fallback.value='';canvas.style.transform='';
  dialog.addEventListener('close',()=>{
    session.abort();
    cancelAnimationFrame(frame);
    clearTimeout(idleTimer);
    canvas.hidden=true;
    model=undefined;
  },{once:true});
  listen(stage,'pointerdown',startDrag);listen(stage,'pointermove',move);
  listen(stage,'pointerleave',event=>{if(!drag && event.isPrimary)resetAngle();});
  listen(stage,'pointerup',endDrag);listen(stage,'pointercancel',endDrag);
  listen(stage,'lostpointercapture',endDrag);
  listen(reduced,'change',resetAngle);
  listen(document,'visibilitychange',()=>{
    lastPaint=undefined;
    if (!document.hidden) {schedule();return;}
    cancelAnimationFrame(frame);frame=0;clearTimeout(idleTimer);
  });
  listen(picker,'change',()=>{if(url){updateLink();loadCard();}});
  listen(toggle,'change',()=>{
    if(!onTry)try{localStorage.setItem(preference,toggle.checked?'on':'off');}catch{}
    updateLink();
    status.textContent='';
    schedule();
  });
  listen(generate,'click',async()=>{
    generate.disabled=save.disabled=copy.disabled=true;
    status.textContent='';
    try{
      const value=await lookCode(look,{create:true});
      if(!active())return;
      toggle.checked=true;
      applyCode(value);
    }catch(error){
      if(active())status.textContent=error.status===429?'生成次数过多，请稍后再试。':'生成分享码失败，请重试。';
    }finally{if(active())generate.disabled=save.disabled=copy.disabled=false;}
  });
  listen(copy,'click',async()=>{
    if(onTry){dialog.close();onTry();return;}
    try{
      await navigator.clipboard.writeText(fallback.value);
      if(active())status.textContent='搭配链接已复制。';
    }catch{
      if(!active())return;
      fallback.hidden=false;fallback.focus();fallback.select();
      status.textContent='请手动复制搭配链接。';
    }
  });
  listen(save,'click',async()=>{
    if(loading)return;
    save.textContent='保存卡片图片';
    if(!model){await loadCard();return;}
    status.textContent='';
    generate.disabled=save.disabled=true;
    try{
      const png=await model.png(options());
      if(!active())return;
      const filename=(look.name||'搭配').replace(/[\\/:*?"<>|]/g,'-')+'-share.png';
      const ios=/iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints>1);
      if(ios){
        const data={files:[new File([png],filename,{type:'image/png'})]};
        try{
          if(navigator.share && navigator.canShare?.(data)){
            await navigator.share(data);
            return;
          }
        }catch(error){
          if(error.name==='AbortError'||!active())return;
        }
        showPhotoForSaving(png,signal);
        return;
      }
      const href=URL.createObjectURL(png),link=document.createElement('a');
      link.href=href;
      link.download=filename;
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(href),60000);
    }catch{
      if(active())status.textContent='分享卡生成失败，请重试。';
    }finally{if(active())generate.disabled=save.disabled=false;}
  });
  dialog.showModal();
  try{
    url=await sharedLookURL(look);
    if(!active())return;
    updateLink();copy.disabled=false;
    await Promise.all([loadCard(),findCode()]);
  }catch{if(active())status.textContent='无法分享这套搭配。';}
}
