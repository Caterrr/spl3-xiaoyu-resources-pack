const root = new URL('./assets/backgrounds/nso/', import.meta.url);
const labels = {spl3:'喷3',raiders:'涂击队'};
export const presetName = value => typeof value === 'string' && /^[a-f0-9]{20}\.png$/.test(value);
export const presetUrl = name => new URL('images/'+name,root).href;

export function setupBackgroundPresets(getGame,onSelect) {
  const grid=document.getElementById('nso-background-grid');
  const message=document.getElementById('nso-background-status');
  const groups=document.querySelectorAll('[data-nso-game]');
  let items, pending, group, selected, request=0;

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
      const image = new Image(256,256);
      image.alt='';image.loading='lazy';image.decoding='async';image.src=presetUrl(name);
      button.append(image);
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
        pending??=fetch(new URL('catalog.json',root)).then(response=>{
          if(!response.ok)throw Error();
          return response.json();
        }).then(data=>{
          for(const key of Object.keys(labels)){
            if(!Array.isArray(data[key])||!data[key].length||!data[key].every(presetName))throw Error();
          }
          return data;
        });
        items=await pending;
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
      pending=null;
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
