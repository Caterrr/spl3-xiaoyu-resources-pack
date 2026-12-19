// Project the eight corners relative to the target. A near corner needs
// more room than the centre, especially when looking down at a deep model.
export function frameDistance(size,camera){
 const inverse=camera.quaternion.clone().invert(),point=size.clone();
 const tangent=Math.tan(camera.fov*Math.PI/360);
 let distance=.35*.57/tangent;
 for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
  point.set(x*size.x,y*size.y,z*size.z).applyQuaternion(inverse);
  const extent=Math.max(Math.abs(point.y),Math.abs(point.x)/camera.aspect);
  distance=Math.max(distance,point.z+Math.max(camera.near*2,extent*1.12/tangent));
 }
 return distance;
}
