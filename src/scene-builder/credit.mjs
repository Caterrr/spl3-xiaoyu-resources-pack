import {impactScales, shrinkFace, scatterSquares} from '../credit-scatter.js?v=127cd67a3468';

const creditKey='ink-scene-credit-local-day.v1';
function localDay(){
 const date=new Date();return [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
}
const dialog=document.getElementById('credit-dialog');
const strings={
 zh:['本功能由 ',' 开发，由 ',' 整合到网站。','由于是新功能，如果遇到 Bug，欢迎到','留言区','反馈。','不行！','收到！'],
 en:['This feature was developed by ',' and brought to this site by ','.','It’s new, so if you find a bug, please let us know in the ','guestbook','.','No way!','Got it!'],
 ja:['この機能は ',' が開発し、',' がサイトに組み込みました。','新機能なので、不具合があれば','ゲストブック','でお知らせください。','ダメ！','了解！'],
 ko:['이 기능은 ',' 님이 개발하고, ',' 님이 이 사이트에 추가했습니다.','새 기능이라 버그를 발견하면 ','방명록','에 알려 주세요.','안 돼!','알겠어요!']
};
function setCreditCopy(){
 const lang=document.documentElement.lang.split('-')[0], key=Object.hasOwn(strings,lang)?lang:'zh';
 const [intro,bridge,closure,body,label,tail,no,yes]=strings[key];
 for(const [id,value] of [['scene-credit-intro',intro],['scene-credit-bridge',bridge],['scene-credit-closure',closure],['scene-credit-body',body],['scene-credit-feedback-link',label],['scene-credit-tail',tail],['scene-credit-no',no],['scene-credit-yes',yes]])document.getElementById(id).textContent=value;
 const guestbook=document.getElementById('scene-credit-feedback-link');
 guestbook.href='./guestbook.html?lang='+key;
}
setCreditCopy();
new MutationObserver(setCreditCopy).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
function acknowledged() {
  try { return localStorage.getItem(creditKey) === localDay(); } catch { return false; }
}
const refusal = dialog.querySelector('.credit-secondary');
const face = refusal.querySelector('.credit-button-face');
const accept = dialog.querySelector('.credit-primary');
let hits = 0, recoil, clearBurst;

dialog.addEventListener('keydown', event => {
  if (event.key === 'Tab') dialog.setAttribute('data-keyboard-nav', '');
});

async function dismiss() {
  if (dialog.hasAttribute('data-closing')) return;
  try { localStorage.setItem(creditKey, localDay()); } catch {}
  dialog.setAttribute('data-closing', '');
  recoil?.cancel();
  clearBurst?.();
  await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
  dialog.close();
  dialog.removeAttribute('data-closing');
}

refusal.addEventListener('click', async () => {
  if (hits >= impactScales.length || dialog.hasAttribute('data-closing')) return;
  recoil = shrinkFace(face, hits++, recoil);
  if (hits < impactScales.length) return;
  if (document.activeElement === refusal) accept.focus({preventScroll: true});
  refusal.disabled = true;
  try { await recoil?.finished; } catch { return; }
  if (dialog.open && !dialog.hasAttribute('data-closing')) clearBurst = scatterSquares(refusal);
});
accept.addEventListener('click', dismiss);
dialog.addEventListener('cancel', event => event.preventDefault());
if (!acknowledged()) dialog.showModal();
