import {savedLooks,changeLook,syncLooks,syncHint,session} from './account.js?v=1e2a4621f8bd';
import {saveLookState} from './look-state.js?v=4b4def273953';
import {openLookShare} from './look-share-ui.js?v=9d8164cb384f';
import {createLookPreview} from './look-preview.js?v=4b4def273953';


import {existingLook,sameLook,saveNewLook,readLookInput,editorURL} from './look-library.js?v=ebd05beb2b03';
import {loadProfile} from './look-profiles.js?v=4b4def273953';

const games={spl3:'喷3',raiders:'涂击队'};

export function readStored(key,storage){
  try{return JSON.parse((storage??localStorage).getItem(key));}catch{return null;}
}

export function writeStored(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}

export function mountSavedLooks(trigger,{current,apply,game,previewAssets,initialEdit,suggestedName,editInPlace=true,applyLabel='应用搭配',onSaved}){
  const dialog=document.createElement('dialog');
  dialog.className='saved-looks';
  dialog.id='saved-looks';
  dialog.setAttribute('aria-labelledby','saved-looks-title');
  dialog.innerHTML=`
    <header><h2 id="saved-looks-title">收藏</h2>
      <button type="button" class="looks-close" aria-label="关闭收藏">×</button></header>
    <div class="looks-modes" role="group" aria-labelledby="saved-looks-title">
      <button type="button" data-mode="current">当前搭配</button>
      <button type="button" data-mode="saved">已保存</button>
      <button type="button" data-mode="import">导入搭配</button>
    </div>
    <form class="looks-source" hidden>
      <input name="source" type="text" placeholder="分享链接或分享码" aria-label="分享链接或分享码" required autocomplete="off" autocapitalize="none" spellcheck="false">
      <button type="submit">预览搭配</button>
    </form>
    <div class="looks-layout">
      <figure class="looks-preview">
        <div class="looks-stage"><p role="status"></p><div class="frame-actions"><button type="button" id="look-reset" class="frame-button" aria-label="重置" title="重置" disabled><span class="frame-reset" aria-hidden="true"></span></button><button type="button" id="look-dice" class="frame-button" aria-label="随机动作" title="随机动作" disabled><span class="frame-dice" aria-hidden="true"></span></button></div></div>
        <figcaption><span class="looks-title"></span><button type="button" class="look-share-trigger">分享搭配</button></figcaption>
      </figure>
      <div class="looks-library">
        <form class="looks-save">
          <label for="look-name">搭配名称</label><input id="look-name" name="lookName" maxlength="32" autocomplete="off">
          <div class="looks-actions"><button type="submit">保存新搭配</button>
            <button type="button" data-copy-look hidden>另存为新搭配</button></div>
        </form>
        <div class="looks-actions" data-selection hidden>
          <button type="button" class="looks-primary" data-apply></button><button type="button" data-edit>编辑搭配</button><button type="button" class="looks-remove">删除</button>
          <button type="button" data-cancel hidden>取消</button>
        </div>
        <ul aria-label="已保存"></ul>
        <p class="looks-empty">还没有保存的搭配。</p>
        <button type="button" class="looks-primary" data-import hidden>添加到收藏</button>
      </div>
    </div>
    <p role="status" class="looks-status"></p>`;
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector);
  const form=$('.looks-save'), field=form.elements.lookName, save=form.querySelector('[type=submit]');
  const source=$('.looks-source'), input=source.elements.source, resolve=source.querySelector('button');
  const modes=[...dialog.querySelectorAll('[data-mode]')], list=$('ul'), status=$('.looks-status');
  const use=$('[data-apply]'),edit=$('[data-edit]'),copy=$('[data-copy-look]'),remove=$('.looks-remove'),cancel=$('[data-cancel]');
  const add=$('[data-import]'),figure=$('figure'),caption=$('.looks-title'),share=$('.look-share-trigger');
  const preview=createLookPreview($('.looks-stage'),key=>game&&key!==game?loadProfile(key):previewAssets(key));
  const accountId=()=>session()?.profile.id??null;
  let applying=false;
  let owner=accountId(), editing, mode, selected=null, previewTask;
  let pending, imported=null, selectedId, draftName='', confirmDelete=null;

  const quickSave=document.createElement('button');
  quickSave.type='button';quickSave.className='looks-quick-save';quickSave.textContent='保存修改';
  if(editInPlace)trigger.before(quickSave);
  const editorName=trigger.closest('.customizer-heading')?.querySelector('[data-editor-name]');
  function setEditing(row,name=row?.name){
    editing=row;
    if(row)suggestedName='';
    quickSave.hidden=!row;
    if(editorName){
      editorName.toggleAttribute('data-user-name',Boolean(name));
      editorName.textContent=name||'奇迹鱿鱿';
    }
  }
  setEditing(initialEdit||null,initialEdit?.name||suggestedName);
  quickSave.onclick=()=>{
    open();
    if(selected&&mode==='current')storeDraft(false);
  };

  function showLook(look){
    if(look===selected)return;
    selected=look;
    if(look)previewTask=preview.show(look);
    else preview.stop();
  }
  function draft(){
    const look=current();
    if(!look)return null;
    return {game:look.game,name:editing?.name||suggestedName||look.name||'搭配',state:saveLookState(look.state,look.pose,look.weapon)};
  }
  function drawList(rows) {
    const focused=list.contains(document.activeElement)?document.activeElement.dataset.id:null;
    list.replaceChildren(...rows.map(row=>{
      const li=document.createElement('li'),button=document.createElement('button'),name=document.createElement('span'),gameLabel=document.createElement('small');
      button.type='button';button.className='looks-option';button.dataset.id=row.id;
      button.setAttribute('aria-pressed',String(row.id===selectedId));
      name.dataset.userName='';name.textContent=row.name;gameLabel.textContent=games[row.game];
      button.append(name,gameLabel);li.append(button);
      button.onclick=()=>{selectedId=row.id;confirmDelete=null;status.textContent='';render();};
      return li;
    }));
    if(focused)[...list.querySelectorAll('button')].find(button=>button.dataset.id===focused)?.focus({preventScroll:true});
  }
  function render() {
    const rows=savedLooks();
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    const library=mode==='saved', importing=mode==='import';
    const row=rows.find(r=>r.id===selectedId)||rows[0];
    if(confirmDelete&&(confirmDelete.id!==row?.id||!sameLook(confirmDelete,row)))confirmDelete=null;
    if(library)selectedId=row?.id;
    const look=library?row:importing?imported:draft();
    if(!sameLook(look,selected) || look?.id!==selected?.id)showLook(look||null);
    figure.hidden=!look;
    $('.looks-layout').hidden=importing&&!look;
    caption.toggleAttribute('data-user-name',Boolean(look));
    caption.textContent=look?.name||'';
    share.hidden=importing;
    $('.frame-actions').hidden=importing;
    form.hidden=mode!=='current'||!look;
    field.placeholder=look?.name||'搭配名称';
    save.textContent=editing?'保存修改':'保存新搭配';
    copy.hidden=!editing;
    list.hidden=!library;
    if(library)drawList(rows);
    $('.looks-empty').hidden=!library||Boolean(row);
    $('[data-selection]').hidden=!library||!row;
    use.textContent=applyLabel;use.hidden=Boolean(confirmDelete);
    edit.hidden=!editInPlace||Boolean(confirmDelete);
    remove.textContent=confirmDelete?'确认删除':'删除';cancel.hidden=!confirmDelete;
    source.hidden=!importing;
    source.classList.toggle('has-preview',importing&&Boolean(look));
    add.hidden=!importing||!look;
    if(importing&&look){
      add.disabled=Boolean(existingLook(look));add.textContent=add.disabled?'已收藏':'添加到收藏';
    }
  }
  function switchMode(next){
    if(mode==='current')draftName=field.value;
    pending?.abort();pending=null;resolve.disabled=false;
    mode=next;confirmDelete=null;status.textContent='';
    if(next==='current')field.value=draftName;
    render();
    if(next==='current'&&!selected)status.textContent='当前搭配尚未就绪。';
  }
  for(const b of modes)b.onclick=()=>{switchMode(b.dataset.mode);if(mode==='import')input.focus();};

  function open(){
    if(applying)return;
    draftName=editing?.name||'';field.value=draftName;mode=null;
    imported=null;input.value='';
    dialog.showModal();switchMode(current()||editing?'current':'saved');
    if(syncHint())status.textContent=syncHint();
    syncLooks().catch(e=>{if(dialog.open)status.textContent=syncHint()||e.message;});
    $('.looks-close').focus();
  }
  trigger.addEventListener('click',open);
  $('.looks-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    pending?.abort();pending=null;preview.stop();selected=null;
    trigger.focus({preventScroll:true});
  });

  function showSaved(row,message){
    selectedId=row.id;switchMode('saved');status.textContent=syncHint()||message;
    list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  function storeDraft(asCopy) {
    const look=draft();
    if(!look||mode!=='current')return;
    look.name=field.value.trim()||look.name;
    const original=editing;
    try{
      if(original&&!asCopy){
        if(!sameLook(savedLooks().find(row=>row.id===original.id),original)){
          status.textContent='原搭配已变更，可另存为新搭配。';return;
        }
        const row={...look,id:original.id};
        changeLook(row);setEditing(row);field.value=row.name;showSaved(row,'修改已保存。');onSaved?.();
      }else{
        if(asCopy&&look.name===original.name){
          const names=new Set(savedLooks().filter(row=>row.game===look.game).map(row=>row.name));
          const base=look.name;
          for(let n=2;names.has(look.name);n++){
            const suffix=' ('+n+')';
            look.name=Array.from(base).slice(0,32-suffix.length).join('')+suffix;
          }
        }
        const {row,created}=saveNewLook(look);
        if(editInPlace)setEditing(row);
        field.value=row.name;showSaved(row,created?'搭配已保存。':'这套搭配已保存。');if(created)onSaved?.();
      }
    }catch{status.textContent='搭配保存失败，请检查浏览器的存储设置。';}
  }
  form.onsubmit=event=>{event.preventDefault();storeDraft(false);};
  copy.onclick=()=>storeDraft(true);
  async function useSelected(editOriginal){
    const row=selected;
    if(!row?.id||applying)return;
    if(game&&row.game!==game){
      location.assign(editorURL(row,{edit:editOriginal}));
      return;
    }
    const applyingOwner=accountId();
    const layout=$('.looks-layout'),tabs=$('.looks-modes');
    applying=layout.inert=tabs.inert=true;
    status.textContent='正在应用搭配…';
    setEditing(null);
    try{
      const applied=await apply(row);
      if(applyingOwner!==accountId())return;
      if(applied===false||current()?.game!==row.game)throw Error('Look unavailable');
      if(editInPlace){
        setEditing(editOriginal?row:null,row.name);
        if(!editOriginal)suggestedName=row.name;
      }
      if(dialog.open)dialog.close();
    }catch{
      if(dialog.open&&applyingOwner===accountId())status.textContent='应用搭配失败，请重试。';
    }finally{
      applying=layout.inert=tabs.inert=false;
    }
  }
  use.onclick=()=>useSelected(false);
  edit.onclick=()=>useSelected(true);
  cancel.onclick=()=>{confirmDelete=null;render();remove.focus();};
  remove.onclick=()=>{
    if(!confirmDelete){confirmDelete=selected;render();cancel.focus();return;}
    const row=selected;
    try{
      changeLook(row,true);if(editing?.id===row.id)setEditing(null);
      confirmDelete=null;render();status.textContent=syncHint()||'已删除搭配。';
      (list.querySelector('[aria-pressed=true]')||modes[1]).focus();
    }catch{status.textContent='无法保存更改，请检查浏览器的存储设置。';}
  };
  input.oninput=()=>{pending?.abort();pending=null;resolve.disabled=false;imported=null;status.textContent='';render();};
  source.onsubmit=async event=>{
    event.preventDefault();pending?.abort();
    const task=pending=new AbortController();
    const timer=setTimeout(()=>task.abort(),10000);
    resolve.disabled=true;status.textContent='正在读取搭配…';
    try{
      const look=await readLookInput(input.value,task.signal);
      if(pending!==task)return;
      imported={...look,name:look.name||'搭配'};status.textContent='';render();
      if(!add.disabled)add.focus({preventScroll:true});
    }catch(error){
      if(pending!==task)return;
      status.textContent=error.status===404?'找不到这个分享码。':error.name==='AbortError'||error.status===0||error.status>=500?'暂时无法读取分享码，请重试。':'请输入有效的分享链接或分享码。';
    }finally{clearTimeout(timer);if(pending===task){pending=null;resolve.disabled=false;}}
  };
  add.onclick=()=>{
    if(!imported)return;
    try{const {row,created}=saveNewLook(imported);showSaved(row,created?'搭配已导入。':'这套搭配已保存。');}
    catch{status.textContent='搭配保存失败，请检查浏览器的存储设置。';}
  };
  share.onclick=()=>{
    const look=selected,task=previewTask;
    if(!look)return;
    openLookShare(mode==='current'?{...look,name:field.value.trim()||look.name}:look,async()=>{
      if(!await task||selected!==look)throw Error('Look preview changed');
      return preview.capture();
    });
  };
  window.addEventListener('ink-new-look',()=>{setEditing(null);suggestedName='';draftName='';});
  window.addEventListener('ink-looks',()=>{if(dialog.open)render();});
  window.addEventListener('ink-account',()=>{
    if(owner===accountId())return;
    owner=accountId();setEditing(null);selectedId=null;draftName=field.value='';
    if(dialog.open)switchMode('saved');
  });
  window.addEventListener('ink-look-ready',()=>{
    if(dialog.open&&mode==='current'&&!selected&&current()){render();status.textContent='';}
  });
  trigger.disabled=false;
}
