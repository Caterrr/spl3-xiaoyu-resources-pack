import {impactScales, shrinkFace, scatterSquares} from './credit-scatter.js?v=127cd67a3468';

const copy = {
  zh: {
    title: '欢迎各国的章章鱿鱿使用我的网站！',
    reason: '出于版权顾虑，也因为我不熟悉其他地区的法律，我没有在中国大陆以外运营这个网站的计划。请不要在 REDnote 以外的平台（如 X、Threads、Instagram）发帖广泛传播本站。',
    sharing: '可以私下分享给朋友，也请顺手提醒一句：低调使用，别公开扩散，免得我卷入版权纠纷。谢谢理解！',
    contact: ['如果你有什么想法，可以在', '留言板', '留言，或在 ', 'Instagram', ' 私信我。'],
    accept: '知道了', refuse: '不行！'
  },
  en: {
    title: 'Using this site outside mainland China',
    reason: 'Because of copyright concerns and my unfamiliarity with local laws, I don’t plan to operate this site outside mainland China. Please don’t post about it for wide distribution on platforms other than REDnote, including X, Threads, and Instagram.',
    sharing: 'You can share the site privately with friends. Please remind them to use it quietly and keep it off public feeds so I can avoid copyright disputes. Thanks for understanding!',
    contact: ['If you have any thoughts, leave a note in the ', 'guestbook', ' or DM me on ', 'Instagram', '.'],
    accept: 'Got it', refuse: 'Nope!'
  },
  ja: {
    title: '中国本土以外でご利用の方へ',
    reason: '著作権上の懸念があり、各地域の法律にも詳しくないため、中国本土以外でこのサイトを運営する予定はありません。REDnote 以外の SNS（X、Threads、Instagram など）で、このサイトを広く拡散する投稿はお控えください。',
    sharing: '友達に個別に教えるのは大丈夫です。その際は、著作権トラブルを避けるため、ひっそり使って公開の場で広めないよう、一言添えてもらえると助かります。ご理解ありがとうございます！',
    contact: ['ご意見は', '掲示板', 'への書き込みか、', 'Instagram', ' の DM でどうぞ。'],
    accept: 'わかりました', refuse: 'いやだ！'
  },
  ko: {
    title: '중국 본토 외 지역에서 이용하시는 분께',
    reason: '저작권이 걱정되고 다른 지역의 법률을 잘 알지 못해, 중국 본토 외 지역에서 이 사이트를 운영할 계획은 없습니다. REDnote 이외의 플랫폼(X, Threads, Instagram 등)에 사이트를 널리 알리는 게시물을 올리지 말아 주세요.',
    sharing: '친구에게 개인적으로 공유하는 건 괜찮아요. 저작권 분쟁을 피할 수 있도록 조용히 사용하고 공개적으로 퍼뜨리지는 말아 달라고 함께 전해 주세요. 이해해 주셔서 감사합니다!',
    contact: ['의견이 있다면 ', '방명록', '에 글을 남기거나 ', 'Instagram', '으로 DM을 보내 주세요.'],
    accept: '알겠어요', refuse: '싫어요!'
  }
};

// Cloudflare Web Analytics, 21-day page views with bots excluded (Dec 9, 2026).
// Keep only the ranked locations, not the private traffic counts.
const welcomeLocations = [
  ['JP','日本'], ['CN','中国'], ['US','美国'], ['HK','香港'], ['TW','台湾'],
  ['KR','韩国'], ['CA','加拿大'], ['SG','新加坡'], ['GB','英国'], ['DE','德国'],
  ['AU','澳大利亚'], ['MO','澳门'], ['MY','马来西亚'], ['FR','法国'], ['IT','意大利'],
  ['NL','荷兰'], ['TH','泰国'], ['MX','墨西哥'], ['VN','越南'], ['AR','阿根廷']
];
function chineseWelcomeFlags() {
  const list = document.createElement('ul');
  list.className = 'language-notice-flags';
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', '访客来自的国家和地区');
  for (const [code, name] of welcomeLocations) {
    const item = document.createElement('li');
    const flag = document.createElement('span');
    flag.setAttribute('role', 'img');
    flag.setAttribute('aria-label', name);
    flag.title = name;
    flag.textContent = String.fromCodePoint(...Array.from(code, l => 0x1f1e6 + l.charCodeAt(0) - 65));
    item.append(flag);
    list.append(item);
  }
  return list;
}

const languageNames = {zh:['zh-CN','简体中文'],en:['en','English'],ja:['ja','日本語'],ko:['ko','한국어']};

export function attachLanguagePicker(switcher, getLanguage, choose) {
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

const accepted = new Set();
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
export function languageNeedsNotice(language) {
  if (language === 'zh') {
    const day = localDay();
    if (chineseDayShown === day) return false;
    try { return localStorage.getItem(dailyChineseKey) !== day; } catch { return true; }
  }
  if(!Object.hasOwn(copy,language)||accepted.has(language))return false;
  try { return localStorage.getItem('ink-language-notice-v1:'+language)!=='1'; } catch { return true; }
}
export function acknowledgeLanguage(language) {
  if (language === 'zh') return;
  accepted.add(language);
  try { localStorage.setItem('ink-language-notice-v1:'+language,'1'); } catch {}
}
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
  const title = dialog.querySelector('h2');
  title.textContent = strings.title;
  if (language === 'zh') title.after(chineseWelcomeFlags());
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
