const storageKey='ink-scene-handoff-v1';
const noncePattern=/^[a-f0-9-]{36}$/i;

export function writeSceneHandoff(storage,id,look){
 if(!noncePattern.test(id)||!['spl2','spl3','raiders'].includes(look.game)||!look.state||typeof look.state!=='object'||Array.isArray(look.state))throw Error('Invalid scene handoff');
 storage.setItem(storageKey,JSON.stringify({id,game:look.game,state:look.state,pose:look.pose,weapon:look.weapon}));
}
export function readSceneHandoff(storage,id){
 if(!noncePattern.test(id??''))return null;
 const row=JSON.parse(storage.getItem(storageKey));
 if(!row||row.id!==id||!['spl2','spl3','raiders'].includes(row.game)||!row.state||typeof row.state!=='object'||Array.isArray(row.state))return null;
 return row;
}
export function clearSceneHandoff(storage){
 storage.removeItem(storageKey);
}
