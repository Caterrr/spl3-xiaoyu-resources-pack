import test from 'node:test';
import assert from 'node:assert/strict';
import {writeSceneHandoff,readSceneHandoff,clearSceneHandoff} from '../src/scene-builder/handoff.mjs';

test('editor handoff requires a matching id, carries look and clears once consumed',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 const id='00000000-0000-4000-8000-000000000001';
 const look={game:'raiders',state:{species:'octopus',hair:'h2',color:'#0055ee'},pose:'demo',weapon:'set1'};
 writeSceneHandoff(storage,id,look);
 assert.equal(readSceneHandoff(storage,id.replace(/1$/,'2')),null);
 assert.deepEqual(readSceneHandoff(storage,id),{id,...look});
 clearSceneHandoff(storage);
 assert.equal(readSceneHandoff(storage,id),null);
 assert.throws(()=>writeSceneHandoff(storage,id,{...look,game:'phantom'}));
});
