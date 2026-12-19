import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listedModel,sceneModelIndex,groupModels} from '../src/catalog-visibility.mjs';

test('the scene picker matches the public catalog but saved projects still resolve old IDs',()=>{
  const rows=[
    {id:'cabinet',glb:'whole.glb'},
    {id:'door',glb:'part.glb',assemblyPartOf:'cabinet'},
    {id:'demo',glb:'demo.glb',catalogHold:'review'}
  ];
  const index=sceneModelIndex(rows);
  assert.deepEqual(index.choices,rows.filter(listedModel));
  assert.deepEqual(index.choices.map(x=>x.id),['cabinet']);
  for(const row of rows)assert.equal(index.byId.get(row.id),row);
  assert.equal(listedModel(index.byId.get('door')),false);
  assert.equal(listedModel(index.byId.get('demo')),false);
});

test('both parent and variant review flags apply without changing the original data',()=>{
  const rows=[
    {name:'whole',variants:[{id:'s',glb:'s.glb'},{id:'m',glb:'m.glb',catalogHold:true},{id:'l',glb:'l.glb'}]},
    {catalogHold:true,variants:[{id:'hidden',glb:'old.glb',catalogHold:false}]},
    {assemblyPartOf:'s',variants:[{id:'part',glb:'part.glb',assemblyPartOf:null}]},
    {id:'unavailable'}
  ];
  const initial=structuredClone(rows);
  const {choices,byId}=sceneModelIndex(rows);
  assert.deepEqual(choices.map(x=>x.id),['s','l']);
  assert.equal(byId.size,5);
  assert.equal(byId.get('l').name,'whole');
  for(const id of ['part','hidden','m'])assert.equal(listedModel(byId.get(id)),false);
  assert.deepEqual(rows,initial);
});

test('preloads and gallery cards show one image per complete item in catalog order',()=>{
  const hidden={id:'part',assemblyPartOf:'box'};
  const first={id:'closed',poster:'front',assemblyGroup:'box',assemblyForm:'closed'};
  const second={id:'open',poster:'inside',assemblyGroup:'box',assemblyForm:'open'};
  const last={id:'other',poster:'other'};
  const rows=[hidden,first,{id:'hold',catalogHold:'review'},second,last];
  const cards=groupModels(rows.filter(listedModel));
  assert.deepEqual(cards.map(row=>row.poster),['front','other']);
  assert.deepEqual(cards[0].variants,[first,second]);
  assert.equal(cards[0].mapDefaultVariantId,first.id);
  assert.equal(first.variants,undefined);
});

test('one scene card resolves each published form, including grouped equipment',()=>{
  const form=(id,extra={})=>({label:id,item:{id,glb:id+'.glb',poster:id+'.webp',...extra}});
  const rows=[
    {id:'a',glb:'a.glb',assemblyGroup:'box',mapDefaultVariantId:'a',mapVariants:[form('a'),form('b'),form('hold',{catalogHold:true}),form('part',{assemblyPartOf:'a'})]},
    {id:'c',glb:'c.glb',assemblyGroup:'box',assemblyForm:'c'},
    {id:'old',glb:'old.glb',catalogHold:true,mapVariants:[form('child',{catalogHold:false})]},
    {id:'broken',glb:'old.glb',mapVariants:[form('missing',{glb:''})]}
  ];
  const initial=structuredClone(rows);
  const {choices,byId}=sceneModelIndex(rows);
  const cards=groupModels(choices);
  assert.equal(cards.length,1);
  assert.deepEqual(cards[0].mapVariants.map(v=>v.label),['a','b','c']);
  assert.equal(cards[0].mapDefaultVariantId,'a');
  assert.equal(byId.get('b').glb,'b.glb');
  assert.equal(byId.has('missing'),false);
  for(const id of ['old','child','part','hold'])assert.equal(listedModel(byId.get(id)),false);
  assert.deepEqual(rows,initial);
});

test('a hidden default never supplies the scene card image',()=>{
  const safe={id:'safe',glb:'safe.glb',poster:'safe.webp'};
  const {choices}=sceneModelIndex([{id:'wrapper',glb:'old.glb',poster:'old.webp',
    mapDefaultVariantId:'old',mapVariants:[
      {label:'old',item:{id:'old',glb:'old.glb',catalogHold:'review'}},
      {label:'safe',item:safe}
    ]}]);
  assert.equal(choices.length,1);
  assert.equal(choices[0].mapDefaultVariantId,'safe');
  assert.equal(choices[0].poster,safe.poster);
});
