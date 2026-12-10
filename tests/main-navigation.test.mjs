import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mainHeader,libraryNav} from '../scripts/main-navigation.mjs';
import {writeSceneHandoff,readSceneHandoff,clearSceneHandoff} from '../src/scene-builder/handoff.mjs';

test('promotes the two creator tools and keeps utilities in More',()=>{
 const source=readFileSync(new URL('../src/index.html',import.meta.url),'utf8').match(/<header class="site-header">[\s\S]*?<\/header>/)[0];
 const header=mainHeader(source,'../','scene-builder.html');
 assert.equal(header.match(/href="\.\.\/scene-builder\.html"/g).length,1);
 assert.equal(header.match(/href="\.\.\/customizer\.html\?game=spl3"/g).length,1);
 assert.match(header,/scene-builder\.html" aria-current="page"/);
 assert.match(header,/data-site-theme-open/);
 assert.match(header,/id="main-nav-more"/);
 assert.match(header,/data-platform="小红书"/);
 assert.doesNotMatch(header,/id="feature-subnavigation"/);
 assert.match(header,/<\/nav>\s*<\/div><\/header>$/);
});
test('library game sections include only supported gear and distinguish scene assets',()=>{
 const nav=libraryNav('./');
 assert.match(nav,/game=spl3&amp;section=sub-special/);
 assert.match(nav,/game=raiders&amp;section=clothing/);
 assert.doesNotMatch(nav,/game=phantom&amp;section=(?:clothing|headgear|shoes)/);
 assert.match(nav,/场景模型/);
});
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
