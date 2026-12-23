import {beginPoseEdit,clearFingers,isRotatable,poseFields,poseTargets,resetJoint} from './pose-rig.mjs';
import {rigText,jointName} from './rig-text.mjs';

const svg=path=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
const magnifier=svg('<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10h6"/><path data-plus="" d="M10 7v6"/>');
const format=v=>String(+v.toFixed(2));
const fullReset=(c,rotate)=>!rotate&&['bend','reach'].includes(c.type);

export function createRigPanel({make,btn,menu,disclosure,lang,text,stage,selected,refresh,patch,activate}){
 const t=k=>rigText(k,lang()),name=c=>jointName(c,lang());
 const defaults={id:'Head',zone:'body',mirror:false,rotate:false,axes:false,pin:false};
 const options={...defaults};
 let sync=()=>{},cancelInput,full=false;
 const dock=make('div','',{class:'sb-fields sb-rig-dock',hidden:''});
 document.querySelector('.sb-stagebar').prepend(dock);
 const hud=make('div','',{class:'sb-rig-hud',hidden:''});
 const focus=btn('',()=>stage()?.zoomJoint(options.id),{id:'rig-focus'});
 const transform=make('div','',{class:'sb-rig-transform',role:'group'});
 const modes=[false,true].map(rotate=>btn('',()=>{
  if(rotate===options.rotate)return;
  cancel();options.rotate=rotate;options.axes=false;
  if(!rotate)options.id=options.id.replace(/^Leg_1_/,'Leg_2_');
  configure();refresh();
 },{id:rotate?'rig-rotate':'rig-drag','aria-keyshortcuts':rotate?'R':'G'}));
 const axes=btn('XYZ',()=>{
  cancel();options.axes=!options.axes;
  configure();refresh();
 },{id:'rig-axes'});
 const current=make('span','',{'aria-live':'polite'});
 focus.innerHTML=magnifier;
 focus.append(current);transform.append(...modes,axes);hud.append(focus,transform);
 document.getElementById('stage-box').append(hud);

 function cancel(){
  cancelInput?.();
  stage()?.cancelPose();
 }
 function select(id,restore){
  const editor=stage();
  if(!editor?.entry(selected()?.id)?.puppet?.controls.has(id))return;
  const rig=editor.entry(selected().id).puppet;
  if(!poseTargets(rig.controls,options.rotate)[options.zone]?.includes(id))return;
  cancelInput?.();options.id=id;
  const c=rig.controls.get(id);
  if(!isRotatable(c))options.rotate=false;
  // Selecting one eye always looks independently of mirrored eyelids.
  if(c.type==='gaze')options.mirror=false;
  if(restore)Object.assign(options,{mirror:restore.mirror,rotate:restore.rotate,axes:restore.axes});
  configure();refresh();
 }
 function hide(){
  if(!hud.hidden)Object.assign(options,defaults);
  hud.hidden=dock.hidden=true;dock.replaceChildren();sync=()=>{};
 }
 function fullscreen(value){
  full=value;
  if(!hud.hidden)refresh();
 }
 function beginActor(){
  cancel();Object.assign(options,defaults);hide();
 }
 // Lay out the controls before measuring the free space in the viewport.
 function configure(){
  const editor=stage(),c=editor.entry(selected()?.id)?.puppet?.controls.get(options.id);
  if(c)updateHUD(c);
  editor.configurePose(options);
 }
 function updateHUD(c){
  const zoomed=!!stage()?.focused();
  focus.setAttribute('aria-pressed',String(zoomed));
  focus.title=zoomed?t('unfocus'):t('focus')+' · '+name(c);
  focus.setAttribute('aria-label',focus.title);
  current.textContent=name(c);
  axes.hidden=!options.rotate;
  axes.title=t('axes');axes.setAttribute('aria-label',axes.title+' (XYZ)');
  axes.setAttribute('aria-pressed',String(options.axes));
  transform.hidden=!isRotatable(c);
  transform.setAttribute('aria-label',name(c));
  for(const [i,b] of modes.entries()){
   b.textContent=t(i?'rings':'freeDrag');
   b.title=b.textContent+' ('+(i?'R':'G')+')';
   b.setAttribute('aria-pressed',String(options.rotate===!!i));
  }
 }
 function setting(key){
  const el=btn(t(key),()=>{
   options[key]=!options[key];
   el.setAttribute('aria-pressed',String(options[key]));stage().configurePose(options);
  },{'data-rig-option':key,'aria-pressed':String(options[key])});
  return el;
 }
 function range({name:key,value,min,max,unit,step},start){
  const title=t(key),wrap=make('div','',{class:'sb-rig-field','data-parameter':key});
  const label=make('label',title,{for:'rig-'+key}),input=make('input','',{id:'rig-'+key,type:'range',min,max,step,'aria-label':title});
  const direct=make('input','',{type:'number',min,max,step:'any',inputmode:'decimal','aria-label':title+' ('+unit+')'});
  const num=make('div','',{class:'sb-rig-value'});
  num.append(direct,make('span',unit,{'aria-hidden':'true'}));wrap.append(label,input,num);
  let transaction;
  const show=v=>{
   if(!Number.isFinite(v))return;
   value=v;input.value=format(v);direct.value=format(v);input.setAttribute('aria-valuetext',format(v)+unit);
  };
  show(value);
  function sample(v){
   if(!transaction){
    cancelInput?.();
    transaction=start();
    if(!transaction)return;
    cancelInput=abort;
   }
   show(v);transaction.preview(v);
  }
  function finish(){
   if(!transaction)return;
   const tx=transaction;transaction=null;cancelInput=null;tx.finish();
  }
  function abort(){
   if(!transaction)return;
   const tx=transaction;transaction=null;cancelInput=null;tx.abort();
  }
  input.addEventListener('input',()=>sample(+input.value));
  input.addEventListener('change',finish);input.addEventListener('blur',finish);
  input.addEventListener('pointercancel',abort);
  input.addEventListener('keydown',e=>{if(e.key==='Escape')abort();});
  direct.addEventListener('change',()=>{
   const n=direct.valueAsNumber;
   if(!Number.isFinite(n)){show(value);return;}
   sample(Math.max(min,Math.min(max,n)));finish();
  });
  direct.addEventListener('keydown',e=>{
   if(e.key==='Enter')direct.blur();
   if(e.key==='Escape'){show(value);direct.blur();}
  });
  return {wrap,show};
 }
 function transaction(entry,a,build){
  if(!entry||entry!==stage()?.entry(a.id)||entry.pending||a!==selected())return;
  const rig=entry.puppet,apply=build(rig);
  let next;
  return {
   preview(value){next=apply(value);stage().previewPose();},
   finish(){if(next&&a===selected()&&rig===entry.puppet)stage().commitPose(entry,next);},
   abort(){rig.apply(a.joints,a.hands);stage().draw();sync(a.joints);}
  };
 }

 function joints(parent,a,active){
  const entry=stage()?.entry(a.id),rig=entry?.puppet;
  if(!rig||entry.pending||entry.error||a.hidden){hide();return;}
  const zones=poseTargets(rig.controls,options.rotate);
  const group=make('div','',{class:'sb-rig-zones',role:'group','aria-label':text('joints')});
  if(!zones[options.zone].length){
   Object.assign(options,defaults);
   stage().unfocus();
  }
  const available=zones[options.zone];
  if(!available.includes(options.id))options.id=available[0];
  const c=rig.controls.get(options.id);
  if(!c){hide();return;}
  for(const [key,ids] of Object.entries(zones)){
   if(!ids.length)continue;
   group.append(btn(t('zone'+key),()=>{
    if(key===options.zone&&active)return;
    cancel();
    if(!active)activate();
    const previous=rig.controls.get(options.id);
    // Changing hands keeps the same digit selected when the rig supplies it.
    const id=ids.includes(previous?.mate)?previous.mate:ids[0];
    Object.assign(options,{zone:key,id,rotate:false,axes:false,mirror:false});
    configure();
    if(key==='body')stage().unfocus(true);
    else stage().zoomJoint(id,true);
    refresh();
   },{'data-rig-zone':key,'aria-pressed':String(key===options.zone)}));
  }
  if(!isRotatable(c))options.rotate=false;
  options.lang=lang();
  hud.hidden=!active;updateHUD(c);
  stage().configurePose(options);
  const clear=()=>resetJoint(rig,c,a.joints,options);
  const limb=fullReset(c,options.rotate);
  const label=options.rotate?t('resetRotation'):limb?t(c.family==='leg'?'resetLeg':'resetArm'):t('reset');
  const reset=btn(label,()=>{
   const next=clear();
   if(options.pin&&c.type==='root'){
    const restored=beginPoseEdit(rig,c,a.joints,a.hands,options).reset(next);
    stage().commitPose(entry,restored);
   }else patch(a,{joints:next});
  },{'data-pose-action':'reset-joint'});
  reset.title=limb?label:label+' · '+name(c);
  reset.setAttribute('aria-label',reset.title);
  const help=make('div','',{class:'sb-rig-actions'});
  if(!active)help.append(btn(t('mode'),()=>{activate();refresh();},{'data-pose-action':'activate'}));
  else if(c.id==='Gaze'){
   help.append(btn(t('camera'),()=>patch(a,{joints:rig.faceCamera(a.joints,stage().cameraPoint())}),{'data-rig-option':'camera'}),
    btn(t('fixed'),()=>patch(a,{joints:rig.setLook(rig.resolveLook(a.joints),!a.joints.Look_L)}),
     {'data-rig-option':'fixed','aria-pressed':String(!!a.joints.Look_L)}));
  }
  if(c.type!=='gaze'&&c.mate&&rig.controls.has(c.mate))help.append(setting('mirror'));
  if(c.type==='root')help.append(setting('pin'));
  help.append(reset);
  dock.hidden=!active||!full;
  if(dock.hidden){dock.replaceChildren();parent.append(group);}
  else dock.replaceChildren(group,help);
  const fields=make('div','',{class:'sb-rig-fields'});
  const displays=new Map();
  for(const field of poseFields(rig,c,a.joints,options.rotate,a.hands)){
   const {name:key}=field;
   if(['upperTwist','lowerTwist'].includes(key)||c.type==='reach'&&['bend','swivel'].includes(key))continue;
   const adjust=range(field,()=>transaction(entry,a,()=>{
    const edit=beginPoseEdit(rig,c,a.joints,a.hands,options);
    return v=>edit.field(key,v);
   }));
   displays.set(key,adjust.show);
   fields.append(adjust.wrap);
  }
  parent.append(fields);
  if(dock.hidden)parent.append(help);
  const clearAll=btn(text('clearJoints'),()=>patch(a,{joints:{}}),{'data-pose-action':'clear'});
  function syncActions(){
   const count=Object.keys(a.joints).length;
   clearAll.hidden=!count;
   reset.disabled=Object.keys(clear()).length===count;
  }
  syncActions();parent.append(clearAll);
  sync=(values,committed)=>{
   if(!help.isConnected)return;
   if(!values)updateHUD(c);
   if(committed)syncActions();
   if(values)for(const f of poseFields(rig,c,values,options.rotate,a.hands))displays.get(f.name)?.(f.value);
  };
 }
 function hands(parent,a,list){
  hide();
  const entry=stage()?.entry(a.id),rig=entry?.puppet;
  const pickers=make('div','',{class:'sb-hand-pickers'});
  const settings=[],updates=[];
  for(const [side,key] of [['L','left'],['R','right']]){
   const title=text(key+'Hand');
   const items=rig?.s2?list.filter(([k])=>!['peace','rock'].includes(k)):list;
   const select=menu(title,items,a.hands[key],value=>patch(a,{hands:{...a.hands,[key]:value},joints:clearFingers(a.joints,side)}));
   const picker=select.querySelector('select');
   function preset(joints){
    const custom=Object.keys(clearFingers(joints,side)).length!==Object.keys(joints).length;
    const manual=picker.querySelector('option[value=custom]');
    if(custom&&!manual){
     const option=new Option(t('custom'),'custom',true,true);option.disabled=true;picker.prepend(option);
    }else if(!custom&&manual){manual.remove();picker.value=a.hands[key];}
   }
   preset(a.joints);
   pickers.append(select);
   if(!rig||entry.pending)continue;
   const levels=rig.curlLevels(a.hands,a.joints,side);
   const fields=make('div','',{class:'sb-rig-fields'});
   const values=levels,average=v=>Math.round(v.reduce((n,x)=>n+x,0)/v.length);
   const makeCurl=(index,label,initial)=>range({name:label,value:initial,min:0,max:100,step:1,unit:'%'},()=>transaction(entry,a,()=>{
    return value=>{
     const next=rig.bendFingers(a.joints,a.hands,side,index,value);
     rig.apply(next,a.hands);return next;
    };
   }));
   const rows=[makeCurl(null,'grip',average(values)),
    ...values.map((v,i)=>makeCurl(i,rig.s2&&i===2?'combined':'digit'+i,Math.round(v)))];
   for(const r of rows){
    const input=r.wrap.querySelector('input');
    input.id+='-'+side;
    r.wrap.querySelector('label').htmlFor=input.id;
    input.setAttribute('aria-label',title+' · '+input.getAttribute('aria-label'));
    const number=r.wrap.querySelector('input[type=number]');
    number.setAttribute('aria-label',title+' · '+number.getAttribute('aria-label'));
    fields.append(r.wrap);
   }
   updates.push(joints=>{
    if(!joints||!picker.isConnected)return;
    preset(joints);
    const v=rig.curlLevels(a.hands,joints,side);
    rows[0].show(average(v));
    v.forEach((n,i)=>rows[i+1].show(Math.round(n)));
   });
   settings.push(disclosure('curl-'+side,title+' · '+t('curl'),fields));
  }
  parent.append(pickers,...settings);
  sync=joints=>updates.forEach(update=>update(joints));
 }
 return {joints,hands,select,cancel,hide,beginActor,fullscreen,sample:(values,committed)=>sync(values,committed)};
}
