import {bindColorInput, inkChanged, mountHairGradient} from './hair-gradient-control.js';
import {mountHeadgearControls} from './customizer-headgear-controls.js';
import {catalogEnglish, interfaceText} from './customizer-language.js';
import {createGearBrandFilter} from './gear-brand-filter.js';
import {compatibleWeapon, createWeaponMount, setupWeaponPicker} from './pose-weapons.js';
import {selection} from './weapon-forms.js';
import {loadingFailure} from './loading-failure.js';
import {capturePng, setupExportDialog} from './customizer-png.js';
import * as THREE from './vendor/three/build/three.module.min.js';
import {OrbitControls} from './vendor/three/examples/jsm/controls/OrbitControls.js';
import {setupPosePanel} from './customizer-pose-menu.js';
import {lookAction} from './look-state.js';
import {mountSavedLooks} from './saved-looks.js';
import {loadProfile} from './look-profiles.js';

// Both entry pages use this editor. Each supplies its own saved-view and scene handoff behavior.
export function mountCharacterEditor({gameKey,readStart,saveView,openScene,studio}){
  const gameName={spl2:'喷2',spl3:'喷3',raiders:'涂击队'}[gameKey];
  const separateGear=gameKey!=='raiders';
  let DEFAULTS,SKIN_PRESETS,setSkinColor,restoreSkinSave,normalize,assemble,dispose,tintCharacter,setEye,exportCharacter,supports,headgearAvailable,wearFlags;

  const $=s=>document.querySelector(s),stage=$('#character-stage'),status=$('#stage-message'),overlay=$('#stage-status'),retry=$('#retry-character'),download=$('#download-character'),previewFeedback=$('#preview-feedback'),downloadStatus=$('#download-status');
  let catalog,state,model,renderer,controls,camera,scene,requestId=0,exporting=false,loading=true,hasError=false;
  const appearanceKey=gameKey+'-character-v1';
  const storageKey=studio?'studio-preview-'+appearanceKey:appearanceKey;
  let previewPose='rest',poseData=null,poseTicket=0,poseBusy=false,poseFrame=0,poseMenu,loadPreviewPose,setPreviewPose;
  const weaponMount = createWeaponMount();
  let weapon = '', weaponBusy = false, weaponRevision = 0;
  const showWeapon = setupWeaponPicker($('#panel-pose'), key => {
    const current=selection(weapon), next=selection(key);
    const reframe=current.key!==next.key||current.form!==next.form;
    weapon = key;
    saveView?.({weapon:key});
    refreshWeapon(reframe);
  }, {filter:key=>poseMenu?.setWeapon(key),color:()=>state?.color,preview:hex=>{
    weaponMount.preview(hex);render();
  }});
  async function refreshWeapon(frame = true) {
    const wasEquipped = weaponMount.equipped;
    const revision = ++weaponRevision;
    weapon = compatibleWeapon(previewPose, weapon);
    weaponBusy = Boolean(weapon && model && !loading);
    showWeapon(previewPose, weapon, weaponBusy && weapon !== wasEquipped);
    updateDownload();
    try {
      await weaponMount.set(loading ? null : model, previewPose, weapon);
      if (revision !== weaponRevision || !model || loading) return;
      if (!poseFrame && (frame || (!wasEquipped && weapon))) fitCamera();
      else render();
      previewFeedback.textContent = '';
    } catch (error) {
      if (revision !== weaponRevision) return;
      weapon = weaponMount.equipped;
      saveView?.({weapon});
      showWeapon(previewPose, weapon);
      previewFeedback.textContent = loadingFailure('武器加载失败，请重新选择。');
      render();
    } finally {
      if (revision === weaponRevision) { weaponBusy = false; showWeapon(previewPose, weapon); updateDownload(); }
    }
  }
  let previewBeforeHeadgear;
  let readAdjustmentKey,readHeadgearRules;
  let wearKind='clothes';
  const wearKey=()=>({clothes:'outfit',bottoms:'bottom'})[wearKind]||wearKind;
  const brandFilter=separateGear?createGearBrandFilter(()=>{
    outfitChoices();
    $('.outfit-scroll').scrollTop=0;
  }):null;
  const headgearControls=mountHeadgearControls($('#outfit-choices'),$('#headgear-style'),value=>change({headgearAdjustment:value}),frameHeadgear,studio?null:brandFilter?.select);
  if(studio&&brandFilter)$('#wear-categories').after(brandFilter.select);
  function showStatus(message,error=false){status.textContent=message;overlay.hidden=!message;retry.hidden=!error;}
  const portraitButton = $('#open-portrait');
  const sceneButton = $(studio?'#open-studio':'#open-scene');
  const exportTrigger=$('#open-export'), exportOptions=$('#export-options'), dice=$('#randomize-character');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function rollDiceIcon() {
    const icon = dice.querySelector('svg');
    for (const previous of icon.getAnimations()) {
      previous.onfinish = null;
      previous.cancel();
    }
    const faces = [1, 2, 3, 4, 5, 6].filter(face => face !== Number(icon.dataset.face));
    const next = String(faces[Math.floor(Math.random() * faces.length)]);
    function land() {
      icon.dataset.face = next;
      for (const pip of icon.querySelectorAll('circle')) {
        pip.setAttribute('visibility', pip.dataset.faces.includes(next) ? 'visible' : 'hidden');
      }
    }
    if (reducedMotion.matches) {
      land();
      return;
    }
    const roll = icon.animate([
      {transform: 'rotate(0deg)'},
      {transform: 'rotate(-12deg)', offset: 0.25},
      {transform: 'rotate(16deg)', offset: 0.6},
      {transform: 'rotate(0deg)'}
    ], {duration: 300, easing: 'ease-in-out'});
    roll.onfinish = land;
  }
  function updateDownload(){
    window.dispatchEvent(new Event('ink-look-ready'));
    const unavailable=loading||poseBusy||weaponBusy||exporting||hasError||!model;
    portraitButton.disabled=exportTrigger.disabled=dice.disabled=unavailable;
    if(sceneButton)sceneButton.disabled=unavailable;
    for(const option of exportOptions.querySelectorAll('[data-format]'))option.disabled=unavailable;
    for(const el of document.querySelectorAll('.editor-toolbar,.editor-panel'))el.inert=exporting;
    $('#reset-character').disabled=exporting;
  }
  function persist(){if(studio?.edit)return;try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{} }
  function render(){if(renderer&&scene&&camera)renderer.render(scene,camera);}
  function frameHeadgear(editing){
    if(!camera||!controls)return;
    if(editing){
      const outfit=$('#panel-outfit'),toggle=outfit.querySelector('.headgear-edit');
      const scroll=outfit.scrollTop;
      if(!studio&&toggle&&outfit.scrollHeight>outfit.clientHeight){
        outfit.scrollTop+=toggle.getBoundingClientRect().top-outfit.getBoundingClientRect().top-6;
      }
      previewBeforeHeadgear={scroll,position:camera.position.clone(),target:controls.target.clone(),limit:controls.maxDistance};
      fitCamera();
    }else if(previewBeforeHeadgear){
      if(!studio)$('#panel-outfit').scrollTop=previewBeforeHeadgear.scroll;
      camera.position.copy(previewBeforeHeadgear.position);
      controls.target.copy(previewBeforeHeadgear.target);
      controls.maxDistance=previewBeforeHeadgear.limit;
      previewBeforeHeadgear=null;
      if(!controls.update())render();
    }
  }
  function framing(reset=false){
    if(!camera||!controls)return;
    const box=model?new THREE.Box3().setFromObject(model.character):new THREE.Box3(new THREE.Vector3(-1,0,-.4),new THREE.Vector3(1,2,.4));
    if(headgearControls.editing&&model){
      const head=model.rig.getObjectByName('Head').getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.27,0));
      box.setFromCenterAndSize(head,new THREE.Vector3(1.12,1.05,.90));
    }
    const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    const direction=reset?new THREE.Vector3(.12,.08,1).normalize():camera.position.clone().sub(controls.target).normalize();
    const angle=Math.tan(THREE.MathUtils.degToRad(camera.fov)/2);
    let distance=Math.max(size.y/(2*angle),Math.max(size.x,size.z)/(2*angle*Math.max(.1,camera.aspect)))*1.16;
    if(model && previewPose!=='rest'){
      // Viewed at an angle, a hand or shoe may be much closer to the lens than the body's center.
      const right=new THREE.Vector3().crossVectors(camera.up,direction).normalize();
      const up=new THREE.Vector3().crossVectors(direction,right);
      const corner=new THREE.Vector3();
      distance=0;
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        corner.set(x,y,z).sub(center);
        const halfHeight=Math.max(Math.abs(corner.dot(up)),Math.abs(corner.dot(right))/camera.aspect);
        distance=Math.max(distance,corner.dot(direction)+1.12*halfHeight/angle);
      }
    }
    return {center,position:center.clone().addScaledVector(direction,distance),limit:Math.max(7,distance*2)};
  }
  function fitCamera(reset=false){
    if(!camera||!controls)return;
    const frame=framing(reset);
    controls.target.copy(frame.center);camera.position.copy(frame.position);controls.maxDistance=frame.limit;if(!controls.update())render();
  }
  function cancelPoseMotion(){
    cancelAnimationFrame(poseFrame);poseFrame=0;
  }
  function transitionToPose(){
    cancelPoseMotion();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){setPreviewPose(model,poseData);fitCamera();return;}
    const startTarget=controls.target.clone(),startCamera=camera.position.clone();
    const blend=setPreviewPose(model,poseData,true),end=framing();
    controls.maxDistance=Math.max(controls.maxDistance,end.limit);
    const start=performance.now();
    // Ease out over the same 420 ms as the site's navigation. A new selection starts at the visible pose.
    function tick(now){
      const time=Math.min(1,(now-start)/420),t=1-(1-time)**4;
      blend(t);controls.target.lerpVectors(startTarget,end.center,t);camera.position.lerpVectors(startCamera,end.position,t);
      if(!controls.update())render();
      poseFrame=time<1?requestAnimationFrame(tick):0;
      if (!poseFrame && weapon) fitCamera();
    }
    tick(start);
  }
  async function choosePose(id,reveal=false,look=null,example){
    const ticket=++poseTicket;
    poseBusy=true;updateDownload();
    poseMenu.select(id,reveal);
    try{
      const data=await loadPreviewPose(id);
      if(ticket!==poseTicket)return false;
      if(look)weapon=look.weapon;
      else if(example&&!compatibleWeapon(id,weapon))weapon=example;
      if(weaponMount.equipped!==compatibleWeapon(id,weapon))weaponMount.clear();
      previewPose=id;poseData=data;saveView?.({pose:id,weapon:compatibleWeapon(id,weapon)});
      if(look){
        const rebuildTask=change(look.state);
        if(rebuildTask){await rebuildTask;return ticket===poseTicket&&!hasError;}
      }
      if(model&&!loading&&!hasError)transitionToPose();
      await refreshWeapon();
      return ticket===poseTicket&&!hasError;
    }catch(error){
      if(ticket!==poseTicket)return false;
      poseMenu.select(previewPose,reveal);previewFeedback.textContent=loadingFailure('姿势加载失败。');
      return false;
    }finally{
      if(ticket===poseTicket){poseBusy=false;updateDownload();}
    }
  }
  function selectedButtons(container,id){for(const b of container.querySelectorAll('button[data-id]'))b.setAttribute('aria-pressed',String(b.dataset.id===String(id)));}
  const syncHairGradient=mountHairGradient($('#hair-gradient'),change);
  function syncColors(){
    syncHairGradient(state,separateGear||!catalog.outfits.find(item=>item.id===state.outfit)?.hideHair);
    for (const [prefix, color] of [['hair',state.color], ['skin',state.skinColor]]) {
      const hex = $('#' + prefix + '-hex');
      $('#' + prefix + '-color').value = hex.value = color;
      hex.setCustomValidity('');
    }
    selectedButtons($('#hair-swatches'),state.color);if(!studio)selectedButtons($('#skin-swatches'),state.skinPreset);selectedButtons($('#eye-swatches'),state.eye);
  }
  function syncHeadgearAdjustment(){
    if(studio&&!separateGear)return;
    const key=gameKey==='raiders'||wearKind==='headgear' ? readAdjustmentKey?.(catalog,state) : '';
    headgearControls.sync(key,state.headgearAdjustment,key ? readHeadgearRules?.(catalog,state) : {});
  }
  function sync(){
    for(const input of document.querySelectorAll('.identity-options input'))input.checked=input.value===state[input.name];
    syncColors();
    selectedButtons($('#hair-choices'),state.hair);selectedButtons($('#outfit-choices'),state[wearKey()]);
    selectedButtons($('#brow-choices'),state.brow);

    if(!separateGear)syncHeadgearAdjustment();
    if(separateGear){
      const flags=wearFlags(catalog,state);
      const blocked=wearKind==='shoes'&&flags.integratedShoes?'这套衣服自带鞋子，换下后恢复所选鞋子。'
        :wearKind==='bottoms'&&flags.hidePants?'这套衣服自带下装，换下后恢复所选裤子。'
        :wearKind==='headgear'&&flags.integratedHeadgear?'这套衣服自带帽子，换下后恢复所选发饰。':'';
      $('#headgear-style').hidden=wearKind!=='headgear'||!flags.alternateHeadgear;
      $('#headgear-style').value=state.headgearStyle;
      syncHeadgearAdjustment();
      $('#wear-notice').textContent=blocked;
      $('#wear-notice').hidden=!blocked;
      for(const button of $('#outfit-choices').querySelectorAll('button'))button.disabled=!!blocked;
    }
  }
  function choices(target,entries,onSelect){
    target.replaceChildren(...entries.map(entry=>{
      const button=document.createElement('button');button.type='button';button.className='choice-button';button.dataset.id=entry.id;button.setAttribute('aria-pressed', 'false');button.setAttribute('aria-label',entry.accessibleName||entry.name);
      if(entry.poster){const img=document.createElement('img');img.src=entry.poster;img.alt='';img.loading='lazy';img.width=128;img.height=128;button.append(img);}
      else{const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 40 40');icon.setAttribute('aria-hidden','true');icon.innerHTML='<circle cx="20" cy="20" r="13"/><path d="m11 29 18-18"/>';button.classList.add('choice-none');button.append(icon);}
      button.addEventListener('click',()=>onSelect(entry.id));return button;
    }));
  }
  function hairChoices(){choices($('#hair-choices'),catalog.hair.filter(x=>x.species===state.species&&(gameKey!=='spl2'||supports(x,state.gender))).map(x=>({...x,poster:x.variants?.[state.gender]?.poster||x.poster})),id=>change({hair:id}));}
  function browChoices(){choices($('#brow-choices'),catalog.brows.filter(x=>x.species===state.species&&x.gender===state.gender).map(x=>({...x,id:String(x.style)})),id=>change({brow:Number(id)}));}
  function outfitChoices(){
    let entries;
    if(!separateGear)entries=catalog.outfits;
    else if(wearKind==='headgear')entries=catalog.headgear.filter(entry=>headgearAvailable(entry,state));
    else entries=catalog[wearKind].filter(entry=>supports(entry,state.gender));
    if(brandFilter)entries=brandFilter.filter(entries,wearKind);
    if(studio)entries=studio.filter(entries,outfitChoices);
    choices($('#outfit-choices'),entries.map(entry=>({...entry,poster:entry.variants?.[state.gender]?.poster||entry.poster})),id=>{
      const key=wearKey();
      change(key==='headgear'&&id!==state.headgear?{headgear:id,headgearStyle:0}:{[key]:id});
    });
    selectedButtons($('#outfit-choices'),state[wearKey()]);
    if(separateGear)sync();
  }
  function swatches(target,entries,onSelect){
    target.replaceChildren(...entries.map(e=>{const b=document.createElement('button');b.type='button';b.className='swatch';b.style.setProperty('--swatch',e.color);b.dataset.id=e.id;b.title=e.name;b.setAttribute('aria-label',e.name);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>onSelect(e.id));return b;}));
  }
  async function rebuild(resetView=false){
    ++weaponRevision;weaponMount.clear();weaponBusy=false;
    cancelPoseMotion();
    const ticket=++requestId;loading=true;hasError=false;updateDownload();showStatus('加载搭配…');previewFeedback.textContent='';downloadStatus.textContent='';
    const requested={...state};
    let next;
    try{
      next=await assemble(catalog,requested,()=>ticket!==requestId);
      if(ticket!==requestId){dispose(next.character);return;}
      next.adjustHeadgear?.(state.headgearAdjustment);
      // Colour changes during a model load apply to the newest selected values.
      tintCharacter(next.tints,state);setEye(next,state.eye);setSkinColor(next.skin,state.skinColor,state.skinPreset);next.state={...state};
      if(setPreviewPose && previewPose!=='rest')setPreviewPose(next,poseData);
      const previous=model;model=next;scene.add(model.character);if(previous){scene.remove(previous.character);dispose(previous.character);}
      showStatus('');loading=false;hasError=false;updateDownload();fitCamera(resetView||!previous);
      if(weapon) await refreshWeapon();
    }catch(e){if(next&&next!==model)dispose(next.character);if(ticket!==requestId)return;loading=false;hasError=true;showStatus(loadingFailure('搭配加载失败。'),true);updateDownload();}
  }
  function change(patch){
    if ('skinColor' in patch && !('skinPreset' in patch)) patch={...patch,skinPreset:null};
    const previous={...state};state=normalize({...state,...patch},catalog);persist();
    if(['species','gender','hair','brow','outfit','bottom','headgear','headgearStyle','shoes'].some(k=>state[k]!==previous[k])){
      if(previous.species!==state.species||separateGear&&previous.gender!==state.gender)hairChoices();
      if(separateGear&&['species','gender','hair'].some(k=>state[k]!==previous[k]))outfitChoices();
      if(previous.species!==state.species||previous.gender!==state.gender)browChoices();
      sync();return rebuild();
    }
    syncColors();
    if(Object.hasOwn(patch,'headgearAdjustment'))syncHeadgearAdjustment();
    if(model&&!loading&&!hasError){
      if(previous.headgearAdjustment!==state.headgearAdjustment)model.adjustHeadgear?.(state.headgearAdjustment);
      if(inkChanged(previous,state)){
        tintCharacter(model.tints,state);
        if(weapon)showWeapon(previewPose,weapon,weaponBusy);
      }
      if(previous.eye!==state.eye)setEye(model,state.eye);
      if(previous.skinColor!==state.skinColor||previous.skinPreset!==state.skinPreset)setSkinColor(model.skin,state.skinColor,state.skinPreset);
      model.state={...state};render();
    }
  }
  function activateTab(tab){
    if(tab.id!=='tab-outfit')headgearControls.close();
    for(const button of document.querySelectorAll('[role=tab]')){const active=button===tab;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;$('#'+button.getAttribute('aria-controls')).hidden=!active;}
    if(tab.id==='tab-pose')poseMenu.showSelected();
    saveView?.({tab:tab.id.slice(4)});
  }
  async function init(){
    try{
      document.documentElement.dataset.game=gameKey;
      if(studio)document.title='奇迹鱿鱿 · '+gameName;
      const profile=await loadProfile(gameKey);
      const {core}=profile;
      readAdjustmentKey=core.headgearAdjustmentKey;
      readHeadgearRules=core.headgearRules;
      ({DEFAULTS,SKIN_PRESETS,setSkinColor,restoreSkinSave,normalize,assemble,dispose,tintCharacter,setEye,exportCharacter,supports,headgearAvailable,wearFlags,setPreviewPose,loadPreviewPose}=core);
      if(setPreviewPose){
        const poses=core.previewPoses;
        poseMenu=setupPosePanel($('#panel-pose'),poses,(id,example)=>choosePose(id,false,null,example));
        $('#tab-pose').hidden=false;
        if(poses.length>0){
          dice.hidden=false;
          dice.addEventListener('click',()=>{
            const choices=poseMenu.randomChoices().filter(pose=>pose.id!==previewPose);
            if (choices.length) {
              choosePose(choices[Math.floor(Math.random() * choices.length)].id, true);
              rollDiceIcon();
            }
          });
        }
      }
      catalog=profile.catalog;
      if((separateGear||catalog.game)&&catalog.game!==gameKey)throw Error('搭配目录不匹配，请刷新重试');
      $('#wear-categories').hidden=!separateGear;
      if(!studio)$('#brow-choices').closest('fieldset').hidden=!catalog.brows.length;
      $('#headgear-style').onchange=event=>change({headgearStyle:Number(event.target.value)});
      const wearTabs = document.querySelectorAll('#wear-categories button');
      for (const button of wearTabs) button.addEventListener('click', () => {
        if (wearKind === button.dataset.kind) return;
        wearKind = button.dataset.kind;
        studio?.resetSearch();
        for (const tab of wearTabs) tab.setAttribute('aria-pressed', String(tab === button));
        outfitChoices();
        $('.outfit-scroll').scrollTop = 0;
      });

      let saved;
      try{
        const raw=localStorage.getItem(storageKey)||(studio?localStorage.getItem(appearanceKey):null);
        if(raw)saved=JSON.parse(raw);
      }catch{}
      const start=readStart(core,saved);
      if(start.action){
        try{
          const {pose}=start.action;
          poseData=await loadPreviewPose(pose);
          previewPose=pose;weapon=start.action.weapon;
          poseMenu.select(pose,true);
          showWeapon(pose,weapon);
        }catch{
          if(start.shared)previewFeedback.textContent=loadingFailure('姿势加载失败。');
          else{previewPose='rest';poseData=null;weapon='';}
        }
      }
      state=normalize(start.state,catalog);
      if(start.shared)persist();
      renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.LinearToneMapping;renderer.toneMappingExposure=1;
      renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-label','角色三维预览，拖动旋转、滚轮或双指缩放，也可使用方向键平移');stage.prepend(renderer.domElement);
      scene=new THREE.Scene();scene.background=new THREE.Color('#171717');camera=new THREE.PerspectiveCamera(34,1,.01,100);
      scene.add(new THREE.HemisphereLight(0xffffff,0x6f737e,2.6));const key=new THREE.DirectionalLight(0xffffff,2.5);key.position.set(3,5,5);scene.add(key);const fill=new THREE.DirectionalLight(0xaabfff,1.2);fill.position.set(-3,2,-3);scene.add(fill);
      controls=new OrbitControls(camera,renderer.domElement);controls.minDistance=.7;controls.maxDistance=7;controls.maxPolarAngle=Math.PI*.95;controls.enablePan=true;controls.addEventListener('change',render);controls.listenToKeyEvents(renderer.domElement);
      controls.addEventListener('start',()=>{if(poseFrame){cancelPoseMotion();setPreviewPose(model,poseData);render();}});
      new ResizeObserver(()=>{const r=stage.getBoundingClientRect();camera.aspect=r.width/r.height;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false);fitCamera();}).observe(stage);
      fitCamera(true);hairChoices();browChoices();outfitChoices();
      mountSavedLooks($('#open-looks'),{
        game:gameKey,initialEdit:start.initialEdit,suggestedName:start.shared?.name,
        current:()=>!loading&&!hasError&&!poseBusy&&!weaponBusy&&model?({game:gameKey,state,pose:previewPose,weapon:weaponMount.equipped,name:(separateGear?catalog.clothes:catalog.outfits).find(item=>item.id===state.outfit)?.name}):null,
        previewAssets:()=>({core,catalog}),
        apply:look=>{
          const {pose,weapon}=lookAction(look.state,core.previewPoses);
          const appearance=normalize(restoreSkinSave(look.state)||look.state,catalog);
          return choosePose(pose,true,{weapon,state:appearance});
        }
      });
      swatches($('#hair-swatches'),['#ff5d1c','#f5cc26','#a5d83d','#25b89a','#3587ed','#6147d4','#b546da','#ef68ae','#eeeeee','#222222'].map(x=>({id:x,color:x,name:x})),color=>change({color}));
      if(!studio)swatches($('#skin-swatches'),SKIN_PRESETS.map((color,i)=>({id:String(i),color,name:interfaceText('肤色')+' '+(i+1)})),preset=>change({skinPreset:Number(preset)}));
      swatches($('#eye-swatches'),catalog.eyes.map((x,i)=>({...x,id:String(i)})),eye=>change({eye:Number(eye)}));sync();
      for(const input of document.querySelectorAll('.identity-options input'))input.addEventListener('change',()=>{if(input.checked)change({[input.name]:input.value});});
      for (const [prefix, key] of [['hair','color'], ['skin','skinColor']]) {
        const picker = $('#' + prefix + '-color'), hex = $('#' + prefix + '-hex');
        bindColorInput(picker, hex, color => {
          if (color !== state[key] || (key === 'skinColor' && state.skinPreset !== null)) change({[key]:color});
        });
      }
      const tabs=[...$('.editor-tabs').querySelectorAll('[role=tab]:not([hidden])')];
      const tabName=name=>!studio&&name==='character'?'hair':name;
      const initialTab = tabs.find(tab => tab.id === 'tab-' + tabName(new URLSearchParams(location.search).get('tab')))
        || tabs.find(tab => tab.id === 'tab-' + tabName(start.tab));
      if (initialTab) activateTab(initialTab);
      for(const [index,tab] of tabs.entries()){
        tab.addEventListener('click',()=>activateTab(tab));
        tab.addEventListener('keydown',event=>{
          const next={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
          if(next===undefined)return;
          event.preventDefault();activateTab(tabs[next]);tabs[next].focus();
        });
      }
      $('#reset-character').addEventListener('click',event=>{
        if (!reducedMotion.matches) {
          const label = event.currentTarget.querySelector('span');
          for (const previous of label.getAnimations()) previous.cancel();
          label.animate([{transform: 'var(--pressed-transform)'}, {transform: 'none'}],
            {duration: 180, easing: 'ease-out'});
        }
        if(studio){
          weapon='';showWeapon('rest','');++poseTicket;poseBusy=false;previewPose='rest';poseData=null;poseMenu?.reset();
          restoreAppearance();
        }else{
          cancelPoseMotion();
          if(model&&poseData&&previewPose!=='rest')setPreviewPose(model,poseData);
          fitCamera(true);
        }
      });
      function restoreAppearance(){
        window.dispatchEvent(new Event('ink-new-look'));
        state=normalize(DEFAULTS,catalog);persist();hairChoices();browChoices();outfitChoices();sync();rebuild(true);
      }
      const restoreDefault=$('#restore-default');
      let restoreTimer;
      restoreDefault?.addEventListener('click',()=>{
        // A second click within a few seconds confirms, so one stray click can't wipe a look.
        if(!restoreDefault.hasAttribute('data-armed')){
          restoreDefault.setAttribute('data-armed','');restoreDefault.textContent=interfaceText('再点一次，恢复默认外观');
          restoreTimer=setTimeout(()=>{restoreDefault.removeAttribute('data-armed');restoreDefault.textContent=interfaceText('恢复默认外观');},4000);
          return;
        }
        clearTimeout(restoreTimer);restoreDefault.removeAttribute('data-armed');restoreDefault.textContent=interfaceText('恢复默认外观');
        restoreAppearance();
      });
      retry.addEventListener('click',()=>rebuild());
      renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();hasError=true;updateDownload();showStatus('三维预览已暂停，正在恢复…');});
      renderer.domElement.addEventListener('webglcontextrestored',()=>rebuild());
      async function downloadModel(format,transparent=false){
        if(exportTrigger.disabled)return;exporting=true;updateDownload();downloadStatus.textContent=format==='png'?'正在导出 PNG…':'正在打包模型与贴图…';
        const selected=model,selection={...model.state};
        try{
          const outfit=(separateGear?catalog.clothes:catalog.outfits).find(x=>x.id===selection.outfit);
          const outfitName=document.documentElement.lang==='en' ? catalogEnglish(outfit,gameKey) : outfit.name;
          const title=[gameName,selection.species==='squid'?'鱿鱼':'章鱼',selection.gender==='female'?'女':'男'].map(interfaceText).concat(outfitName).join('-');
          let blob;
          if(format==='png'){
            blob=await capturePng(renderer,scene,camera,transparent);
          }else if(format==='vrm'){
            const {exportVRM}=await import('./customizer-vrm.js');
            blob=await exportVRM(selected,title);
          }else{
            if(format==='glb'&&weaponMount.equipped&&poseFrame){
              cancelPoseMotion();setPreviewPose(selected,poseData);fitCamera();
            }
            const pose=format==='blend'?poseData:weaponMount.equipped?{keepCurrent:true}:null;
            const bytes=await exportCharacter(selected,pose);
            blob=format==='blend' ? await (await import('./customizer-blend.js')).blenderCharacter(bytes)
              : new Blob([bytes],{type:'model/gltf-binary'});
          }
          const url=URL.createObjectURL(blob),a=document.createElement('a');
          a.href=url;a.download=`${title}${transparent?"-transparent":""}.${format}`;a.style.display='none';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
          downloadStatus.textContent=format==='blend'?'在 Blender 中打开文件，点击 ▶ 或按 Alt + P 载入搭配，然后保存。':`已生成 ${format.toUpperCase()} · ${(blob.size/1024/1024).toFixed(1)} MB`;
        }catch(e){downloadStatus.textContent='下载未完成，请重新点击下载。';console.error(e);}
        finally{exporting=false;updateDownload();}
      }
      portraitButton.addEventListener('click', () => {
        if (portraitButton.disabled) return;
        const url=new URL('./avatar-studio.html',import.meta.url);
        url.searchParams.set('from',studio?'preview':'customizer');
        url.searchParams.set('game',gameKey);
        // Carry the active outfit even when the user chose not to persist a change.
        try {sessionStorage.setItem('ink-studio-source',JSON.stringify({game:gameKey,state,pose:previewPose,weapon}));} catch {}
        location.assign(url.href);
      });
      sceneButton?.addEventListener('click',()=>openScene({game:gameKey,state,pose:previewPose,weapon},showStatus));
      setupExportDialog(exportTrigger,exportOptions,downloadModel);
      if(studio?.edit?.pose&&studio.edit.pose!=='rest'&&setPreviewPose){
        weapon=studio.edit.weapon||'';
        await choosePose(studio.edit.pose);
      }
      await rebuild();
      if (start.shot) {
        const notice = document.querySelector('#credit-dialog');
        if (notice.open) await new Promise(resolve => notice.addEventListener('close', resolve, {once: true}));
        if (!portraitButton.disabled) portraitButton.click();
      }
    }catch(e){showStatus(loadingFailure(e.message?.includes('WebGL')?'当前浏览器无法开启三维预览，可以尝试开启硬件加速。':'页面加载失败。'),true);retry.onclick=()=>location.reload();download.disabled=true;}
  }
  init();
}
