import {listedModel} from '../catalog-visibility.mjs';

// A transparent image or a reference pass always needs an alpha channel.
// Keep the user's opaque format in the project for when they switch back.
export function imageSettings(wallpaper,pass='color'){
 const background=pass==='color'?wallpaper.background:'transparent';
 const format=background==='transparent'?'png':wallpaper.format;
 return {...wallpaper,background,format};
}

// A saved project can contain assets that are no longer available for download.
export function modelFormats(actor,entry){
 if(!actor||!entry?.ready||entry.pending||entry.error)return [];
 if(actor.kind==='character')return ['glb','vrm','blend'];
 if(actor.kind==='import')return ['glb'];
 if(!listedModel(entry.item))return [];
 return ['glb','blend'].filter(format=>entry.item[format]);
}
