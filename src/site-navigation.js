(() => {
  const header=document.querySelector('.site-header[data-site-nav="drill"]');
  if(!header)return;
  const hover=matchMedia('(hover:hover) and (pointer:fine)');
  const labels={
    zh:{games:'小游戏',spl2:'喷射战士 2',library:'模型库',create:'奇迹鱿鱿',solo:'简单模式',group:'专业模式',back:'返回上一级'},
    en:{games:'Mini games',spl2:'Splatoon 2',library:'Library',create:'Create',solo:'Simple Mode',group:'Pro Mode',back:'Back one level'},
    ja:{games:'ミニゲーム',spl2:'スプラトゥーン2',library:'モデル庫',create:'きせかえ',solo:'かんたんモード',group:'プロモード',back:'前のメニューに戻る'},
    ko:{games:'미니게임',spl2:'스플래툰 2',library:'모델',create:'꾸미기',solo:'간단 모드',group:'전문가 모드',back:'이전 메뉴로 돌아가기'},
  };
  function updateCopy(){
    const lang=document.documentElement.lang.split('-')[0];
    const copy=labels[lang]||labels.zh;
    if(location.pathname.split('/').at(-1)==='customizer.html'&&header.querySelector('[data-nav-solo][aria-current="page"]')){
      const game=document.documentElement.dataset.game;
      const gameLabel=[...document.querySelectorAll('[data-solo-edition]')].find(element=>element.dataset.soloEdition===game);
      const gameText=gameLabel?.querySelector('[data-scene-handoff-lang="'+(labels[lang]?lang:'zh')+'"]')?.textContent;
      document.title=['奇迹鱿鱿',copy.solo,gameText].filter(Boolean).join(' · ');
    }
    for(const element of header.querySelectorAll('[data-nav-label]'))element.textContent=copy[element.dataset.navLabel];
    for(const element of header.querySelectorAll('[data-nav-back]')){
      element.setAttribute('aria-label',copy.back);element.title=copy.back;
    }
  }
  updateCopy();
  new MutationObserver(updateCopy).observe(document.documentElement,{attributes:true,attributeFilter:['lang','data-game']});
  const controls=[...document.querySelectorAll('.game-menu')].map(menu=>({
    menu,
    trigger:menu.querySelector(':scope > .game-menu-trigger'),
    panel:menu.querySelector(':scope > .game-subnavigation'),
    views:[...menu.querySelectorAll('[data-nav-view]')],
    groups:[...menu.querySelectorAll('.gear-menu')],
    games:menu.dataset.navMenu==='models'?[...menu.querySelectorAll('[data-nav-next]')]:null,
    level:'root',
    closeTimer:0,
  })).filter(({trigger,panel})=>trigger&&panel);

  function setGroupOpen(group,open){
    group.dataset.open=String(open);
    group.querySelector('.gear-menu-trigger').setAttribute('aria-expanded',String(open));
    group.querySelector('.gear-subnavigation').inert=!open;
  }
  function visibleItems(panel){
    return [...panel.querySelectorAll('a[href], button:not([disabled]), input:checked')].filter(element=>!element.closest('[hidden], [inert]'));
  }
  function showLevel(control,next,{motion='none',focus=false}={}){
    const active=control.views.find(view=>view.dataset.navView===next);
    if(!active)return;
    const old=control.level;
    if(control.games){
      clearTimeout(control.switchTimer);control.switchTimer=0;
      if(next===old)return;
      for(const game of control.games)game.setAttribute('aria-expanded',String(game.dataset.navNext===next));
    }
    for(const group of control.groups)if(group.dataset.open==='true')setGroupOpen(group,false);
    for(const level of control.views){
      if(control.games&&level.dataset.navView==='root')continue;
      const showing=level===active;
      level.hidden=!showing;level.inert=!showing;
      level.dataset.navMotion=showing?motion:'none';
    }
    control.level=next;control.panel.scrollTop=0;
    if(control.games)active.scrollTop=0;
    if(focus){
      const el=next==='root'?active.querySelector('[data-nav-next="'+old+'"]'):active.querySelector('h2');
      el?.focus({preventScroll:true});
    }
  }
  function selectGame(control,game,focus=false){
    showLevel(control,game.dataset.navNext);
    if(focus)visibleItems(document.getElementById(game.getAttribute('aria-controls')))[0]?.focus();
  }
  function bindGameColumns(control){
    const cancel=()=>{clearTimeout(control.switchTimer);control.switchTimer=0;};
    for(const game of control.games){
      const select=()=>selectGame(control,game);
      const schedule=ms=>{cancel();control.switchTimer=setTimeout(select,ms);};
      game.addEventListener('pointerenter',event=>{
        if(!hover.matches||event.pointerType!=='mouse'||control.menu.dataset.open!=='true')return;
        if(control.level==='root'||control.level===game.dataset.navNext)select();
        else schedule(85);
      });
      // A diagonal trip to a category can cross several other game rows.
      game.addEventListener('pointermove',event=>{
        if(control.switchTimer&&event.movementX>0)schedule(180);
      });
      game.addEventListener('pointerleave',cancel);
      game.addEventListener('focus',()=>{if(game.matches(':focus-visible'))select();});
    }
  }
  function setOpen(control,open){
    clearTimeout(control.closeTimer);
    if(open){
      for(const other of controls)if(other!==control)setOpen(other,false);
      if(control.menu.classList.contains('identity-picker')){
        const r=control.trigger.getBoundingClientRect();
        const below=innerHeight-r.bottom;
        control.menu.dataset.placement=below<control.panel.offsetHeight+12&&r.top>below?'above':'below';
      }
    }else{
      if(control.level!=='root')showLevel(control,'root');
      for(const group of control.groups)if(group.dataset.open==='true')setGroupOpen(group,false);
    }
    control.menu.dataset.open=String(open);
    control.trigger.setAttribute('aria-expanded',String(open));
    control.panel.inert=!open;
  }
  function syncActive(){
    const page=location.pathname.split('/').at(-1);
    const params=new URLSearchParams(location.search);
    const game=params.get('game')||'spl3';
    const section=params.get('section')||'weapons';
    for(const c of controls){
      const key=c.menu.dataset.navMenu;
      if(!key)continue;
      const links=[...c.panel.querySelectorAll('a[href]')];
      for(const link of links){
        const target=new URL(link.href,location.href);
        const current=key==='models'?page==='library.html'&&link.dataset.game===game&&link.dataset.section===section:
          target.origin===location.origin&&(key==='create'?target.pathname.split('/').at(-1)===page:target.pathname===location.pathname);
        if(current)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
      }
      for(const group of c.groups)group.dataset.active=String(!!group.querySelector('[aria-current=page]'));
      const active=key==='models'?['','index.html','library.html'].includes(page):links.some(link=>link.getAttribute('aria-current')==='page');
      c.menu.dataset.active=String(active);
    }
  }
  for(const control of controls){
    const {menu,trigger,panel,groups,games}=control;
    if(games)bindGameColumns(control);
    for(const group of groups){
      const button=group.querySelector('.gear-menu-trigger');
      button.addEventListener('click',()=>setGroupOpen(group,group.dataset.open!=='true'));
      group.addEventListener('keydown',event=>{
        if(group.dataset.open!=='true')return;
        if(event.key==='ArrowRight'){
          event.preventDefault();event.stopPropagation();group.querySelector('a')?.focus();
        }else if(event.key==='ArrowLeft'||event.key==='Escape'){
          event.preventDefault();event.stopPropagation();setGroupOpen(group,false);button.focus({preventScroll:true});
        }
      });
    }
    let triggerPointer;
    trigger.addEventListener('pointerdown',event=>{triggerPointer=event.pointerType;});
    trigger.addEventListener('click',event=>{
      const wasMouse=event.detail>0&&hover.matches&&(event.pointerType||triggerPointer)==='mouse';
      setOpen(control,wasMouse||menu.dataset.open!=='true');
    });
    menu.addEventListener('pointerenter',event=>{
      if(hover.matches&&event.pointerType==='mouse')setOpen(control,true);
    });
    menu.addEventListener('pointerleave',event=>{
      if(!hover.matches||event.pointerType!=='mouse')return;
      control.closeTimer=setTimeout(()=>{
        if(!menu.contains(document.activeElement)||!document.activeElement.matches(':focus-visible'))setOpen(control,false);
      },200);
    });
    trigger.addEventListener('keydown',event=>{
      if(!['ArrowDown','ArrowUp'].includes(event.key))return;
      event.preventDefault();setOpen(control,true);
      const choices=games||visibleItems(panel);
      (event.key==='ArrowUp'?choices.at(-1):choices[0])?.focus();
    });
    menu.addEventListener('keydown',event=>{
      if(menu.dataset.open!=='true')return;
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(!games&&control.level!=='root')showLevel(control,'root',{motion:'back',focus:true});
        else{setOpen(control,false);trigger.focus({preventScroll:true});}
      }else if(games&&event.key==='ArrowRight'&&games.includes(event.target)){
        event.preventDefault();
        selectGame(control,event.target,true);
      }else if(games&&event.key==='ArrowLeft'&&panel.contains(event.target)&&!games.includes(event.target)){
        event.preventDefault();
        games.find(game=>game.dataset.navNext===control.level)?.focus();
      }else if(panel.contains(event.target)&&!event.target.matches('input[type=radio]')&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
        const choices=visibleItems(games?event.target.closest('[data-nav-view]'):panel);
        if(!choices.length)return;
        event.preventDefault();
        const index=choices.indexOf(document.activeElement);
        const delta=event.key==='ArrowDown'?1:-1;
        const next=event.key==='Home'?0:event.key==='End'?choices.length-1:index<0?(delta>0?0:choices.length-1):(index+delta+choices.length)%choices.length;
        choices[next].focus();
      }
    });
    menu.addEventListener('focusout',event=>setTimeout(()=>{
      // WebKit can blur the old control on mousedown before the next button receives a click.
      if(menu.dataset.navMenu&&!event.relatedTarget&&menu.matches(':hover'))return;
      if(!menu.contains(document.activeElement))setOpen(control,false);
    },0));
    panel.addEventListener('click',event=>{
      const next=event.target.closest('[data-nav-next]');
      if(next&&games){
        selectGame(control,next,event.detail===0);
        return;
      }
      if(next){showLevel(control,next.dataset.navNext,{motion:'forward',focus:true});return;}
      if(event.target.closest('[data-nav-back]')){showLevel(control,'root',{motion:'back',focus:true});return;}
      if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      if(!event.target.closest('a, button[data-platform], button[data-site-theme-open]'))return;
      setOpen(control,false);
      if(!document.querySelector('dialog[open]'))trigger.focus({preventScroll:true});
      queueMicrotask(syncActive);
    });
    setOpen(control,false);
  }
  document.addEventListener('pointerdown',event=>{
    for(const control of controls)if(!control.menu.contains(event.target))setOpen(control,false);
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
    for(const control of controls.filter(c=>c.menu.dataset.open==='true')){
      const returnFocus=control.menu.contains(document.activeElement);
      setOpen(control,false);if(returnFocus)control.trigger.focus({preventScroll:true});
    }
  });
  addEventListener('popstate',()=>{controls.forEach(c=>setOpen(c,false));syncActive();});
  hover.addEventListener('change',()=>controls.forEach(c=>setOpen(c,false)));
  syncActive();
})();
