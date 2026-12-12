// A browser owns one random player key. Only a derived alias is public.
window.Arcade = (() => {
  const memory = new Map();
  const key = 'ink.arcade.v1.';
  const unsaved = new Set();
  function get(name, fallback=null) {
    if(unsaved.has(name))return memory.get(name) ?? fallback;
    try { return JSON.parse(localStorage.getItem(key+name)) ?? fallback; }
    catch { return memory.get(name) ?? fallback; }
  }
  function set(name, value) {
    memory.set(name,value);
    try { localStorage.setItem(key+name,JSON.stringify(value)); unsaved.delete(name); return true; }
    catch { unsaved.add(name); return false; }
  }
  const player=get('player') || Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  set('player',player);
  const api='https://spl3-xiaoyu-guestbook.pages.dev/api/guestbook/games/';
  async function call(game,body) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),4000);
    try {
      const res=await fetch(api+game,{method:body?'POST':'GET',cache:'no-store',signal:controller.signal,
        headers:{'X-Guest-Id':player,...(body?{'Content-Type':'application/json'}:{})},
        body:body?JSON.stringify(body):undefined});
      if(!res.ok)throw Error('Leaderboard unavailable');
      return await res.json();
    } finally {clearTimeout(timer);}
  }
  const active={};
  // Retry the best pending snapshot after a disconnect. Sending twice is safe.
  function flush(game) {
    if(active[game])return active[game];
    const name=game+'.pending';
    active[game]=(async()=>{
      for(let next=get(name);next;next=get(name)){
        const ack=await call(game,next);
        if(ack.score<next.score||!Number.isSafeInteger(ack.score))throw Error('Score not confirmed');
        if(get(name)?.score<=ack.score)set(name,null);
      }
    })().finally(()=>delete active[game]);
    return active[game];
  }
  function submit(game,score,counts) {
    if(!Number.isSafeInteger(score)||score<=0)return Promise.resolve();
    const name=game+'.pending';
    if((get(name)?.score||0)<score)set(name,{score,counts});
    return flush(game);
  }
  async function query(game){
    await flush(game);
    const result=await call(game);
    if(!Array.isArray(result.players))throw Error('Invalid board');
    return result;
  }
  function retry(){for(const game of ['rush','spray'])if(get(game+'.pending'))flush(game).catch(()=>{});}
  addEventListener('online',retry);retry();
  return {get,set,submit,query};
})();
