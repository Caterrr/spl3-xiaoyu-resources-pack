import { AddEquation, CustomBlending, OneFactor, SrcAlphaFactor, ZeroFactor } from './vendor/three/build/three.module.min.js';

export function applyLayoutBlend(material) {
  const raster = material?.userData?.spl2SourceRaster;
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
