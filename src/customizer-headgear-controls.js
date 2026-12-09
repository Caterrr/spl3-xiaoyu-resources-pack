import {adjustmentModes,defaultAdjustment,hideEarsIndex,readHeadgearAdjustment,saveHeadgearAdjustment} from './customizer-headgear-adjustment.js?v=6d0f40c15ff3';
import {interfaceText} from './customizer-language.js?v=ea500d496393';

const englishLabels = {
  微调头饰:'Adjust headgear', 调整方式:'Adjustment mode',
  移动:'Move', 缩放:'Scale', 左右:'Left / right', 上下:'Up / down', 前后:'Back / forward',
  前后倾:'Tilt forward / back', 左右转:'Turn left / right', 左右倾:'Tilt side to side',
  大小:'Size', 数值:'Value', 恢复默认位置:'Reset placement',
};
const t = text => document.documentElement.lang==='en' && Object.hasOwn(englishLabels,text)
  ? englishLabels[text] : interfaceText(text);

export function mountHeadgearControls(list, style, onChange, onEdit) {
  const toolbar = document.createElement('div');
  toolbar.className = 'headgear-toolbar';
  toolbar.hidden = true;
  const toggle = button('微调头饰');
  toggle.className = 'headgear-edit';
  toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg><span></span>';
  const toggleIcon = toggle.querySelector('path');
  const toggleLabel = toggle.querySelector('span');
  function drawToggle(open) {
    toggleLabel.textContent = t(open ? '完成' : '微调头饰');
    toggleIcon.setAttribute('d',open ? 'm5 12 4 4L19 6' : 'M4 6h6m4 0h6M4 12h11m4 0h1M4 18h2m4 0h10M10 3v6m5 0v6m-9 0v6');
  }
  drawToggle(false);
  toggle.setAttribute('aria-controls','headgear-adjustment');
  toggle.setAttribute('aria-expanded','false');
  style.before(toolbar);
  toolbar.append(style,toggle);

  const panel = document.createElement('section');
  panel.className = 'headgear-adjustment';
  panel.id = 'headgear-adjustment';
  panel.hidden = true;
  panel.setAttribute('aria-label',t('微调头饰'));
  list.before(panel);
  const modes = document.createElement('div');
  modes.className = 'headgear-adjustment-modes';
  modes.setAttribute('role','group');
  modes.setAttribute('aria-label',t('调整方式'));
  panel.append(modes);

  let key = '', values = defaultAdjustment, open = false, mode = 0, previousScroll = 0;
  const scrollArea = list.closest('.outfit-scroll');
  const rows = [], sections = [];
  for (const {label,fields} of adjustmentModes) {
    const index = sections.length;
    const tab = button(label);
    tab.onclick = () => showMode(index);
    const content = document.createElement('div');
    modes.append(tab);
    panel.append(content);
    sections.push({tab,content});

    for (const field of fields) {
      const row = document.createElement('div');
      row.className = 'headgear-adjustment-row';
      const label = document.createElement('label');
      const slider = control('range',field,rows.length);
      const number = control('number',field,rows.length);
      label.htmlFor = slider.id;
      label.textContent = t(field.label);
      const value = document.createElement('div');
      value.className = 'headgear-adjustment-value';
      const unit = document.createElement('span');
      unit.textContent = field.unit;
      unit.setAttribute('aria-hidden','true');
      value.append(number,unit);
      const offset = rows.length;
      slider.oninput = () => updateValue(offset,slider.valueAsNumber);
      number.onchange = () => updateValue(offset,number.valueAsNumber);
      rows.push({slider,number});
      row.append(label,slider,value);
      content.append(row);
    }
  }
  const earLabel = document.createElement('label');
  earLabel.className = 'hair-gradient-toggle headgear-ear-toggle';
  const earText = document.createElement('span');
  earText.textContent = '隐藏耳朵';
  const ears = document.createElement('input');
  ears.type = 'checkbox';
  ears.setAttribute('role','switch');
  ears.onchange = () => updateValue(hideEarsIndex, Number(ears.checked));
  earLabel.append(earText,ears);
  const reset = button('恢复默认位置');
  reset.className = 'headgear-adjustment-reset';
  reset.onclick = () => {
    onChange(saveHeadgearAdjustment(key,[...defaultAdjustment.slice(0,hideEarsIndex),values[hideEarsIndex]]));
    sections[mode].tab.focus({preventScroll:true});
  };
  panel.append(earLabel,reset);

  function showMode(index) {
    mode = index;
    sections.forEach(({tab,content},i) => {
      tab.setAttribute('aria-pressed',String(i===mode));
      content.hidden = i!==mode;
    });
  }

  function setOpen(next) {
    if (next===open) return;
    if (next && scrollArea) previousScroll = scrollArea.scrollTop;
    open = next;
    list.hidden = open;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded',String(open));
    drawToggle(open);
    if (scrollArea) scrollArea.scrollTop = open ? 0 : previousScroll;
    onEdit?.(open);
  }
  toggle.onclick = () => setOpen(!open);

  function updateValue(index,value) {
    const next = [...values];
    next[index] = value;
    onChange(saveHeadgearAdjustment(key,next));
  }
  showMode(0);

  return {
    get editing() { return open; },
    close() { setOpen(false); },
    sync(nextKey,saved) {
      if (!nextKey) setOpen(false);
      if (key!==nextKey) {
        key = nextKey;
        showMode(0);
      }
      toolbar.hidden = !key;
      values = readHeadgearAdjustment(saved,key);
      rows.forEach(({slider,number},index) => { slider.value = number.value = values[index]; });
      ears.checked = values[hideEarsIndex] === 1;
      reset.disabled = rows.every((_,index) => values[index] === defaultAdjustment[index]);
    },
  };
}

function button(label) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = t(label);
  return element;
}

function control(type,field,index) {
  const input = document.createElement('input');
  input.type = type;
  input.min = field.min;
  input.max = field.max;
  input.step = field.step;
  const label = t(field.label) + ' (' + field.unit + ')';
  input.setAttribute('aria-label',type==='number' ? label + ' ' + t('数值') : label);
  input.id = 'headgear-' + type + '-' + index;
  return input;
}
