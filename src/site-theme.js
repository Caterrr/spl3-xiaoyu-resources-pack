(() => {
  const storageKey = 'ink-site-theme-v1';
  const presets = ['#ca2c8b', '#555097', '#c7ff35', '#7d3bec', '#ed35f9', '#81feff', '#f6008a'];
  const originalColor = '#ff5d1c';
  const previousPresets = {blue: '#6bc3ff', pink: '#ff88c2', mint: '#64ddb6', violet: '#b7a0ff'};
  const root = document.documentElement;
  const hex = /^#[0-9a-f]{6}$/i;
  let dialog, opener, picker, code, swatches;

  function read() {
    try { return localStorage.getItem(storageKey); }
    catch { return null; }
  }

  function toRGB(color) {
    return [1, 3, 5].map(i => Number.parseInt(color.slice(i, i + 2), 16));
  }

  function mix(from, to, amount) {
    return from.map((channel, i) => Math.round(channel + (to[i] - channel) * amount));
  }

  function toHex(rgb) {
    return '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('');
  }

  function luminance(rgb) {
    const linear = rgb.map(channel => {
      const value = channel / 255;
      return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    });
    return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
  }

  function readableAccent(rgb) {
    // Keep accent text readable on dark panels and selected rows.
    const white = [255, 255, 255];
    const minimum = (luminance([53, 53, 53]) + .05) * 4.5 - .05;
    let lightened = rgb;
    for (let amount = .05; luminance(lightened) < minimum; amount += .05) {
      lightened = mix(rgb, white, amount);
    }
    return lightened;
  }

  function apply(value, persist = false) {
    const previous = Object.hasOwn(previousPresets, value) ? previousPresets[value] : value;
    selection = hex.test(previous) ? previous.toLowerCase() : 'default';
    const color = selection === 'default' ? originalColor : selection;

    if (selection === 'default') {
      for (const name of ['accent', 'accent-fade', 'accent-hover', 'accent-ink', 'accent-text']) {
        root.style.removeProperty('--site-' + name);
      }
    } else {
      const rgb = toRGB(color);
      const lightInk = luminance(rgb) < .179;
      const hoverEdge = lightInk ? [0, 0, 0] : [255, 255, 255];
      root.style.setProperty('--site-accent', color);
      root.style.setProperty('--site-accent-fade', color + '30');
      root.style.setProperty('--site-accent-hover', toHex(mix(rgb, hoverEdge, .16)));
      root.style.setProperty('--site-accent-ink', lightInk ? '#fff' : '#000');
      root.style.setProperty('--site-accent-text', toHex(readableAccent(rgb)));
    }

    if (persist) {
      try { localStorage.setItem(storageKey, selection); }
      catch {}
    }
    if (!dialog) return;
    for (const button of swatches) {
      button.setAttribute('aria-pressed', String(button.dataset.preset === selection));
    }
    picker.value = color;
    code.value = color.toUpperCase();
    code.setCustomValidity('');
  }

  let selection = read();
  apply(selection);
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) apply(read());
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted) apply(read() ?? selection);
  });

  function createDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'site-theme-dialog';
    dialog.setAttribute('aria-labelledby', 'site-theme-title');
    dialog.innerHTML = `
      <header>
        <h2 id="site-theme-title">主题颜色</h2>
        <div class="theme-actions">
          <button type="button" class="theme-reset">恢复默认</button>
          <form method="dialog"><button class="theme-close" aria-label="关闭">×</button></form>
        </div>
      </header>
      <div class="theme-presets" role="group" aria-label="主题预设">
        ${presets.map(color => `<button type="button" data-preset="${color}" style="--swatch:${color}" aria-label="${color.toUpperCase()}"></button>`).join('')}
      </div>
      <div class="theme-custom">
        <label for="site-theme-color">自选颜色</label>
        <input id="site-theme-color" type="color">
        <input class="theme-code" type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="十六进制色号">
      </div>`;
    swatches = [...dialog.querySelectorAll('[data-preset]')];
    picker = dialog.querySelector('[type=color]');
    code = dialog.querySelector('.theme-code');
    for (const button of swatches) button.addEventListener('click', () => apply(button.dataset.preset, true));
    dialog.querySelector('.theme-reset').addEventListener('click', () => apply('default', true));
    picker.addEventListener('input', () => apply(picker.value, true));
    picker.addEventListener('change', () => apply(picker.value, true));
    code.addEventListener('input', () => {
      code.setCustomValidity('');
      const color = '#' + code.value.trim().replace(/^#/, '');
      if (hex.test(color)) apply(color, true);
    });
    code.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (!hex.test('#' + code.value.trim().replace(/^#/, ''))) {
        code.setCustomValidity('请输入六位十六进制色号。');
        code.reportValidity();
      }
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => opener?.focus({preventScroll: true}));
    document.body.append(dialog);
    apply(selection);
  }

  function show(trigger) {
    if (!dialog) createDialog();
    if (dialog.open) return;
    opener = trigger.closest('.game-menu').querySelector('.game-menu-trigger');
    dialog.showModal();
    (swatches.find(button => button.getAttribute('aria-pressed') === 'true') ?? picker).focus({preventScroll: true});
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-site-theme-open]');
    if (trigger) show(trigger);
  });
})();
