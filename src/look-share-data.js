const stringFields = ['species','gender','hair','outfit','bottom','headgear','shoes','color','hairTipColor','skinColor','headgearAdjustment','pose','weapon'];
const numberFields = ['brow','eye','headgearStyle','skinPreset','hairGradientStart','hairGradientLength'];
// Edition numbers and field codes are permanent once a link has been shared.
const games = ['spl3','raiders','spl2'];
const fields = Object.entries({
  0:'species',1:'gender',2:'hair',3:'outfit',4:'bottom',5:'headgear',6:'shoes',
  7:'color',8:'skinColor',9:'headgearAdjustment',a:'pose',b:'weapon',
  c:'brow',d:'eye',e:'headgearStyle',f:'skinPreset',g:'hairTipColor',h:'hairGradientStart',i:'hairGradientLength'
});
const maxBytes = 1024;
const transferKey = 'ink-shared-look-to-try';
// JSON escapes raw control characters, so these byte codes are unambiguous.
// Keep the c1 dictionary and field order stable for previously printed cards.
const cardWords=['","','",','spl3:','Har_','Clt_','Btm_','Hed_','Shs_','SQD','OCT','000','001','squid','octopus','female','male','null','rest','none:headgear','none:shoes','win','TES','HAT','SDL','CAP','AMB','TET','SHI','SLO'];
const cardFields=fields.map(([,field])=>field);

function compactCardToken(look) {
  const {name,game,state}=snapshot(look);
  const keys=cardFields.filter(key=>Object.hasOwn(state,key));
  const mask=cardFields.reduce((bits,key,i)=>Object.hasOwn(state,key)?bits|1<<i:bits,0);
  let json=JSON.stringify([games.indexOf(game),name,mask,...keys.map(key=>state[key])]);
  if(new TextEncoder().encode(json).length>maxBytes)return null;
  for(let i=0;i<cardWords.length;i++)json=json.replaceAll(cardWords[i],String.fromCharCode(i+1));
  const bytes=new TextEncoder().encode(json);
  return 'c1.'+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export function qrLookURL(look,fullURL,origin=new URL(import.meta.url).origin) {
  // A localhost preview can still hand a phone the live site's legacy link.
  if(new URL(fullURL).origin!==origin)return fullURL;
  const token=compactCardToken(look);
  const short=new URL('./s.html',fullURL);
  const style=new URL(fullURL).searchParams.get('skin');
  if(style)short.searchParams.set('skin',style);
  short.hash=token||'';
  return token&&short.href.length<fullURL.length?short.href:fullURL;
}

function snapshot(look) {
  if (!look || !games.includes(look.game) || !look.state ||
      typeof look.state !== 'object' || Array.isArray(look.state) ||
      typeof look.name !== 'string') throw Error('Invalid look');
  const name = Array.from(look.name.replace(/[\u0000-\u001f\u007f]/g,' ').trim()).slice(0,32).join('');
  const state = {};
  for (const key of stringFields) {
    const value = look.state[key];
    if (key === 'hairTipColor' && !/^#[0-9a-f]{6}$/i.test(value ?? '')) continue;
    if (typeof value === 'string' && value.length <= (key==='headgearAdjustment' ? 160 : 96)) state[key] = value;
  }
  for (const key of numberFields) {
    const value = look.state[key];
    if (Number.isSafeInteger(value) || key==='skinPreset' && value===null) state[key] = value;
  }
  if (!state.species || !state.outfit) throw Error('Incomplete look');
  return {game:look.game,name,state};
}

function lookBytes(look) {
  const {game,name,state} = snapshot(look);
  const packed = Object.fromEntries(fields.flatMap(([key,field])=>
    Object.hasOwn(state,field) ? [[key,state[field]]] : []));
  // Positional field codes keep the same snapshot practical to scan in a QR code.
  const data = new TextEncoder().encode(JSON.stringify([games.indexOf(game),name,packed]));
  if (data.byteLength>maxBytes) throw Error('Look is too large');
  return data;
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export function canonicalLookToken(look) {
  return 'r1.'+base64url(lookBytes(look));
}

export async function lookDigest(token) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}

export async function encodeSharedLook(look) {
  const data=lookBytes(look);
  let bytes = data, version = 'r1';
  if (typeof CompressionStream === 'function') {
    const compressed = await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
    bytes = new Uint8Array(compressed);
    version = 'z1';
  }
  return version + '.' + base64url(bytes);
}

export async function decodeSharedLook(token) {
  if (typeof token!=='string' || token.length>1400 || !/^[rcz]1\.[A-Za-z0-9_-]+$/.test(token)) throw Error('Invalid look link');
  const bytes = Uint8Array.from(atob(token.slice(3).replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0));
  if(token.startsWith('c1.')){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    const json=text.replace(/[\x01-\x1d]/g,c=>cardWords[c.charCodeAt(0)-1]);
    if(new TextEncoder().encode(json).length>maxBytes)throw Error('Look is too large');
    const [game,name,mask,...values]=JSON.parse(json);
    if((!Number.isInteger(game)||!games[game])||!Number.isInteger(mask)||mask<0||mask>=2**cardFields.length)throw Error('Invalid card');
    const keys=cardFields.filter((key,i)=>mask&(1<<i));
    if(keys.length!==values.length)throw Error('Incomplete card');
    return snapshot({game:games[game],name,state:Object.fromEntries(keys.map((key,i)=>[key,values[i]]))});
  }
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
  if (!Number.isInteger(gameCode)||!games[gameCode] || !packed || typeof packed!=='object' || Array.isArray(packed)) {
    throw Error('Invalid look snapshot');
  }
  const state = Object.fromEntries(fields.flatMap(([key,field])=>
    Object.hasOwn(packed,key) ? [[field,packed[key]]] : []));
  return snapshot({game:games[gameCode],name,state});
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
