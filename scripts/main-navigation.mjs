import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,relative,sep} from 'node:path';

const copy={
 home:['首页','Home','ホーム','홈'],nav:['主要导航','Main navigation','メインナビ','주 메뉴'],
 library:['模型库','Model Library','モデル庫','모델 라이브러리'],
 customizer:['奇迹鱿鱿','Customizer','きせかえ','꾸미기'],
 scene:['场景搭建','Scene Builder','シーン作成','장면 만들기'],
 guestbook:['留言板','Guestbook','掲示板','방명록'],
 more:['更多','More','その他','더보기'],beta:['测试版','Beta','ベータ','베타'],
 makeOne:['捏角色・拍单人照','Create & photograph a character','キャラづくり・ソロ撮影','캐릭터 꾸미기 · 단독 촬영'],
 makeScene:['多人合照・自由布景','Group photos & sets','集合写真・セットづくり','단체 사진 · 배경 꾸미기'],
 game:['选择游戏','Choose a game','ゲームを選ぶ','게임 선택'],
 spl3:['喷3','Splatoon 3','スプラ3','스플래툰 3'],
 raiders:['涂击队','Raiders','レイダース','레이더스'],
 phantom:['秩序','Side Order','サイド・オーダー','사이드 오더'],
 equip:['武器与技能','Weapons & abilities','ブキ・スキル','무기 · 스킬'],
 people:['角色与服装','Characters & outfits','キャラ・ギア','캐릭터 · 의상'],
 set:['地图与布景','Maps & sets','ステージ・セット','맵 · 배경'],
 weapons:['武器','Weapons','ブキ','무기'],skills:['技能','Abilities','スキル','스킬'],
 characters:['角色','Characters','キャラ','캐릭터'],headgear:['发饰','Headgear','アタマ','머리 장비'],
 clothes:['衣服','Clothing','フク','의상'],shoes:['鞋子','Shoes','クツ','신발'],
 clothing:['服装','Outfits','ギア','의상 세트'],maps:['地图','Maps','ステージ','맵'],
 scenes:['场景模型','Scene assets','シーン素材','장면 모델'],props:['道具','Props','小物','소품'],
 decor:['装饰','Decor','装飾','장식'],site:['网站','Site','サイト','사이트'],
 activity:['活动','Events','イベント','이벤트'],contact:['联系','Contact','連絡先','연락처'],
 about:['关于','About','サイトについて','소개'],updates:['更新日志','Changelog','更新履歴','업데이트'],
 colors:['主题颜色','Theme color','テーマカラー','테마 색상'],
 contest:['小鱼渲染大赛（维护中）','Render Contest (maintenance)','レンダーコンテスト（メンテナンス中）','렌더링 콘테스트 (점검 중)'],
 photo:['拍照','Take a photo','撮影','사진 찍기'],
 carry:['带这个角色去场景搭建','Take this character to Scene Builder','このキャラでシーンを作る','이 캐릭터로 장면 만들기']
};
const langs=['zh','en','ja','ko'];
const text=key=>copy[key].map((word,i)=>'<span data-language-notice="nav-copy" data-main-nav-lang="'+langs[i]+'">'+word+'</span>').join('');
const attrs=k=>'data-main-nav-label="'+k+'" aria-label="'+copy[k][0]+'"';
const caret='<span class="game-menu-caret" aria-hidden="true"></span>';
const dots='<svg class="social-icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>';
const headers=/<header class="site-header">[\s\S]*?<\/header>/;
const toList=(rows)=>rows.map((v,i)=>'<li style="--menu-order:'+i+'">'+v+'</li>').join('');
const hash=(dist,f)=>createHash('sha256').update(readFileSync(join(dist,f))).digest('hex').slice(0,12);
const current=value=>value?' aria-current="page"':'';
const games=['spl3','raiders','phantom'];
const libraryGroups={
 equip:['weapons','skills'],people:['characters','headgear','clothes','shoes','clothing'],
 set:['maps','scenes','props','decor']
};
const available={spl3:['headgear','clothes','shoes'],raiders:['clothing'],phantom:[]};
const libraryURL=(prefix,game,section='weapons')=>prefix+'library.html?game='+game+'&amp;section='+section;

export function mainHeader(original,prefix,page){
 const start=original.indexOf('<nav class="social-links"');
 if(start<0)throw Error('Site header is missing its utility links: '+page);
 let utilities=original.slice(start,original.lastIndexOf('</header>')).replace(/<\/div>\s*$/,'');
 const contact=utilities.match(/<div class="game-menu contact-menu"[^>]*>[\s\S]*?<ul[^>]*>([\s\S]*?)<\/ul>\s*<\/div>/);
 if(!contact)throw Error('Missing contact menu: '+page);
 const group=(k)=>'<li class="main-nav-group">'+text(k)+'</li>';
 const link=(key,path)=>'<a href="'+prefix+path+'"'+current(page===path)+'>'+text(key)+'</a>';
 let more=group('site')+toList([link('about','about.html'),'<button class="theme-menu-option" type="button" data-site-theme-open aria-haspopup="dialog">'+text('colors')+'</button>','<a href="'+prefix+'changelog.html" data-updates-link'+current(page==='changelog.html')+'>'+text('updates')+'</a>'])+group('activity')+toList([link('contest','render-contest.html')])+group('contact')+contact[1];
 utilities=utilities.replace(contact[0],'<div class="game-menu contact-menu nav-more feature-menu" data-open="false"><button class="game-menu-trigger contact-menu-trigger" type="button" '+attrs('more')+' aria-controls="main-nav-more" aria-expanded="false">'+dots+'</button><ul class="game-subnavigation" id="main-nav-more" inert>'+more+'</ul></div>');
 let lib='<li class="game-menu main-nav-library" data-open="false" data-active="'+(page==='library.html')+'"><button type="button" class="game-menu-trigger" aria-expanded="false" aria-controls="main-nav-library"'+current(page==='library.html')+'>'+text('library')+caret+'</button><ul class="game-subnavigation" id="main-nav-library" inert>'+group('game')+toList(games.map(g=>'<a href="'+libraryURL(prefix,g)+'">'+text(g)+'</a>'))+'</ul></li>';
 const creative=(key,uri,hint,active,beta='')=>'<li><a class="main-nav-creative" href="'+prefix+uri+'"'+current(active)+'><span class="main-nav-creative-name">'+text(key)+'</span>'+(beta?'<small class="main-nav-beta">'+text(beta)+'</small>':'')+'<small class="main-nav-hint">'+text(hint)+'</small></a></li>';
 return '<header class="site-header main-site-header"><div class="container header-layout"><a class="main-nav-brand" href="'+prefix+'index.html" '+attrs('home')+current(page==='index.html')+'><img src="'+prefix+'assets/site-icon.ico" alt="" width="29" height="29"><span>小鱼 / Cater</span></a><nav class="category-navigation" '+attrs('nav')+'><ul class="navigation game-navigation">'+lib+creative('customizer','customizer.html?game=spl3','makeOne',page==='customizer.html')+creative('scene','scene-builder.html','makeScene',page==='scene-builder.html','beta')+'<li>'+link('guestbook','guestbook.html')+'</li></ul></nav>'+utilities+'</div></header>';
}

export function libraryNav(prefix){
 const tabs=games.map(game=>'<a data-library-game="'+game+'" href="'+libraryURL(prefix,game)+'">'+text(game)+'</a>').join('');
 const groups=games.map(game=>'<div class="library-nav-groups" data-library-catalog="'+game+'">'+Object.entries(libraryGroups).map(([group,sections])=>{
  const links=sections.filter(s=>!['headgear','clothes','shoes','clothing'].includes(s)||available[game].includes(s)).map(s=>{
   const section=s==='skills'&&game==='spl3'?'sub-special':s;
   return '<a data-game="'+game+'" data-section="'+section+'" href="'+libraryURL(prefix,game,section)+'">'+text(s)+'</a>';
  }).join('');
  return '<section><h2>'+text(group)+'</h2><div class="library-nav-links">'+links+'</div></section>';
 }).join('')+'</div>').join('');
 return '<nav class="container library-navigation" id="library-navigation" '+attrs('library')+'><div class="library-game-choices" role="group" '+attrs('game')+'>'+tabs+'</div>'+groups+'</nav>';
}

export function installMainNavigation(dir){
 const css=hash(dir,'main-navigation.css'),js=hash(dir,'main-navigation.js');
 function walk(folder){
  for(const e of readdirSync(folder,{withFileTypes:true})){
   const file=join(folder,e.name);
   if(e.isDirectory()){if(!['assets','vendor','previews'].includes(e.name))walk(file);continue;}
   if(!e.name.endsWith('.html'))continue;
   let html=readFileSync(file,'utf8');
   if(!headers.test(html))continue;
   const prefix=folder===dir?'./':relative(folder,dir).split(sep).join('/')+'/';
   html=html.replace(headers,header=>mainHeader(header,prefix,e.name));
   const style='<link rel="stylesheet" href="'+prefix+'main-navigation.css?v='+css+'">';
   const script='<script src="'+prefix+'main-navigation.js?v='+js+'" defer></script>';
   html=html.replace('</head>',style+'\n'+script+'\n</head>');
   if(e.name==='library.html')html=html.replace(/<main id="content"/,libraryNav(prefix)+'\n<main id="content"');
   if(e.name==='customizer.html'&&folder===dir)html=html.replace(/(<button\b[^>]*\bid="open-portrait"[^>]*>)([\s\S]*?)(<\/button>)/,(match,open,inner,close)=>open+inner.replace('摄影棚',text('photo'))+close+'<button type="button" class="main-nav-carry" id="open-scene" disabled>'+text('carry')+'</button>');
   writeFileSync(file,html);
  }
 }
 walk(dir);
}
