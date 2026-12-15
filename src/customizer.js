import {writeSceneHandoff} from './scene-builder/handoff.mjs';
import {compatibleWeapon} from './pose-weapons.js';
import {savedLooks} from './account.js';
import {takeSharedLook} from './look-share-data.js';
import {lookAction} from './look-state.js';
import {mountSoloEdition} from './solo-edition.mjs';
import {mountCharacterEditor} from './character-editor.js';

const gameKey=mountSoloEdition();
// Pose, weapon and open tab survive reloads and trips to the photo studio.
const viewKey=gameKey+'-customizer-view';
function readView(){try{return JSON.parse(localStorage.getItem(viewKey)||'null')||{};}catch{return {};}}
function saveView(patch){try{localStorage.setItem(viewKey,JSON.stringify({...readView(),...patch}));}catch{}}

function readStart(core,saved){
  const params=new URLSearchParams(location.search);
  const edit=params.get('editLook');
  const id=edit||params.get('applyLook');
  const row=id?savedLooks().find(r=>r.id===id&&r.game===gameKey):null;
  const shared=row||takeSharedLook(gameKey);
  if(id){
    const url=new URL(location.href);
    url.searchParams.delete('editLook');
    url.searchParams.delete('applyLook');
    history.replaceState(history.state,'',url);
  }
  const view=readView();
  let action;
  if(shared)action=lookAction(shared.state,core.previewPoses);
  else if(core.setPreviewPose){
    const pose=view.pose==='rest'||core.previewPoses.some(p=>p.id===view.pose)?view.pose:'stand';
    if(pose!=='rest')action={pose,weapon:compatibleWeapon(pose,view.weapon||'')};
  }
  let state=core.restoreSkinSave(shared?.state??saved)||core.DEFAULTS;
  const shot=params.get('shot')==='pose';
  if(shot&&/^[0-7]$/.test(params.get('actor')||'')){
    const actor=Number(params.get('actor')),ink=params.get('ink');
    state={...state,species:actor%4<2?'squid':'octopus',gender:actor%2?'male':'female'};
    if(/^#[0-9a-f]{6}$/i.test(ink||''))state.color=ink;
  }
  return {state,action,shot,tab:view.tab,shared,initialEdit:edit?row:null};
}

function openScene(selection,showStatus){
  const url=new URL('./scene-builder.html',location.href),id=crypto.randomUUID();
  try{writeSceneHandoff(sessionStorage,id,selection);}
  catch{showStatus('无法带入角色。请检查浏览器是否允许站点存储。',true);return;}
  url.searchParams.set('carry',id);
  url.searchParams.set('lang',document.documentElement.lang.split('-')[0]);
  location.assign(url.href);
}

mountCharacterEditor({gameKey,readStart,saveView,openScene});
