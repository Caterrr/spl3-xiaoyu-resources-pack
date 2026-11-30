import {Group} from 'three';
import {GLTFLoader} from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {loadModelFile} from './model-files.js?v=a8179dcb47a1';
import {dispose} from './customizer-core.js?v=29bd5c9b69f2';
import {loadingFailure} from './loading-failure.js?v=69a02a24ac31';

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
        return {...item, glb:new URL(item.glb,assetBase).href,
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
  let controller, holder, currentKey = '', parts = [];
  function clear() {
    controller?.abort();
    controller = holder = undefined;
    currentKey = '';
    const discarded = new Group();
    for (const part of parts) discarded.add(part);
    dispose(discarded);
    parts = [];
  }
  async function set(model, pose, key) {
    key = compatibleWeapon(pose, key);
    if (model === holder && key === currentKey && parts.length) return;
    clear();
    if (!model || !key) return;
    const request = controller = new AbortController();
    const [, game] = key.split('/');
    if (!Object.hasOwn(games, game)) throw Error('武器来源无效');
    const items = await catalog(game);
    if (request.signal.aborted) return;
    const item = items.find(item => item.key === key);
    if (!item) throw Error('武器不存在');
    const blob = await loadModelFile(item, 'glb', {signal:request.signal});
    const {scene} = await new GLTFLoader().parseAsync(await blob.arrayBuffer(), '');
    if (request.signal.aborted) { dispose(scene); return; }
    try {
      const hands = item.family === 'Maneuver' ? ['R','L'] : ['R'];
      const sockets = hands.map(hand => model.rig.getObjectByName('Weapon_' + hand));
      if (sockets.some(socket => !socket)) throw Error('角色武器挂点缺失');
      parts = weaponParts(scene, item);
      parts.forEach((part, i) => sockets[i].add(part));
      model.character.updateMatrixWorld(true);
      holder = model;
      currentKey = key;
    } catch (error) { dispose(scene); throw error; }
  }
  return {set, clear};
}

export function setupWeaponPicker(panel, onChoose) {
  const picker = panel.querySelector('.weapon-picker');
  const summary = picker.querySelector('summary');
  const options = picker.querySelector('.weapon-options');
  let family, selected = '', generation = 0;
  function selection() {
    let active;
    for (const button of options.querySelectorAll('button[data-weapon]')) {
      const pressed = button.dataset.weapon === selected;
      button.setAttribute('aria-pressed', String(pressed));
      if (pressed) active = button;
    }
    summary.textContent = '武器 · ' + (active?.title || '未装备');
  }
  async function draw() {
    const version = ++generation;
    options.textContent = '正在加载武器…';
    const groups = await Promise.allSettled(Object.keys(games).map(catalog));
    if (version !== generation) return;
    options.replaceChildren();
    function choice(key, name, poster) {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.weapon = key; button.title = name;
      button.setAttribute('aria-label', name);
      if (poster) {
        const img = new Image(64, 64);
        img.alt = ''; img.loading = 'lazy'; img.src = poster; button.append(img);
        img.onerror = () => { button.textContent = name; };
      } else button.textContent = name;
      button.onclick = () => { picker.open = false; summary.focus(); onChoose(key); };
      return button;
    }
    options.append(choice('', '未装备'));
    for (const [i, group] of groups.entries()) {
      if (group.status !== 'fulfilled') continue;
      const items = group.value.filter(item => item.family === family);
      if (!items.length) continue;
      const heading = document.createElement('strong');
      heading.textContent = Object.values(games)[i];
      const grid = document.createElement('div');
      grid.className = 'weapon-grid';
      grid.append(...items.map(item => choice(item.key, item.name.replace(/^WmnG?_/, ''), item.poster)));
      options.append(heading, grid);
    }
    if (groups.some(group => group.status === 'rejected')) {
      const retry = document.createElement('button');
      retry.type = 'button'; retry.textContent = '重新加载武器目录';
      retry.title = loadingFailure('部分武器目录加载失败。');
      retry.onclick = draw; options.append(retry);
    }
    selection();
  }
  return function show(pose, key) {
    const next = poseClass(pose);
    picker.hidden = !next;
    selected = compatibleWeapon(pose, key);
    if (family !== next) {
      family = next;
      picker.open = false;
      ++generation;
      if (family) draw();
      else options.replaceChildren();
    }
    selection();
  };
}
