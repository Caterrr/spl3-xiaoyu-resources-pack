import {presetCatalog,presetThumbnail} from './background-presets.mjs';
export {presetName,presetUrl} from './background-presets.mjs';
const labels = {spl3:'喷3',raiders:'涂击队'};

export function setupBackgroundPresets(getGame,onSelect) {
  const grid=document.getElementById('nso-background-grid');
  const message=document.getElementById('nso-background-status');
  const groups=document.querySelectorAll('[data-nso-game]');
  let items, group, selected, request=0;

  function highlight() {
    for(const button of grid.children)button.setAttribute('aria-pressed',String(button.dataset.preset===selected));
  }

  function draw() {
    const buttons = items[group].map((name,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.preset=name;
      const label=labels[group]+' · '+String(index+1).padStart(2,'0');
      button.setAttribute('aria-label',label);
      button.title=label;
      presetThumbnail(button,name);
      button.onclick=()=>onSelect(name);
      return button;
    });
    grid.replaceChildren(...buttons);
    for(const button of groups)button.setAttribute('aria-pressed',String(button.dataset.nsoGame===group));
    highlight();
  }

  async function open(preferred) {
    const ticket=++request;
    group??=Object.hasOwn(labels,getGame())?getGame():'spl3';
    try{
      if(!items){
        message.textContent='正在加载背景预设…';
        items=await presetCatalog();
      }
      if(ticket!==request)return;
      message.textContent='';
      const section=preferred&&Object.keys(labels).find(key=>items[key].includes(preferred));
      if(section)group=section;
      draw();
      if(preferred){
        const active=grid.querySelector('[aria-pressed="true"]');
        if(active)grid.scrollTop=Math.max(0,active.offsetTop-6);
      }
    }catch{
      if(ticket!==request)return;
      message.textContent='背景预设加载失败，请重新打开。';
    }
  }
  for(const button of groups)button.onclick=()=>{
    group=button.dataset.nsoGame;
    grid.scrollTop=0;
    if(items){draw();return;}
    open();
  };
  return {open,select(name){selected=name;highlight();}};
}
