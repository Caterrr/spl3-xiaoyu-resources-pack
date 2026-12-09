import {loadingFailure} from '../loading-failure.js?v=69a02a24ac31';
import {session,photoURL} from '../account.js?v=1e2a4621f8bd';
import {api,avatarURL,store} from './client.js?v=5c1b74234c81';
import {mountBoard} from './ui.js?v=5997a54ee847';

mountBoard(document.getElementById('ink-guestbook'),{api,profile:()=>{const u=session()?.profile;return u?{name:u.name,photo:photoURL(u.avatar)}:null;},avatarURL,store});

if(location.hash==='#author'){
  const display=document.createElement('p');
  display.className='gb-device';display.setAttribute('role','status');
  document.querySelector('#gb-title').after(display);
  api('device').then(({fingerprint,moderator})=>{
    if(moderator){display.textContent='这个浏览器已启用作者管理。';return;}
    display.textContent='此浏览器尚未授权。作者可以在 Cloudflare 中核对并授权这个浏览器编号。';
    const code=document.createElement('code');code.textContent=fingerprint;display.append(code);
  }).catch(()=>{display.textContent=loadingFailure('留言板管理状态加载失败。');});
}
