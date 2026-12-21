import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {coveredHair,hairAsset,hairProfile} from '../src/customizer-spl3-hair.js';
import {profiles,styles} from '../src/spl3-hair-profiles.js';
import {readGlb} from '../src/weapon-ink/model.mjs';

test('The BB cap uses its fitted shell, without replacing the unadorned afro',async()=>{
  for(const sex of ['F','M']){
    const entry={id:'hair',source:'Har_OCT003_'+sex};
    assert.equal(await hairProfile(entry.source,''),undefined);
    assert.equal(hairAsset(entry),entry);
    const cap=await hairProfile(entry.source,'Hed_CAP000');
    assert.equal(cap.shell,'Cap');
    const asset=hairAsset(entry,cap);
    assert.notEqual(asset.id,entry.id);
    const bytes=gunzipSync(readFileSync(new URL(asset.url)));
    assert.equal(bytes.length,asset.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
    const {doc}=readGlb(new Uint8Array(bytes));
    const shells=doc.nodes.filter(n=>n.mesh!=null).map(n=>n.name.split('__')[0]);
    for(const name of new Set(profiles.map(p=>p.shell).filter(Boolean))){
      assert.ok(shells.includes(name),sex+' '+name);
    }
    assert.equal(hairAsset(entry),entry);
  }
});

test('Workwear selects the correct hair arrangement and leaves twin tails to their own presets',async()=>{
  for(const sex of ['F','M']){
    const profile=await hairProfile('Har_SQD007_'+sex,'Hed_COP008');
    assert.ok(profile.bones.Hair_All);
    assert.equal(await hairProfile('Har_SQD004_'+sex,'Hed_CAP000'),undefined);
    assert.equal(await hairProfile('Har_SQD007_'+sex,'unknown'),undefined);
  }
});

test('Every published style, alternate fit and sex points to a complete finite preset',async()=>{
  for(const [key,parts] of styles){
    const gear=key.replace(/!$/,'');
    for(const [name,indices] of Object.entries(parts)){
      for(const [i,sex] of ['F','M'].entries()){
        const index=Array.isArray(indices)?indices[i]:indices;
        const source='Har_'+name+'_'+sex;
        const value=await hairProfile(source,gear,key!==gear);
        assert.equal(coveredHair(source,gear,key!==gear),!!value?.covered);
        assert.ok(Number.isInteger(index)&&profiles[index],key+' '+name+' '+sex);
        assert.equal(value,profiles[index]);
      }
    }
  }
  for(const p of profiles){
    if(p.covered)continue;
    assert.ok(Array.isArray(p.hidden));
    for(const rows of Object.values(p.bones)){
      assert.equal(rows.length,12);
      assert.ok(rows.every(Number.isFinite));
    }
  }
});
