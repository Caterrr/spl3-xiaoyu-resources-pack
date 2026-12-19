import { AddEquation, CustomBlending, OneFactor, SrcAlphaFactor, ZeroFactor, OneMinusSrcAlphaFactor } from './vendor/three/build/three.module.min.js';

export function applyLayoutBlend(material) {
  const raster = material?.userData?.spl2SourceRaster;
  // The portable material uses clear glass. The source pass adds a tinted highlight.
  if (raster?.additiveTint && material.isMeshPhysicalMaterial) {
    material.transmission = 0;
    material.color.fromArray(raster.additiveTint);
    material.transparent = true;
  }
  if (raster?.mode === 'custom' && raster.src === 'src_alpha' &&
      raster.dst === 'one_minus_src_alpha' && raster.depthWrite === true &&
      material.transparent) {
    material.depthWrite = true;
    material.needsUpdate = true;
    return;
  }
  const customAdd = raster?.mode === 'custom' && raster.src === 'src_alpha' &&
      raster.dst === 'one' && Number.isFinite(raster.opacity) &&
      typeof raster.depthWrite === 'boolean' && material.transparent;
  if (!customAdd && (raster?.mode !== 'translucent' || raster.dst !== 'one')) return;
  material.transparent = true;
  material.depthWrite = customAdd && raster.depthWrite;
  material.premultipliedAlpha = false;
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = SrcAlphaFactor;
  material.blendDst = OneFactor;
  material.blendEquationAlpha = AddEquation;
  material.blendSrcAlpha = OneFactor;
  // Canvas alpha represents coverage. Keep the sky and opaque surfaces behind
  // these lights intact when the browser composites a transparent canvas.
  const coverage = raster.coverage === 'source-over' && raster.alphaSrc === 'one' &&
      raster.alphaDst === 'zero' && raster.src === 'src_alpha';
  material.blendDstAlpha = coverage ? OneMinusSrcAlphaFactor : ZeroFactor;
  material.needsUpdate = true;
}

export function applyViewerLayoutBlend(viewer) {
  for (const facade of viewer.model.materials) {
    const key = Object.getOwnPropertySymbols(facade).find(s => s.description === 'correlatedObjects');
    if (key) for (const material of facade[key]) applyLayoutBlend(material);
  }
}
