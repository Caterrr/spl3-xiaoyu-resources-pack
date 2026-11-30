export function setupExportDialog(trigger, dialog, download) {
  trigger.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', event => {
    const option = event.target.closest('button[data-format]');
    if (option && !option.disabled) download(option.dataset.format, option.hasAttribute('data-transparent'));
  });
}

// Read the current pose and camera, then restore the live preview after capturing transparency.
export function capturePng(renderer, scene, camera, transparent) {
  const background = scene.background;
  const clearAlpha = renderer.getClearAlpha();
  try {
    if (transparent) {
      scene.background = null;
      renderer.setClearAlpha(0);
    }
    renderer.render(scene, camera);
    return new Promise((resolve, reject) => {
      renderer.domElement.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('无法生成 PNG'));
      }, 'image/png');
    });
  } finally {
    if (transparent) {
      scene.background = background;
      renderer.setClearAlpha(clearAlpha);
      renderer.render(scene, camera);
    }
  }
}
