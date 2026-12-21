// All three games share one budget. Only immutable, verified file bytes are
// reusable. Parsed meshes, textures and skeletons belong to a single character.
export function byteCache(limit) {
  const cached = new Map(), pending = new Map();
  let total = 0;
  return function get(key, load) {
    if (cached.has(key)) {
      const value = cached.get(key);
      cached.delete(key);
      cached.set(key, value);
      return Promise.resolve(value);
    }
    if (pending.has(key)) return pending.get(key);
    const request = Promise.resolve().then(load).then(bytes => {
      if (bytes.byteLength <= limit) {
        while (total + bytes.byteLength > limit) {
          const oldest = cached.keys().next().value;
          total -= cached.get(oldest).byteLength;
          cached.delete(oldest);
        }
        cached.set(key, bytes);
        total += bytes.byteLength;
      }
      return bytes;
    }).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}

export const characterBytes = byteCache(64 * 1024 * 1024);

// A newer selection can still use the same download. Stop only the work
// specific to the superseded selection, before decoding or mounting it.
export function checkSelection(stale) {
  if (stale?.()) throw new DOMException('Selection changed', 'AbortError');
}
