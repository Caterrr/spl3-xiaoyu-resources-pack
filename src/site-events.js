(() => {
  const enabled = location.protocol === 'https:' && location.hostname === 'caterrr.github.io' && location.pathname.startsWith('/spl3-xiaoyu-resources-pack/');
  if (!enabled) return;
  const endpoint = 'https://spl3-usage.cater-dcy.workers.dev/events';
  const ua = navigator.userAgent || '';
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const ios = ipad || /iPhone|iPod/.test(ua);
  const android = /Android/.test(ua);
  const device_type = ipad || /Tablet|PlayBook|Silk/.test(ua) || (android && !/Mobile/.test(ua)) ? 'tablet'
    : /iPhone|iPod|Mobile/.test(ua) ? 'mobile'
    : /Windows NT|Macintosh|X11|CrOS|Linux/.test(ua) ? 'desktop' : 'other';
  const os = ios ? 'iOS' : android ? 'Android' : /Windows NT/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /Linux|X11|CrOS/.test(ua) ? 'Linux' : 'other';
  const browser = /MicroMessenger/.test(ua) ? 'WeChat' : /Edg(?:e|A|iOS)?\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'other';
  const common = {device_type, os, browser};
  const editorSurface = {'customizer.html':'solo', 'avatar-studio.html':'portrait', 'scene-builder.html':'scene'}[location.pathname.split('/').pop()];
  const gameKey = game => ['spl2','spl3','raiders','phantom'].includes(game) ? game : undefined;
  const allowed = {
    solo: new Set(['character_ready','outfit_edit','look_saved','photo_file_ready','edited_photo_file_ready']),
    portrait: new Set(['photo_file_ready']),
    scene: new Set(['scene_second_character','scene_saved','photo_file_ready']),
  };
  const oneTime = new Set();
  const test = new URL(location.href).searchParams.get('analytics_test') === '1';
  const pending = []; let timer;
  const id = () => crypto.randomUUID(); // One-operation identifiers, never persisted across pages.
  function flush() {
    clearTimeout(timer); timer = undefined;
    if (!pending.length) return;
    const events = pending.splice(0, 8);
    try {
      fetch(endpoint, {
        method: 'POST', mode: 'cors', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer',
        headers: {'Content-Type': 'text/plain;charset=UTF-8'},
        body: JSON.stringify({path: location.pathname, test, events}),
      }).catch(() => {});
    } catch {}
    if (pending.length) timer = setTimeout(flush, 300);
  }
  function emit(event, values = {}) {
    try {
      if (pending.length >= 48) return;
      pending.push({...common, ...values, event});
      if (pending.length >= 6) flush();
      else if (!timer) timer = setTimeout(flush, 1000);
    } catch {} // Measurement must never interrupt previews or downloads.
  }
  const elapsed = start => Math.max(0, Math.round(performance.now() - start));
  window.Spl3Metrics = {
    core(event, {game, format} = {}) {
      try {
        if (!allowed[editorSurface]?.has(event)) return;
        const once = !['look_saved','photo_file_ready'].includes(event);
        if (once && oneTime.has(event)) return;
        if (once) oneTime.add(event);
        emit(event, {surface: editorSurface, game: gameKey(game), format: ['png','jpeg'].includes(format) ? format : undefined, operation_id: id()});
      } catch {} // Analytics never affects the editor.
    },
    previewStart(item, section) {
      const values = {model_id: item.id, section, preview_id: id(), model_bytes: item.glbBytes};
      const start = performance.now(); let settled = false;
      emit('preview_start', values);
      return {
        model_id: item.id, preview_id: values.preview_id,
        ready() { if (!settled) { settled = true; emit('preview_ready', {...values, duration_ms: elapsed(start)}); } },
        error(reason = 'unknown') { if (!settled) { settled = true; emit('preview_error', {...values, reason, duration_ms: elapsed(start)}); } },
        cancel() { if (!settled) { settled = true; emit('preview_cancel', {...values, duration_ms: elapsed(start)}); } },
      };
    },
    downloadClick(item, format, preview, game) {
      const values = {model_id: item.id, format, download_id: id(), game: gameKey(game), preview_id: preview?.model_id === item.id ? preview.preview_id : undefined};
      const start = performance.now(); let settled = false;
      emit('download_click', values);
      return {
        ready() { if (!settled) { settled = true; emit('download_file_ready', {...values, duration_ms: elapsed(start)}); } },
        error(reason = 'unknown') { if (!settled) { settled = true; emit('download_error', {...values, reason, duration_ms: elapsed(start)}); } },
      };
    },
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  const params=new URL(location.href).searchParams;
  const game=gameKey(params.get('game')) || 'spl3';
  const section=params.get('section');
  if (!editorSurface) emit('page_open',{game,section:game+':'+(['old','new','sub-special','weapons','skills','maps','scenes','props','characters','decor'].includes(section)||(['raiders','spl2'].includes(game)&&section==='clothing')?section:'home')});
})();
