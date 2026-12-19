// The same texture can be shared by several materials, meshes or both.
export function disposeModel(root, closeImages = false) {
  if (!root) return;
  const resources = new Set();
  const textures = new Set();
  root.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    if (object.skeleton) resources.add(object.skeleton);
    if (!object.material) return;
    for (const material of [].concat(object.material)) {
      if (!material || resources.has(material)) continue;
      resources.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });
  const images = new Set();
  for (const texture of textures) {
    if (closeImages && typeof texture.image?.close === 'function') images.add(texture.image);
    texture.dispose();
  }
  for (const resource of resources) resource.dispose();
  for (const image of images) image.close();
}

