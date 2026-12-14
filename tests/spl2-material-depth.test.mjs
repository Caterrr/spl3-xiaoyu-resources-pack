import test from 'node:test';
import assert from 'node:assert/strict';
import {applyLayoutBlend,applyViewerLayoutBlend} from '../src/layout-materials.mjs';

const glass = {mode:'custom',src:'src_alpha',dst:'one_minus_src_alpha',depthWrite:true};
const mock = (raster) => ({
  userData: {spl2SourceRaster: raster},
  transparent:true, opacity:0.53, depthWrite:false, needsUpdate:false
});

test('source depth writes apply to all correlated translucent surfaces',()=>{
  const a=mock(glass), b=mock(glass), c=mock(null);
  const ref=Symbol('correlatedObjects');
  const viewer={model:{materials:[{[ref]:new Set([a,b])},{[ref]:new Set([c])}]}};
  applyViewerLayoutBlend(viewer);
  for(const m of [a,b]){
    assert.equal(m.depthWrite,true);
    assert.equal(m.needsUpdate,true);
    assert.equal(m.transparent,true);
    assert.equal(m.opacity,0.53);
  }
  assert.deepEqual(c,mock(null));
});

test('ordinary transparency, opaque materials and unrelated extras stay unchanged',()=>{
  for(const m of [mock(undefined),mock({...glass,depthWrite:false}),mock({...glass,src:'one'}),
                  mock({...glass,dst:'one'}),{...mock(glass),transparent:false}]){
    const original=structuredClone(m);
    applyLayoutBlend(m);
    assert.deepEqual(m,original);
  }
});

test('pre-existing additive material settings remain independent of depth writes',()=>{
  const m=mock({mode:'translucent',dst:'one'});
  applyLayoutBlend(m);
  assert.equal(m.depthWrite,false);
  assert.equal(m.needsUpdate,true);
  assert.equal(m.blendDst,201);
  assert.equal(m.blendSrc,204);
});

test('custom additive glass follows its own depth flag and preserves opacity',()=>{
  for(const depthWrite of [false,true]){
    const m=mock({...glass,dst:'one',opacity:0.53,depthWrite});
    applyLayoutBlend(m);
    assert.equal(m.depthWrite,depthWrite);
    assert.equal(m.transparent,true);
    assert.equal(m.opacity,0.53);
    assert.equal(m.blendSrc,204);
    assert.equal(m.blendDst,201);
    assert.equal(m.blendSrcAlpha,201);
    assert.equal(m.blendDstAlpha,200);
    assert.equal(m.blendEquation,100);
    assert.equal(m.premultipliedAlpha,false);
  }
});

test('additive lights preserve canvas coverage without dimming the background',()=>{
  for (const mode of ['custom', 'translucent']) {
    const m=mock({mode, src:'src_alpha', dst:'one', opacity:0.53, depthWrite:false,
      alphaSrc:'one', alphaDst:'zero', coverage:'source-over'});
    applyLayoutBlend(m);
    assert.deepEqual([m.blendSrc,m.blendDst,m.blendSrcAlpha,m.blendDstAlpha],[204,201,201,205]);
    assert.equal(m.depthWrite,false);
  }
});
