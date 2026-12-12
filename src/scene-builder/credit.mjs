import '../customizer-credit.js?v=4170e3a83a40';

const messages = {
  zh: ['使用时请标注作者并附上主页链接', '特别感谢 ', ' 开发多人场景功能'],
  en: ['Please credit the creator and link to their profile.', 'Special thanks to ', ' for developing Group Scenes'],
  ja: ['ご利用の際は作者名とプロフィールのリンクを添えてください。', 'グループ撮影機能を開発してくれた ', ' さんに感謝します'],
  ko: ['사용 시 제작자 이름과 프로필 링크를 남겨 주세요.', '단체 장면 기능을 개발해 주신 ', ' 님께 감사드립니다']
};

function setCreditCopy() {
  const lang = document.documentElement.lang.split('-')[0];
  const [title, before, after] = messages[lang] || messages.zh;
  document.getElementById('credit-title').textContent = title;
  document.getElementById('scene-credit-before').textContent = before;
  document.getElementById('scene-credit-after').textContent = after;
}
setCreditCopy();
new MutationObserver(setCreditCopy).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
