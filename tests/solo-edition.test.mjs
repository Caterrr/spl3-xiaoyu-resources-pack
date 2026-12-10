import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveSoloEdition,soloEditionUrl} from '../src/solo-edition.mjs';

test('unified solo opens Splatoon first, then remembers its last edition',()=>{
  const get=(q,saved)=>resolveSoloEdition(new URLSearchParams(q),saved);
  assert.equal(get('mode=solo'),'spl3');
  assert.equal(get('mode=solo','raiders'),'raiders');
  assert.equal(get('mode=solo','side-order'),'spl3');
  assert.equal(get('mode=solo&game=spl3','raiders'),'spl3');
});

test('old Raider and Splatoon deep links are unchanged',()=>{
  const get=(q,saved)=>resolveSoloEdition(new URLSearchParams(q),saved);
  assert.equal(get('', 'spl3'),'raiders');
  assert.equal(get('game=spl3','raiders'),'spl3');
  assert.equal(get('game=raiders','spl3'),'raiders');
  const switched=soloEditionUrl('https://example.test/path/customizer.html?game=spl3&editLook=sample#old','raiders','ja');
  assert.equal(switched.href,'https://example.test/path/customizer.html?mode=solo&game=raiders&lang=ja');
});

test('real actions keep their original IDs; only three are in the compact toolbar',()=>{
  const page=readFileSync(new URL('../src/customizer.html',import.meta.url),'utf8');
  const row=page.match(/<div class="heading-actions solo-heading-actions">([^\n]+)/)?.[1];
  for(const id of ['open-looks','open-export','open-portrait']){
    assert.match(row,new RegExp('id="'+id+'"'));
    assert.equal([...page.matchAll(new RegExp('id="'+id+'"','g'))].length,1);
  }
  assert.doesNotMatch(row,/id="open-scene"/);
  assert.match(page,/<div class="heading-actions solo-scene-handoff"><button[^>]+id="open-scene"/);
});
