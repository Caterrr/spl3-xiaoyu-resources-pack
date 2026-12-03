(() => {
  const storageKey = 'ink-site-theme-v1';
  const presets = [
    {id: 'default', label: '默认橙', color: '#ff5d1c'},
    {id: 'blue', label: '深海蓝', color: '#6bc3ff'},
    {id: 'pink', label: '霓虹粉', color: '#ff88c2'},
    {id: 'mint', label: '薄荷绿', color: '#64ddb6'},
    {id: 'violet', label: '暮色紫', color: '#b7a0ff'}
  ];
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const originalMetaColor = meta?.content;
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
    selection = value;
    const preset = presets.find(choice => choice.id === value);
    const custom = !preset && hex.test(value);
    const color = custom ? value.toLowerCase() : (preset ?? presets[0]).color;

    if (custom || (preset && preset.id !== 'default')) {
      const rgb = toRGB(color);
      const accent = readableAccent(rgb);
      const background = toHex(mix([15, 15, 15], rgb, .085));
      root.style.setProperty('--site-accent', toHex(accent));
      root.style.setProperty('--site-accent-fade', toHex(accent) + '30');
      root.style.setProperty('--site-accent-hover', toHex(mix(accent, [255, 255, 255], .16)));
      root.style.setProperty('--site-bg', background);
      root.style.setProperty('--site-panel', toHex(mix([26, 26, 26], rgb, .06)));
      root.style.setProperty('--site-selection', toHex(mix([29, 29, 29], rgb, .11)));
      if (meta) meta.content = background;
    } else {
      for (const name of ['accent', 'accent-fade', 'accent-hover', 'bg', 'panel', 'selection']) {
        root.style.removeProperty('--site-' + name);
      }
      if (meta) meta.content = originalMetaColor;
    }

    if (persist) {
      try { localStorage.setItem(storageKey, custom ? color : (preset ?? presets[0]).id); }
      catch {}
    }
    if (!dialog) return;
    swatches.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(!custom && (preset ?? presets[0]) === presets[i]));
    });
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
        <form method="dialog"><button class="theme-close" aria-label="关闭">×</button></form>
      </header>
      <div class="theme-presets" role="group" aria-label="主题预设">
        ${presets.map(({id, label, color}) => `<button type="button" data-preset="${id}" style="--swatch:${color}"><span>${label}</span></button>`).join('')}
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
