import {beginPoseEdit,clearFingers,curlFingers,isRotatable,poseFields,resetJoint} from './pose-rig.mjs';
import {rigText,jointName} from './rig-text.mjs';

const svg=path=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
const magnifier=svg('<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10h6"/><path data-plus="" d="M10 7v6"/>');
const orbit=svg('<ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-30 12 12)"/><ellipse cx="12" cy="12" rx="4.5" ry="10" transform="rotate(-30 12 12)"/>');
const format=v=>String(+v.toFixed(2));
const fullReset=(c,rotate)=>!rotate&&['bend','reach'].includes(c.type);

export function createRigPanel({make,btn,menu,disclosure,lang,text,stage,selected,refresh,patch,activate}){
 const t=k=>rigText(k,lang()),name=c=>jointName(c,lang());
 const options={id:'Head',mirror:false,rotate:false,pin:false};
 let sync=()=>{},cancelInput,full=false;
 const dock=make('div','',{class:'sb-fields sb-rig-dock',hidden:''});
 document.querySelector('.sb-stagebar').prepend(dock);
 const hud=make('div','',{class:'sb-rig-hud',hidden:''});
 const focus=btn('',()=>stage()?.zoomJoint(options.id),{id:'rig-focus'});
 const rotate=btn('',()=>{
  options.rotate=!options.rotate;stage().configurePose(options);refresh();
 },{id:'rig-rotate'});
 focus.innerHTML=magnifier;rotate.innerHTML=orbit;
 const current=make('span'),mode=make('span');
 focus.append(current);rotate.append(mode);hud.append(focus,rotate);
 document.getElementById('stage-box').append(hud);

 function cancel(){
  cancelInput?.();
  stage()?.cancelPose();
 }
 function select(id,fromStage=false){
  if(!fromStage){cancel();activate();}
  const editor=stage(),controls=editor?.entry(selected()?.id)?.puppet?.controls;
  const from=controls?.get(options.id),to=controls?.get(id);
  options.id=id;options.rotate=false;
  if(!fromStage&&to){
   // Detail targets can be smaller than a fingertip in a full-body view.
   // Don't zoom again for each knuckle or override a manual orbit.
   const detail=c=>['face','hair','fingers'].includes(c?.group);
   if(from?.group!==to.group&&detail(to))editor.zoomJoint(id,true);
   else if(!detail(to)&&detail(from))editor.unfocus();
   else if(editor.focused()&&(!detail(to)||to.group==='fingers'&&from?.side!==to.side))editor.zoomJoint(id,true);
  }
  editor?.configurePose(options);refresh();
 }
 function hide(){hud.hidden=dock.hidden=true;dock.replaceChildren();sync=()=>{};}
 function fullscreen(value){
  full=value;
  if(!hud.hidden)refresh();
 }
 function beginActor(){
  cancel();options.rotate=false;options.id='Head';options.mirror=false;options.pin=false;hide();
 }
 function updateHUD(c){
  const zoomed=!!stage()?.focused();
  focus.setAttribute('aria-pressed',String(zoomed));
  focus.title=zoomed?t('unfocus'):t('focus')+' · '+name(c);
  focus.setAttribute('aria-label',focus.title);
  current.textContent=name(c);
  rotate.hidden=!isRotatable(c);
  rotate.setAttribute('aria-pressed',String(options.rotate));
  mode.textContent=t('rings');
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
  const all=[...rig.controls.values()],c=rig.controls.get(options.id)??all[0];
  if(!c)return;
  options.id=c.id;
  if(!isRotatable(c))options.rotate=false;
  stage().configurePose(options);
  hud.hidden=!active;updateHUD(c);
  const groups=['body','face','fingers','hair','other'].filter(k=>all.some(x=>x.group===k));
  const selectors=make('div','',{class:'sb-rig-pickers'});
  const group=menu(t('group'),groups.map(k=>[k,t(k)]),c.group,k=>select(all.find(x=>x.group===k).id));
  const target=menu(text('joint'),all.filter(x=>x.group===c.group).map(x=>[x.id,name(x)]),c.id,select);
  group.querySelector('select').id='rig-group';target.querySelector('select').id='rig-joint';
  const clear=()=>resetJoint(rig,c,a.joints,options);
  const limb=fullReset(c,options.rotate);
  const label=limb?t(c.family==='leg'?'resetLeg':'resetArm'):t('reset');
  const reset=btn(label,()=>{
   const next=clear();
   if(options.pin&&c.type==='root'){
    const restored=beginPoseEdit(rig,c,a.joints,a.hands,options).reset(next);
    stage().commitPose(entry,restored);
   }else patch(a,{joints:next});
  },{'data-pose-action':'reset-joint'});
  reset.title=limb?label:label+' · '+name(c);
  reset.setAttribute('aria-label',reset.title);
  selectors.append(group,target,reset);
  dock.hidden=!active||!full;
  if(dock.hidden){dock.replaceChildren();parent.append(selectors);}
  else dock.replaceChildren(selectors);

  const help=make('div','',{class:'sb-rig-actions'});
  const hint=options.rotate?'ringHint':c.type==='grip'?'gripHint':c.type==='gaze'?'aim':c.type==='bend'?'bendHint':c.type==='rotate'?'turnHint':'drag';
  if(!active)help.append(btn(t('mode'),()=>{activate();refresh();},{'data-pose-action':'activate'}));
  else if(c.id==='Gaze'){
   help.append(btn(t('camera'),()=>patch(a,{joints:rig.faceCamera(a.joints,stage().cameraPoint())}),{'data-rig-option':'camera'}),
    btn(t('fixed'),()=>patch(a,{joints:rig.setLook(rig.resolveLook(a.joints),!a.joints.Look_L)}),
     {'data-rig-option':'fixed','aria-pressed':String(!!a.joints.Look_L)}));
  }else help.append(make('span',t(hint)));
  if(c.mate&&rig.controls.has(c.mate))help.append(setting('mirror'));
  if(c.type==='root')help.append(setting('pin'));
  parent.append(help);
  const fields=make('div','',{class:'sb-rig-fields'}),extra=make('div','',{class:'sb-rig-fields'});
  const displays=new Map();
  for(const field of poseFields(rig,c,a.joints,options.rotate,a.hands)){
   const {name:key}=field;
   const adjust=range(field,()=>transaction(entry,a,()=>{
    const edit=beginPoseEdit(rig,c,a.joints,a.hands,options);
    return v=>edit.field(key,v);
   }));
   displays.set(key,adjust.show);
   const advanced=['upperTwist','lowerTwist'].includes(key)||c.type==='reach'&&['bend','swivel'].includes(key);
   (advanced?extra:fields).append(adjust.wrap);
  }
  parent.append(fields);
  if(extra.childElementCount)parent.append(disclosure('rig-'+c.type,t(c.type==='reach'?'rolls':'twist'),extra));
  const clearAll=btn(text('clearJoints'),()=>patch(a,{joints:{}}),{'data-pose-action':'clear'});
  function syncActions(){
   const count=Object.keys(a.joints).length;
   clearAll.disabled=!count;
   reset.disabled=Object.keys(clear()).length===count;
  }
  syncActions();parent.append(clearAll);
  sync=(values,committed)=>{
   if(!selectors.isConnected)return;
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
     const next=curlFingers(a.joints,side,index,value,levels.length);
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
