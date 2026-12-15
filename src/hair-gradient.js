export const DEFAULT_HAIR_GRADIENT = Object.freeze({hairGradientStart:18, hairGradientLength:68});

export function normalizeHairGradient(input) {
  function percent(value, fallback, max) {
    return Math.min(max, Math.max(0, Number.isFinite(value) ? Math.round(value) : fallback));
  }
  const hairGradientStart = percent(input?.hairGradientStart, DEFAULT_HAIR_GRADIENT.hairGradientStart, 100);
  const hairGradientLength = percent(input?.hairGradientLength, DEFAULT_HAIR_GRADIENT.hairGradientLength, 100 - hairGradientStart);
  return {hairGradientStart, hairGradientLength};
}

export function hairGradientWeights(depths, start, length, weights = new Uint8Array(depths.length)) {
  const begin = start / 100, span = length / 100;
  for (let i = 0; i < depths.length; i++) {
    const t = span === 0 ? Number(depths[i] >= begin) : Math.min(1, Math.max(0, (depths[i] - begin) / span));
    weights[i] = Math.round(255 * t*t*(3-2*t));
  }
  return weights;
}

// Bake the hair's rest-pose height into its existing UVs. The same texture
// then follows the skinned mesh in the editor, a shared look and a model export.
export function hairGradientMaps(hair, isHair = material => material?.userData.tintBlack && /_M_TeamColor/i.test(material.name)) {
  const parts = new Map();
  let top = -Infinity, bottom = Infinity;
  hair?.updateMatrixWorld(true);
  hair?.traverse(mesh => {
    const material = mesh.material;
    if (!mesh.isMesh || !isHair(material)) return;
    const {geometry} = mesh;
    const position = geometry.attributes.position;
    const {elements:m} = mesh.matrixWorld;
    const heights = new Float32Array(position.count);
    for (let i = 0; i < heights.length; i++) {
      const y = m[1]*position.getX(i) + m[5]*position.getY(i) + m[9]*position.getZ(i) + m[13];
      heights[i] = y;
      top = Math.max(y, top);
      bottom = Math.min(y, bottom);
    }
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push({geometry, heights});
  });

  return new Map(Array.from(parts, ([material, meshes]) => [
    material, (width, height) => bakeDepths(meshes, bottom, top, width, height)
  ]));
}

function bakeDepths(parts, bottom, top, width, height) {
  const size = width * height;
  const sums = new Float32Array(size), hits = new Uint16Array(size);
  for (const {geometry, heights} of parts) {
    const {index, attributes:{uv}} = geometry;
    const count = index ? index.count : uv.count;
    for (let i = 0; i < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i+1) : i+1;
      const c = index ? index.getX(i+2) : i+2;
      const ax = uv.getX(a)*width - .5, ay = uv.getY(a)*height - .5;
      const bx = uv.getX(b)*width - .5, by = uv.getY(b)*height - .5;
      const cx = uv.getX(c)*width - .5, cy = uv.getY(c)*height - .5;
      const det = (bx-ax)*(cy-ay) - (by-ay)*(cx-ax);
      if (Math.abs(det) < 1e-7) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax,bx,cx))), x1 = Math.min(width-1, Math.floor(Math.max(ax,bx,cx)));
      const y0 = Math.max(0, Math.ceil(Math.min(ay,by,cy))), y1 = Math.min(height-1, Math.floor(Math.max(ay,by,cy)));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const wb = ((x-ax)*(cy-ay) - (y-ay)*(cx-ax)) / det;
          const wc = ((bx-ax)*(y-ay) - (by-ay)*(x-ax)) / det;
          if (wb < -1e-6 || wc < -1e-6 || wb+wc > 1+1e-6) continue;
          const pixel = y*width + x;
          sums[pixel] += heights[a] + wb*(heights[b]-heights[a]) + wc*(heights[c]-heights[a]);
          hits[pixel]++;
        }
      }
    }
  }

  const depths = sums; // Reuse the accumulator once the UV triangles have been rasterized.
  const queue = new Uint32Array(size);
  let tail = 0;
  for (let i = 0; i < size; i++) {
    if (!hits[i]) continue;
    depths[i] = Math.min(1, Math.max(0, (top - sums[i]/hits[i]) / (top-bottom || 1)));
    queue[tail++] = i;
  }
  // Extend the nearest covered texel outside each UV island for filtered edges.
  function extend(next, from) {
    if (hits[next]) return;
    hits[next] = 1;
    depths[next] = depths[from];
    queue[tail++] = next;
  }
  for (let head = 0; head < tail; head++) {
    const i = queue[head], x = i % width;
    if (x > 0) extend(i-1, i);
    if (x+1 < width) extend(i+1, i);
    if (i >= width) extend(i-width, i);
    if (i+width < size) extend(i+width, i);
  }
  return depths;
}
