const releases = [
  ['2026-12-05', {
    zh: [
      '武器库可以按类型筛选。下拉菜单统一悬停展开，图标靠右对齐。',
      '按钮去掉描边，发型、穿搭和武器缩略图简化为一层。',
      '摄影棚新增眯眼笑和五种裁切比例，支持横竖切换。镜头调节移到动作上方。',
      '头饰微调可以隐藏耳朵。校正双枪动作的左手持握，结拜绳恢复为单脚佩戴。'
    ],
    en: [
      'Filter the weapon library by type. Dropdowns open on hover and align icons to the right.',
      'Removed button outlines and simplified hairstyle, gear and weapon thumbnails to a single surface.',
      'The photo studio adds a squinting smile, five crop ratios and a portrait/landscape switch. Camera controls now sit above poses.',
      'Headgear adjustments can hide the ears. Corrected the left-hand dualie grip and restored the Friendship Bracelet to one ankle.'
    ],
    ja: [
      'ブキ一覧を種類で絞り込めるようになりました。メニューはホバーで開き、アイコンは右揃えです。',
      'ボタンの枠線を取り除き、髪型・ギア・ブキのサムネイルを一層にしました。',
      '撮影スタジオに目を細めた笑顔、5種類の切り抜き比率、縦横の切り替えを追加しました。カメラ設定はポーズの上に移動しました。',
      'アタマギアの調整で耳を隠せるようになりました。マニューバーの左手の握り方を修正し、ミサンガを片足に戻しました。'
    ],
    ko: [
      '무기 모음을 종류별로 필터링할 수 있습니다. 메뉴는 마우스를 올리면 열리고 아이콘은 오른쪽으로 정렬됩니다.',
      '버튼 테두리를 없애고 헤어스타일, 기어, 무기 미리보기를 한 겹으로 정리했습니다.',
      '촬영 스튜디오에 눈웃음, 다섯 가지 자르기 비율, 가로·세로 전환을 추가했습니다. 카메라 조작은 포즈 위로 옮겼습니다.',
      '머리 기어를 조정할 때 귀를 숨길 수 있습니다. 머누버 포즈에서 왼손의 무기 위치를 바로잡고 우정 팔찌를 한쪽 발목에만 착용하도록 수정했습니다.'
    ]
  }],
  ['2026-12-04', {
    zh: ['喷3模型库和奇迹鱿鱿新增品牌筛选，可以按品牌查看衣服、发饰和鞋子。'],
    en: ['Filter Splatoon 3 clothing, headgear and shoes by brand in the library and customizer.'],
    ja: ['モデル一覧とカスタマイザーで、スプラトゥーン3のフク・アタマ・クツをブランドで絞り込めるようになりました。'],
    ko: ['모델 모음과 커스터마이저에서 스플래툰 3 의상, 머리 기어, 신발을 브랜드별로 필터링할 수 있습니다.']
  }],
  ['2026-12-03', {
    zh: ['新增网站主题色预设，默认橙色放在第一位。', '顶栏新增闪光问号，留言板有了独立入口。打开分享二维码开关就会自动生成二维码。'],
    en: ['Added site accent presets, with the default orange first.', 'Added a shimmering question-mark menu and a dedicated Guestbook link. Turning on the sharing QR switch now generates the code.'],
    ja: ['サイトのテーマカラープリセットを追加し、初期設定のオレンジを先頭にしました。', '光る「？」メニューと掲示板への独立リンクを追加しました。共有QRコードをオンにすると自動で生成されます。'],
    ko: ['사이트 테마 색상 프리셋을 추가하고 기본 주황색을 맨 앞에 배치했습니다.', '반짝이는 물음표 메뉴와 독립된 방명록 링크를 추가했습니다. 공유 QR 스위치를 켜면 코드가 자동으로 생성됩니다.']
  }],
  ['2026-12-02', {
    zh: ['收藏里的搭配可以直接套用，保存、编辑、导入和分享集中在同一个入口。', '穿搭闪卡支持手机拖动看镭射效果和紧凑二维码，修复了手机动作缩略图叠在一起的问题。'],
    en: ['Apply outfits directly from Favorites. Saving, editing, importing and sharing use one entry point.', 'Outfit cards support mobile drag-to-tilt and compact QR codes. Fixed overlapping pose thumbnails on mobile.'],
    ja: ['お気に入りからコーデを直接適用できます。保存、編集、読み込み、共有を一つの入口にまとめました。', 'コーデカードはスマートフォンで傾けてホロ加工を確認でき、QRコードも小さくなりました。ポーズのサムネイルが重なる問題を修正しました。'],
    ko: ['즐겨찾기에서 코디를 바로 적용할 수 있습니다. 저장, 수정, 가져오기, 공유를 한곳에 모았습니다.', '모바일에서 카드를 드래그해 홀로그램 효과를 볼 수 있고 QR 코드가 작아졌습니다. 모바일 포즈 썸네일이 겹치는 문제를 수정했습니다.']
  }],
  ['2026-12-01', {
    zh: ['搭配可以生成分享链接和二维码。', '新增可调的发色渐变，网站加入韩语界面。'],
    en: ['Outfits can be shared by link or QR code.', 'Added adjustable hair gradients and Korean interface support.'],
    ja: ['コーデをリンクとQRコードで共有できるようになりました。', '髪色のグラデーションと韓国語表示を追加しました。'],
    ko: ['코디를 링크와 QR 코드로 공유할 수 있습니다.', '머리색 그라데이션 조절과 한국어 인터페이스를 추가했습니다.']
  }],
  ['2026-11-30', {
    zh: ['导出 Blender 时可以保留当前动作，新增头饰位置、旋转与缩放微调。', '模型库顶栏新增语言切换，并加入日语界面。'],
    en: ['Blender exports now keep the selected pose. Headgear position, rotation and scale can be fine-tuned.', 'Added a language switch to the library and Japanese interface support.'],
    ja: ['Blenderに書き出す際にポーズを維持できるようになりました。アタマギアの位置・回転・拡大率も調整できます。', 'モデル一覧に言語切り替えを追加し、日本語表示に対応しました。'],
    ko: ['Blender로 내보낼 때 선택한 포즈를 유지합니다. 머리 기어의 위치, 회전, 크기를 조정할 수 있습니다.', '모델 모음에 언어 전환을 추가했으며 일본어를 지원합니다.']
  }]
];

const stream = document.querySelector('.changelog-stream');
function render() {
  const lang = document.documentElement.lang.split('-')[0];
  stream.replaceChildren(...releases.map(([date, copy]) => {
    const article = document.createElement('article');
    article.className = 'gb-post';
    const heading = document.createElement('h2');
    const time = document.createElement('time');
    time.dateTime = date;
    time.textContent = date;
    heading.append(time);
    const list = document.createElement('ul');
    for (const text of copy[lang] || copy.zh) {
      const item = document.createElement('li');
      item.textContent = text;
      list.append(item);
    }
    article.append(heading, list);
    return article;
  }));
}
render();
new MutationObserver(render).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
