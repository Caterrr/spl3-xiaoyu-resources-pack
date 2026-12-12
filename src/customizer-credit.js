import {impactScales, shrinkFace, scatterSquares} from './credit-scatter.js?v=127cd67a3468';

const dialog = document.querySelector('#credit-dialog');
const creditKey = 'ink-credit-acknowledged.v2.' + (dialog.dataset.creditScope || 'solo');
const reminderInterval = 10 * 60 * 1000;
let lastAccepted = 0;
let timer;

function checkCredit() {
  clearTimeout(timer);
  if (dialog.open || document.hidden) return;
  const now = Date.now();
  try {
    const stored = Number(localStorage.getItem(creditKey));
    if (stored > lastAccepted && stored <= now) lastAccepted = stored;
  } catch {}
  const remaining = lastAccepted + reminderInterval - now;
  if (lastAccepted && remaining > 0 && remaining <= reminderInterval) {
    timer = setTimeout(checkCredit, remaining);
    return;
  }
  // Wait for an export, project picker or language notice to finish.
  const other = document.querySelector('dialog[open]');
  if (other) {
    other.addEventListener('close', checkCredit, {once:true});
    return;
  }
  hits = 0;
  refusal.disabled = false;
  face.style.removeProperty('transform');
  dialog.showModal();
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
  lastAccepted = Date.now();
  try { localStorage.setItem(creditKey, String(lastAccepted)); } catch {}
  dialog.setAttribute('data-closing', '');
  recoil?.cancel();
  clearBurst?.();
  await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
  dialog.close();
  dialog.removeAttribute('data-closing');
  checkCredit();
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
document.addEventListener('visibilitychange', checkCredit);
window.addEventListener('pageshow', event => { if (event.persisted) checkCredit(); });
checkCredit();
