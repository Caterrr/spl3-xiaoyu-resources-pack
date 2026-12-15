import {weaponType} from '../weapon-types.js';
import {compatibleWeapon} from '../pose-weapons.js?v=7566a7205f7c';
import names from '../weapon-display-names.js';
import {listModels} from './render.mjs?v=f27880931c05';
export {compatibleWeapon};
export async function listWeapons(pose){
 if(!/^Emote_Win_/.test(pose))return [];
 const games=['spl3','raiders','phantom','spl2'];
 const batches=await Promise.allSettled(games.map(game=>listModels(game,'weapons')));
 return batches.flatMap((r,i)=>r.status==='fulfilled'?r.value.flatMap(row=>{
  const game=games[i],key=[weaponType(row),game,row.id].join('/');
  return compatibleWeapon(pose,key)?[{key,label:names[game+'/'+row.name]||row.name}]:[];
 }):[]);
}
