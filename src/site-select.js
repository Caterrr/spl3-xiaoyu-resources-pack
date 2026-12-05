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
  let active;
  let closeTimer;

  function close(restoreFocus = false) {
    clearTimeout(closeTimer);
    if (!active) return;
    const select = active;
    active = undefined;
    menu.hidePopover();
    select.setAttribute('aria-expanded', 'false');
    select.removeAttribute('aria-controls');
    if (restoreFocus && select.isConnected) select.focus({preventScroll:true});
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
    const box = active.getBoundingClientRect();
    if (!active.getClientRects().length || box.bottom < 0 || box.top > innerHeight) {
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

  function open(select, focus = false, last = false) {
    clearTimeout(closeTimer);
    if (select === active) {
      if (focus) focusOption(last);
      return;
    }
    close();
    if (select.disabled || !select.options.length) return;
    active = select;
    const label = select.getAttribute('aria-label') || [...select.labels || []]
      .map(label => [...label.childNodes].filter(node => node !== select).map(node => node.textContent).join('').trim())
      .find(Boolean);
    menu.setAttribute('aria-label', label || select.selectedOptions[0]?.label || '');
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
        if (select.selectedIndex === option.index) return;
        select.selectedIndex = option.index;
        select.dispatchEvent(new Event('input', {bubbles:true}));
        select.dispatchEvent(new Event('change', {bubbles:true}));
      });
      return row;
    }));
    (select.closest('dialog[open]') || document.body).append(menu);
    select.setAttribute('aria-expanded', 'true');
    select.setAttribute('aria-controls', menu.id);
    position();
    if (!active) return;
    menu.showPopover();
    const selected = options.querySelector('[aria-selected=true]');
    options.scrollTop = selected ? Math.max(0, selected.offsetTop + selected.offsetHeight - options.clientHeight + 16) : 0;
    if (focus) focusOption(last);
  }

  function enhance(select) {
    if (select.classList.contains('site-select')) return;
    select.classList.add('site-select');
    select.setAttribute('aria-expanded', 'false');
    let pointerType;
    select.addEventListener('pointerenter', event => { if (mouse(event)) open(select); });
    select.addEventListener('pointerleave', event => { if (select === active) scheduleClose(event); });
    select.addEventListener('pointerdown', event => {
      pointerType = event.pointerType;
      if (event.button === 0 && !select.disabled) event.preventDefault();
    });
    select.addEventListener('mousedown', event => event.preventDefault());
    select.addEventListener('click', event => {
      event.preventDefault();
      const mouseClick = event.detail > 0 && hover.matches && (event.pointerType || pointerType) === 'mouse';
      if (select === active && !mouseClick) close(true);
      else open(select, !mouseClick);
    });
    select.addEventListener('keydown', event => {
      if (event.key === 'Escape' && active === select) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
        return;
      }
      if (!['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      open(select, true, event.key === 'ArrowUp');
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
    if (active && event.target !== active && !menu.contains(event.target)) close();
  }, {capture:true});
  document.addEventListener('focusin', event => {
    if (active && event.target !== active && !menu.contains(event.target)) close();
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
    if (active && (!active.isConnected || !active.getClientRects().length)) close();
    for (const record of records) for (const node of record.addedNodes) scan(node);
  }).observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['hidden', 'open']});
}
