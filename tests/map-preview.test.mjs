import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {queueMapImages} from '../scripts/map-preview.mjs';
import {loadModelFile} from '../src/model-transport.mjs';
import {createHash} from 'node:crypto';

test('matches the bundled model-viewer texture loader once', () => {
  const source = readFileSync(new URL('../src/vendor/model-viewer.min.js', import.meta.url), 'utf8');
  const prepared = queueMapImages(source);
  assert.equal(prepared.split('catalogImage(t,e){').length - 1, 1);
  assert.equal(prepared.split('loadImageSource(t,e){').length - 1, 1);
});

test('limits a large batch and frees a slot even if an image fails', async () => {
  const source = 'return class {loadImageSource(t,e){const i=this,n=this.json,r=this.options;return e(t)}}';
  const Loader = Function(queueMapImages(source))();
  const loader = new Loader();
  loader.json = {images:Array(1202)};
  let inFlight = 0, peak = 0;
  async function decode(i) {
    peak = Math.max(++inFlight, peak);
    await Promise.resolve();
    --inFlight;
    if (i===9) throw Error('bad image');
    return i;
  }
  const results = await Promise.allSettled(Array.from({length:1202}, (_,i) => loader.loadImageSource(i,decode)));
  assert.equal(results.filter(row => row.status==='rejected').length,1);
  assert.equal(results[1201].value,1201);
  assert.equal(peak,16);
  assert.equal(inFlight,0);
  loader.json = {images:[1]};
  assert.equal(loader.loadImageSource(0, () => 42),42);
});

test('checks map download integrity and preserves original bytes',async () => {
  const bytes = new Uint8Array([4,3,1,2]);
  const item = {glb:'data:application/octet-stream;base64,BAMBAg==',glbBytes:4,
    glbSha256:createHash('sha256').update(bytes).digest('hex'),previewHideMaterialPrefixes:['Sky_']};
  const file = await loadModelFile(item,'glb');
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()),bytes);
  await assert.rejects(loadModelFile({...item,glbSha256:'bad'},'glb'),/file_integrity/);
  await assert.rejects(loadModelFile({...item,glbBytes:128*1024*1024},'glb'),/file_integrity/);
});
