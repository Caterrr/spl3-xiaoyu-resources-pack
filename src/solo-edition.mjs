const lastGameKey = 'ink-solo-last-game';
const allowed = new Set(['spl2', 'spl3', 'raiders']);

export function resolveSoloEdition(params, savedEdition) {
  const explicit = params.get('game');
  if (allowed.has(explicit)) return explicit;
  if (params.get('mode') !== 'solo') return 'raiders';
  return allowed.has(savedEdition) ? savedEdition : 'spl3';
}

export function soloEditionUrl(href, edition, lang) {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mode', 'solo');
  url.searchParams.set('game', edition);
  if (lang) url.searchParams.set('lang', lang);
  return url;
}

export function mountSoloEdition() {
  let remembered;
  try { remembered = localStorage.getItem(lastGameKey); } catch {}
  const game = resolveSoloEdition(new URLSearchParams(location.search), remembered);
  try { localStorage.setItem(lastGameKey, game); } catch {}
  const control = document.querySelector('.solo-edition');
  document.documentElement.dataset.game = game;
  if (!control) return game;
  control.dataset.game = game;
  for (const link of control.querySelectorAll('[data-solo-edition]')) {
    const edition = link.dataset.soloEdition;
    const refresh = () => {
      link.href = soloEditionUrl(location.href, edition, document.documentElement.lang.split('-')[0]).href;
    };
    refresh();
    if (edition === game) link.setAttribute('aria-current', 'page');
    link.addEventListener('click', event => {
      refresh();
      if (edition === game && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) event.preventDefault();
    });
    new MutationObserver(refresh).observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
  }
  return game;
}
