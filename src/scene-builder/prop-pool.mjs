// Only identical, read-only catalog props in this stage can share a source.
// Transforms, bones and morphs belong to each copy. Nothing stays cached offstage.
export function propPool(clone, dispose) {
  const sources = new Map();
  return async (key, signal, load) => {
    signal.throwIfAborted();
    let record = sources.get(key);
    if (!record) {
      const controller = new AbortController();
      record = {controller, users: 0};
      record.ready = load(controller.signal).then(root => {
        if (controller.signal.aborted) dispose(root, true);
        else record.root = root;
      });
      sources.set(key, record);
    }
    record.users++;
    let closed = false;
    const release = () => {
      if (closed) return;
      closed = true;
      if (--record.users) return;
      sources.delete(key);
      record.controller.abort();
      if (record.root) dispose(record.root, true);
    };
    signal.addEventListener('abort', release, {once: true});
    try {
      await record.ready;
      signal.throwIfAborted();
      const scene = clone(record.root);
      return {scene, release() {
        if (closed) return;
        const rigs = new Set();
        scene.traverse(o => { if (o.skeleton) rigs.add(o.skeleton); });
        for (const rig of rigs) rig.dispose();
        release();
      }};
    } catch (error) {
      release();
      throw error;
    } finally {
      signal.removeEventListener('abort', release);
    }
  };
}
