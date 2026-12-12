import assert from 'node:assert/strict';
import test from 'node:test';
import {memoryDB} from '../qa/arcade/local-db.mjs';
import worker from '../guestbook/cloudflare/_worker.js';
const env={DB:memoryDB()};
async function board(game,key,body,status=200){
 const request=new Request('https://example.org/api/guestbook/games/'+game,{
   method:body?'POST':'GET',headers:{'X-Guest-Id':key.repeat(64),'Content-Type':'application/json',Origin:'https://caterrr.github.io'},
   body:body?JSON.stringify(body):undefined});
 const res=await worker.fetch(request,env);
 const result=await res.json();
 assert.equal(res.status,status,JSON.stringify(result));return result;
}
test('best score only, independent rankings, no key disclosure',async()=>{
 await board('rush','a',{score:35});
 await board('rush','b',{score:37});
 assert.equal((await board('rush','a',{score:12})).score,35);
 const list=await board('rush','a');
 assert.deepEqual(list.me,{rank:2,score:35});
 assert.equal(list.players.length,2);
 assert.equal(list.players[1].mine,true);
 assert.ok(!JSON.stringify(list).includes('a'.repeat(64)));
 assert.equal((await board('spray','a')).players.length,0);
});
test('spray snapshots are idempotent and totals include all players',async()=>{
 const counts=Array(65).fill(0);counts[64]=2;
 for(let i=0;i<2;i++)await board('spray','a',{score:2,counts});
 counts[0]=1;await board('spray','b',{score:3,counts});
 const list=await board('spray','a');
 assert.deepEqual(list.me,{rank:2,score:2});
 assert.equal(list.sums[64],4);assert.equal(list.sums[0],1);
 assert.equal(list.sums.reduce((a,b)=>a+b),5);
});
test('invalid or malformed input is rejected',async()=>{
 for(const score of [0,-1,1.2,1000001,'42'])await board('rush','c',{score},400);
 await board('rush','z',{score:8},400);
 await board('spray','a',{score:3,counts:[3]},400);
 await board('spray','b',{score:2,counts:Array(65).fill(0)},400);
});
