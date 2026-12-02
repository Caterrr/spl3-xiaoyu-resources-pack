const stringFields = ['species','gender','hair','outfit','bottom','headgear','shoes','color','skinColor','headgearAdjustment','pose','weapon'];
const numberFields = ['brow','eye','headgearStyle','skinPreset'];
// Wire codes are permanent once a share link is created.
const fields = Object.entries({
  0:'species',1:'gender',2:'hair',3:'outfit',4:'bottom',5:'headgear',6:'shoes',
  7:'color',8:'skinColor',9:'headgearAdjustment',a:'pose',b:'weapon',
  c:'brow',d:'eye',e:'headgearStyle',f:'skinPreset'
});
const maxBytes = 1024;
const transferKey = 'ink-shared-look-to-try';

function snapshot(look) {
  if (!look || !['spl3','raiders'].includes(look.game) || !look.state ||
      typeof look.state !== 'object' || Array.isArray(look.state) ||
      typeof look.name !== 'string') throw Error('Invalid look');
  const name = Array.from(look.name.replace(/[\u0000-\u001f\u007f]/g,' ').trim()).slice(0,32).join('');
  const state = {};
  for (const key of stringFields) {
    const value = look.state[key];
    if (typeof value === 'string' && value.length <= (key==='headgearAdjustment' ? 160 : 96)) state[key] = value;
  }
  for (const key of numberFields) {
    const value = look.state[key];
    if (Number.isSafeInteger(value) || key==='skinPreset' && value===null) state[key] = value;
  }
  if (!state.species || !state.outfit) throw Error('Incomplete look');
  return {game:look.game,name,state};
}

export async function encodeSharedLook(look) {
  const {game,name,state} = snapshot(look);
  const packed = Object.fromEntries(fields.flatMap(([key,field])=>
    Object.hasOwn(state,field) ? [[key,state[field]]] : []));
  // Positional field codes keep the same snapshot practical to scan in a QR code.
  const data = new TextEncoder().encode(JSON.stringify([game==='spl3' ? 0 : 1,name,packed]));
  if (data.byteLength>maxBytes) throw Error('Look is too large');
  let bytes = data, version = 'r1';
  if (typeof CompressionStream === 'function') {
    const compressed = await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
    bytes = new Uint8Array(compressed);
    version = 'z1';
  }
  return version + '.' + btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export async function decodeSharedLook(token) {
  if (typeof token!=='string' || token.length>1400 || !/^[rz]1\.[A-Za-z0-9_-]+$/.test(token)) throw Error('Invalid look link');
  const bytes = Uint8Array.from(atob(token.slice(3).replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0));
  let data = bytes;
  if (token.startsWith('z1.')) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const output = new Uint8Array(maxBytes);
    let length = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        if (length + value.byteLength > maxBytes) throw Error('Look is too large');
        output.set(value,length);
        length += value.byteLength;
      }
      data = output.subarray(0,length);
    } finally {
      await reader.cancel().catch(()=>{});
    }
  }
  if (data.byteLength>maxBytes) throw Error('Look is too large');
  const payload = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
  if (!Array.isArray(payload) || payload.length!==3) throw Error('Invalid look snapshot');
  const [gameCode,name,packed] = payload;
  if (![0,1].includes(gameCode) || !packed || typeof packed!=='object' || Array.isArray(packed)) {
    throw Error('Invalid look snapshot');
  }
  const state = Object.fromEntries(fields.flatMap(([key,field])=>
    Object.hasOwn(packed,key) ? [[field,packed[key]]] : []));
  return snapshot({game:gameCode===0 ? 'spl3' : 'raiders',name,state});
}

export async function sharedLookURL(look) {
  const base = new URL(import.meta.url);
  // Phones scanning a card from the local test site need a reachable try-on page.
  const local = ['localhost','127.0.0.1','[::1]'].includes(base.hostname);
  const url = new URL('./shared-look.html',local ? 'https://caterrr.github.io/spl3-xiaoyu-resources-pack/' : base);
  url.hash = 'look=' + await encodeSharedLook(look) + '&card=1';
  return url.href;
}

export function cardLinkWithQR(url,enabled) {
  const share=new URL(url);
  const fragment=new URLSearchParams(share.hash.slice(1));
  fragment.set('card',enabled?'1':'0');
  share.hash=fragment.toString();
  return share.href;
}

export function stageSharedLook(look) {
  sessionStorage.setItem(transferKey,JSON.stringify(snapshot(look)));
}

export function takeSharedLook(game) {
  try {
    const saved = sessionStorage.getItem(transferKey);
    if (!saved) return null;
    sessionStorage.removeItem(transferKey);
    const look = snapshot(JSON.parse(saved));
    return look.game===game ? look : null;
  } catch {
    return null;
  }
}
