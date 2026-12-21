import {makeCatalogSearch,matchesCatalog} from './catalog-search.js';
import {weaponType, weaponTypeLabels} from './weapon-types.js';
import {frameWeaponPoster} from './weapon-poster.js';
import {Group} from 'three';
import {GLTFLoader} from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {loadModelFile} from './model-files.js';
import {loadWeaponSurfaces, attachWeaponTints, restoreWeaponTints} from './weapon-ink/character.mjs';
import {dispose, tint} from './customizer-core.js';
import displayNames from './weapon-display-names.js';
import {formAsset,resolveForm,selection,shapeWeapon,weaponControls,weaponFill,weaponKey} from './weapon-forms.js';

import {siteModelUrls} from './site-model-urls.mjs';
import {compatibleWeapon, poseClass, weaponHand} from './weapon-poses.js';
export {compatibleWeapon};
const games = {spl2:'喷2', spl3:'喷3', phantom:'秩序', raiders:'涂击队'};
const catalogs = new Map();
const assetBase = document.querySelector('meta[name=resource-base]')?.content || 'https://ink-armory-aisaka-1010.cater-dcy.chatgpt.site/';

export async function weaponEntry(key) {
  const [,game] = key.split('/');
  if (!Object.hasOwn(games, game)) return;
  return (await catalog(game)).find(item => item.key === key);
}
function catalog(game) {
  if (!catalogs.has(game)) {
    const url = new URL('./catalog/' + game + '/weapons.json', import.meta.url);
    catalogs.set(game, fetch(url, {cache:'no-cache'}).then(async response => {
      if (!response.ok) throw Error('武器目录加载失败');
      const {items} = await response.json();
      return items.map(entry => {
        const item = game === 'spl2' || entry.glb?.startsWith('./verified-downloads/') ? siteModelUrls(entry) : entry;
        const family = weaponType(item);
        return {...item, label:displayNames[game+'/'+item.name] || item.name, blend:new URL(item.blend,assetBase).href, glb:new URL(item.glb,assetBase).href,
          poster:item.poster && new URL(item.poster,assetBase).href,
          family, game, key:[family, game, item.id].join('/')};
      });
    }).catch(error => { catalogs.delete(game); throw error; }));
  }
  return catalogs.get(game);
}

// Paired GLBs retain the game's two meshes, plus translations for library display.
// Splatoon 3 groups its two instances. The other exporters bake the display translation
// onto each mesh, with the right-hand original placed at negative X.
export function weaponParts(scene, item) {
  if (item.family !== 'Maneuver') return [scene];
  if (item.game === 'spl3' || item.game === 'spl2') {
    const names = item.game === 'spl2' ? ['Spl2Weapon_R', 'Spl2Weapon_L'] : ['双枪实例_0', '双枪实例_1'];
    const pair = names.map(name => scene.getObjectByName(name));
    if (pair.some(part => !part)) throw Error('双枪组件缺失');
    for (const part of pair) part.position.set(0, 0, 0);
    return pair;
  }
  const pair = [new Group(), new Group()];
  for (const mesh of [...scene.children]) {
    const hand = mesh.position.x < 0 ? 0 : 1;
    mesh.position.set(0, 0, 0);
    pair[hand].add(mesh);
  }
  if (pair.some(part => !part.children.length)) {
    scene.add(...pair);
    throw Error('双枪组件缺失');
  }
  return pair;
}

export function createWeaponMount() {
  let controller, holder, currentKey = '', currentForm, currentHand = '', parts = [], bindings = [];
  function preview(color) {
    if (bindings.length) tint(bindings, color);
  }
  function setInk(key, ink) {
    // Independent bindings must not be recolored by hair/character edits.
    if (bindings.length && Boolean(selection(currentKey).ink) !== Boolean(ink)) {
      if (ink) holder.tints = holder.tints.filter(entry => !bindings.includes(entry));
      else holder.tints.push(...bindings);
    }
    currentKey = key;
    preview(ink || holder.state.color);
  }
  function discard() {
    if (bindings.length) {
      const removed = new Set(bindings);
      holder.tints = holder.tints.filter(entry => !removed.has(entry));
      restoreWeaponTints(bindings);
      bindings = [];
    }
    holder = undefined;
    currentKey = '';
    currentForm = undefined;
    currentHand = '';
    const discarded = new Group();
    for (const part of parts) discarded.add(part);
    dispose(discarded);
    parts = [];
  }
  function clear() {
    controller?.abort();
    controller = undefined;
    discard();
  }
  async function set(model, pose, key) {
    key = compatibleWeapon(pose, key);
    controller?.abort();
    if (!model || !key) { clear(); return; }
    const choice=selection(key), form=resolveForm(choice.id,choice.form,pose);
    const hand = weaponHand(pose);
    const previous = selection(currentKey);
    if (model === holder && previous.key === choice.key && previous.light === choice.light &&
        form === currentForm && hand === currentHand && parts.length) {
      setInk(key, choice.ink);
      return;
    }
    if (model !== holder) discard();
    const request = controller = new AbortController();
    const item = await weaponEntry(choice.key);
    if (request.signal.aborted) return;
    if (!item) throw Error('武器不存在');
    const asset = formAsset(item,form);
    const source = await loadModelFile(asset,'glb',{signal:request.signal});
    const blob = await shapeWeapon(source,item,form);
    const surfaces = await loadWeaponSurfaces(asset, blob, request.signal);
    if (request.signal.aborted) return;
    const data = await blob.arrayBuffer();
    const gltf = await new GLTFLoader().parseAsync(data, '');
    const {scene} = gltf;
    if (request.signal.aborted) { dispose(scene); return; }
    try {
      weaponFill(scene,choice.light);
      if (asset.surfaceProfile === 'spl3-showcase') {
        const {applyShowcase} = await import('./showcase.mjs');
        await applyShowcase(scene, data, request.signal);
        if (request.signal.aborted) { dispose(scene); return; }
      }
      const hands = item.family === 'Maneuver' ? ['R','L'] : [hand];
      const sockets = hands.map(hand => model.rig.getObjectByName('Weapon_' + hand));
      if (sockets.some(socket => !socket)) throw Error('角色武器挂点缺失');
      const tints = attachWeaponTints(gltf, surfaces);
      const next = weaponParts(scene, item);
      // In the dualie pose the left palm closes along the opposite local Y/Z
      // axes. The paired model already supplies the left-hand mesh.
      if (hands.length === 2) next[1].rotateX(Math.PI);
      discard();
      parts = next;
      parts.forEach((part, i) => sockets[i].add(part));
      model.character.updateMatrixWorld(true);
      holder = model;
      currentForm = form;
      currentHand = hand;
      bindings = tints;
      if (!choice.ink) model.tints.push(...tints);
      setInk(key, choice.ink);
      controller = undefined;
    } catch (error) {
      dispose(scene);
      throw error;
    }
  }
  return {set, clear, preview, get equipped() { return currentKey; }};
}

export function setupWeaponPicker(panel, onChoose, {filter, color, preview}) {
  const picker = panel.querySelector('.weapon-picker');
  const trigger = panel.querySelector('.weapon-open');
  const back = picker.querySelector('.weapon-back');
  const title = picker.querySelector('.weapon-title');
  const remove = picker.querySelector('.weapon-remove');
  const sources = picker.querySelector('.weapon-sources');
  const grid = picker.querySelector('.weapon-grid');
  let pose, family, selected = '', game = '', busy = false, revision = 0;
  const search=makeCatalogSearch({label:'搜索武器',changed:draw});
  grid.before(search.wrapper,search.status);

  function highlight() {
    remove.disabled = !selected;
    for (const button of grid.querySelectorAll('button[data-weapon]')) {
      const active = button.dataset.weapon === selection(selected).key;
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-busy', String(active && busy));
    }
  }

  function choice(item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.weapon = item.key;
    button.setAttribute('aria-label', item.label);
    const img = new Image(128,128);
    img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    img.onerror = () => { img.style.visibility = 'hidden'; };
    if (item.poster) {
      frameWeaponPoster(img,item.poster);
      img.src = item.poster;
    }
    const caption = document.createElement('span');
    caption.textContent = item.label;
    button.append(img, caption);
    button.onclick = () => { if (selection(selected).key !== item.key) onChoose(item.key); };
    return button;
  }

  async function draw() {
    const ticket = ++revision;
    for (const source of sources.children)
      source.setAttribute('aria-pressed', String(source.dataset.source === game));
    grid.scrollTop = 0;
    grid.textContent = '正在加载武器…';
    try {
      const items = await catalog(game);
      if (ticket !== revision) return;
      const choices = items.filter(item => item.family === family && matchesCatalog(search.query(),item.label,item.name,item.id,item.source));
      search.report(choices.length);
      grid.replaceChildren(...choices.map(choice));
      if (!choices.length&&!search.query()) grid.textContent = '这个来源暂无同类武器';
      highlight();
    } catch {
      if (ticket !== revision) return;
      const retry = document.createElement('button');
      retry.type = 'button'; retry.textContent = '重新加载武器'; retry.onclick = draw;
      grid.replaceChildren(retry);
    }
  }

  for (const [source,label] of Object.entries(games)) {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.source = source; button.textContent = label;
    button.onclick = () => {
      if (game === source) return;
      game = source; draw();
    };
    sources.append(button);
  }
  remove.onclick = () => onChoose('');
  // Keep the controls accessible with either the pose list or the weapon grid open.
  let tools,shown;
  function controls(){
    const value=selection(selected), hex=color();
    filter(value.key);
    const signature=weaponKey({...value,ink:''})+'/'+resolveForm(value.id,value.form,pose);
    if(shown===signature){tools?.syncInk(hex,value.ink);return;}
    shown=signature;tools?.remove();tools=null;
    if(!selected)return;
    tools=weaponControls(value.id,value,patch=>onChoose(weaponKey({...selection(selected),...patch})),
      {held:true,item:weaponEntry(value.key),pose,color:hex,preview});
    if(picker.hidden)panel.querySelector('.pose-tools').after(tools);
    else sources.after(tools);
  }
  function display(open) {
    panel.classList.toggle('choosing-weapon', open);
    trigger.hidden = !family || open;
    trigger.setAttribute('aria-expanded', String(open));
    picker.hidden = !open;
    if(selected&&tools)(open?sources:panel.querySelector('.pose-tools')).after(tools);
  }
  trigger.onclick = () => {
    if (!family) return;
    game = selected.split('/')[1] || game;
    title.textContent = weaponTypeLabels.get(family);
    search.reset();
    display(true);
    draw();
    if (matchMedia('(max-width:760px)').matches && grid.getBoundingClientRect().top > innerHeight-100)
      back.scrollIntoView({block:'start'});
    back.focus({preventScroll:true});
  };
  back.onclick = () => {
    ++revision;
    display(false);
    trigger.focus({preventScroll:true});
    if (matchMedia('(max-width:760px)').matches) trigger.scrollIntoView({block:'nearest'});
  };
  return function show(id, key, loading = false) {
    busy = loading;
    const next = poseClass(id);
    const changed = id !== pose;
    const previousWeapon = selected;
    pose = id;
    selected = compatibleWeapon(pose, key);
    controls();
    if (Boolean(selected) !== Boolean(previousWeapon)) {
      trigger.textContent = selected ? '换武器' : '选武器';
    }
    const source = ((changed || selected !== previousWeapon) && selected.split('/')[1]) || game ||
      (document.documentElement.dataset.game === 'raiders' ? 'raiders' : 'spl3');
    const redraw = family !== next || game !== source;
    family = next;
    game = source;
    if (changed || !family) {
      const moveFocus = !picker.hidden && picker.contains(document.activeElement);
      ++revision;
      display(false);
      if (moveFocus) {
        const category = panel.querySelector('button.site-select.pose-category, select.pose-category:not(.site-select-source)');
        (family ? trigger : category)?.focus({preventScroll:true});
      }
    } else if (redraw && !picker.hidden) {
      draw();
    }
    highlight();
  };
}
