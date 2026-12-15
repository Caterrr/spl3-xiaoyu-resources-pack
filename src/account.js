import {loadingFailure} from './loading-failure.js?v=69a02a24ac31';
const base=new URL(document.querySelector('meta[name="guestbook-api"]')?.content||
  'https://spl3-xiaoyu-guestbook.pages.dev/api/guestbook/',document.baseURI);
const sessionKey='ink-account-session-v1';
const guestLooks='ink-saved-looks-v1';
const change=(name)=>window.dispatchEvent(new Event(name));
function read(key,fallback) {
  try {return JSON.parse(localStorage.getItem(key))??fallback;} catch {return fallback;}
}
export function session(){return read(sessionKey,null);}
export const photoURL=id=>new URL('avatars/'+id,base).href;
export function accountHeaders(){const s=session();return s?{Authorization:'Bearer '+s.token}:{};}
function same(s){return session()?.token===s.token;}
function notify(){change('ink-account');}
async function call(path,method='GET',body,s=session()){
  let response;
  try{response=await fetch(new URL('account/'+path,base),{method,cache:'no-store',
    headers:{...(s?{Authorization:'Bearer '+s.token}:{}),...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined});}catch{throw Error(loadingFailure('连不上账号服务。'));}
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    if(response.status===401&&s&&same(s)){localStorage.removeItem(sessionKey);notify();}
    throw Error(method==='GET'&&response.status>=500
      ?loadingFailure('账号资料加载失败。')
      :data.error||'账号服务暂时不可用。');
  }
  return data;
}
function setProfile(s,profile){
  if(same(s)&&JSON.stringify(s.profile)!==JSON.stringify(profile)){
    localStorage.setItem(sessionKey,JSON.stringify({...s,profile}));notify();
  }
}
export async function refreshProfile(){const s=session();if(s)setProfile(s,await call('me','GET',null,s));}
export function defaultPhoto(name=''){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#313131';ctx.fillRect(0,0,128,128);
  ctx.fillStyle='#ff743e';
  if(name){ctx.font='bold 66px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText([...name][0],64,68);}
  else{ctx.beginPath();ctx.arc(64,44,20,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(64,109,39,Math.PI,2*Math.PI);ctx.fill();}
  return canvas.toDataURL('image/png');
}
export function validateCredentials(name,password,register) {
  if(!name||[...name].length>24||/[^A-Za-z0-9\p{Script=Han}]/u.test(name))throw Error('账号限 1–24 个字符，可用汉字、英文字母或数字。');
  if(!password)throw Error('请输入密码。');
  if(/[^A-Za-z0-9]/.test(password))throw Error('密码只能使用英文字母或数字。');
  // Before the registration limit changed, passwords could contain up to 128 letters.
  if(register && password.length>50)throw Error('密码过长，请缩短后重试。');
  if(!register && password.length>128)throw Error('账号或密码不正确。');
}
export async function authenticate(name,password,register) {
  validateCredentials(name,password,register);
  const utf8=new TextEncoder(),key=await crypto.subtle.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:utf8.encode('ink-account-v1/'+name.toLowerCase())},key,256);
  const proof=Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
  const data={name,proof};
  if(register)data.avatar=localStorage.getItem('ink-board-avatar')||defaultPhoto(name);
  const s=await call(register?'register':'login','POST',data,null);
  localStorage.setItem(sessionKey,JSON.stringify(s));
  captureGuestLooks(s);
  notify();
  syncLooks().catch(()=>{});
  return s;
}
export async function logout(){
  const s=session();if(!s)return;
  await call('logout','POST',null,s);
  if(same(s)){localStorage.removeItem(sessionKey);notify();}
}
export async function savePhoto(photo){
  const s=session();
  if(s){const profile=await call('avatar','PUT',{avatar:photo},s);if(!same(s))throw Error('账号已更换，请重新保存。');setProfile(s,profile);}
  else {localStorage.setItem('ink-board-avatar',photo);change('ink-account');}
}

const cacheKey=s=>'ink-looks-cache:'+s.profile.id;
const pendingPrefix=s=>'ink-look-pending:'+s.profile.id+':';
function pending(s){
  const prefix=pendingPrefix(s),keys=Object.keys(localStorage).filter(k=>k.startsWith(prefix));
  return keys.map(key=>({key,id:key.slice(prefix.length),op:read(key,null)})).filter(x=>x.op);
}
// The account service currently accepts only spl3 and raiders. Keep local
// Splatoon 2 saves out of its queue so they cannot stall existing cloud writes.
const localKey=s=>'ink-spl2-looks:'+(s?.profile.id ?? 'guest');
function localLooks(s) {
  const rows=read(localKey(s),[]);
  return Array.isArray(rows)?rows.filter(row=>row?.game==='spl2'):[];
}
export function looksForDevice(){
  return [...localLooks(session()),...syncedLooks()];
}
function syncedLooks(){
  const s=session();if(!s)return read(guestLooks,[]);
  const rows=new Map(read(cacheKey(s),[]).map(r=>[r.id,r]));
  for(const {id,op} of pending(s)){if(op.remove)rows.delete(id);else rows.set(id,op.look);}
  return [...rows.values()].reverse();
}
export function savedLooks(){
  const data=looksForDevice();
  return Array.isArray(data)?data.filter(row=>row && typeof row.id==='string' &&
    typeof row.name==='string' && ['spl2','spl3','raiders'].includes(row.game) && row.state &&
    typeof row.state==='object' && !Array.isArray(row.state)):[];
}
function enqueue(s,id,op){
  localStorage.setItem(pendingPrefix(s)+id,JSON.stringify(op));
}
function captureGuestLooks(s){
  const local=localLooks(null);
  if(local.length){
    localStorage.setItem(localKey(s),JSON.stringify([...local,...localLooks(s)]));
    localStorage.removeItem(localKey(null));
  }
  const guest=read(guestLooks,[]);
  if(!guest.length)return;
  for(const look of guest){
    if(look?.id&&look.state&&!localStorage.getItem(pendingPrefix(s)+look.id))enqueue(s,look.id,{look,imported:true});
  }
  localStorage.removeItem(guestLooks);
}
export function changeLook(look,remove=false,{deduplicate=false}={}){
  const s=session();
  if(look.game==='spl2'){
    const rows=localLooks(s).filter(row=>row.id!==look.id);
    localStorage.setItem(localKey(s),JSON.stringify(remove?rows:[look,...rows]));
  }else if(s){
    const op=remove?{remove:true}:{look};
    if(deduplicate)op.imported=true;
    enqueue(s,look.id,op);syncLooks().catch(()=>{});
  }
  else {
    const rows=syncedLooks().filter(row=>row.id!==look.id);
    localStorage.setItem(guestLooks,JSON.stringify(remove?rows:[look,...rows]));
  }
  change('ink-looks');
}
let flight,again=false;
const signature=r=>JSON.stringify([r.game,r.name,Object.entries(r.state).sort(([a],[b])=>a.localeCompare(b))]);
async function remoteLooks(s){
  let after='',rows=[];
  do{
    const page=await call('looks'+(after?'?after='+encodeURIComponent(after):''),'GET',null,s);
    rows.push(...page.rows);after=page.next;
  }while(after&&same(s));
  return rows;
}
async function reconcile(s){
  if(!same(s))return;
  const queue=pending(s),rows=await remoteLooks(s);
  if(!same(s))return;
  const signatures=new Set(rows.map(signature));
  const handled=[];
  for(const item of queue){
    if(!same(s))return;
    const {op,id}=item;
    if(!op.imported||!signatures.has(signature(op.look))){
      await call('looks/'+id,op.remove?'DELETE':'PUT',op.look,s);
      if(op.look)signatures.add(signature(op.look));
    }
    handled.push(item);
  }
  const saved=handled.length?await remoteLooks(s):rows;
  if(!same(s))return;
  localStorage.setItem(cacheKey(s),JSON.stringify(saved));
  for(const {key,op} of handled){if(localStorage.getItem(key)===JSON.stringify(op))localStorage.removeItem(key);}
  change('ink-looks');
}
export function syncLooks(){
  const s=session();if(!s)return Promise.resolve();
  if(flight){again=true;return flight;}
  const run=()=>reconcile(s);
  flight=(navigator.locks?navigator.locks.request(cacheKey(s),run):run()).finally(()=>{
    flight=null;if(again){again=false;syncLooks().catch(()=>{});}
  });
  return flight;
}
export function syncHint(){const s=session();return s&&pending(s).length?'已存本机，等待同步。':'';}
window.addEventListener('storage',event=>{
  if(event.key===sessionKey)notify();
  if(event.key===guestLooks||event.key?.startsWith('ink-look'))change('ink-looks');
});
window.addEventListener('online',()=>{refreshProfile().catch(()=>{});syncLooks().catch(()=>{});});
