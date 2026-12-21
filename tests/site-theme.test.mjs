import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {cpSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {versionAssets} from '../scripts/version-assets.mjs';
import {installSceneNavigation} from '../scripts/scene-navigation.mjs';

const src = new URL('../src/',import.meta.url);
const read = path => readFileSync(new URL(path,src),'utf8');
const folders = ['', 'studio-preview/', 'scene-builder/', 'guestbook/', 'weapon-ink/'];
const key = 'ink-site-theme-v1';

function theme(initial) {
  const values = new Map([[key,initial]]);
  const style = new Map();
  const changes = [];
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), {
    documentElement:{style:{setProperty:(name,value) => style.set(name,value)}}
  });
  const localStorage = {getItem:k => values.get(k) ?? null,setItem:(k,v) => values.set(k,v)};
  window.addEventListener('site-theme-change', e => changes.push([e.detail.color,style.get('--site-accent')]));
  runInNewContext(read('site-theme.js'), {document,window,localStorage,CustomEvent});
  const send = (type,fields) => window.dispatchEvent(Object.assign(new Event(type),fields));
  return {style,changes,values,send};
}

test('theme sync applies the complete palette before notifying canvas controls', () => {
  const {style,changes,values,send} = theme('blue');
  assert.equal(style.get('--site-accent'),'#6bc3ff');
  for(const [color,ink] of [['#FFFFFF','#000'],['#10001A','#fff'],['#33abce','#000']]){
    values.set(key,color);
    send('storage',{key});
    const normalized = color.toLowerCase();
    assert.deepEqual(changes.at(-1),[normalized,normalized]);
    assert.equal(style.get('--site-accent-ink'),ink);
    assert.equal(style.get('--site-accent-fade'),normalized+'30');
    assert.match(style.get('--site-accent-hover'),/^#[a-f0-9]{6}$/);
    assert.match(style.get('--site-accent-text'),/^#[a-f0-9]{6}$/);
    if(color==='#10001A') assert.notEqual(style.get('--site-accent-text'),normalized);
  }
  send('storage',{key});
  send('storage',{key:'ignored'});
  assert.equal(changes.length,4);
});

test('history restoration and clearing storage use the active theme or the default', () => {
  const {style,values,send} = theme('#123456');
  values.set(key,'#654321');
  send('pageshow',{persisted:true});
  assert.equal(style.get('--site-accent'),'#654321');
  values.clear();
  send('pageshow',{persisted:true});
  const fallback = theme().style.get('--site-accent');
  assert.equal(style.get('--site-accent'),fallback);
  assert.equal(theme('invalid').style.get('--site-accent'),fallback);
  values.set(key,'#112233');
  send('storage',{key});
  values.clear();
  send('storage',{key:null});
  assert.equal(style.get('--site-accent'),fallback);
});

test('shared controls use the site palette and no page overrides the accent', () => {
  const css = read('site-theme.css');
  assert.match(css,/--accent:\s*var\(--site-accent\)/);
  assert.match(css,/--site-accent-surface:[^;]*var\(--site-accent\)/);
  const underline=read('site-navigation.css').split('}').find(rule=>rule.includes('scaleX(var(--nav-scale))'));
  assert.match(underline,/background(?:-color)?:\s*var\(--site-accent\)/);
  const defaultColor = theme().style.get('--site-accent');
  for (const folder of folders) for (const name of readdirSync(new URL(folder,src))) {
    const file=folder+name;
    if(!file.endsWith('.css') || file==='site-theme.css')continue;
    const source=read(file);
    assert.ok(!source.toLowerCase().includes(defaultColor),file);
    assert.doesNotMatch(source,/--(?:site-)?accent\s*:|#(?:30211a|30231d|33241e|2a1c16|8cffff)\b/i,file);
  }
});

test('built pages and nested imports get content hashes including after a renderer change', t => {
  const dir = mkdtempSync(join(tmpdir(),'ink-theme-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file = name => join(dir,name);
  const load = name => readFileSync(file(name),'utf8');
  const hash = name => createHash('sha256').update(load(name)).digest('hex').slice(0,12);
  // Exercise the real page graph without copying model binaries.
  cpSync(new URL('catalog/',src),file('catalog'),{recursive:true});
  for (const folder of [...folders,'assets/','assets/backgrounds/nso/','assets/spl2-solo/','rig/','vendor/']) {
    for (const entry of readdirSync(new URL(folder,src),{withFileTypes:true})) {
      if(entry.isFile() && /\.(css|html|m?js|json|ico|webp|png|blend\.gz)$/.test(entry.name)){
        const name = folder+entry.name;
        cpSync(new URL(name,src),file(name));
      }
    }
  }
  installSceneNavigation(dir);
  versionAssets(dir);
  for (const page of ['index.html','shared-look.html','scene-builder.html','customizer.html','studio-preview/index.html']) {
    for(const asset of ['site-theme.js','site-theme.css','account.css']) {
      assert.ok(load(page).includes(asset+'?v='+hash(asset)),page+' '+asset);
    }
  }
  for (const page of ['index.html','library.html','scene-builder.html','customizer.html','studio-preview/customizer.html']) {
    for (const asset of ['site-navigation.css','site-navigation.js']) {
      assert.ok(load(page).includes(asset+'?v='+hash(asset)),page+' '+asset);
    }
  }
  assert.ok(load('customizer-credit.js').includes('credit-scatter.js?v='+hash('credit-scatter.js')));
  assert.ok(load('scene-builder/credit.mjs').includes('customizer-credit.js?v='+hash('customizer-credit.js')));
  assert.ok(load('background-presets.mjs').includes('catalog.json?v='+hash('assets/backgrounds/nso/catalog.json')));
  const entry = 'scene-builder/studio.mjs';
  const render = 'scene-builder/render.mjs';
  const before = hash(entry);
  writeFileSync(file(render),load(render)+'\n// new renderer\n');
  versionAssets(dir);
  assert.notEqual(hash(entry),before);
  assert.ok(load(entry).includes('render.mjs?v='+hash(render)));
  assert.ok(load('scene-builder/weapons.mjs').includes('render.mjs?v='+hash(render)));
  assert.ok(load('scene-builder.html').includes(entry+'?v='+hash(entry)));
});
