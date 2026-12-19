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
