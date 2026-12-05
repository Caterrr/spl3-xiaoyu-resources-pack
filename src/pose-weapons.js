import {frameWeaponPoster} from './weapon-poster.js?v=4a9077c8a383';
import {Group} from 'three';
import {GLTFLoader} from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {loadModelFile} from './model-files.js?v=a8179dcb47a1';
import {loadWeaponSurfaces, attachWeaponTints} from './weapon-ink/character.mjs?v=4fab2ea0634f';
import {dispose, tint} from './customizer-core.js?v=a71dcf08b5b7';
import displayNames from './weapon-display-names.js?v=64ab2533d74d';

const classes = {Blst:'Blaster', Brsh:'Brush', Chrg:'Charger', Mnvr:'Maneuver', Rllr:'Roller',
  Sber:'Saber', Shlt:'Shelter', Shtr:'Shooter', Slsh:'Slosher', Spnr:'Spinner', Strn:'Stringer'};
const games = {spl3:'喷3', phantom:'秩序', raiders:'涂击队'};
const catalogs = new Map();
const assetBase = document.querySelector('meta[name=resource-base]')?.content || 'https://ink-armory-aisaka-1010.cater-dcy.chatgpt.site/';

function poseClass(pose) {
  const match = /^Emote_Win_([A-Z][a-z]{3})[A-Za-z]*\d+_EdWait$/.exec(pose);
  return match ? classes[match[1]] : undefined;
}
export function compatibleWeapon(pose, key) {
  return typeof key === 'string' && key.split('/')[0] === poseClass(pose) ? key : '';
}
function catalog(game) {
  if (!catalogs.has(game)) {
    const url = new URL('./catalog/' + game + '/weapons.json', import.meta.url);
    catalogs.set(game, fetch(url).then(async response => {
      if (!response.ok) throw Error('武器目录加载失败');
      const {items} = await response.json();
      return items.map(item => {
        const modelName = (item.source || item.name).replace(/^WmnG?_/, '');
        const family = modelName.startsWith('Roller_Brush') ? 'Brush' : modelName.split('_')[0];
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
  if (item.game === 'spl3') {
    const pair = [0, 1].map(i => scene.getObjectByName('双枪实例_' + i));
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
  let controller, holder, currentKey = '', parts = [], bindings = [];
  function discard() {
    if (bindings.length) {
      const removed = new Set(bindings);
      holder.tints = holder.tints.filter(entry => !removed.has(entry));
      for (const {material,original} of bindings) {
        material.map.dispose();
        material.map = original;
      }
      bindings = [];
    }
    holder = undefined;
    currentKey = '';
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
    if (model === holder && key === currentKey && parts.length) return;
    if (model !== holder) discard();
    const request = controller = new AbortController();
    const [, game] = key.split('/');
    if (!Object.hasOwn(games, game)) throw Error('武器来源无效');
    const items = await catalog(game);
    if (request.signal.aborted) return;
    const item = items.find(item => item.key === key);
    if (!item) throw Error('武器不存在');
    const blob = await loadModelFile(item, 'glb', {signal:request.signal});
    const surfaces = await loadWeaponSurfaces(item, blob, request.signal);
    if (request.signal.aborted) return;
    const gltf = await new GLTFLoader().parseAsync(await blob.arrayBuffer(), '');
    const {scene} = gltf;
    if (request.signal.aborted) { dispose(scene); return; }
    try {
      const hands = item.family === 'Maneuver' ? ['R','L'] : ['R'];
      const sockets = hands.map(hand => model.rig.getObjectByName('Weapon_' + hand));
      if (sockets.some(socket => !socket)) throw Error('角色武器挂点缺失');
      const tints = attachWeaponTints(gltf, surfaces);
      tint(tints, model.state.color);
      const next = weaponParts(scene, item);
      // In the dualie pose the left palm closes along the opposite local Y/Z
      // axes. The paired model already supplies the left-hand mesh.
      if (hands.length === 2) next[1].rotateX(Math.PI);
      discard();
      parts = next;
      parts.forEach((part, i) => sockets[i].add(part));
      model.character.updateMatrixWorld(true);
      holder = model;
      currentKey = key;
      bindings = tints;
      model.tints.push(...tints);
    } catch (error) { dispose(scene); throw error; }
  }
  return {set, clear, get equipped() { return currentKey; }};
}

const familyLabels = {Blaster:'爆破枪', Brush:'笔刷', Charger:'蓄力狙击枪', Maneuver:'双枪',
  Roller:'滚筒', Saber:'刮水刀', Shelter:'伞', Shooter:'射击枪', Slosher:'泼桶', Spinner:'旋转枪', Stringer:'猎鱼弓'};

export function setupWeaponPicker(panel, onChoose) {
  const picker = panel.querySelector('.weapon-picker');
  const trigger = panel.querySelector('.weapon-open');
  const back = picker.querySelector('.weapon-back');
  const title = picker.querySelector('.weapon-title');
  const remove = picker.querySelector('.weapon-remove');
  const sources = picker.querySelector('.weapon-sources');
  const grid = picker.querySelector('.weapon-grid');
  let pose, family, selected = '', game = '', busy = false, revision = 0;

  function highlight() {
    remove.disabled = !selected;
    for (const button of grid.querySelectorAll('button[data-weapon]')) {
      const active = button.dataset.weapon === selected;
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
    button.onclick = () => { if (selected !== item.key) onChoose(item.key); };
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
      const choices = items.filter(item => item.family === family);
      grid.replaceChildren(...choices.map(choice));
      if (!choices.length) grid.textContent = '这个来源暂无同类武器';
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
  function display(open) {
    panel.classList.toggle('choosing-weapon', open);
    trigger.hidden = !family || open;
    trigger.setAttribute('aria-expanded', String(open));
    picker.hidden = !open;
  }
  trigger.onclick = () => {
    if (!family) return;
    game = selected.split('/')[1] || game;
    title.textContent = panel.querySelector('.pose-list [aria-pressed="true"] .pose-caption')?.textContent || familyLabels[family];
    display(true);
    draw();
    back.focus({preventScroll:true});
  };
  back.onclick = () => {
    ++revision;
    display(false);
    trigger.focus({preventScroll:true});
  };
  return function show(id, key, loading = false) {
    busy = loading;
    const next = poseClass(id);
    const changed = id !== pose;
    const previousWeapon = selected;
    pose = id;
    selected = compatibleWeapon(pose, key);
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
      if (moveFocus) (family ? trigger : panel.querySelector('.pose-category')).focus({preventScroll:true});
    } else if (redraw && !picker.hidden) {
      draw();
    }
    highlight();
  };
}
