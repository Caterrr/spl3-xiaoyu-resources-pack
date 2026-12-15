import {syncLooks} from './account.js?v=94b36b1379d6';
import {decodeSharedLook,stageSharedLook} from './look-share-data.js?v=68987e24012e';
import {loadProfile} from './look-profiles.js?v=d95058a3d445';
import {createLookPreview} from './look-preview.js?v=9a20cd827d1a';
import {existingLook,saveNewLook,editorURL} from './look-library.js?v=841b55fc6313';

import {tokenForLookCode} from './look-code.js?v=be0723a616f2';
import {openLookShare} from './look-share-ui.js?v=d4b775c105b3';

import {styleFromCode} from './look-card-styles.js?v=a247a080cf26';

const stage = document.querySelector('.looks-stage');
const status = document.querySelector('.shared-look-status');
const tryOn = document.querySelector('.shared-look-try');
const save = document.querySelector('.shared-look-save');
async function openSharedLook() {
  let look;
  try {
    const params=new URLSearchParams(location.hash.slice(1));
    const token=params.has('code')?await tokenForLookCode(params.get('code')):params.get('look');
    look=await decodeSharedLook(token);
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
  game.textContent = {spl2:'喷2',spl3:'喷3',raiders:'涂击队'}[look.game];
  const editor = new URL('./customizer.html',location.href);
  editor.searchParams.set('game',look.game);
  document.querySelector('.shared-look-home').href = editor.href;
  document.querySelector('.shared-look-toolbar').hidden = stage.hidden = document.querySelector('.shared-look-actions').hidden = false;
  status.textContent = '';

  const record = {...look,name:look.name||'搭配'};
  function refreshImport(){
    save.disabled=Boolean(existingLook(record));
    save.textContent=save.disabled?'已收藏':'添加到收藏';
    tryOn.textContent=save.disabled?'编辑搭配':'试穿这套';
  }
  function importOutfit(){
    saveNewLook(record);
    refreshImport();
  }
  refreshImport();
  window.addEventListener('ink-looks',refreshImport);
  window.addEventListener('ink-account',refreshImport);
  syncLooks().catch(()=>{});
  tryOn.onclick = () => {
    try {
      const stored=existingLook(record);
      if(stored){location.assign(editorURL(stored));return;}
      stageSharedLook(look);
      location.assign(editor.href);
    } catch {
      status.textContent = '无法试穿这套搭配，请重试。';
    }
  };
  save.onclick = () => {
    try {
      importOutfit();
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
  },{initialStyle:styleFromCode(new URL(location.href).searchParams.get('skin')),initialQR:mode==='0'?false:mode==='1'?true:undefined,onTry:()=>tryOn.click(),onImport:importOutfit,isImported:()=>Boolean(existingLook(record))});
  document.querySelector('.shared-look-open-card').onclick=showCard;
  if(mode==='1'||mode==='0')showCard();
  window.addEventListener('pagehide',event=>{if(!event.persisted)preview.stop();},{once:true});
}

openSharedLook();
