(() => {
 const labels={
  zh:{home:'首页',nav:'主要导航',library:'模型库',game:'选择游戏',more:'更多'},
  en:{home:'Home',nav:'Main navigation',library:'Model Library',game:'Choose a game',more:'More'},
  ja:{home:'ホーム',nav:'メインナビ',library:'モデル庫',game:'ゲームを選ぶ',more:'その他'},
  ko:{home:'홈',nav:'주 메뉴',library:'모델 라이브러리',game:'게임 선택',more:'더보기'}
 };
 const refresh=()=>{
  const language=document.documentElement.lang.split('-')[0];
  for(const node of document.querySelectorAll('[data-main-nav-label]')){
   node.setAttribute('aria-label',(labels[language]||labels.zh)[node.dataset.mainNavLabel]);
  }
 };
 refresh();
 new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
