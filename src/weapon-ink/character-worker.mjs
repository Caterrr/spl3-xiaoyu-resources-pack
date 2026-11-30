import {unpackBlend, prepareInk, inkSurfaces} from './model.mjs?v=ink-live-1';

// The character editor interpolates between black and white bakes in linear RGB.
// Keep glTF row order so these canvases can be used directly in previews and exports.
self.onmessage = async ({data}) => {
  try {
    const prepared = await prepareInk(data.glb, await unpackBlend(data.blend), data.profile);
    const black = inkSurfaces(prepared, '#000000');
    const surfaces = [];
    const transfers = [];
    for (const {rgba:white, ...surface} of inkSurfaces(prepared, '#ffffff')) {
      const dark = black.next().value.rgba;
      surfaces.push({...surface, black:dark, white});
      transfers.push(dark.buffer, white.buffer);
    }
    self.postMessage({surfaces}, transfers);
  } catch (error) { self.postMessage({error:error.message}); }
};
