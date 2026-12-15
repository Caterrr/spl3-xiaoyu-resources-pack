import {loadingFailure} from './loading-failure.js';
export const socialDialog=document.querySelector('#social-dialog');
let socialTrigger;
for(const button of document.querySelectorAll('.social-links [data-platform]')){
  button.addEventListener('click',event=>{
    const profile=button instanceof HTMLAnchorElement ? button : null;
    if(profile && (profile.hasAttribute('data-direct-link') || matchMedia('(pointer:coarse)').matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey))return;
    if(profile)event.preventDefault();
    socialTrigger=button.closest('.contact-menu')?.querySelector('.contact-menu-trigger')??button;
    const heading=document.querySelector('#social-title');
    heading.textContent=button.dataset.platform;
    if(profile){
      const link=document.createElement('a');
      link.href=profile.href;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent='@cater_';
      heading.append(' · ',link);
    }
    const image=document.querySelector('#social-qr-image');
    const frame=document.querySelector('#social-qr-frame');
    const status=document.querySelector('#social-pending');
    const source=button.dataset.qrImage;
    frame.hidden=true;
    status.hidden=false;
    status.textContent=source?'加载中':'二维码待添加';
    if(source){
      image.alt=profile?'Instagram QR · @cater_':button.dataset.platform+'二维码原图';
      frame.href=profile?.href||source;
      frame.setAttribute('aria-label',profile?profile.getAttribute('aria-label'):'查看'+button.dataset.platform+'完整原图，在新标签页打开');
      frame.title=profile?profile.title:'查看原图';
      image.onload=()=>{
        frame.hidden=false;
        status.hidden=true;
      };
      image.onerror=()=>{status.textContent=loadingFailure('二维码加载失败。');};
      image.src=source;
    } else image.removeAttribute('src');
    socialDialog.showModal();
  });
}
document.querySelector('#social-close').addEventListener('click',()=>socialDialog.close());
socialDialog.addEventListener('click',event=>{
  if(event.target!==socialDialog)return;
  const box=socialDialog.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)socialDialog.close();
});
socialDialog.addEventListener('close',()=>socialTrigger?.focus({preventScroll:true}));
