import {impactScales, shrinkFace, scatterSquares} from './credit-scatter.js?v=127cd67a3468';

// Shown once per visit (browser session), so the 不行！ easter egg greets every new visit;
// the credit line also stays in every export dialog.
export const creditKey = 'ink-credit-acknowledged';
const dialog = document.querySelector('#credit-dialog');
const authorLink = dialog.querySelector('#credit-author a');
const authorPlatform = authorLink.querySelector('.credit-platform');
const authorName = authorLink.querySelector('.credit-name');
const chineseCredit = {
  href: authorLink.getAttribute('href'),
  label: authorLink.getAttribute('aria-label'),
  platform: authorPlatform.textContent,
  name: authorName.textContent,
};
const xCredit = {
  href: 'https://x.com/cater255?s=11',
  label: 'X @Cater255',
  platform: 'X',
  name: '@Cater255',
};
const supported = new Set(['zh', 'en', 'ja', 'ko']);
let initialLanguage = new URLSearchParams(location.search).get('lang');
if (!supported.has(initialLanguage)) {
  try { initialLanguage = localStorage.getItem('ink-customizer-language'); } catch {}
}
function setCreditAccount(language) {
  const credit = ['en', 'ja', 'ko'].includes(language) ? xCredit : chineseCredit;
  authorLink.setAttribute('href', credit.href);
  authorLink.setAttribute('aria-label', credit.label);
  authorPlatform.textContent = credit.platform;
  authorName.textContent = credit.name;
}
setCreditAccount(initialLanguage || document.documentElement.lang);
new MutationObserver(() => setCreditAccount(document.documentElement.lang))
  .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

function acknowledged() {
  try { return sessionStorage.getItem(creditKey) === '1'; } catch { return false; }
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
  try { sessionStorage.setItem(creditKey, '1'); } catch {}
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
