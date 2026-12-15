import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {versionAssets} from '../scripts/version-assets.mjs';

function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'page-assets-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return {root, read:name=>readFileSync(join(root,name),'utf8'),
    write:(name,text)=>writeFileSync(join(root,name),text)};
}

test('shared and dynamic imports use one version across pages and update with their data', t=>{
  const {root,read,write}=fixture(t);
  mkdirSync(join(root,'preview'));
  write('index.html','<script src="./entry.js?v=old"></script>');
  write('preview/index.html','<script src="../entry.js"></script>');
  write('entry.js',"import('./editor.js'); import('./vendor/three/library.js');");
  write('editor.js',"fetch('./catalog.json'); fetch('https://example.org/list.json');");
  write('catalog.json','[]');
  versionAssets(root);
  const first=read('index.html');
  assert.match(first,/entry\.js\?v=[\da-f]{12}"/);
  assert.equal(read('preview/index.html'),first.replace('./','../'));
  assert.match(read('entry.js'),/editor\.js\?v=[\da-f]{12}'/);
  assert.match(read('entry.js'),/three\/library\.js'/);
  assert.ok(read('editor.js').includes("'https://example.org/list.json'"));
  versionAssets(root);
  assert.equal(read('index.html'),first);
  write('catalog.json','[1]');
  versionAssets(root);
  assert.notEqual(read('index.html'),first);
  assert.equal(read('preview/index.html'),read('index.html').replace('./','../'));
});

test('a missing local dependency or a version cycle stops the build', t=>{
  const {root,write}=fixture(t);
  write('index.html','<script src="./entry.js"></script>');
  assert.throws(()=>versionAssets(root),/ENOENT/);
  write('entry.js',"import './entry.js';");
  assert.throws(()=>versionAssets(root),/Circular/);
});
