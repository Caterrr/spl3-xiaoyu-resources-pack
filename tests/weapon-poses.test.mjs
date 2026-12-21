import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {batchSize,poseFiles,poses} from '../src/catalog/spl3/poses.js';
import {weaponType,weaponTypeLabels} from '../src/weapon-types.js';
import {compatibleWeapon,currentWeapon,groupPoses,poseClass,poseGroups,weaponHand} from '../src/weapon-poses.js';

const read=path=>readFileSync(new URL('../src/catalog/spl3/'+path,import.meta.url));
const groups=['武器入场','武器店试拿'];

test('Both groups have one complete hold per family and a matching sample weapon',()=>{
  const items=new Map(JSON.parse(read('weapons.json')).items.map(item=>[item.id,item]));
  const batches=new Map();
  for(const group of groups){
    const list=groupPoses(poses,group);
    assert.equal(list.length,weaponTypeLabels.size);
    assert.deepEqual(new Set(list.map(p=>poseClass(p.id))),new Set(weaponTypeLabels.keys()));
    for(const p of list){
      const family=poseClass(p.id);
      const [type,game,id]=p.weapon.split('/');
      assert.equal(game,'spl3');
      assert.equal(type,family);
      assert.equal(weaponType(items.get(id)),family,p.id);
      const index=poses.indexOf(p);
      const path=poseFiles[Math.floor(index/batchSize)];
      if(!batches.has(path)){
        const bytes=read(path);
        assert.ok(path.includes(createHash('sha256').update(bytes).digest('hex').slice(0,12)));
        batches.set(path,JSON.parse(gunzipSync(bytes)));
      }
      const {bones,variants}=batches.get(path)[index%batchSize];
      const expected=family==='Maneuver'?['Weapon_L','Weapon_R']:['Weapon_'+(family==='Stringer'?'L':'R')];
      assert.ok(expected.includes('Weapon_'+weaponHand(p.id)));
      if(p.id.startsWith("Shop_Wait_"))assert.ok(variants.Player02&&variants.Player03);
      for(const rig of [bones,...Object.values(variants)]){
        assert.deepEqual(Object.keys(rig).filter(k=>k.startsWith('Weapon_')).sort(),expected,p.id);
        for(const transform of Object.values(rig)){
          assert.equal(transform.length,10);
          assert.ok(transform.every(Number.isFinite));
        }
      }
    }
  }
});

test('Current weapon includes the matching holds, retaining form, fill and ink',()=>{
  const groupList=poseGroups(poses);
  assert.deepEqual(groupList.slice(groupList.indexOf(groups[0]),groupList.indexOf(groups[0])+2),groups);
  for(const p of groupPoses(poses,groups[0])){
    const value=p.weapon+'~~2~12aa45';
    const list=groupPoses(poses,currentWeapon,value);
    assert.deepEqual(list.slice(0,2).map(n=>n.group),groups);
    assert.ok(list.every(n=>compatibleWeapon(n.id,value)===value));
    assert.equal(compatibleWeapon('stand',value),'');
  }
  assert.deepEqual(groupPoses(poses,currentWeapon,''),[]);
  assert.equal(compatibleWeapon('Shop_Wait_Strn','Blaster/spl3/other'),'');
});
