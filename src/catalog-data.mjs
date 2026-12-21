import {siteModelUrls} from './site-model-urls.mjs';

// Share in-flight work as well as completed results. A failed read must not
// leave a rejected promise behind when the visitor retries or switches tabs.
export function catalogCache(read){
  const entries=new Map();
  return (game,section='')=>{
    const key=game+':'+section;
    if(!entries.has(key)){
      const entry=read(game,section).catch(error=>{entries.delete(key);throw error;});
      entries.set(key,entry);
    }
    return entries.get(key);
  };
}

// The scene picker, outfits and held weapons can all need the same section.
export const catalogData=catalogCache(async(game,section)=>{
  const url=new URL('./catalog/'+game+'/'+section+'.json',import.meta.url);
  const response=await fetch(url,{cache:'no-cache'});
  if(!response.ok)throw Error('模型列表加载失败。');
  const data=await response.json();
  if(!Array.isArray(data?.items))throw Error('模型列表加载失败。');
  if(game==='spl2')data.items=data.items.map(siteModelUrls);
  return data;
});
