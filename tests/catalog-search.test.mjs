import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesCatalog,catalogResult} from '../src/catalog-search.js';
test('finds a weapon by localized label, full-width text and internal ID',()=>{
 assert(matchesCatalog('斯普拉滚筒','Roller_Normal','Splattershot Roller','斯普拉滚筒'));
 assert(matchesCatalog('ＲＯＬＬＥＲ normal','Roller_Normal'));
 assert(!matchesCatalog('Charger','Roller_Normal','斯普拉滚筒'));
});
test('finds gear when words span label fields and handles unmatched terms',()=>{
 assert(matchesCatalog('shoe 004','Shoe','Shs_004'));
 assert(matchesCatalog('墨色 花纹','墨色花纹紧身裤'));
 assert(matchesCatalog('Clt_TES000','spl3:Clt_TES000'));
 assert(!matchesCatalog('鞋子 帽子','鞋子'));
 assert(matchesCatalog('  ','头饰'));
});

test('a specific size or form selects its own poster without mutating the group',()=>{
 const forms=['背带 S','背带 M','背带 L'].map((label,i)=>({label,item:{id:'spl2-tank-'+i,poster:i+'.webp'}}));
 const group={name:'墨水罐',id:'spl2-tank-0',mapVariants:forms,mapDefaultVariantId:forms[0].item.id,poster:'0.webp'};
 for(const [key,num] of [['墨水罐 背带 L',2],['背带 Ｍ',1],['spl2-tank-2',2],['墨水罐',0]]){
  const hit=catalogResult(key,group);
  assert.equal(hit.mapDefaultVariantId,forms[num].item.id);
  assert.equal(hit.poster,forms[num].item.poster);
  assert.equal(hit.mapVariants.length,3);
 }
 assert.equal(catalogResult('不相关',group),null);
 assert.equal(group.poster,'0.webp');
 const duo={...group,mapVariants:[{...forms[0],label:'骑乘'},{...forms[1],label:'深海地铁 · 骑乘'}]};
 assert.equal(catalogResult('深海地铁 骑乘',duo).poster,'1.webp');
 assert.equal(catalogResult('骑乘',duo).poster,'0.webp');
});

test('localized form names stay on their own model, including regular and drop versions',()=>{
 const regular={id:'a',name:'SprlA',poster:'a.png'};
 const premium={id:'d',name:'SprlD',poster:'d.png',englishName:'Deluxe Bow'};
 const drop={id:'drop',name:'DrpSprlD',poster:'drop.png'};
 const group={...regular,mapDefaultVariantId:'a',mapVariants:[
  {item:regular,label:'常规 · 装备'},{item:premium,label:'绝品 · 装备'},{item:drop,label:'绝品 · 掉落'}
 ]};
 const local=item=>[{a:'雪峰猎鱼弓',d:'绝品 雪峰猎鱼弓'}[item.id]];
 for(const [term,target] of [['雪峰猎鱼弓',regular],['绝品 雪峰猎鱼弓',premium],['Deluxe Bow',premium],['雪峰猎鱼弓 绝品 掉落',drop]]){
  const result=catalogResult(term,group,local);
  assert.equal(result.mapDefaultVariantId,target.id);
  assert.equal(result.poster,target.poster);
  assert.equal(result.mapVariants,group.mapVariants);
 }
 assert.equal(group.mapDefaultVariantId,'a');
});

test('exact names outrank shared sources, and exact sources outrank a partial label',()=>{
 const forms=[
  {label:'A',item:{id:'v1',name:'Fig_ShareTex_01',source:'Fig'}},
  {label:'B',item:{id:'v2',name:'Fig',source:'Fig'}},
  {label:'C',item:{id:'v3',name:'Connector',source:'Obj_Connector_A_M'}}
 ];
 const group={...forms[0].item,mapVariants:forms,mapDefaultVariantId:'v1'};
 assert.equal(catalogResult('Fig',group).mapDefaultVariantId,'v2');
 assert.equal(catalogResult('Obj_Connector_A_M',group).mapDefaultVariantId,'v3');
});
