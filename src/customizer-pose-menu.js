import {currentWeapon, groupPoses, poseCaption, poseGroups} from './weapon-poses.js';
import {poseThumbnail} from './pose-thumbnails.js';

const favorites = ['rest', 'stand', 'crouch', 'Emote_WaveHands_EdWait', 'Emote_BlowKiss_EdWait',
  'Emote_SittingCrossedLegs_EdWait', 'Wait_Plaza_LeanWall00', 'win15'];

export function setupPosePanel(panel, poses, onChoose, {includeRest = true} = {}) {
  const viewport = panel.querySelector('.pose-list');
  const list = document.createElement('div');
  list.className = 'pose-grid';
  viewport.replaceChildren(list);
  const category = panel.querySelector('.pose-category');
  const records = new Map(poses.map(pose => [pose.id, pose]));
  if (includeRest) records.set('rest', {id: 'rest', label: '初始姿势', group: ''});
  const common = favorites.map(id => records.get(id)).filter(Boolean);
  category.replaceChildren(new Option('常用姿势', ''));
  for (const group of poseGroups(poses)) category.add(new Option(group, group));
  let weapon = '';
  const current = new Option(currentWeapon, currentWeapon);
  function setWeapon(key) {
    if (key === weapon) return;
    const focused = list.contains(document.activeElement);
    weapon = key;
    if (key) {
      if (!current.parentElement) category.add(current, 1);
      category.value = currentWeapon;
    } else {
      if (category.value === currentWeapon) category.value = records.get(selected)?.group || '';
      current.remove();
    }
    draw();
    if (focused) list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }

  let selected = includeRest ? 'rest' : 'stand';

  function draw() {
    const items = category.value ? groupPoses(poses, category.value, weapon) : common;
    const fragment = document.createDocumentFragment();
    for (const pose of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.pose = pose.id;
      button.title = poseCaption(pose, category.value);
      button.setAttribute('aria-pressed', String(pose.id === selected));
      const art = poseThumbnail(pose.id);
      if (art) button.append(art);
      const caption = document.createElement('span');
      caption.className = 'pose-caption';
      caption.textContent = button.title;
      button.append(caption);
      fragment.append(button);
    }
    list.replaceChildren(fragment);
    viewport.scrollTop = 0;
  }

  function showSelected() {
    const button = list.querySelector('[aria-pressed="true"]');
    if (!button?.getClientRects().length) return;
    const row = button.getBoundingClientRect(), box = viewport.getBoundingClientRect();
    if (row.top < box.top) viewport.scrollTop += row.top - box.top;
    else if (row.bottom > box.bottom) viewport.scrollTop += row.bottom - box.bottom;
  }

  function select(id, reveal = false) {
    if (!records.has(id)) return;
    selected = id;
    if (reveal && !Array.from(list.children).some(button => button.dataset.pose === id)) {
      category.value = records.get(id).group;
      draw();
    } else {
      for (const button of list.children) button.setAttribute('aria-pressed', String(button.dataset.pose === id));
    }
    if (reveal) showSelected();
  }

  function navigate(event) {
    const button = event.target.closest('button[data-pose]');
    if (!button) return;
    const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
    const steps = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns};
    if (!(event.key in steps)) return;
    const buttons = Array.from(list.children);
    const next = Math.max(0, Math.min(buttons.length - 1, buttons.indexOf(button) + steps[event.key]));
    event.preventDefault();
    buttons[next].focus();
  }

  const listeners = new AbortController();
  category.addEventListener('change', draw, {signal: listeners.signal});
  list.addEventListener('keydown', navigate, {signal: listeners.signal});
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-pose]');
    if (button) {
      const pose = records.get(button.dataset.pose);
      onChoose(pose.id, pose.weapon);
    }
  }, {signal: listeners.signal});
  draw();
  return {
    select, showSelected, setWeapon,
    randomChoices() {
      return category.value === currentWeapon ? groupPoses(poses, currentWeapon, weapon) : poses;
    },
    reset() { weapon = ''; current.remove(); selected = includeRest ? 'rest' : 'stand'; category.value = ''; draw(); },
    destroy() { listeners.abort(); }
  };
}
