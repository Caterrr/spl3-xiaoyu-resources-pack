import {savedLooks,changeLook} from './account.js?v=1e2a4621f8bd';
import {decodeSharedLook} from './look-share-data.js?v=89630afd86fc';

export function sameLook(a,b) {
  if(!a||!b||a.game!==b.game||a.name!==b.name)return false;
  const after=state=>({pose:'rest',headgearAdjustment:'',...state});
  const left=after(a.state),right=after(b.state);
  return Object.keys(left).length===Object.keys(right).length &&
    Object.keys(left).every(key=>Object.hasOwn(right,key)&&left[key]===right[key]);
}

export function existingLook(look) {
  return savedLooks().find(row=>sameLook(row,look));
}

export function saveNewLook(look) {
  const existing=existingLook(look);
  if(existing)return {row:existing,created:false};
  const row={id:crypto.randomUUID(),name:look.name,game:look.game,state:look.state};
  changeLook(row,false,{deduplicate:true});
  return {row,created:true};
}

export function editorURL(row,{edit=true}={}) {
  const url=new URL('./customizer.html',import.meta.url);
  url.searchParams.set('game',row.game);
  url.searchParams.set(edit?'editLook':'applyLook',row.id);
  return url.href;
}

export async function readLookInput(input,signal) {
  const text=input.trim();
  let code=text.toUpperCase();
  if(!/^[A-F0-9]{12}$/.test(code)){
    const url=new URL(text);
    if(url.origin==='https://ikaqr.pages.dev' && /^\/[a-f0-9]{12}(?:\/[GMSDC])?\/?$/i.test(url.pathname)){
      code=url.pathname.split('/')[1].toUpperCase();
    }else{
      const local=new URL(import.meta.url).origin;
      if(![local,'https://caterrr.github.io'].includes(url.origin))throw Error('Invalid link');
      const page=url.pathname.split('/').pop();
      if(page==='s.html')return decodeSharedLook(url.hash.slice(1));
      if(page==='shared-look.html')return decodeSharedLook(new URLSearchParams(url.hash.slice(1)).get('look'));
      throw Error('Invalid link');
    }
  }
  let response;
  try{
    response=await fetch('https://ikaqr.pages.dev/api/outfits/'+code,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  }catch{
    throw Object.assign(Error('Share code unavailable'),{status:0});
  }
  if(!response.ok)throw Object.assign(Error('Share code unavailable'),{status:response.status});
  return decodeSharedLook((await response.json()).token);
}
