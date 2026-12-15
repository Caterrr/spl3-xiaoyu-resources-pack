import {includeParts} from '../scripts/scene-navigation.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveSoloEdition,soloEditionUrl} from '../src/solo-edition.mjs';
import {buildCatalog,sections,defaults,avatarId,fitSelections,headgearAvailable} from '../src/spl2-solo-catalog.mjs';
import {defaultAdjustment,hideEarsIndex,hideHairIndex,readHeadgearAdjustment,saveHeadgearAdjustment,hairVisibility} from '../src/customizer-headgear-adjustment.js';
import {canonicalLookToken,decodeSharedLook,encodeSharedLook,qrLookURL} from '../src/look-share-data.js';
import {readSceneHandoff,writeSceneHandoff} from '../src/scene-builder/handoff.mjs';
import {normalizeProject} from '../src/scene-builder/project.mjs';

const read=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
const load=path=>JSON.parse(read(path));
const data=load('assets/spl2-solo/catalog.json');
const catalogs=sections.map(section=>load('catalog/spl2/'+section+'.json'));
const catalog=buildCatalog(data,catalogs);
const key='spl2:Hed_EYE000|0';
const pair=key+'|0,0,0,0,0,0,100,1,1';

test('solo switch links to each game and honors an explicit game over the remembered choice',()=>{
 const html=includeParts(read('customizer.html'));
 assert.deepEqual([...html.matchAll(/data-solo-edition="([^"]+)"/g)].map(m=>m[1]),['spl2','spl3','raiders']);
 assert.doesNotMatch(html,/id="(?:outfit|wear)-search"/);
 assert.match(html,/id="wear-categories"/);
 assert.equal(resolveSoloEdition(new URLSearchParams('mode=solo'),'spl2'),'spl2');
 assert.equal(resolveSoloEdition(new URLSearchParams('mode=solo&game=spl2'),'spl3'),'spl2');
 assert.equal(resolveSoloEdition(new URLSearchParams('mode=solo&game=raiders'),'spl2'),'raiders');
 assert.equal(soloEditionUrl('https://example.org/customizer.html?editLook=1#old','spl2','ko').search,'?mode=solo&game=spl2&lang=ko');
});

test('each Splatoon 2 avatar, hairstyle and supported fitting comes from the Splatoon 2 library',()=>{
 const verified=new Map(catalogs.flatMap(c=>c.items.map(it=>[it.source,it.glbSha256])));
 const check=file=>{
  assert.ok(file.id.startsWith('spl2-'));
  assert.equal(verified.get(file.source),file.glbSha256);
  assert.equal(file.glbManifest,true);
  assert.ok(file.glbBytes>0);
 };
 assert.equal(catalog.avatars.length,4);
 assert.equal(catalog.hair.length,16);
 for(const avatar of catalog.avatars) {
  check(avatar);
  const {species,gender}=avatar;
  const current=fitSelections({species,gender,outfit:'spl3:Clt_FST001',hair:'unknown'},catalog);
  assert.equal(avatarId(current),avatar.source);
  for(const name of ['outfit','hair','headgear','bottom','shoes'])assert.match(current[name],/^spl2:/);
  const styles=catalog.hair.filter(item=>item.species===species&&item.variants[gender]);
  assert.ok(styles.length);
  for(const style of styles) {
   const state=fitSelections({...current,hair:style.id},catalog);
   assert.equal(state.hair,style.id);
   const hats=catalog.headgear.filter(h=>headgearAvailable(h,state));
   assert.ok(hats.some(h=>h.empty)&&hats.some(h=>!h.empty));
   for(const hat of hats) {
    const {profile,placement}=hat.fits.get(style.id);
    if(placement)assert.ok(placement.length===9&&placement.every(Number.isFinite));
    if(style.source==='Hair03_01')assert.ok(['base','cap','fullface','headband','headphoneA'].includes(profile.shape));
    if(profile)for(const rows of Object.values(profile.bones))assert.ok(rows.length===12&&rows.every(Number.isFinite));
   }
  }
 }
 for(const section of ['hair','headgear','clothes','bottoms','shoes']){
  for(const entry of catalog[section])if(!entry.empty)for(const variant of Object.values(entry.variants))check(variant);
 }
 assert.throws(()=>buildCatalog(data,catalogs.slice(1)));
 assert.throws(()=>fitSelections(defaults,{game:'spl3'}));
});

test('old placement and ear preferences still work, and hair can be hidden independently',()=>{
 const position='1,0,0,0,0,0,100';
 for(const [tail,ears,hair] of [['',0,0],[',1',1,0],[',0,1',0,1],[',1,1',1,1]]){
  const saved=key+'|'+position+tail;
  const values=readHeadgearAdjustment(saved,key);
  assert.equal(values[hideEarsIndex],ears);
  assert.equal(values[hideHairIndex],hair);
  assert.equal(saveHeadgearAdjustment(key,values),saved);
  assert.deepEqual(readHeadgearAdjustment(saved,key+'2'),defaultAdjustment);
 }
 assert.equal(saveHeadgearAdjustment(key,defaultAdjustment),'');
 const hair={isMesh:true,visible:true},alt={isMesh:true,visible:false},hat={isMesh:true,visible:true};
 const group=[hair,alt];
 const toggle=hairVisibility({traverse:visit=>group.forEach(visit)});
 group.splice(0,2,hat);
 toggle(true);assert.equal(hair.visible,false);assert.equal(hat.visible,true);
 toggle(false);assert.equal(hair.visible,true);assert.equal(alt.visible,false);
});

test('shared links, card QR and scene handoff preserve the edition and both visibility flags',async()=>{
 const look={game:'spl2',name:'试穿',state:{...defaults,headgear:'spl2:Hed_EYE000',headgearAdjustment:pair}};
 delete look.state.hairTipColor;
 for(const token of [canonicalLookToken(look),await encodeSharedLook(look)])assert.deepEqual(await decodeSharedLook(token),look);
 const qr=new URL(qrLookURL(look,'https://example.org/shared-look.html?skin=M#look='+canonicalLookToken(look),'https://example.org'));
 assert.equal(qr.searchParams.get('skin'),'M');
 assert.equal(qr.pathname,'/s.html');
 assert.deepEqual(await decodeSharedLook(qr.hash.slice(1)),look);
 for(const bad of [3,-1,'2',{},null]){
  await assert.rejects(decodeSharedLook('r1.'+Buffer.from(JSON.stringify([bad,'test',{0:'squid',3:'shirt'}])).toString('base64url')));
 }
 const id='00000000-0000-4000-8000-000000000002';
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 writeSceneHandoff(storage,id,{...look,pose:'brave',weapon:''});
 const scene=normalizeProject({actors:[readSceneHandoff(storage,id)]});
 assert.equal(scene.actors[0].game,look.game);
 assert.equal(scene.actors[0].state.headgearAdjustment,pair);
 assert.equal(scene.actors[0].pose,'brave');
});
