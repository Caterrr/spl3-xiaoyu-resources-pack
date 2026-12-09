(() => {
  const choices = [...document.querySelectorAll('.game-choice[data-game]')];
  const images = [...document.querySelectorAll('.portal-artwork img[data-game]')];
  const hover = matchMedia('(hover:hover) and (pointer:fine)');
  let hoveredGame;
  let focusedGame;
  let artLoaded = false;

  // The hover artwork is never seen on touch screens, so it is only fetched
  // on devices with a mouse, after the page has finished loading.
  function loadArt() {
    if (artLoaded) return;
    artLoaded = true;
    document.body.classList.add('portal-art-ready');
    for (const image of images) {
      if (image.dataset.src && !image.getAttribute('src')) image.src = image.dataset.src;
    }
  }

  function scheduleArt() {
    if (artLoaded || !hover.matches) return;
    const idle = window.requestIdleCallback || (callback => setTimeout(callback, 300));
    const run = () => idle(loadArt, {timeout: 2500});
    if (document.readyState === 'complete') run();
    else window.addEventListener('load', run, {once: true});
  }

  function update() {
    const activeGame = hoveredGame || focusedGame;
    if (activeGame) document.body.dataset.previewGame = activeGame;
    else delete document.body.dataset.previewGame;
    for (const image of images) image.dataset.visible = String(image.dataset.game === activeGame);
  }

  for (const choice of choices) {
    choice.addEventListener('pointerenter', event => {
      if (hover.matches && event.pointerType !== 'touch') {
        loadArt();
        hoveredGame = choice.dataset.game;
        update();
      }
    });
    choice.addEventListener('pointerleave', () => {
      if (hoveredGame === choice.dataset.game) hoveredGame = undefined;
      update();
    });
    choice.addEventListener('focus', () => {
      if (choice.matches(':focus-visible')) {
        loadArt();
        focusedGame = choice.dataset.game;
      }
      update();
    });
    choice.addEventListener('blur', () => {
      focusedGame = undefined;
      update();
    });
  }
  hover.addEventListener('change', () => {
    hoveredGame = undefined;
    update();
    scheduleArt();
  });
  window.addEventListener('pagehide', () => {
    hoveredGame = focusedGame = undefined;
    update();
  });
  update();
  scheduleArt();
})();
