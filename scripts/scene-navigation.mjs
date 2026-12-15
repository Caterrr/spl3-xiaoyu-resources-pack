import {listedModel,groupModels} from '../src/catalog-visibility.mjs';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';

// Keep section order, labels and browser routing in sync with the menu.
const gear=['headgear','clothes','shoes'];
const sections={
  weapons:'武器',skills:'技能','sub-special':'技能',maps:'地图',scenes:'场景',props:'杂物',characters:'角色',
  gear:'服装',clothing:'服装',headgear:'发饰',clothes:'衣服',shoes:'鞋子',decor:'装饰',accessories:'配件',enemies:'敌人',
};
const common=['maps','scenes','props','characters'];
const catalogs={
  spl3:['喷3',['weapons','sub-special',...common,'gear','decor']],
  raiders:['涂击队',['weapons','skills',...common,'clothing','decor']],
  phantom:['秩序',['weapons','skills',...common,'decor']],
  spl2:['喷2',['weapons','characters','gear','accessories','maps','enemies','scenes','sub-special','props']],
};
const libraryGames=Object.fromEntries(Object.entries(catalogs).map(([key,[name,rows]])=>[key,{
  key,name,defaultSection:'weapons',
  ...(key==='phantom'?{emptyMessage:'资源待补充'}:{}),
  sections:rows.flatMap(id=>id==='gear'?gear:[id]).map(id=>[id,sections[id]]),
}]));

const icons={
  games:'<path d="M8 6h8c3 0 4 3 5 10 .5 4-3 4-5 1l-1.5-2h-5L8 17c-2 3-5.5 3-5-1C4 9 5 6 8 6Z"/><path d="M6 11h4M8 9v4m7-1h.2m2-2h.2"/>',
  guestbook:'<path d="M20.5 11.4a7.4 7.4 0 0 1-7.5 7.2H9l-4.5 2 .9-4a7 7 0 0 1-1.9-5.2A7.4 7.4 0 0 1 11 4h2a7.4 7.4 0 0 1 7.5 7.4Z"/><path d="M8.5 10h7m-7 3.5h4.5"/>',
  about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  theme:'<path d="M20.8 10.5a8.7 8.7 0 0 0-8.9-7.4 9 9 0 0 0 0 18h1a1.5 1.5 0 0 0 1.3-2.3 1.4 1.4 0 0 1 1.3-2.1h2.2c2 0 3.6-2.6 3.1-6.2Z"/><path d="M8 10h.01m3-3h.01m4 0h.01m3 3h.01"/>',
  updates:'<path d="M6.5 3.5h9L19 7v13.5H6.5a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M14.5 3.5V8H19M8.5 12H16m-7.5 4H14"/>',
  contact:'<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.6 7.1 8.4 6.15 8.4-6.15"/>',
};
const icon=name=>'<svg class="feature-option-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+icons[name]+'</svg>';
const item=(html,i)=>'<li style="--menu-order:'+i+'">'+html+'</li>';
const label=(key,zh)=>'<span data-language-notice data-nav-label="'+key+'">'+zh+'</span>';
const spectrum=html=>'<span class="menu-spectrum">'+html+'</span>';
const caret='<span class="game-menu-caret" aria-hidden="true"></span>';
const titleButton=(id,key,zh)=>'<button class="game-menu-trigger" type="button" aria-expanded="false" aria-controls="'+id+'">'+label(key,zh)+caret+'</button>';
const back='<button type="button" class="nav-drill-back" data-nav-back aria-label="返回上一级" title="返回上一级" data-language-notice>←</button>';

const readPart=name=>readFileSync(new URL('./partials/'+name+'.html',import.meta.url),'utf8').trimEnd();
const template=readPart('site-header');

export function includeParts(html,prefix='./'){
  return html.replace(/<!-- include ([a-z-]+) -->/g,(_,name)=>readPart(name).replaceAll('"./','"'+prefix));
}
const globe='<button class="language-switch" data-language type="button" aria-label="切换到英文" title="切换到英文"><svg class="social-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.25"/><path d="M14.5 3.1c-1.1 1.2-.8 2.8.6 3.2 2.5.7 1.2 3.2-.9 3.2-1.4 0-2.2.9-2 2.4.2 2-1.3 2.8-2.8 1.6-1.6-1.3-3.3-.8-3.3 1.3 0 1.5-.9 2.2-2.1 2.3M20.2 16.3c-1.5.2-2.1-.6-3.3-1.2-1.1-.6-2.8 0-2.6 1.3.1 1-.4 1.6-1.2 2.1-.8.5-1.1 1.5-1 2.7"/></svg></button>';

function libraryMenu(prefix,page){
  const active=page==='index.html'||page==='library.html';
  const games=Object.entries(catalogs);
  const root=games.map(([id,[name]],i)=>{
    const title=id==='spl2'?label('spl2','喷射战士 2'):name;
    return item(`<button type="button" class="nav-drill-next" id="nav-pick-${id}" data-nav-next="${id}" aria-controls="nav-game-${id}" aria-expanded="false"><span>${title}</span></button>`,i);
  }).join('');
  const columns=games.map(([id,[,rows]])=>{
    const link=section=>`<a href="${prefix}library.html?game=${id}&amp;section=${section}" data-game="${id}" data-section="${section}"><span>${sections[section]}</span></a>`;
    const links=rows.map((name,i)=>{
      if(name!=='gear')return item(link(name),i);
      const group='gear-subnavigation-'+id;
      return `<li class="gear-menu" style="--menu-order:${i}" data-open="false">
<button class="gear-menu-trigger" type="button" aria-expanded="false" aria-controls="${group}"><span>${sections.gear}</span><span class="gear-menu-caret" aria-hidden="true"></span></button>
<ul class="gear-subnavigation" id="${group}" aria-label="服装分类" inert>${gear.map(key=>'<li>'+link(key)+'</li>').join('')}</ul>
</li>`;
    }).join('');
    return `<li id="nav-game-${id}" data-nav-view="${id}" hidden inert><ul aria-labelledby="nav-pick-${id}">${links}</ul></li>`;
  }).join('');
  return `<li class="game-menu" data-nav-menu="models" data-open="false" data-active="${active}">${titleButton('model-library-menu','library','模型库')}
<ul class="game-subnavigation" id="model-library-menu" inert><li data-nav-view="root"><ul>${root}</ul></li>${columns}</ul></li>`;
}

function siteHeader(prefix,page){
  const current=name=>page===name?' aria-current="page"':'';
  const f=(name,href,content,attrs='')=>'<a href="'+prefix+href+'"'+current(href)+attrs+'>'+icon(name)+spectrum(content)+'</a>';
  const entries=[
    f('guestbook','guestbook.html','留言板',' class="guestbook-link"'),
    '<button class="nav-drill-next nav-contact-option" data-nav-next="games" type="button" aria-controls="nav-games">'+icon('games')+spectrum(label('games','小游戏'))+'</button>',
    f('about','about.html','关于'),
    '<button type="button" class="theme-menu-option" data-site-theme-open aria-haspopup="dialog">'+icon('theme')+spectrum('主题颜色')+'</button>',
    f('updates','changelog.html','更新日志',' data-updates-link'),
    '<button class="nav-drill-next nav-contact-option" data-nav-next="contact" type="button" aria-controls="nav-contact">'+icon('contact')+spectrum('联系')+'</button>',
  ];
  const games=[['rush','章鱼鱿鱼向前冲'],['spray','喷就完了']].map(([id,title],i)=>
    item('<a href="'+prefix+'games/'+id+'/" data-language-notice>'+spectrum(title)+'</a>',i)).join('');
  const isCreator=['customizer.html','scene-builder.html'].includes(page);
  const solo='<a data-nav-solo href="'+prefix+'customizer.html?mode=solo"'+(page==='customizer.html'?' aria-current="page"':'')+'>'+label('solo','简单模式')+'</a>';
  const group='<a data-scene-builder href="'+prefix+'scene-builder.html"'+(page==='scene-builder.html'?' aria-current="page"':'')+'>'+label('group','专业模式')+'</a>';
  const create='<li class="game-menu" data-nav-menu="create" data-open="false" data-active="'+isCreator+'">'+titleButton('creator-subnavigation','create','奇迹鱿鱿')+
    '<ul class="game-subnavigation" id="creator-subnavigation" inert>'+item(solo,0)+item(group,1)+'</ul></li>';
  return template
    .replaceAll('data-qr-image="./','data-qr-image="'+prefix)
    .replace('data-platform="Instagram"',page==='about.html'?'data-direct-link data-platform="Instagram"':'data-platform="Instagram"')
    .replace('<!-- library -->',libraryMenu(prefix,page))
    .replace('<!-- create -->',create)
    .replace('<!-- features -->',entries.map(item).join(''))
    .replace('<!-- games -->',games)
    .replaceAll('<!-- back -->',back)
    .replace('<!-- language -->',['index.html','library.html','scene-builder.html'].includes(page)?globe:'');
}

function libraryCatalogs(dir) {
  const urls={}, posters={};
  for (const {key,sections} of Object.values(libraryGames)) {
    for (const [section] of sections) {
      const id=key+':'+section, url='./catalog/'+key+'/'+section+'.json';
      urls[id]=url;
      // Splatoon 2 uses site-relative posters resolved by the gallery itself.
      if (key==='spl2') continue;
      const {items}=JSON.parse(readFileSync(join(dir,url),'utf8'));
      posters[id]=groupModels(items.filter(listedModel)).slice(0,2).map(item=>item.poster).filter(Boolean);
    }
  }
  writeFileSync(join(dir,'library-config.js'),
    'window.libraryGame=('+JSON.stringify(libraryGames)+')[document.documentElement.dataset.game];\n');
  return JSON.stringify({urls,posters}).replaceAll('<','\\u003c');
}

export function installSceneNavigation(dir){
  function update(folder){
    for(const entry of readdirSync(folder,{withFileTypes:true})){
      const file=join(folder,entry.name);
      if(entry.isDirectory()){if(!['vendor','assets'].includes(entry.name))update(file);continue;}
      if(!entry.name.endsWith('.html'))continue;
      const html=readFileSync(file,'utf8');
      const prefix=folder===dir?'./':relative(folder,dir).split(sep).join('/')+'/';
      const page=includeParts(html,prefix);
      if(!page.includes('<!-- site-header -->')){
        if(page!==html)writeFileSync(file,page);
        continue;
      }
      writeFileSync(file,page
        .replace('<!-- site-header -->',siteHeader(prefix,entry.name))
        .replace('<!-- site-navigation -->',`<script src="${prefix}site-navigation.js" defer></script>`)
        .replace('/* library catalogs */{}',()=>libraryCatalogs(dir))
        .replace('</head>',`<link rel="stylesheet" href="${prefix}site-navigation.css">\n</head>`));
    }
  }
  update(dir);
}
