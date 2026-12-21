// Observe the last real item so grids need no empty row or extra tab stop.
const watchers=new WeakMap();
export function watchEnd(list,load,preload={rootMargin:'180px 0px',scrollMargin:'120px 0px'}){
  watchers.get(list)?.();
  watchers.delete(list);
  const last=list.lastElementChild;
  if(!load||!last)return;
  function advance(){
    if(watchers.get(list)!==cancel)return;
    cancel();
    watchers.delete(list);
    if(last.isConnected&&list.lastElementChild===last)load();
  }
  let cancel;
  if(typeof IntersectionObserver==='function'){
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting))advance();
    },preload);
    cancel=()=>observer.disconnect();
    observer.observe(last);
  }else{
    const frame=requestAnimationFrame(advance);
    cancel=()=>cancelAnimationFrame(frame);
  }
  watchers.set(list,cancel);
}

export function showList(list,items,size,render,{initial=size,onCount,preload}={}){
  watchEnd(list);
  list.replaceChildren();
  let count=0;
  function append(amount){
    const rows=items.slice(count,count+amount);
    list.append(...rows.map(render));
    count+=rows.length;
    onCount?.(Math.max(size,count));
    if(count<items.length)watchEnd(list,()=>append(size),preload);
  }
  append(initial);
}
