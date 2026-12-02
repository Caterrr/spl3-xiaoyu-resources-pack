import {changeLook,savedLooks} from './account.js?v=ddaa33156f04';
import {decodeSharedLook,stageSharedLook} from './look-share-data.js?v=592cf93fd61b';
import {loadProfile} from './look-profiles.js?v=84d4d30766b4';
import {createLookPreview} from './look-preview.js?v=37dc153f558e';
import {interfaceText} from './customizer-language.js?v=89361b9b10f9';

import {openLookShare} from './look-share-ui.js?v=cc5c3cf7906f';

const stage = document.querySelector('.looks-stage');
const status = document.querySelector('.shared-look-status');
const tryOn = document.querySelector('.shared-look-try');
const save = document.querySelector('.shared-look-save');
const fieldsMatch = (a,b) => Object.keys(a).length===Object.keys(b).length &&
  Object.keys(a).every(key=>Object.hasOwn(b,key)&&a[key]===b[key]);

async function openSharedLook() {
  let look;
  try {
    look = await decodeSharedLook(new URLSearchParams(location.hash.slice(1)).get('look'));
  } catch {
    status.textContent = '这个搭配链接无效。';
    return;
  }

  const title = document.querySelector('h1');
  if (look.name) title.textContent = look.name;
  else {
    delete title.dataset.userName;
    title.textContent = '分享搭配';
  }
  const game = document.querySelector('.shared-look-game');
  game.textContent = look.game==='spl3' ? '喷3' : '涂击队';
  const editor = new URL('./customizer.html',location.href);
  editor.searchParams.set('game',look.game);
  document.querySelector('.shared-look-home').href = editor.href;
  document.querySelector('.shared-look-toolbar').hidden = stage.hidden = document.querySelector('.shared-look-actions').hidden = false;
  status.textContent = '';

  const record = {...look,name:look.name||interfaceText('搭配')};
  if (savedLooks().some(row=>row.game===record.game&&row.name===record.name&&fieldsMatch(row.state,record.state))) {
    save.disabled = true;
    save.textContent = '已保存到我的搭配';
  }
  tryOn.onclick = () => {
    try {
      stageSharedLook(look);
      location.assign(editor.href);
    } catch {
      status.textContent = '无法试穿这套搭配，请重试。';
    }
  };
  save.onclick = () => {
    try {
      changeLook({...record,id:crypto.randomUUID()});
      save.textContent = '已保存到我的搭配';
      save.disabled = true;
    } catch {
      status.textContent = '搭配保存失败，请检查浏览器的存储设置。';
    }
  };

  const preview = createLookPreview(stage,loadProfile,{interactive:true});
  let loaded=preview.show(look);
  const mode=new URLSearchParams(location.hash.slice(1)).get('card');
  const showCard=()=>openLookShare(look,async()=>{
    loaded??=preview.show(look);
    if(!await loaded){
      loaded=null;
      throw Error('Look preview unavailable');
    }
    return preview.capture();
  },{initialQR:mode==='0'?false:mode==='1'?true:undefined,onTry:()=>tryOn.click()});
  document.querySelector('.shared-look-open-card').onclick=showCard;
  if(mode==='1'||mode==='0')showCard();
  window.addEventListener('pagehide',event=>{if(!event.persisted)preview.stop();},{once:true});
}

openSharedLook();
