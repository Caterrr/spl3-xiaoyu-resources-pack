import {impactScales, shrinkFace, scatterSquares} from './credit-scatter.js?v=127cd67a3468';

const copy = {
  zh: {
    title: '欢迎各国的章章鱿鱿使用我的网站！🦑🐙',
    reason: '出于版权顾虑，也因为我不熟悉其他地区的法律，我暂时没有在中国大陆以外运营这个网站的计划。请先不要在 REDnote 以外的平台（如 X、Threads、Instagram）发帖广泛传播本站。之后我可能会在 X 上发帖，听听大家的意见，看看有没有更好的办法！',
    sharing: '可以私下分享给朋友，也请顺手提醒一句：低调使用，别公开扩散，免得我卷入版权纠纷。谢谢理解！',
    contact: ['如果你有什么想法，可以在', '留言板', '留言，或在 ', 'Instagram', ' 私信我。'],
    accept: '知道了', refuse: '不行！'
  },
  en: {
    title: 'Welcome to my site, squids and octos from around the world! 🦑🐙',
    reason: 'Because of copyright concerns and my unfamiliarity with local laws, I don’t currently have plans to operate this site outside mainland China. For now, please don’t post about the site for wide distribution on platforms other than REDnote, including X, Threads, and Instagram. I might post on X later to hear what you think and see if there’s a better way forward!',
    sharing: 'You can share the site privately with friends. Please remind them to use it quietly and keep it off public feeds so I can avoid copyright disputes. Thanks for understanding!',
    contact: ['If you have any thoughts, leave a note in the ', 'guestbook', ' or DM me on ', 'Instagram', '.'],
    accept: 'Got it', refuse: 'Nope!'
  },
  ja: {
    title: '世界中のイカとタコのみんな、私のサイトへようこそ！🦑🐙',
    reason: '著作権上の懸念があり、各地域の法律にも詳しくないため、今のところ中国本土以外でこのサイトを運営する予定はありません。当面は REDnote 以外の SNS（X、Threads、Instagram など）で、このサイトを広く拡散する投稿はお控えください。今後、もっと良い方法がないか、X でみなさんのご意見を聞くかもしれません！',
    sharing: '友達に個別に教えるのは大丈夫です。その際は、著作権トラブルを避けるため、ひっそり使って公開の場で広めないよう、一言添えてもらえると助かります。ご理解ありがとうございます！',
    contact: ['ご意見は', '掲示板', 'への書き込みか、', 'Instagram', ' の DM でどうぞ。'],
    accept: 'わかりました', refuse: 'いやだ！'
  },
  ko: {
    title: '전 세계의 오징어와 문어 친구들, 제 사이트에 오신 걸 환영해요! 🦑🐙',
    reason: '저작권이 걱정되고 다른 지역의 법률을 잘 알지 못해, 현재로서는 중국 본토 외 지역에서 이 사이트를 운영할 계획이 없습니다. 당분간 REDnote 이외의 플랫폼(X, Threads, Instagram 등)에 이 사이트를 널리 알리는 게시물을 올리지 말아 주세요. 나중에 X에 글을 올려 여러분의 의견을 듣고 더 나은 방법이 있는지 알아볼 수도 있어요!',
    sharing: '친구에게 개인적으로 공유하는 건 괜찮아요. 저작권 분쟁을 피할 수 있도록 조용히 사용하고 공개적으로 퍼뜨리지는 말아 달라고 함께 전해 주세요. 이해해 주셔서 감사합니다!',
    contact: ['의견이 있다면 ', '방명록', '에 글을 남기거나 ', 'Instagram', '으로 DM을 보내 주세요.'],
    accept: '알겠어요', refuse: '싫어요!'
  }
};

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

const dailyChineseKey = 'ink-language-notice-zh-day';
let chineseDayShown;
function localDay() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
}
function markChineseNoticeShown() {
  chineseDayShown = localDay();
  try { localStorage.setItem(dailyChineseKey, chineseDayShown); } catch {}
}
export function needsChineseStartupNotice() {
  const day = localDay();
  if (chineseDayShown === day) return false;
  try { return localStorage.getItem(dailyChineseKey) !== day; } catch { return true; }
}
// Keep older cached page modules working while the updated site propagates.
export function languageNeedsNotice(language) {
  return language === 'zh' ? needsChineseStartupNotice() : Object.hasOwn(copy, language);
}
export function acknowledgeLanguage() {}

export function confirmLanguageNotice(language, languageTag) {
  const strings = copy[language];
  const dialog = document.createElement('dialog');
  dialog.dataset.languageNotice = '';
  dialog.lang = languageTag;
  dialog.setAttribute('aria-labelledby', 'language-notice-title');
  dialog.innerHTML = `
    <h2 id="language-notice-title"></h2>
    <p class="language-notice-reason"></p>
    <p class="language-notice-sharing"><strong></strong></p>
    <p class="language-notice-contact"></p>
    <div class="language-notice-actions">
      <button class="language-notice-refuse" type="button"><span></span></button>
      <button class="language-notice-accept" type="button" autofocus></button>
    </div>`;
  dialog.querySelector('h2').textContent = strings.title;
  dialog.querySelector('.language-notice-reason').textContent = strings.reason;
  dialog.querySelector('strong').textContent = strings.sharing;

  const [before, guestbook, between, instagram, after] = strings.contact;
  const makeLink = (label, href) => {
    const link = document.createElement('a');
    link.textContent = label;
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  };
  const guestbookURL = new URL('./guestbook.html', import.meta.url);
  guestbookURL.searchParams.set('lang', language);
  const guestbookLink = makeLink(guestbook, guestbookURL.href);
  // This link intentionally uses the requested language, before the current page switches.
  guestbookLink.dataset.keepLinkLanguage = '';
  dialog.querySelector('.language-notice-contact').append(
    before, guestbookLink, between, makeLink(instagram, 'https://www.instagram.com/cater_/'), after
  );

  const accept = dialog.querySelector('.language-notice-accept');
  const refuse = dialog.querySelector('.language-notice-refuse');
  const face = refuse.firstElementChild;
  accept.textContent = strings.accept;
  face.textContent = strings.refuse;
  let hits = 0, recoil, clearBurst;
  const opener = document.activeElement;

  return new Promise((resolve, reject) => {
    function finish(confirmed) {
      recoil?.cancel();
      clearBurst?.();
      if (dialog.open) dialog.close();
      dialog.remove();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({preventScroll:true});
      resolve(confirmed);
    }
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      finish(false);
    });

    refuse.addEventListener('click', async () => {
      if (hits >= impactScales.length) return;
      recoil = shrinkFace(face, hits++, recoil);
      if (hits < impactScales.length) return;
      if (document.activeElement === refuse) accept.focus({preventScroll:true});
      refuse.disabled = true;
      try { await recoil?.finished; } catch { return; }
      if (dialog.open) clearBurst = scatterSquares(refuse);
    });
    accept.addEventListener('click', () => finish(true));
    document.body.append(dialog);
    try {
      dialog.showModal();
      if (language === 'zh') markChineseNoticeShown();
    } catch (error) { dialog.remove(); reject(error); }
  });
}
