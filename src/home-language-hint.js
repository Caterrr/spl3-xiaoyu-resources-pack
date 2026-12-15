const seenKey='ink-home-language-hint-v1';
const wasShown=()=>{try{return localStorage.getItem(seenKey)==='1';}catch{return false;}};
const remember=()=>{try{localStorage.setItem(seenKey,'1');}catch{}};
const globe=document.querySelector('[data-language]');
if(globe&&!wasShown()){
  let bubble,motes,timer,pending,finished=false;
  const stop=()=>{finished=true;clearTimeout(pending);observer.disconnect();};
  const menuOpen=()=>document.querySelector('[data-nav-menu][data-open="true"]');
  const menus=new MutationObserver(()=>{if(menuOpen()){stop();hide();}});
  const hide=()=>{menus.disconnect();clearTimeout(timer);bubble?.remove();motes?.remove();globe.classList.remove('welcome-hint-beacon');};
  const position=()=>{
    if(!bubble?.isConnected)return;
    const r=globe.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,w=bubble.offsetWidth;
    const center=cx-Math.min(36,document.documentElement.clientWidth*.09);
    const left=Math.min(Math.max(center-w/2,8),document.documentElement.clientWidth-w-8);
    bubble.style.left=left+'px';bubble.style.top=(r.bottom+1)+'px';
    motes.style.left=cx+'px';motes.style.top=cy+'px';
  };
  const show=()=>{
    if(menuOpen()){stop();return;}
    if(finished||globe.getAttribute('aria-expanded')==='true'||wasShown()||document.querySelector('dialog[open]'))return;
    remember();
    stop();
    bubble=document.createElement('button');bubble.type='button';bubble.className='home-globe-hint';
    bubble.setAttribute('data-language-notice','');
    bubble.innerHTML='<span lang="zh-CN">语言</span><i aria-hidden="true">·</i><span lang="en">Language</span><i aria-hidden="true">·</i><span lang="ja">言語</span><i aria-hidden="true">·</i><span lang="ko">언어</span>';
    bubble.addEventListener('click',()=>{hide();globe.focus({preventScroll:true});globe.click();});
    motes=document.createElement('div');motes.className='home-globe-particles';motes.setAttribute('aria-hidden','true');
    const particles=[[-31,-19,2,.35],[-17,-30,2,.58],[-1,-31,3,.65],[17,-25,2,.65],[25,-17,3,.48],[34,-21,2,.32],[29,-4,2,.49],[24,12,2,.82],[24,22,3,.49],[8,27,3,.48],[-12,26,2,.73],[-25,20,3,.82],[-29,10,2,.65],[-38,1,2,.51],[-24,-8,2,.55],[-41,-14,1.5,.35],[-45,13,1,.27],[-16,-39,1.5,.34],[28,2,1.5,.59],[36,9,1,.33],[-4,35,1.5,.41],[10,-40,1,.32],[-18,36,1,.34],[41,-5,1,.26]];
    for(const [i,[x,y,z,o]] of particles.entries()){
      const n=document.createElement('span');
      for(const [key,val] of Object.entries({x:x+'px',y:y+'px',sz:z+'px',o,dx:x*.32+'px',dy:y*.32+'px',delay:(i%8)*32+'ms',round:i%5===0?'20%':'50%'}))n.style.setProperty('--'+key,val);
      motes.append(n);
    }
    document.body.append(motes,bubble);globe.classList.add('welcome-hint-beacon');position();
    timer=setTimeout(hide,9000);
  };
  const attempt=()=>{if(!finished&&!pending)pending=setTimeout(()=>{pending=undefined;show();},500);};
  const observer=new MutationObserver(()=>{if(!document.querySelector('dialog[open]'))attempt();});
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
  for(const menu of document.querySelectorAll('[data-nav-menu]'))menus.observe(menu,{attributes:true,attributeFilter:['data-open']});
  globe.addEventListener('click',()=>{remember();stop();hide();});
  globe.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&bubble){stop();hide();}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  window.addEventListener('resize',position);addEventListener('scroll',position,true);
  attempt();
}
