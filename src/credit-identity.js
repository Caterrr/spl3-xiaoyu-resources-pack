const chineseProfile = 'https://www.xiaohongshu.com/user/profile/5f78bfde000000000101dc31';
const profiles = {
  xiaohongshu: { href: chineseProfile, label: '打开喝猫撸奶茶的小红书主页（新标签页）', platform: '小红书', name: '@喝猫撸奶茶' },
  x: { href: 'https://x.com/cater255?s=11', label: 'X @Cater255', platform: 'X', name: '@Cater255' },
};
const links = document.querySelectorAll('#credit-author a, .export-credit a[data-credit-identity]');
const languages = new Set(['zh', 'en', 'ja', 'ko']);
const useX = new Set(['en', 'ja', 'ko']);

function updateCredits(language) {
  const profile = profiles[useX.has(language) ? 'x' : 'xiaohongshu'];
  for (const link of links) {
    if (link.getAttribute('href') !== profile.href) link.setAttribute('href', profile.href);
    if (link.getAttribute('aria-label') !== profile.label) link.setAttribute('aria-label', profile.label);
    const platform = link.querySelector('.credit-platform');
    const name = link.querySelector('.credit-name');
    if (platform.textContent !== profile.platform) platform.textContent = profile.platform;
    if (name.textContent !== profile.name) name.textContent = profile.name;
  }
}

let initial = new URLSearchParams(location.search).get('lang');
if (!languages.has(initial)) {
  try { initial = localStorage.getItem('ink-customizer-language'); } catch {}
}
updateCredits(initial || document.documentElement.lang);
new MutationObserver(() => updateCredits(document.documentElement.lang))
  .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
