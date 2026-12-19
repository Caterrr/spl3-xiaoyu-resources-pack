// Three reuses one depth material across opaque meshes. A cached sampler
// can otherwise hold a closed bitmap from a model that has been removed.
function shadowPass(renderer, object, camera, lightCamera, geometry, depth) {
  if (depth.alphaTest > 0) return;
  depth.map = null;
  depth.alphaMap = null;
}

export function studioShadows(mesh, cast, receive) {
  if (!mesh.isMesh) return;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  if (cast && !mesh.customDepthMaterial && !mesh.customDistanceMaterial) {
    mesh.onBeforeShadow = shadowPass;
  }
}
