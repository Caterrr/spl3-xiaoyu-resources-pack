const languageNames = {zh:['zh-CN','简体中文'],en:['en','English'],ja:['ja','日本語'],ko:['ko','한국어']};

export function findOrAddLanguageSwitcher() {
  const existing = document.querySelector('[data-language]');
  if (existing) return existing;
  const container = document.querySelector('.site-header .social-links, [data-language-tools]');
  if (!container) return null;
  const template = document.createElement('template');
  template.innerHTML = `<button class="language-switch" data-language type="button" aria-label="切换到英文" title="切换到英文"><svg class="social-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.25"/><path d="M14.5 3.1c-1.1 1.2-.8 2.8.6 3.2 2.5.7 1.2 3.2-.9 3.2-1.4 0-2.2.9-2 2.4.2 2-1.3 2.8-2.8 1.6-1.6-1.3-3.3-.8-3.3 1.3 0 1.5-.9 2.2-2.1 2.3M20.2 16.3c-1.5.2-2.1-.6-3.3-1.2-1.1-.6-2.8 0-2.6 1.3.1 1-.4 1.6-1.2 2.1-.8.5-1.1 1.5-1 2.7"/></svg></button>`;
  const globe = template.content.firstElementChild;
  if (container.matches('[data-language-tools]')) globe.classList.add('language-switch--toolbar');
  container.insertBefore(globe, container.querySelector('.ink-user-button, [data-language-before]'));
  return globe;
}

export function attachLanguagePicker(switcher, getLanguage, choose) {
  // Avoid a second menu if another cached entry point initializes the same header.
  if (document.getElementById(switcher.getAttribute('aria-controls'))) return;
  const picker = document.createElement('div');
  picker.dataset.languageNotice = '';
  picker.className = 'language-picker';
  picker.id = 'site-language-picker';
  picker.setAttribute('role','group');
  picker.hidden=true;
  switcher.setAttribute('aria-controls',picker.id);
  switcher.setAttribute('aria-expanded','false');
  let timer, pinned=false;
  function position() {
    if(picker.hidden)return;
    const rect=switcher.getBoundingClientRect(), margin=8;
    const edge=Math.min(window.innerWidth,document.documentElement.clientWidth);
    const x=Math.max(margin,Math.min(rect.right-picker.offsetWidth,edge-picker.offsetWidth-margin));
    const above=rect.bottom+picker.offsetHeight+7>window.innerHeight && rect.top>picker.offsetHeight+7;
    picker.style.left=x+'px';
    picker.style.top=(above?rect.top-picker.offsetHeight-4:rect.bottom+4)+'px';
  }
  function close() {
    clearTimeout(timer);pinned=false;picker.hidden=true;switcher.setAttribute('aria-expanded','false');
  }
  function setCurrent(){
    for(const b of picker.querySelectorAll('button')){
      if(b.dataset.chooseLanguage===getLanguage())b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
    }
  }
  function open() {
    clearTimeout(timer);
    if(!picker.hidden)return;
    picker.setAttribute('aria-label',switcher.getAttribute('aria-label')||'Language');
    setCurrent();picker.hidden=false;switcher.setAttribute('aria-expanded','true');position();
    const globe=switcher.querySelector('svg');
    if(globe?.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      globe.animate([{transform:'rotate(0turn)'},{transform:'rotate(1turn)'}],{duration:350,easing:'cubic-bezier(.24,.6,.31,1)'});
  }
  function scheduleClose(){
    clearTimeout(timer);
    if(!pinned)timer=setTimeout(()=>{
      if(!picker.matches(':hover, :focus-within')&&!switcher.matches(':hover'))close();
    },180);
  }
  for(const [key,[lang,label]] of Object.entries(languageNames)){
    const b=document.createElement('button');
    b.type='button';b.lang=lang;b.textContent=label;b.dataset.chooseLanguage=key;
    b.addEventListener('click',()=>{close();switcher.focus({preventScroll:true});void choose(key);});
    picker.append(b);
  }
  const focusCurrent=()=>picker.querySelector('[aria-current]')?.focus({preventScroll:true});
  switcher.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')open();});
  switcher.addEventListener('pointerleave',scheduleClose);
  picker.addEventListener('pointerenter',()=>clearTimeout(timer));
  picker.addEventListener('pointerleave',scheduleClose);
  for(const el of [switcher,picker])el.addEventListener('focusout',e=>{
    if(e.relatedTarget!==switcher&&!picker.contains(e.relatedTarget)&&!picker.matches(':hover'))close();
  });
  switcher.addEventListener('click',e=>{
    if(pinned){close();return;}
    open();pinned=true;
    if(e.detail===0)focusCurrent();
  });
  switcher.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){e.preventDefault();open();pinned=true;focusCurrent();}
  });
  for(const el of [switcher,picker])el.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!picker.hidden){e.preventDefault();close();switcher.focus({preventScroll:true});}
  });
  document.addEventListener('pointerdown',e=>{if(!switcher.contains(e.target)&&!picker.contains(e.target))close();});
  addEventListener('scroll',position,true);addEventListener('resize',position);
  document.body.append(picker);
}

// Older cached language modules import these names during a rolling update.
export function needsChineseStartupNotice() { return false; }
export function languageNeedsNotice() { return false; }
export function acknowledgeLanguage() {}
export function confirmLanguageNotice() { return Promise.resolve(true); }
