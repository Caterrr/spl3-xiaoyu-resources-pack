const root=new URL('./assets/backgrounds/nso/',import.meta.url);
export const presetName=name=>typeof name==='string'&&/^[a-f0-9]{20}\.png$/.test(name);
export const presetUrl=name=>new URL('images/'+name,root).href;

export function presetThumbnail(button,name){
  const image=new Image(256,256);
  image.alt='';image.loading='lazy';image.decoding='async';
  image.onerror=()=>{
    button.textContent='↻';
    button.addEventListener('click',()=>presetThumbnail(button,name),{once:true});
  };
  image.src=presetUrl(name);
  button.replaceChildren(image);
}

let pending;
export function presetCatalog(){
  return pending??=fetch(new URL('./assets/backgrounds/nso/catalog.json',import.meta.url)).then(response=>{
    if(!response.ok)throw Error('Backgrounds');
    return response.json();
  }).then(items=>{
    for(const key of ['spl3','raiders']){
      if(!Array.isArray(items[key])||!items[key].length||!items[key].every(presetName))throw Error('Backgrounds');
    }
    return items;
  }).catch(error=>{pending=null;throw error;});
}
