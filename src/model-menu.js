(() => {
  const menus = [...document.querySelectorAll('.game-menu')];
  const hover = matchMedia('(hover:hover) and (pointer:fine)');
  const controls = menus.map(menu => ({
    menu,
    trigger: menu.querySelector('.game-menu-trigger'),
    panel: menu.querySelector('.game-subnavigation'),
    items: [...menu.querySelectorAll('.game-subnavigation :is(a, button[data-platform], button[data-site-theme-open])')],
    groups: [...menu.querySelectorAll('.gear-menu')],
    closeTimer: undefined,
  }));

  function setGroupOpen(group, open) {
    group.dataset.open = String(open);
    group.querySelector('.gear-menu-trigger').setAttribute('aria-expanded', String(open));
    group.querySelector('.gear-subnavigation').inert = !open;
  }

  function visibleItems(control) {
    return [...control.panel.querySelectorAll('a, button[data-platform], button[data-site-theme-open], .gear-menu-trigger, input:checked')].filter(item =>
      !item.closest('.gear-subnavigation') || item.closest('.gear-menu').dataset.open === 'true');
  }

  function setOpen(control, open) {
    clearTimeout(control.closeTimer);
    if (open) controls.filter(other => other !== control).forEach(other => setOpen(other, false));
    if (open && control.menu.classList.contains('identity-picker')) {
      const trigger = control.trigger.getBoundingClientRect();
      const below = window.innerHeight - trigger.bottom;
      control.menu.dataset.placement = below < control.panel.offsetHeight + 12 && trigger.top > below ? 'above' : 'below';
    }
    control.menu.dataset.open = String(open);
    control.trigger.setAttribute('aria-expanded', String(open));
    control.panel.inert = !open;
  }

  function syncActive() {
    const params = new URLSearchParams(location.search);
    const customizerPage = location.pathname.endsWith('/customizer.html');
    const libraryPage = customizerPage || location.pathname.endsWith('/library.html');
    const gameKey = customizerPage ? (params.get('game') === 'spl3' ? 'spl3' : 'raiders') : params.get('game') || 'spl3';
    const section = customizerPage ? 'customizer' : params.get('section') || 'weapons';
    for (const control of controls) {
      if (control.menu.classList.contains('feature-menu')) {
        for (const link of control.items.filter(item => item.matches('[data-editor-game], [data-updates-link]'))) {
          const current = link.hasAttribute('data-updates-link') ? location.pathname.endsWith('/changelog.html')
            : customizerPage && link.dataset.editorGame === gameKey;
          if (current) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        }
        control.menu.dataset.active = String(control.items.some(link => link.getAttribute('aria-current') === 'page'));
      }
      if (!control.menu.hasAttribute('data-game')) continue;
      const active = libraryPage && control.menu.dataset.game === gameKey;
      control.menu.dataset.active = String(active);
      if (active) control.trigger.setAttribute('aria-current', 'true');
      else control.trigger.removeAttribute('aria-current');
      for (const link of control.items) {
        if (active && link.dataset.section === section) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
      for (const group of control.groups) {
        const current = active && [...group.querySelectorAll('a')].some(link => link.dataset.section === section);
        group.dataset.active = String(current);
        if (current) setGroupOpen(group, true);
      }
    }
  }

  for (const control of controls) {
    const {menu, trigger, panel, items, groups} = control;
    for (const group of groups) {
      const button = group.querySelector('.gear-menu-trigger');
      let closeGroupTimer, groupPointer;
      button.addEventListener('pointerdown', event => { groupPointer = event.pointerType; });
      button.addEventListener('click', event => {
        clearTimeout(closeGroupTimer);
        const mouseClick = event.detail > 0 && hover.matches && (event.pointerType || groupPointer) === 'mouse';
        setGroupOpen(group, mouseClick || group.dataset.open !== 'true');
      });
      group.addEventListener('pointerenter', event => {
        if (!hover.matches || event.pointerType !== 'mouse') return;
        clearTimeout(closeGroupTimer);
        setGroupOpen(group, true);
      });
      group.addEventListener('pointerleave', event => {
        if (!hover.matches || event.pointerType !== 'mouse') return;
        closeGroupTimer = setTimeout(() => {
          const focus = document.activeElement;
          if (!group.contains(focus) || !focus.matches(':focus-visible')) setGroupOpen(group, false);
        }, 200);
      });
      group.addEventListener('keydown', event => {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          event.stopPropagation();
          setGroupOpen(group, true);
          group.querySelector('a').focus();
        } else if (event.key === 'ArrowLeft' || event.key === 'Escape' && group.dataset.open === 'true') {
          event.preventDefault();
          event.stopPropagation();
          setGroupOpen(group, false);
          button.focus();
        }
      });
    }
    let triggerPointer;
    trigger.addEventListener('pointerdown', event => {
      triggerPointer = event.pointerType;
    });
    trigger.addEventListener('click', event => {
      const mouseClick = event.detail > 0 && hover.matches && (event.pointerType || triggerPointer) === 'mouse';
      setOpen(control, mouseClick || menu.dataset.open !== 'true');
    });
    menu.addEventListener('pointerenter', event => {
      if (hover.matches && event.pointerType === 'mouse') setOpen(control, true);
    });
    menu.addEventListener('pointerleave', event => {
      if (!hover.matches || event.pointerType !== 'mouse') return;
      control.closeTimer = setTimeout(() => {
        if (!menu.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) setOpen(control, false);
      }, 200);
    });
    trigger.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      setOpen(control, true);
      const choices = visibleItems(control);
      (event.key === 'ArrowUp' ? choices.at(-1) : choices.find(link => link.hasAttribute('aria-current')) || choices[0]).focus();
    });
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(control, false);
        trigger.focus({preventScroll: true});
      } else if (panel.contains(event.target) && !event.target.matches('input[type=radio]') && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const choices = visibleItems(control);
        const index = choices.indexOf(document.activeElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
        choices[next].focus();
      }
    });
    menu.addEventListener('focusout', () => {
      setTimeout(() => { if (!menu.contains(document.activeElement)) setOpen(control, false); }, 0);
    });
    for (const link of items) {
      link.addEventListener('click', event => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        setOpen(control, false);
        trigger.focus({preventScroll: true});
        queueMicrotask(syncActive);
      });
    }
    setOpen(control, false);
  }
  document.addEventListener('pointerdown', event => {
    controls.filter(control => !control.menu.contains(event.target)).forEach(control => setOpen(control, false));
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const control of controls.filter(control => control.menu.dataset.open === 'true')) {
      const returnFocus = control.menu.contains(document.activeElement);
      setOpen(control, false);
      if (returnFocus) control.trigger.focus({preventScroll: true});
    }
  });
  window.addEventListener('popstate', () => {
    controls.forEach(control => setOpen(control, false));
    syncActive();
  });
  hover.addEventListener('change', () => controls.forEach(control => setOpen(control, false)));
  syncActive();
})();
