import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listedModel,sceneModelIndex} from '../src/catalog-visibility.mjs';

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
