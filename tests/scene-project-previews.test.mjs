import test from 'node:test';
import assert from 'node:assert/strict';
import {actor,copy,project,normalizeProject} from '../src/scene-builder/project.mjs';
import {previewStamp} from '../src/scene-builder/project-previews.mjs';

test('old projects and their saved versions share a thumbnail across rename and selection',async()=>{
 const p=project('合照');
 p.actors.push(actor('spl2','角色 2',.85));
 const before=copy(p),stamp=await previewStamp(p);
 assert.deepEqual(p,before);
 const saved=normalizeProject(p);
 saved.name='别名';saved.updated++;saved.selected=saved.actors[1].id;
 assert.equal(await previewStamp(saved),stamp);
 assert.equal(await previewStamp({...saved,id:'duplicate'}),stamp);
 assert(!('preview' in normalizeProject({...p,preview:'untrusted'})));
});

test('the preview follows the scene, including camera, pose, visibility and backdrop',async()=>{
 const original=project(),stamp=await previewStamp(original);
 for(const change of [
  p=>p.camera.position[0]+=.15,p=>p.camera.fov=45,p=>p.lighting.ambient=.5,
  p=>p.actors[0].state.color='#caff30',p=>p.actors[0].x=2,p=>p.actors[0].hidden=true,
  p=>p.actors[0].joints.Head=[12,0,0],p=>p.actors[0].pose='rest',
  p=>p.actors=[],p=>p.wallpaper.background='transparent',
  p=>Object.assign(p.wallpaper,{background:'photo',photo:'local-1'})
 ]){
  const p=copy(original);change(p);assert.notEqual(await previewStamp(p),stamp);
 }
});

test('changing only the local file or image invalidates the correct preview',async()=>{
 const p=project('test');Object.assign(p.actors[0],{kind:'import',assetId:'object-a'});
 Object.assign(p.wallpaper,{background:'photo',photo:'photo-a'});
 const a=await previewStamp(p);
 const b=copy(p);b.actors[0].assetId='object-b';
 const c=copy(p);c.wallpaper.photo='photo-b';
 assert.equal(new Set([a,await previewStamp(b),await previewStamp(c)]).size,3);
});
