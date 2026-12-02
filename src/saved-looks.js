import {savedLooks,changeLook,syncLooks,syncHint} from './account.js?v=ddaa33156f04';
import {saveLookState} from './look-state.js?v=c019e1ae2f6c';
import {openLookShare} from './look-share-ui.js?v=ae28ed51e6f6';
import {createLookPreview} from './look-preview.js?v=37dc153f558e';


const games={spl3:'喷3',raiders:'涂击队'};

export function readStored(key,storage){
  try{return JSON.parse((storage??localStorage).getItem(key));}catch{return null;}
}

export function writeStored(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}

function sameState(left,right){
  const previous={pose:'rest',...left};
  const keys=Object.keys(previous);
  return keys.length===Object.keys(right).length && keys.every(key=>Object.hasOwn(right,key)&&previous[key]===right[key]);
}

export function mountSavedLooks(trigger,{current,apply,game,previewAssets,applyLabel='套用'}){
  const dialog=document.createElement('dialog');
  dialog.className='saved-looks';
  dialog.id='saved-looks';
  dialog.setAttribute('aria-labelledby','saved-looks-title');
  dialog.innerHTML=`
    <header><h2 id="saved-looks-title">我的搭配</h2>
      <button type="button" class="looks-close" aria-label="关闭我的搭配">×</button></header>
    <div class="looks-layout">
      <figure class="looks-preview">
        <div class="looks-stage"><p role="status"></p><div class="frame-actions"><button type="button" id="look-reset" class="frame-button" aria-label="重置" title="重置" disabled><span class="frame-reset" aria-hidden="true"></span></button><button type="button" id="look-dice" class="frame-button" aria-label="随机动作" title="随机动作" disabled><span class="frame-dice" aria-hidden="true"></span></button></div></div>
        <figcaption><span class="looks-title"></span><div class="looks-preview-actions"><button type="button" class="looks-current" hidden>看当前</button><button type="button" class="look-share-trigger" hidden>分享</button></div></figcaption>
      </figure>
      <div class="looks-library">
        <form class="looks-save">
          <input name="lookName" aria-label="搭配名称" maxlength="32" autocomplete="off">
          <button type="submit">保存当前搭配</button>
        </form>
        <p class="looks-empty">还没有保存的搭配。</p>
        <ul></ul>
        <p role="status" class="looks-status"></p>
      </div>
    </div>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), field=form.elements.lookName;
  const saveButton=form.querySelector('button'), list=dialog.querySelector('ul');
  const close=dialog.querySelector('.looks-close'), status=dialog.querySelector('.looks-status');
  const empty=dialog.querySelector('.looks-empty');
  const caption=dialog.querySelector('figcaption span'), showCurrent=dialog.querySelector('.looks-current');
  const preview=createLookPreview(dialog.querySelector('.looks-stage'),previewAssets);
  const share=dialog.querySelector('.look-share-trigger');
  let previewId=null,previewTask,selectedLook;
  const button=(label,onClick)=>{
    const node=document.createElement('button');
    node.type='button';node.textContent=label;node.onclick=onClick;
    return node;
  };
  const visibleLooks=()=>savedLooks().filter(row=>!game||row.game===game);
  function selectPreview(look){
    previewId=look?.id||null;
    selectedLook=look && (previewId ? look : {
      game:look.game,name:look.name||'',state:saveLookState(look.state,look.pose,look.weapon)
    });
    caption.textContent=previewId?look.name:'当前搭配';
    caption.toggleAttribute('data-user-name',Boolean(previewId));
    share.hidden=!selectedLook;
    showCurrent.hidden=!previewId||!current();
    for(const option of list.querySelectorAll('.looks-option')){
      option.setAttribute('aria-pressed',String(option.dataset.id===previewId));
    }
    previewTask=preview.show(selectedLook);
  }
  function draw(rows=visibleLooks()){
    if(previewId&&!rows.some(row=>row.id===previewId))selectPreview(current()||rows[0]);
    empty.hidden=rows.length>0;
    list.replaceChildren(...rows.map(row=>{
      const item=document.createElement('li');
      const name=button(game?row.name:row.name+' · '+games[row.game],()=>selectPreview(row));
      name.className='looks-option';name.dataset.id=row.id;
      name.setAttribute('aria-label','预览 '+row.name);
      name.setAttribute('aria-pressed',String(row.id===previewId));
      const use=button(applyLabel,()=>{dialog.close();apply(row);});
      use.setAttribute('aria-label',applyLabel+' '+row.name);
      const remove=button('删除',()=>{
        try {
          changeLook(row,true);
          const index=rows.indexOf(row);
          draw();(list.children[index]||list.lastElementChild)?.querySelector('button')?.focus();
          if(!list.children.length)field.focus();
          status.textContent=syncHint()||'已删除搭配。';
        }catch {status.textContent='无法保存更改，请检查浏览器的存储设置。';}
      });
      remove.className='looks-remove';
      remove.setAttribute('aria-label','删除 '+row.name);
      item.append(name,use,remove);
      return item;
    }));
  }
  trigger.addEventListener('click',()=>{
    const look=current();
    const rows=visibleLooks();
    field.value='';field.placeholder=look?.name||'搭配名称';
    field.disabled=saveButton.disabled=!look;
    status.textContent=syncHint();syncLooks().catch(e=>{if(dialog.open)status.textContent=syncHint()||e.message;});dialog.showModal();selectPreview(look||rows[0]);draw(rows);close.focus();
  });
  showCurrent.onclick=()=>selectPreview(current());
  share.onclick=()=>{
    const look=selectedLook;
    if(!look)return;
    const pending=previewTask;
    openLookShare(look,async()=>{
      await pending;
      if(selectedLook!==look)throw Error('Look preview changed');
      return preview.capture();
    });
  };
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(!dialog.open){preview.stop();trigger.focus({preventScroll:true});}
  });
  window.addEventListener('ink-looks',()=>{if(dialog.open){draw();status.textContent=syncHint();}});
  window.addEventListener('ink-account',()=>{if(dialog.open){draw();selectPreview(current()||null);}});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const look=current();
    if(!look)return;
    const name=field.value.trim()||look.name||'搭配';
    const state=saveLookState(look.state,look.pose,look.weapon);
    const rows=savedLooks();
    if(rows.some(row=>row.game===look.game&&row.name===name&&sameState(row.state,state))){
      status.textContent='这套搭配已保存。';return;
    }
    const record={id:crypto.randomUUID(),name,game:look.game,state};
    try{changeLook(record);}catch{
      status.textContent='搭配保存失败，请检查浏览器的存储设置。';return;
    }
    field.value='';status.textContent=syncHint()||'搭配已保存。';draw();selectPreview(record);
  });
  trigger.disabled=false;
}
