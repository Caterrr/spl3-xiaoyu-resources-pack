import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesCatalog} from '../src/catalog-search.js';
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
