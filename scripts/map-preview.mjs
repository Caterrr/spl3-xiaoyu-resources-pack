// Keep the bundled viewer unchanged in source. Throttle large glTF image batches
// in the build so the browser releases temporary image blobs between decodes.
export function queueMapImages(viewer) {
  const start = 'loadImageSource(t,e){const i=this,n=this.json,r=this.options;';
  if (!viewer.includes(start)) {
    console.warn('The image loader has changed. Retest the largest gallery maps.');
    return viewer;
  }
  return viewer.replace(start, `loadImageSource(t,e){
 if(this.json.images.length<200)return this.catalogImage(t,e);
 const slots=this.textureSlots??=Array(16).fill(Promise.resolve());
 const request=slots.shift().then(()=>this.catalogImage(t,e));
 slots.push(request.then(()=>{},()=>{}));
 return request;
}catalogImage(t,e){const i=this,n=this.json,r=this.options;`);
}
