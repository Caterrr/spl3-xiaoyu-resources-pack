import {canonicalLookToken,lookDigest} from './look-share-data.js?v=89630afd86fc';

const service='https://ikaqr.pages.dev';
const known=new Map();

export async function tokenForLookCode(code) {
  if(!/^[A-F0-9]{12}$/.test(code))throw Error('Invalid share code');
  const response=await fetch(service+'/api/outfits/'+code,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Code lookup failed');
  return (await response.json()).token;
}

export async function lookCode(look,{create=false}={}) {
  const token=canonicalLookToken(look);
  if(known.has(token))return known.get(token);
  const path=create?'/api/codes':'/api/codes/'+await lookDigest(token);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),6000);
  try{
    const response=await fetch(service+path,{
      method:create?'POST':'GET',body:create?token:undefined,credentials:'omit',
      referrerPolicy:'no-referrer',signal:controller.signal
    });
    if(response.status===204 && !create)return null;
    if(!response.ok)throw Object.assign(Error('Code service unavailable'),{status:response.status});
    const {code}=await response.json();
    if(typeof code!=='string'||!/^[A-F0-9]{12}$/.test(code))throw Error('Invalid share code');
    const url=service+'/'+code;
    known.set(token,url);
    return url;
  }finally{clearTimeout(timer);}
}
