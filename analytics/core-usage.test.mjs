import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {test} from 'node:test';
import worker,{sanitizeEvent} from './collector.mjs';

const base = 'https://caterrr.github.io/spl3-xiaoyu-resources-pack/';
const prefix = new URL(base).pathname;
const source = readFileSync(new URL('../src/site-events.js',import.meta.url),'utf8');
function browser(relative, origin=base) {
  const batches=[],window={}, callbacks={};
  const c=createContext({
    location:new URL(relative,origin),window,URL,JSON,navigator:{userAgent:'Chrome/142'},
    document:{addEventListener(){}},crypto:{randomUUID},performance:{now:()=>100},
    setTimeout:()=>1,clearTimeout(){},
    fetch:(_,options)=>{batches.push(JSON.parse(options.body));return Promise.resolve({status:204});},
  });
  window.addEventListener=(name,run)=>callbacks[name]=run;
  runInContext(source,c);
  return {metrics:window.Spl3Metrics,batches,flush:()=>callbacks.pagehide?.()};
}
function events(b) {
  b.flush();
  return b.batches.flatMap(batch=>batch.events.map(e=>sanitizeEvent(e,batch.path,batch.test)));
}
test('solo records a single activation and converted visit but multiple files',()=>{
  const b=browser('customizer.html?analytics_test=1');
  for(const event of ['character_ready','outfit_edit','look_saved','photo_file_ready','edited_photo_file_ready','outfit_edit','photo_file_ready','edited_photo_file_ready'])
    b.metrics.core(event,{game:'spl3',format:'png'});
  const rows=events(b);
  assert(rows.every(r=>r.mode==='test'&&r.surface==='solo'));
  assert.deepEqual(rows.map(r=>r.event),['character_ready','outfit_edit','look_saved','photo_file_ready','edited_photo_file_ready','photo_file_ready']);
  assert.equal(new Set(rows.map(r=>r.operation_id)).size,rows.length);
});
test('portrait and scene stay separate; no sensitive fields or wrong formats',()=>{
  const p=browser('avatar-studio.html'), s=browser('scene-builder.html');
  p.metrics.core('outfit_edit',{game:'raiders'});
  p.metrics.core('photo_file_ready',{game:'raiders',format:'png',email:'private@example.test',outfit:{private:true}});
  for(const e of ['scene_second_character','scene_second_character','scene_saved','scene_saved','photo_file_ready'])
    s.metrics.core(e,{format:'jpeg'});
  assert.deepEqual(events(p).map(r=>[r.surface,r.event,r.email,r.outfit]),[['portrait','photo_file_ready',undefined,undefined]]);
  assert.deepEqual(events(s).map(r=>[r.surface,r.event]),[['scene','scene_second_character'],['scene','scene_saved'],['scene','photo_file_ready']]);
  const id=randomUUID();
  assert.equal(sanitizeEvent({event:'photo_file_ready',surface:'solo',operation_id:id,format:'jpeg'},prefix+'customizer.html'),null);
  assert.equal(sanitizeEvent({event:'scene_saved',surface:'scene',operation_id:'not-a-uuid'},prefix+'scene-builder.html'),null);
});
test('Splatoon 2 library labels and file readiness remain separate from failed downloads',()=>{
  const b=browser('library.html?game=spl2&section=clothing');const item={id:'asset-test',glbBytes:10};
  const preview=b.metrics.previewStart(item,'clothing');preview.ready();
  const download=b.metrics.downloadClick(item,'glb',preview,'spl2');download.ready();download.ready();
  const failed=b.metrics.downloadClick(item,'blend',preview,'spl2');failed.error('fetch');failed.ready();
  const rows=events(b);
  assert.equal(rows[0].section,'spl2:clothing');
  assert.deepEqual(rows.filter(r=>r.event==='download_file_ready').map(r=>[r.game,r.format]),[['spl2','glb']]);
  assert.deepEqual(rows.filter(r=>r.event==='download_error').map(r=>[r.game,r.format]),[['spl2','blend']]);
  assert.equal(rows.find(r=>r.event==='download_click').download_id,rows.find(r=>r.event==='download_file_ready').download_id);
});
test('local/preview origins never emit',()=>{
  const b=browser('customizer.html','http://localhost:8000/');
  assert.equal(b.metrics,undefined);assert.deepEqual(b.batches,[]);
});
test('the Worker handles an actual test request and keeps its event private',async()=>{
  const logged=[],original=console.log;console.log=r=>logged.push(r);
  try {
    const req=new Request('https://collector.invalid/events',{method:'POST',headers:{Origin:'https://caterrr.github.io','User-Agent':'Chrome'},body:JSON.stringify({path:prefix+'avatar-studio.html',test:true,events:[{event:'photo_file_ready',surface:'portrait',format:'png',operation_id:randomUUID(),email:'private@example.test',project:'secret'}]})});
    const response=await worker.fetch(req);
    assert.equal(response.status,204);
    assert.equal(logged.length,1);
    assert.equal(logged[0].mode,'test');
    assert.equal(logged[0].email,undefined);assert.equal(logged[0].project,undefined);
  } finally {console.log=original;}
});
