const lookKey='ink-saved-looks-v1';
const games={spl3:'喷3',raiders:'涂击队'};

export function readStored(key,storage){
  try{return JSON.parse((storage??localStorage).getItem(key));}catch{return null;}
}

export function writeStored(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}

function savedLooks(){
  const data=readStored(lookKey);
  return Array.isArray(data)?data.filter(row=>row && typeof row.id==='string' &&
    typeof row.name==='string' && Object.hasOwn(games,row.game) && row.state &&
    typeof row.state==='object' && !Array.isArray(row.state)):[];
}

export function mountSavedLooks(trigger,{current,apply,game}){
  const dialog=document.createElement('dialog');
  dialog.className='saved-looks';
  dialog.id='saved-looks';
  dialog.setAttribute('aria-labelledby','saved-looks-title');
  dialog.innerHTML=`
    <header><h2 id="saved-looks-title">我的搭配</h2>
      <button type="button" class="looks-close" aria-label="关闭我的搭配">×</button></header>
    <form class="looks-save">
      <input name="lookName" aria-label="搭配名称" maxlength="32" autocomplete="off">
      <button type="submit">保存当前搭配</button>
    </form>
    <p class="looks-empty">还没有保存的搭配。</p>
    <ul></ul>
    <p role="status" class="looks-status"></p>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), field=form.elements.lookName;
  const saveButton=form.querySelector('button'), list=dialog.querySelector('ul');
  const close=dialog.querySelector('.looks-close'), status=dialog.querySelector('.looks-status');
  const empty=dialog.querySelector('.looks-empty');
  const button=(label,onClick)=>{
    const node=document.createElement('button');
    node.type='button';node.textContent=label;node.onclick=onClick;
    return node;
  };
  function draw(){
    const rows=savedLooks().filter(row=>!game||row.game===game);
    empty.hidden=rows.length>0;
    list.replaceChildren(...rows.map(row=>{
      const item=document.createElement('li'), name=document.createElement('span');
      name.textContent=game?row.name:row.name+' · '+games[row.game];
      const use=button('套用',()=>{dialog.close();apply(row);});
      use.setAttribute('aria-label','套用 '+row.name);
      const remove=button('删除',()=>{
        if(writeStored(lookKey,savedLooks().filter(look=>look.id!==row.id))){
          const index=rows.indexOf(row);
          draw();(list.children[index]||list.lastElementChild)?.querySelector('button')?.focus();
          if(!list.children.length)field.focus();
          status.textContent='已删除搭配。';
        }else status.textContent='无法保存更改，请检查浏览器的存储设置。';
      });
      remove.className='looks-remove';
      remove.setAttribute('aria-label','删除 '+row.name);
      item.append(name,use,remove);
      return item;
    }));
  }
  trigger.addEventListener('click',()=>{
    const look=current();
    field.value='';field.placeholder=look?.name||'搭配名称';
    field.disabled=saveButton.disabled=!look;
    status.textContent='';draw();dialog.showModal();close.focus();
  });
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>trigger.focus({preventScroll:true}));
  window.addEventListener('storage',event=>{if(event.key===lookKey&&dialog.open)draw();});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const look=current();
    if(!look)return;
    const name=field.value.trim()||look.name||'搭配';
    const rows=savedLooks();
    if(rows.some(row=>row.game===look.game&&row.name===name&&JSON.stringify(row.state)===JSON.stringify(look.state))){
      status.textContent='这套搭配已保存。';return;
    }
    const record={id:crypto.randomUUID(),name,game:look.game,state:{...look.state}};
    if(!writeStored(lookKey,[record,...rows])){
      status.textContent='搭配保存失败，请检查浏览器的存储设置。';return;
    }
    field.value='';status.textContent='搭配已保存。';draw();
  });
  trigger.disabled=false;
}
