const supportsPopover = typeof HTMLElement.prototype.showPopover === 'function';
const selectSelector = 'select:not([multiple]):not([size]),select[size="1"]:not([multiple])';

if (supportsPopover) {
  const hover = matchMedia('(hover:hover) and (pointer:fine)');
  const menu = document.createElement('div');
  const options = document.createElement('div');
  menu.className = 'site-select-menu';
  menu.id = 'site-select-menu';
  menu.popover = 'manual';
  menu.setAttribute('role', 'listbox');
  options.className = 'site-select-options';
  menu.append(options);
  const enhanced = new WeakMap();
  let triggerCount = 0;
  let active;
  let closeTimer;

  function close(restoreFocus = false) {
    clearTimeout(closeTimer);
    if (!active) return;
    const {trigger} = active;
    active = undefined;
    if (menu.matches(':popover-open')) menu.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-controls');
    if (restoreFocus && trigger.isConnected) trigger.focus({preventScroll:true});
  }

  const mouse = event => hover.matches && event.pointerType === 'mouse';
  function scheduleClose(event) {
    if (!mouse(event)) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      const focus = document.activeElement;
      if (!menu.contains(focus) || !focus.matches(':focus-visible')) close();
    }, 200);
  }

  function position() {
    if (!active) return;
    const {trigger} = active;
    const box = trigger.getBoundingClientRect();
    if (!trigger.getClientRects().length || box.bottom < 0 || box.top > innerHeight) {
      close();
      return;
    }
    const above = box.top - 22;
    const below = innerHeight - box.bottom - 22;
    const up = below < 190 && above > below;
    menu.dataset.placement = up ? 'above' : 'below';
    const width = Math.min(innerWidth - 32, Math.max(240, box.width));
    menu.style.width = width + 'px';
    menu.style.left = Math.max(16, Math.min(box.left - 20, innerWidth - width - 16)) + 'px';
    menu.style.maxHeight = Math.min(540, Math.max(44, up ? above : below)) + 'px';
    menu.style.top = up ? 'auto' : box.bottom + 12 + 'px';
    menu.style.bottom = up ? innerHeight - box.top + 12 + 'px' : 'auto';
  }

  function focusOption(last) {
    const rows = [...options.querySelectorAll('button:not(:disabled)')];
    (last ? rows.at(-1) : rows.find(row => row.getAttribute('aria-selected') === 'true') || rows[0])?.focus();
  }

  function open(control, focus = false, last = false) {
    clearTimeout(closeTimer);
    if (control === active) {
      if (focus) focusOption(last);
      return;
    }
    close();
    const {select, trigger, label} = control;
    if (!trigger.isConnected || trigger.disabled || !select.options.length) return;
    active = control;
    menu.setAttribute('aria-label', label() || select.selectedOptions[0]?.label || '');
    options.replaceChildren(...[...select.options].filter(option => !option.hidden).map((option, order) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.tabIndex = -1;
      row.disabled = option.disabled || option.parentElement.disabled;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(option.selected));
      row.style.setProperty('--menu-order', Math.min(order, 10));
      const name = document.createElement('span');
      name.textContent = option.label;
      row.append(name);
      if (option.dataset.icon) {
        const icon = new Image(28, 28);
        icon.src = option.dataset.icon;
        icon.alt = '';
        row.append(icon);
      }
      row.addEventListener('click', () => {
        close(true);
        if (option.closest('select') !== select || select.selectedIndex === option.index) return;
        select.selectedIndex = option.index;
        select.dispatchEvent(new Event('input', {bubbles:true}));
        select.dispatchEvent(new Event('change', {bubbles:true}));
      });
      return row;
    }));
    (trigger.closest('dialog[open]') || document.body).append(menu);
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', menu.id);
    position();
    if (!active) return;
    menu.showPopover();
    const selected = options.querySelector('[aria-selected=true]');
    options.scrollTop = selected ? Math.max(0, selected.offsetTop + selected.offsetHeight - options.clientHeight + 16) : 0;
    if (focus) focusOption(last);
  }

  function enhance(select) {
    const existing = enhanced.get(select);
    if (existing) {
      if (select.nextElementSibling !== existing.trigger) select.after(existing.trigger);
      return;
    }
    const labels = [...select.labels || []];
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.id = 'site-select-trigger-' + ++triggerCount;
    trigger.dataset.selectSource = select.id;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    // The select still owns form values and change events. Only the button can open a picker.
    const label = () => select.getAttribute('aria-label') || labels.map(element =>
      [...element.childNodes].filter(node => node !== select && node !== trigger)
        .map(node => node.textContent).join('').trim()).find(Boolean);
    const control = {select, trigger, label};
    enhanced.set(select, control);
    select.classList.add('site-select-source');
    select.inert = true;
    select.after(trigger);
    for (const element of labels) element.htmlFor = trigger.id;

    function sync() {
      const caption = label();
      const text = select.selectedOptions[0]?.label || caption || '';
      trigger.className = ['site-select', ...select.classList].filter(name => name !== 'site-select-source').join(' ');
      if (trigger.textContent !== text) trigger.textContent = text;
      trigger.setAttribute('aria-label', caption && caption !== text ? caption + '，' + text : text);
      trigger.hidden = select.hidden;
      trigger.disabled = select.disabled;
      trigger.tabIndex = select.tabIndex;
    }
    for (const key of ['value', 'selectedIndex']) {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, key);
      Object.defineProperty(select, key, {
        ...descriptor,
        set(value) {
          descriptor.set.call(this, value);
          sync();
        }
      });
    }
    select.addEventListener('change', sync);
    select.addEventListener('input', sync);
    new MutationObserver(() => {
      sync();
      if (active === control && (trigger.hidden || trigger.disabled)) close();
    }).observe(select, {subtree:true, childList:true, characterData:true, attributes:true});
    sync();

    const openOnHover = !select.hasAttribute('data-click-only');
    let pointerType;
    trigger.addEventListener('pointerdown', event => { pointerType = event.pointerType; });
    trigger.addEventListener('pointerenter', event => { if (openOnHover && mouse(event)) open(control); });
    trigger.addEventListener('pointerleave', event => { if (control === active) scheduleClose(event); });
    trigger.addEventListener('click', event => {
      const mouseClick = openOnHover && event.detail > 0 && hover.matches && (event.pointerType || pointerType) === 'mouse';
      if (control === active && !mouseClick) close(true);
      else open(control, !mouseClick && event.detail === 0);
    });
    trigger.addEventListener('keydown', event => {
      if (event.key === 'Escape' && active === control) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
        return;
      }
      if (!['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      open(control, true, event.key === 'ArrowUp');
    });
  }

  function scan(root) {
    if (root.matches?.(selectSelector)) enhance(root);
    for (const select of root.querySelectorAll?.(selectSelector) || []) enhance(select);
  }

  menu.addEventListener('pointerenter', event => { if (mouse(event)) clearTimeout(closeTimer); });
  menu.addEventListener('pointerleave', scheduleClose);
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
      close(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const rows = [...menu.querySelectorAll('button:not(:disabled)')];
    const index = rows.indexOf(document.activeElement);
    const next = {ArrowDown:index + 1, ArrowUp:index - 1, Home:0, End:rows.length - 1}[event.key];
    rows[Math.max(0, Math.min(next, rows.length - 1))]?.focus();
  });
  document.addEventListener('pointerdown', event => {
    if (active && !active.trigger.contains(event.target) && !menu.contains(event.target)) close();
  }, {capture:true});
  document.addEventListener('focusin', event => {
    if (active && !active.trigger.contains(event.target) && !menu.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape') close();
  });
  hover.addEventListener('change', () => close());
  window.addEventListener('resize', position);
  document.addEventListener('scroll', event => {
    if (event.target !== options) position();
  }, {capture:true, passive:true});
  scan(document);
  new MutationObserver(records => {
    if (active && (!active.select.isConnected || !active.trigger.getClientRects().length)) close();
    for (const record of records) {
      for (const node of record.removedNodes) {
        const removed = node.matches?.(selectSelector) ? [node] : node.querySelectorAll?.(selectSelector) || [];
        for (const select of removed) if (!select.isConnected) enhanced.get(select)?.trigger.remove();
      }
      for (const node of record.addedNodes) scan(node);
    }
  }).observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['hidden', 'open']});
}
