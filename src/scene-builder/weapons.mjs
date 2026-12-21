import {weaponType} from '../weapon-types.js';
import {compatibleWeapon,poseClass} from '../weapon-poses.js';
import {listModels} from './render.mjs';
export {compatibleWeapon};
export async function listWeapons(pose){
 if(!poseClass(pose))return [];
 const games=['spl3','raiders','phantom','spl2'];
 const batches=await Promise.allSettled(games.map(game=>listModels(game,'weapons')));
 return batches.flatMap((r,i)=>r.status==='fulfilled'?r.value.flatMap(row=>{
  const game=games[i],key=[weaponType(row),game,row.id].join('/');
  return compatibleWeapon(pose,key)?[{key,game,item:row}]:[];
 }):[]);
}
