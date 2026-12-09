import {loadingFailure} from '../loading-failure.js?v=69a02a24ac31';
import {boardIcon as icon} from './icons.js?v=e235c2fe9312';
export function mountBoard(root, {api,avatarURL,store,profile=()=>null,refresh=true}) {
  const $ = selector => root.querySelector(selector);
  const form=$('.gb-compose'), name=form.elements.nickname, body=form.elements.message;
  const picker=$('.gb-invite'), edit=$('.gb-avatar-edit'), avatarImg=edit.querySelector('img');
  const status=$('.gb-feedback'), feed=$('.gb-stream'), listStatus=$('.gb-list-feedback'), sentinel=$('.gb-page-sentinel');
  const replyBar=$('.gb-replying'), studio=$('.gb-studio-link'), send=$('.gb-send');
  const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const read=(key,fallback)=>{try { return JSON.parse(store.getItem(key)) ?? fallback; } catch {return fallback;}};
  const write=(key,item)=>{try { store.setItem(key,JSON.stringify(item)); } catch {}};
  let drafts=read('ink-board-drafts',{}), target=read('ink-board-target',null);
  let avatar=store.getItem('ink-board-avatar') || '', busy=false, loading=false;
  let entries=[], next=null, serial=0, syncVersion=0;
  let appendBlocked=false;
  const loadedCursors=new Set();
  const threads=new Map(), threadErrors=new Set(), likeBusy=new Set();
  let confirming=null, removing=null, pinBusy=false;
  const make=(tag,cls,value)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(value!=null)node.textContent=value;return node;};
  const btn=(cls,label,handler)=>{const b=make('button',cls,label);b.type='button';b.addEventListener('click',handler);return b;};
  function setAvatar(photo) {
    avatar=photo;avatarImg.hidden=!photo;edit.querySelector('.gb-avatar-empty').hidden=!!photo;
    if(photo) avatarImg.src=photo;
    edit.querySelector('.gb-avatar-label').textContent=photo ? '更换头像':'捏头像';
    if(photo)openPicker(false);
  }
  function photoFingerprint(photo) {
    let hash=2166136261;
    for (let i=0;i<photo.length;i++) hash=Math.imul(hash^photo.charCodeAt(i),16777619);
    return hash>>>0;
  }
  function activeKey(){return String(target?.id || 'root');}
  function rememberDraft() {
    const key=activeKey(),old=drafts[key]||{};
    if(body.value) drafts[key]={...old,body:body.value};
    else delete drafts[key];
    write('ink-board-drafts',drafts);
  }
  function selectTarget(entry,focus=true) {
    rememberDraft();target=entry;write('ink-board-target',target);showTarget();
    if(focus) {form.scrollIntoView?.({block:'center'});body.focus();}
  }
  function showTarget() {
    replyBar.hidden=!target;replyBar.querySelector('span').textContent=target ? '回复 '+target.author:'';
    $('label[for="gb-message"]').textContent=target ? '回复内容':'留言内容';
    setFieldError(body,false);
    send.textContent=target ? '发送回复':'发送留言';body.placeholder=target ? '写下你的回复…':'想说点什么？';
    body.value=drafts[activeKey()]?.body || '';
  }
  function setFieldError(field,invalid) {
    const hint=$('#'+field.id+'-error');
    hint.hidden=!invalid;
    if(invalid){
      field.setAttribute('aria-invalid','true');
      field.setAttribute('aria-describedby',hint.id);
    }else{
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
  }
  function openPicker(open) {
    picker.inert=!open;
    picker.dataset.open=String(open);
  }
  function syncPhoto() {
    const user=profile();
    name.readOnly=!!user;name.value=user?.name||store.getItem('ink-board-name')||'';
    setAvatar(user?.photo||store.getItem('ink-board-avatar')||'');
    const result=new URL(location.href).searchParams.get('compose');
    if(!result)return;
    if(result==='avatar')status.textContent='头像已更新。';
    openPicker(false);
    form.scrollIntoView({block:'center'});
    const nextField=name.value.trim()?body:name;
    nextField.focus({preventScroll:true});
    const clean=new URL(location.href);
    clean.searchParams.delete('compose');
    history.replaceState(history.state,'',clean);
  }
  name.value=store.getItem('ink-board-name') || '';
  name.addEventListener('input',()=>{try {if(!profile())store.setItem('ink-board-name',name.value);} catch {}});
  body.addEventListener('input',rememberDraft);
  let offered=false;
  function offerAvatar(){
    if(!avatar&&!offered){offered=true;openPicker(true);}
  }
  name.addEventListener('focus',offerAvatar);
  body.addEventListener('focus',offerAvatar);
  for(const field of [name,body]){
    field.addEventListener('input',()=>{
      if(field.value.trim() && field.hasAttribute('aria-invalid'))setFieldError(field,false);
    });
  }
  for(const link of [edit,studio]){
    if(location.hash==='#author')link.href='./avatar-studio.html#author';
    link.addEventListener('click',()=>{
      rememberDraft();
      try {if(!profile())store.setItem('ink-board-name',name.value);} catch {}
    });
  }
  window.addEventListener('pageshow',syncPhoto);
  window.addEventListener('ink-account',()=>{
    syncPhoto();++serial;loading=false;next=null;appendBlocked=false;loadedCursors.clear();
    threads.clear();threadErrors.clear();entries=[];render();load();
  });
  window.addEventListener('storage',event=>{
    if(event.key==='ink-board-avatar')syncPhoto();
  });
  replyBar.querySelector('button').addEventListener('click',()=>selectTarget(null));
  showTarget();syncPhoto();
  function stamp(ms) {
    const date=new Date(ms), age=Math.max(0,(Date.now()-ms)/60000);
    if(age<1)return '刚刚';if(age<60)return Math.floor(age)+' 分钟前';if(age<1440)return Math.floor(age/60)+' 小时前';
    return date.toLocaleDateString('zh-CN',{month:'short',day:'numeric',...(date.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})});
  }
  async function removeMessage(row) {
    if(removing!==null)return;
    removing=row.id;++syncVersion;render();
    try {
      await api('messages/'+row.id,'DELETE');
      ++serial;loading=false;
      if(target?.id===row.id)selectTarget(null,false);
      if(row.thread){
        const root=entries.find(item=>item.id===row.thread);
        if(root)root.replies=Math.max(0,root.replies-1);
        const thread=threads.get(row.thread);
        if(thread) {
          const remaining=thread.filter(item=>item.id!==row.id);
          for(const item of remaining)if(item.parent===row.id)item.target=null;
          threads.set(row.thread,remaining);
        }
        if(root?.deleted && !root.replies)entries=entries.filter(item=>item!==root);
      } else if(row.replies) {
        Object.assign(row,{deleted:true,canDelete:false,canPin:false,pinOrder:0,author:'',body:'',avatar:'removed',likes:0,liked:false});
      } else entries=entries.filter(item=>item.id!==row.id);
      if(!entries.some(item=>item.id===(row.thread||row.id)))threads.delete(row.thread||row.id);
      status.textContent='已删除。';
      listStatus.textContent=entries.length?'':'还没有留言。';
    } catch(error){status.textContent=error.message;listStatus.textContent=error.message;}
    finally {confirming=null;removing=null;++syncVersion;render();}
    await load(false,true);
  }
  const feedOrder=(a,b)=>(b.pinOrder||0)-(a.pinOrder||0)||b.id-a.id;
  function pinControl(row,actions){
    if(!row.canPin)return;
    const pinned=!!row.pinOrder, label=pinned?'取消置顶':'置顶';
    const button=btn('gb-pin',label,async()=>{
      if(pinBusy)return;
      pinBusy=true;button.disabled=true;++syncVersion;
      try {
        const result=await api('messages/'+row.id+'/pin','PUT',{pinned:!pinned});
        ++serial;loading=false;
        const current=entries.find(item=>item.id===row.id);
        if(current){
          current.pinOrder=result.pinOrder;
          entries.sort(feedOrder);
        }
        status.textContent=result.pinOrder?'已置顶。':'已取消置顶。';
        render();
      } catch(error){listStatus.textContent=error.message;}
      finally {pinBusy=false;button.disabled=false;++syncVersion;}
      await load(false,true);
    });
    button.dataset.action='pin';button.setAttribute('role','menuitem');button.setAttribute('aria-pressed',String(pinned));actions.append(button);
  }
  function deleteControl(row,menu,actions){
    if(!row.canDelete)return;
    if(confirming!==row.id){
      const button=btn('gb-delete','删除',()=>{if(removing!==null)return;confirming=row.id;render();
        feed.querySelector('[data-id="'+row.id+'"] [data-action="cancel-delete"]')?.focus({preventScroll:true});});
      button.dataset.action='delete';button.setAttribute('role','menuitem');button.setAttribute('aria-label','删除'+row.author+'的'+(row.thread?'回复':'留言'));
      menu.append(button);return;
    }
    const group=make('div','gb-confirm');group.setAttribute('role','group');group.setAttribute('aria-label','确认删除');
    group.append(make('span','',row.replies?'删除这条留言？已有回复会保留。':(row.thread?'删除这条回复？':'删除这条留言？')));
    const cancel=btn('','取消',()=>{confirming=null;render();
      feed.querySelector('[data-id="'+row.id+'"] [data-action="more"]')?.focus({preventScroll:true});});
    cancel.dataset.action='cancel-delete';
    const ok=btn('gb-delete-confirm',removing===row.id?'删除中…':'确定删除',()=>removeMessage(row));
    cancel.disabled=ok.disabled=removing!==null;group.append(cancel,ok);actions.append(group);
  }
  function dots(){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('class','gb-icon gb-dots');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    for(const x of [5,12,19]){const c=document.createElementNS(ns,'circle');c.setAttribute('cx',x);c.setAttribute('cy','12');c.setAttribute('r','1.7');svg.append(c);}
    return svg;
  }
  function closeMenus(){
    for(const open of feed.querySelectorAll('.gb-menu:not([hidden])')){
      open.hidden=true;open.parentElement.querySelector('.gb-more-actions')?.setAttribute('aria-expanded','false');
    }
  }
  document.addEventListener('click',event=>{if(!event.target.closest?.('.gb-more-actions,.gb-menu'))closeMenus();});
  feed.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const open=event.target.closest?.('.gb-author')?.querySelector('.gb-menu:not([hidden])');
    if(open){closeMenus();open.parentElement.querySelector('.gb-more-actions')?.focus({preventScroll:true});}
  });
  function article(row, nested=false) {
    const el=make('article',nested?'gb-reply':'gb-post');el.dataset.id=row.id;
    const actions=make('div','gb-actions');
    if(row.deleted){
      el.append(make('p','gb-removed','这条留言已删除'));
    } else {
      const author=make('div','gb-author'), img=make('img');img.alt='';img.src=avatarURL(row.avatar);img.loading='lazy';
      const meta=make('div'), time=make('time',null,stamp(row.created));time.dateTime=new Date(row.created).toISOString();time.title=new Date(row.created).toLocaleString('zh-CN');
      const by=make('strong',null,row.author);
      meta.className='gb-meta';meta.append(by);
      if(row.byAuthor)meta.append(make('span','gb-badge','作者'));
      if(row.pinOrder)meta.append(make('span','gb-pin-label','置顶'));
      meta.append(time);author.append(img,meta);
      const menu=make('div','gb-menu');menu.setAttribute('role','menu');menu.hidden=true;
      const message=make('p','gb-body',row.body);
      if(nested && row.target && row.parent!==row.thread) message.prepend(make('span','gb-target','回复 '+row.target+' · '));
      const like=btn('',null,async()=>{
        if(likeBusy.has(row.id)) return;
        likeBusy.add(row.id);like.disabled=true;++syncVersion;
        try {
          const result=await api('messages/'+row.id+'/like','PUT',{liked:!row.liked});
          Object.assign(row,result);drawLike();
        } catch(error) {listStatus.textContent=error.message;}
        finally {likeBusy.delete(row.id);like.disabled=false;++syncVersion;}
      });
      function drawLike(){like.replaceChildren(icon('heart'),make('span',null,row.likes||'赞'));like.setAttribute('aria-label',(row.liked?'取消点赞':'点赞')+'，'+row.likes+' 个赞');like.setAttribute('aria-pressed',String(!!row.liked));}
      drawLike();like.dataset.action='like';
      const reply=btn('',null,()=>selectTarget({id:row.id,author:row.author,thread:row.thread||row.id}));
      reply.append(icon('reply'),document.createTextNode('回复'));reply.setAttribute('aria-label','回复 '+row.author);reply.dataset.action='reply';
      actions.append(like,reply);pinControl(row,menu);deleteControl(row,menu,actions);
      if(menu.children.length){
        const more=btn('gb-more-actions',null,()=>{const open=menu.hidden;closeMenus();menu.hidden=!open;more.setAttribute('aria-expanded',String(open));if(open)menu.querySelector('button')?.focus({preventScroll:true});});
        more.append(dots());more.dataset.action='more';more.setAttribute('aria-label','更多操作');more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-expanded','false');
        menu.setAttribute('aria-label',row.thread?'回复操作':'留言操作');author.append(more,menu);
      }
      el.append(author,message);
    }
    el.append(actions);
    if(!nested && row.replies) {
      const thread=threads.get(row.id);
      if(thread?.length || threadErrors.has(row.id)) {
        const kids=make('section','gb-replies');kids.setAttribute('aria-label','回复');
        for(const item of thread||[])kids.append(article(item,true));
        if(threadErrors.has(row.id))kids.append(
          make('p','gb-thread-error',loadingFailure('回复加载失败。')),
          btn('gb-more','重试加载回复',()=>load())
        );
        el.append(kids);
      }
    }
    return el;
  }
  function render(previous) {
    if(previous?.length&&previous.every((row,index)=>row===entries[index])){
      feed.append(...entries.slice(previous.length).map(row=>article(row)));
      return;
    }
    const old=document.activeElement, ref=old?.closest?.('[data-id]')?.dataset.id, action=old?.dataset.action;
    feed.replaceChildren(...entries.map(row=>article(row)));
    if(ref && action)feed.querySelector('[data-id="'+ref+'"] [data-action="'+action+'"]')?.focus({preventScroll:true});
  }
  async function loadThread(id){
    const path='messages?thread='+id;
    const items=new Map();
    let cursor=null;
    do{
      const page=await api(path+(cursor?'&cursor='+encodeURIComponent(cursor):''));
      for(const item of page.items)items.set(item.id,item);
      if(page.next&&page.next===cursor)throw Error('回复分页加载失败。');
      cursor=page.next;
    }while(cursor);
    return [...items.values()];
  }
  async function load(append=false,quiet=false,refreshThreads=false) {
    if((append&&!next)||(loading&&(append||quiet)))return;
    const run=++serial, version=syncVersion, cursor=append?String(next):null;
    loading=true;
    if(!quiet)listStatus.textContent='正在加载留言…';
    try {
      const page=await api('messages'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
      if(run!==serial || (quiet && (version!==syncVersion || likeBusy.size || pinBusy || busy)))return;
      if(cursor&&page.next&&(String(page.next)===cursor||loadedCursors.has(String(page.next))))throw Error('留言分页加载失败。');
      if(quiet && entries.length) {
        const visited=new Set();
        while(page.next && page.items.length<entries.length) {
          const key=String(page.next);
          if(visited.has(key))throw Error('留言分页加载失败。');
          visited.add(key);
          const extra=await api('messages?cursor='+encodeURIComponent(key));
          if(run!==serial || version!==syncVersion || likeBusy.size || pinBusy || busy)return;
          page.items.push(...extra.items);page.next=extra.next;
        }
      }
      const previous=entries;
      const merged=append?[...entries,...page.items]:page.items;
      const rows=[...new Map(merged.map(item=>[item.id,item])).values()].sort(feedOrder);
      const changed=JSON.stringify(rows)!==JSON.stringify(entries)||page.next!==next;
      if(changed)entries=rows;
      if(cursor)loadedCursors.add(cursor);
      else if(!quiet||String(next)!==String(page.next))loadedCursors.clear();
      next=page.next;
      const active=new Set(entries.filter(row=>row.replies).map(row=>row.id));
      for(const id of threads.keys())if(!active.has(id))threads.delete(id);
      for(const id of threadErrors)if(!active.has(id))threadErrors.delete(id);
      if(!quiet)appendBlocked=false;
      if(!appendBlocked||!next)listStatus.textContent=entries.length?'':'还没有留言。';
      if(changed||!quiet)render(append?previous:null);
      const pending=entries.filter(row=>row.replies&&(refreshThreads||threads.get(row.id)?.length!==row.replies));
      const results=await Promise.allSettled(pending.map(row=>loadThread(row.id)));
      if(run!==serial||version!==syncVersion)return;
      let update=false;
      for(const [index,result] of results.entries()){
        const id=pending[index].id;
        if(result.status==='fulfilled'){
          if(threadErrors.delete(id)||JSON.stringify(result.value)!==JSON.stringify(threads.get(id)))update=true;
          threads.set(id,result.value);
        }else if(!threads.has(id)&&!threadErrors.has(id)){
          threadErrors.add(id);update=true;
        }
      }
      if(update)render();
    } catch(err) {
      if(run!==serial || quiet)return;
      appendBlocked=append;
      listStatus.replaceChildren(make('p','',loadingFailure('留言加载失败。')),btn('','重试',()=>load(append)));
    } finally {if(run===serial){loading=false;watchNextPage();}}
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;
    const author=name.value.trim(), text=body.value.trim();
    setFieldError(name,!author);
    setFieldError(body,!text);
    if(!avatar || !author || !text){
      status.textContent='';
      if(!avatar){openPicker(true);studio.focus();}
      else (!author?name:body).focus();
      return;
    }
    const key=activeKey(),dest=target, draft=drafts[key]||{};
    const signature=JSON.stringify([author,text,photoFingerprint(avatar),dest?.id||null]);
    const ticket=signature===draft.signature?draft.ticket:random();
    drafts[key]={body:body.value,ticket,signature};write('ink-board-drafts',drafts);
    busy=true;++syncVersion;send.disabled=true;status.textContent='正在发送…';
    let sent=false;
    try {
      const result=await api('messages','POST',{author,body:text,avatar,parent:dest?.id||null,ticket});
      sent=true;
      if(drafts[key]?.body.trim()===text)delete drafts[key];
      write('ink-board-drafts',drafts);
      if(target===dest) {target=null;write('ink-board-target',target);showTarget();}
      status.textContent=dest?'回复已发送。':'留言已发送。';
      if(dest) {
        const replies=await loadThread(dest.thread);
        threads.set(dest.thread,replies);threadErrors.delete(dest.thread);
        const row=entries.find(item=>item.id===dest.thread);
        if(row){row.replies=Math.max(row.replies+(replies.some(item=>item.id===result.id)?0:1),replies.length);render();}
        else await load();
      } else {await load();}
    } catch(err) {status.textContent=sent?'已发送，稍后刷新可查看。':err.message;}
    finally {busy=false;send.disabled=false;}
  });
  const pageMargin=280;
  function loadNextPage(){
    if(next&&!loading&&!appendBlocked&&!document.hidden)load(true);
  }
  const observer=typeof IntersectionObserver==='function' ? new IntersectionObserver(changes=>{
    if(changes.some(change=>change.isIntersecting))loadNextPage();
  },{rootMargin:pageMargin+'px 0px'}) : null;
  function checkNextPage(){
    if(sentinel.getBoundingClientRect().top<=window.innerHeight+pageMargin)loadNextPage();
  }
  function watchNextPage(){
    if(!observer){requestAnimationFrame(checkNextPage);return;}
    observer.unobserve(sentinel);
    if(next&&!appendBlocked)observer.observe(sentinel);
  }
  if(!observer){
    window.addEventListener('scroll',checkNextPage,{passive:true});
    window.addEventListener('resize',checkNextPage);
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)watchNextPage();});
  load();
  if(refresh) {
    const update=refreshThreads=>{if(!document.hidden&&!busy&&!likeBusy.size&&!pinBusy&&confirming===null)load(false,true,refreshThreads);};
    window.addEventListener('focus',()=>update(true));window.setInterval(update,20000);
  }
}
