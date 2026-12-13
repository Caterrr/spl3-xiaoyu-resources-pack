import { AddEquation, CustomBlending, OneFactor, SrcAlphaFactor, ZeroFactor } from './vendor/three/build/three.module.min.js';

export function applyLayoutBlend(material) {
  const raster = material?.userData?.spl2SourceRaster;
  if (raster?.mode === 'custom' && raster.src === 'src_alpha' &&
      raster.dst === 'one_minus_src_alpha' && raster.depthWrite === true &&
      material.transparent) {
    material.depthWrite = true;
    material.needsUpdate = true;
    return;
  }
  if (raster?.mode !== 'translucent' || raster.dst !== 'one') return;
  material.transparent = true;
  material.depthWrite = false;
  material.premultipliedAlpha = false;
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = SrcAlphaFactor;
  material.blendDst = OneFactor;
  material.blendEquationAlpha = AddEquation;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = ZeroFactor;
  material.needsUpdate = true;
}

export function applyViewerLayoutBlend(viewer) {
  for (const facade of viewer.model.materials) {
    const key = Object.getOwnPropertySymbols(facade).find(s => s.description === 'correlatedObjects');
    if (key) for (const material of facade[key]) applyLayoutBlend(material);
  }
}
