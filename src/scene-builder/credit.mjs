import '../customizer-credit.js';

const messages = {
  zh: ['使用时请标注作者', '特别感谢 ', ' 开发专业模式'],
  en: ['Please credit the creator.', 'Special thanks to ', ' for developing Pro Mode'],
  ja: ['ご利用の際は作者名を明記してください。', 'プロモードを開発してくれた ', ' さんに感謝します'],
  ko: ['사용 시 제작자 이름을 표시해 주세요.', '전문가 모드를 개발해 주신 ', ' 님께 감사드립니다']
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
