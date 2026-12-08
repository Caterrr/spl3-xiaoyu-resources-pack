import {interfaceText} from './customizer-language.js?v=8c229722443c';

export function bindColorInput(picker, hex, select) {
  picker.addEventListener('input', () => select(picker.value));
  function applyHex() {
    const color = hex.value.trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(color)) return false;
    select(color);
    return true;
  }
  hex.addEventListener('input', () => {
    hex.setCustomValidity('');
    applyHex();
  });
  hex.addEventListener('change', () => {
    if (!applyHex()) {
      hex.setCustomValidity(interfaceText('请输入 # 加六位颜色值，例如 ') + picker.value);
      hex.reportValidity();
    }
  });
}

export function inkChanged(before, after) {
  return before.color !== after.color || before.hairTipColor !== after.hairTipColor ||
    before.hairGradientStart !== after.hairGradientStart || before.hairGradientLength !== after.hairGradientLength;
}

export function mountHairGradient(container, change) {
  const toggle = container.querySelector('[type=checkbox]');
  const picker = container.querySelector('[type=color]');
  const tip = container.querySelector('#hair-tip');
  const hex = tip.querySelector('input[type=text]');
  const ranges = container.querySelector('.hair-gradient-ranges');
  const start = ranges.querySelector('#hair-gradient-start');
  const length = ranges.querySelector('#hair-gradient-length');
  let lastTip = '', lengthBeforeDrag;
  toggle.addEventListener('change', () => change({hairTipColor:toggle.checked ? picker.value : ''}));
  bindColorInput(picker, hex, color => {
    if (color !== lastTip) change({hairTipColor:color});
  });
  start.addEventListener('input', () => {
    // Dragging back from the tip within one gesture restores the original span.
    lengthBeforeDrag ??= length.valueAsNumber;
    change({hairGradientStart:start.valueAsNumber, hairGradientLength:lengthBeforeDrag});
  });
  for (const event of ['change','blur','pointercancel']) {
    start.addEventListener(event, () => {lengthBeforeDrag = undefined;});
  }
  length.addEventListener('input', () => change({hairGradientLength:length.valueAsNumber}));

  function showPercent(slider, value) {
    slider.value = value;
    const text = value + '%';
    slider.nextElementSibling.textContent = text;
    slider.setAttribute('aria-valuetext', text);
  }
  return (state, visible = true) => {
    container.hidden = !visible;
    if (state.hairTipColor) lastTip = state.hairTipColor;
    toggle.checked = Boolean(state.hairTipColor);
    ranges.hidden = tip.hidden = !toggle.checked;
    const maxLength = 100 - state.hairGradientStart;
    length.max = maxLength;
    length.disabled = maxLength === 0;
    showPercent(start, state.hairGradientStart);
    showPercent(length, state.hairGradientLength);
    // Choose a visibly different first tip, and remember a hand-picked tip across toggles.
    const base = parseInt(state.color.slice(1), 16);
    picker.value = lastTip || ((base & 255) > (base >> 16) ? '#ff9060' : '#7459ff');
    hex.value = picker.value;
    hex.setCustomValidity('');
    ranges.style.setProperty('--length-fill', (maxLength ? 100 * state.hairGradientLength / maxLength : 0) + '%');
    ranges.style.setProperty('--hair-root', state.color);
    ranges.style.setProperty('--hair-tip', picker.value);
    ranges.style.setProperty('--hair-start', state.hairGradientStart + '%');
    ranges.style.setProperty('--hair-end', (state.hairGradientStart + state.hairGradientLength) + '%');
  };
}
