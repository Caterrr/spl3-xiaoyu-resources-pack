import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';

const gameLabels={spl3:'喷3',raiders:'涂击队',phantom:'秩序',spl2:'喷射战士 2'};
const icons={
  games:'<path d="M8 6h8c3 0 4 3 5 10 .5 4-3 4-5 1l-1.5-2h-5L8 17c-2 3-5.5 3-5-1C4 9 5 6 8 6Z"/><path d="M6 11h4M8 9v4m7-1h.2m2-2h.2"/>',
  guestbook:'<path d="M20.5 11.4a7.4 7.4 0 0 1-7.5 7.2H9l-4.5 2 .9-4a7 7 0 0 1-1.9-5.2A7.4 7.4 0 0 1 11 4h2a7.4 7.4 0 0 1 7.5 7.4Z"/><path d="M8.5 10h7m-7 3.5h4.5"/>',
  about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  theme:'<path d="M20.8 10.5a8.7 8.7 0 0 0-8.9-7.4 9 9 0 0 0 0 18h1a1.5 1.5 0 0 0 1.3-2.3 1.4 1.4 0 0 1 1.3-2.1h2.2c2 0 3.6-2.6 3.1-6.2Z"/><path d="M8 10h.01m3-3h.01m4 0h.01m3 3h.01"/>',
  updates:'<path d="M6.5 3.5h9L19 7v13.5H6.5a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M14.5 3.5V8H19M8.5 12H16m-7.5 4H14"/>',
  contact:'<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.6 7.1 8.4 6.15 8.4-6.15"/>',
  contest:'<path d="M8 4.5h8v5a4 4 0 0 1-8 0v-5Zm8 1.5h4v2a3 3 0 0 1-3 3h-1M8 6H4v2a3 3 0 0 0 3 3h1m4 2.5v5m-4 1h8"/>',
};
const xItem='<li style="--menu-order:3"><a class="contact-option" data-x-contact href="https://x.com/cater255?s=11" target="_blank" rel="noopener noreferrer" aria-label="X" title="X"><svg class="social-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 4h4l12 16h-4L4 4zm16 0-6.8 7.7M4 20l6.6-7.5"/></svg><span>X</span></a></li>';
const icon=name=>'<svg class="feature-option-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+icons[name]+'</svg>';
const item=(html,i)=>'<li style="--menu-order:'+i+'">'+html+'</li>';
const label=(key,zh)=>'<span data-language-notice data-nav-label="'+key+'">'+zh+'</span>';
const spectrum=html=>'<span class="menu-spectrum">'+html+'</span>';
const caret='<span class="game-menu-caret" aria-hidden="true"></span>';
const titleButton=(id,key,zh)=>'<button class="game-menu-trigger" type="button" aria-expanded="false" aria-controls="'+id+'">'+label(key,zh)+caret+'</button>';
const back='<button type="button" class="nav-drill-back" data-nav-back aria-label="返回上一级" title="返回上一级" data-language-notice>←</button>';

// Match balanced lists since the original Splatoon 3 category list has its own gear sublist.
function takeList(html,id){
  const open=new RegExp('<ul\\b[^>]*\\bid="'+id+'"[^>]*>').exec(html);
  if(!open)return null;
  const after=open.index+open[0].length;
  const tags=/<\/?ul\b[^>]*>/g;
  tags.lastIndex=after;
  let levels=1;
  for(let tag; (tag=tags.exec(html));){
    levels+=tag[0].startsWith('</')?-1:1;
    if(!levels)return {items:html.slice(after,tag.index),end:tags.lastIndex};
  }
  throw Error('Unbalanced navigation list: '+id);
}

function featureMarkup(header,prefix,page){
  const current=name=>page===name?' aria-current="page"':'';
  const f=(name,href,content,attrs='')=>'<a href="'+prefix+href+'"'+current(href)+attrs+'>'+icon(name)+spectrum(content)+'</a>';
  const oldFeature=takeList(header,'feature-subnavigation');
  const theme=oldFeature?.items.match(/<button\b[^>]*\bdata-site-theme-open\b[^>]*>[\s\S]*?<\/button>/)?.[0];
  const entries=[
    f('guestbook','guestbook.html','留言板',' class="guestbook-link"'),
    '<button class="nav-drill-next nav-contact-option" data-nav-next="games" type="button" aria-controls="nav-games">'+icon('games')+spectrum(label('games','小游戏'))+'</button>',
    f('about','about.html','关于'),
    theme?.replace(/(<button\b[^>]*>)/,'$1'+icon('theme')),
    f('updates','changelog.html','更新日志',' data-updates-link'),
    '<button class="nav-drill-next nav-contact-option" data-nav-next="contact" type="button" aria-controls="nav-contact">'+icon('contact')+spectrum('联系')+'</button>',
  ];
  const games=[['rush','章鱼鱿鱼向前冲'],['spray','喷就完了']].map(([id,title],i)=>
    item('<a href="'+prefix+'games/'+id+'/" data-language-notice>'+spectrum(title)+'</a>',i)).join('');
  const contacts=takeList(header,'contact-subnavigation')?.items;
  const oldQuestion=header.match(/<button\b[^>]*\baria-controls="feature-subnavigation"[^>]*>[\s\S]*?<\/button>/)?.[0];
  if(!oldQuestion||!contacts||!theme)throw Error('Incomplete feature navigation source');
  const question=oldQuestion.replace('class="game-menu-trigger"','class="game-menu-trigger contact-menu-trigger"');
  const github=/<li style="--menu-order:3">(?=<a class="contact-option" href="https:\/\/github.com\/Caterrr")/;
  const contactItems=contacts.includes('data-x-contact')?contacts:github.test(contacts)?contacts.replace(github,xItem+'<li style="--menu-order:4">'):contacts+xItem;
  return '<div class="game-menu feature-menu contact-menu" data-nav-menu="feature" data-open="false">'+question+
    '<ul class="game-subnavigation" id="feature-subnavigation" aria-label="神奇功能" inert><li data-nav-view="root"><ul>'+entries.map(item).join('')+'</ul></li>'+
    '<li id="nav-games" data-nav-view="games" hidden inert>'+back+'<h2 tabindex="-1">'+label('games','小游戏')+'</h2><ul>'+games+'</ul></li>'+
    '<li id="nav-contact" data-nav-view="contact" hidden inert>'+back+'<h2 tabindex="-1">联系</h2><ul id="contact-subnavigation">'+contactItems+'</ul></li></ul></div>';
}

function rebuildHeader(header,prefix,page){
  if(header.includes('data-site-nav="drill"'))return header;
  const gameName=(id,zh)=>id==='spl2'?label('spl2',zh):zh;
  const root=Object.entries(gameLabels).map(([id,zh],i)=>item(
    '<button type="button" class="nav-drill-next" id="nav-pick-'+id+'" data-nav-next="'+id+'" aria-controls="nav-game-'+id+'" aria-expanded="false"><span>'+gameName(id,zh)+'</span></button>',i
  )).join('');
  // Keep the whole row interactive, with an underline only as wide as the label.
  const column=(id,items)=>{
    const rows=items.replace(/(<a\b[^>]*\bdata-section="[^"]+"[^>]*>|<button class="gear-menu-trigger"[^>]*>)([^<]+)/g,'$1<span>$2</span>');
    return '<li id="nav-game-'+id+'" data-nav-view="'+id+'" hidden inert><ul aria-labelledby="nav-pick-'+id+'">'+rows+'</ul></li>';
  };
  const categories=Object.keys(gameLabels).map(id=>{
    if(id==='spl2'){
      const sections=[['weapons','武器'],['characters','角色'],['gear'],['accessories','配件'],['maps','地图'],['enemies','敌人'],['scenes','场景'],['sub-special','技能'],['props','杂物']];
      const gear=takeList(header,'game-subnavigation-spl3')?.items.match(/<li class="gear-menu"[^>]*>[\s\S]*?<\/ul>\s*<\/li>/)?.[0];
      if(!gear)throw Error('Missing gear navigation template');
      const links=sections.map(([section,name],i)=>{
        if(section==='gear')return gear.replaceAll('spl3','spl2').replace(/--menu-order:\d+/,'--menu-order:'+i);
        return item('<a href="'+prefix+'library.html?game=spl2&amp;section='+section+'" data-game="spl2" data-section="'+section+'">'+name+'</a>',i);
      }).join('');
      return column(id,links);
    }
    const game=takeList(header,'game-subnavigation-'+id);
    if(!game)throw Error('Missing original category navigation: '+id);
    // Keep the game's catalog categories; creation lives in the top-level menu.
    const filters=game.items.replace(/\saria-current="page"/g,'');
    const clean=id==='spl3'||id==='raiders'
      ? filters.replace(/<li\b[^>]*>\s*<a\b[^>]*\bdata-section="customizer"[^>]*>[\s\S]*?<\/a>\s*<\/li>/g,'')
      : filters;
    return column(id,clean);
  }).join('');
  const isLibrary=['index.html','library.html'].includes(page);
  const library='<li class="game-menu" data-nav-menu="models" data-open="false" data-active="'+isLibrary+'">'+titleButton('model-library-menu','library','模型库')+
    '<ul class="game-subnavigation" id="model-library-menu" inert><li data-nav-view="root"><ul>'+root+'</ul></li>'+categories+'</ul></li>';
  const isCreator=['customizer.html','scene-builder.html'].includes(page);
  const solo='<a data-nav-solo href="'+prefix+'customizer.html?mode=solo"'+(page==='customizer.html'?' aria-current="page"':'')+'>'+label('solo','简单模式')+'</a>';
  const group='<a data-scene-builder href="'+prefix+'scene-builder.html"'+(page==='scene-builder.html'?' aria-current="page"':'')+'>'+label('group','专业模式')+'</a>';
  const create='<li class="game-menu" data-nav-menu="create" data-open="false" data-active="'+isCreator+'">'+titleButton('creator-subnavigation','create','奇迹鱿鱿')+
    '<ul class="game-subnavigation" id="creator-subnavigation" inert>'+item(solo,0)+item(group,1)+'</ul></li>';
  const categoriesNav='<nav class="category-navigation" aria-label="主要导航"><ul class="navigation game-navigation">'+library+create+'</ul></nav>';
  const feature=featureMarkup(header,prefix,page);
  return header.replace('<header class="site-header">','<header class="site-header" data-site-nav="drill">')
    .replace(/<nav class="category-navigation"[^>]*>[\s\S]*?<\/nav>/,categoriesNav)
    .replace(/(<nav class="social-links"[^>]*>)\s*<div class="game-menu contact-menu"[^>]*>[\s\S]*?<\/div>/,'$1'+feature);
}

export function installSceneNavigation(dir, versionAssets = html => html) {
  const home=readFileSync(join(dir,'index.html'),'utf8');
  const header=home.match(/<header class="site-header"(?: data-site-nav="drill")?>[\s\S]*?<\/header>/)?.[0];
  if(!header)throw Error('Site navigation template not found');
  const social=home.match(/<dialog id="social-dialog"[\s\S]*?<\/dialog>/)?.[0]||'';
  const version=name=>createHash('sha256').update(readFileSync(join(dir,name))).digest('hex').slice(0,12);
  const cssTag='site-navigation.css?v='+version('site-navigation.css');
  const jsTag='site-navigation.js?v='+version('site-navigation.js');
  function update(folder){
    for(const entry of readdirSync(folder,{withFileTypes:true})){
      const file=join(folder,entry.name);
      if(entry.isDirectory()){if(!['vendor','assets'].includes(entry.name))update(file);continue;}
      if(!entry.name.endsWith('.html'))continue;
      const original=readFileSync(file,'utf8');
      let html=versionAssets(original,file);
      if(entry.name==='scene-builder.html')html=html.replace('<!-- scene-site-header -->',header).replace('<!-- scene-social-dialog -->',social);
      if(!html.includes('<header class="site-header">')){
        if(html!==original)writeFileSync(file,html);
        continue;
      }
      const prefix=folder===dir?'./':relative(folder,dir).split(sep).join('/')+'/';
      html=html.replace(/<header class="site-header">[\s\S]*?<\/header>/,source=>rebuildHeader(source,prefix,entry.name));
      html=html.replace(/(<script\b[^>]*src=")[^"]*\/model-menu\.js(?:\?[^"]*)?(")/,'$1'+prefix+jsTag+'$2')
        .replace('</head>','<link rel="stylesheet" href="'+prefix+cssTag+'">\n</head>');
      writeFileSync(file,html);
    }
  }
  update(dir);
}
