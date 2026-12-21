import {binary} from './project.mjs';
import {presetName,presetUrl} from '../background-presets.mjs';

export function wallpaperKey(w){
 if(w.background==='nso'&&presetName(w.nso))return 'nso:'+w.nso;
 if(w.background==='photo'&&w.photo)return 'photo:'+w.photo;
 return null;
}

export async function wallpaperImage(w){
 if(w.background==='nso'&&presetName(w.nso)){
  const img=new Image();
  img.src=presetUrl(w.nso);
  await img.decode();
  return img;
 }
 if(w.background==='photo'&&w.photo){
  const blob=await binary(w.photo);
  if(blob)return createImageBitmap(blob);
 }
 return null;
}
