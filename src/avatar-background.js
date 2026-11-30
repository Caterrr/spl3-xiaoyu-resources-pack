import {setupBackgroundPresets,presetName,presetUrl} from './avatar-background-presets.js?v=e0da31ce3e2f';
import {CanvasTexture, MirroredRepeatWrapping, SRGBColorSpace} from './vendor/three/build/three.module.min.js';

const photoKey = 'ink-avatar-background-photo';
const size = 1024;
const colorPattern = /^#[a-f\d]{6}$/i;
const modes = new Set(['solid','gradient','dots','photo']);
const legacyAngles = {diagonal:135,vertical:180,horizontal:90};
const gradientPresets = [
  ['杏桃','#ffd0b5','#f082a9'],
  ['雾蓝','#bce9fa','#5c8adb'],
  ['暮紫','#e2d0ff','#8969c6'],
  ['青柠','#e9f3bb','#76cbb1']
];
const defaults = {
  type:'solid',
  solid:'#eee9df',
  gradient:{first:gradientPresets[0][1],second:gradientPresets[0][2],angle:135},
  dots:{first:'#fff1df',second:'#f1839d',size:36,density:11},
  photo:{zoom:100,x:50,y:50,source:'preset',preset:null}
};

const color = (value, fallback) => colorPattern.test(value || '') ? value : fallback;
const numeric = (value, min, max, fallback) => Number.isFinite(value)
  ? Math.max(min,Math.min(max,value))
  : fallback;

function adjustedPhoto(image, settings, edge) {
  const width=image.naturalWidth||image.width, height=image.naturalHeight||image.height;
  const scale = Math.max(edge/width,edge/height) * settings.zoom/100;
  return {width:width*scale,height:height*scale};
}

export function setupAvatarBackground(colors, chooseSwatch, getGame, onChange) {
  const el = id => document.getElementById(id);
  const colorControls = document.querySelectorAll('[data-paper-color]');
  const modeButtons = document.querySelectorAll('[data-paper-mode]');
  const sections = document.querySelectorAll('[data-paper-controls]');
  const photoSources = document.querySelectorAll('[data-photo-source]');
  const photoPanels = document.querySelectorAll('[data-photo-panel]');
  const presetButtons = new Map();
  const dial = el('gradient-dial');
  const angleControl = el('gradient-direction');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = MirroredRepeatWrapping;
  let settings = structuredClone(defaults), photo, pending = false, revision = 0;
  let presetPhoto, loadedPreset, presetRevision=0, presetPending=false;
  const presets=setupBackgroundPresets(getGame,applyPreset);

  function paint() {
    const {type,solid,gradient,dots} = settings;
    ctx.fillStyle = solid;
    if (type==='gradient') {
      const radians=gradient.angle*Math.PI/180;
      const x=Math.sin(radians), y=-Math.cos(radians);
      const center=size/2;
      const extent=center*(Math.abs(x)+Math.abs(y));
      const fill=ctx.createLinearGradient(center-x*extent,center-y*extent,center+x*extent,center+y*extent);
      fill.addColorStop(0,gradient.first);
      fill.addColorStop(1,gradient.second);
      ctx.fillStyle=fill;
    } else if (type==='dots') {
      ctx.fillStyle=dots.first;
    }
    ctx.fillRect(0,0,size,size);
    if (type==='dots') {
      const spacing=size/dots.density;
      ctx.fillStyle=dots.second;
      for (let y=spacing/2,row=0;y<size+spacing;y+=spacing,row++) {
        for (let x=(row%2)*spacing/2;x<size+spacing;x+=spacing) {
          ctx.beginPath();
          ctx.arc(x,y,Math.min(size*dots.size/2200,spacing*.43),0,Math.PI*2);
          ctx.fill();
        }
      }
    }
    if (type==='photo'&&settings.photo.source==='preset'&&presetPhoto) {
      const {width,height}=adjustedPhoto(presetPhoto,{zoom:100},size);
      ctx.drawImage(presetPhoto,(size-width)/2,(size-height)/2,width,height);
    }
    if (type==='photo'&&settings.photo.source==='upload'&&photo) {
      const {width,height}=adjustedPhoto(photo,settings.photo,size);
      ctx.drawImage(photo,(size-width)*settings.photo.x/100,(size-height)*settings.photo.y/100,width,height);
    }
    texture.needsUpdate=true;
  }

  function syncControls() {
    for (const button of modeButtons) button.setAttribute('aria-pressed',String(button.dataset.paperMode===settings.type));
    for (const section of sections) section.hidden=section.dataset.paperControls!==settings.type;
    for (const button of el('papers').children) button.setAttribute('aria-pressed',String(button.dataset.value===settings.solid));
    for (const control of colorControls) {
      const [section,key]=control.dataset.paperColor.split('.');
      control.value=key?settings[section][key]:settings[section];
    }
    for (const [button,[first,second]] of presetButtons) {
      button.setAttribute('aria-pressed',String(settings.gradient.first===first&&settings.gradient.second===second));
    }
    const angle=settings.gradient.angle;
    angleControl.value=angle;
    angleControl.setAttribute('aria-valuetext',angle+'°');
    dial.style.setProperty('--dial-angle',angle+'deg');
    el('gradient-direction-value').value=angle+'°';
    el('dot-size').value=settings.dots.size;
    el('dot-density').value=settings.dots.density;
    for(const control of photoSources)control.setAttribute('aria-pressed',String(control.dataset.photoSource===settings.photo.source));
    for(const panel of photoPanels)panel.hidden=panel.dataset.photoPanel!==settings.photo.source;
    presets.select(settings.photo.preset);
    el('avatar-photo-transform').hidden=!photo;
    el('avatar-photo-remove').hidden=!photo;
    el('avatar-photo-choose').textContent=photo?'更换图片':'选择图片';
    for (const key of ['zoom','x','y']) el('avatar-photo-'+key).value=settings.photo[key];
    if (photo) {
      const extent=adjustedPhoto(photo,settings.photo,size);
      el('avatar-photo-x').disabled=extent.width<size+1;
      el('avatar-photo-y').disabled=extent.height<size+1;
    }
    el('avatar-photo-scale').value=settings.photo.zoom+'%';
  }

  function update() {
    syncControls();
    paint();
    onChange();
  }

  function restore(draft, fallback) {
    const saved=draft.backdrop;
    settings={
      type:modes.has(saved?.type)?saved.type:'solid',
      solid:color(saved?.solid,color(draft.paper,color(fallback,defaults.solid))),
      gradient:{
        first:color(saved?.gradient?.first,defaults.gradient.first),
        second:color(saved?.gradient?.second,defaults.gradient.second),
        angle:Math.round(numeric(saved?.gradient?.angle,0,359,
          Object.hasOwn(legacyAngles,saved?.gradient?.direction)?legacyAngles[saved.gradient.direction]:defaults.gradient.angle))
      },
      dots:{
        first:color(saved?.dots?.first,defaults.dots.first),
        second:color(saved?.dots?.second,defaults.dots.second),
        size:numeric(saved?.dots?.size,16,70,defaults.dots.size),
        density:numeric(saved?.dots?.density,5,21,defaults.dots.density)
      },
      photo:{
        zoom:numeric(saved?.photo?.zoom,100,280,100),
        x:numeric(saved?.photo?.x,0,100,50),
        y:numeric(saved?.photo?.y,0,100,50),
        source:saved?.photo?.source==='upload'||(!saved?.photo?.source&&saved?.type==='photo')?'upload':'preset',
        preset:presetName(saved?.photo?.preset)?saved.photo.preset:null
      }
    };
    if(settings.photo.preset!==loadedPreset)presetPhoto=null;
    ++presetRevision;
    presetPending=false;
    syncControls();
    paint();
    if(settings.type==='photo'&&settings.photo.source==='preset')openPresets();
  }

  function openPresets(){
    const name=settings.photo.preset;
    presets.open(name);
    if(name&&(name!==loadedPreset||!presetPhoto)&&!presetPending)applyPreset(name);
  }

  async function applyPreset(name){
    const ticket=++presetRevision;
    const message=el('nso-image-status');
    if(name===loadedPreset&&presetPhoto){
      presetPending=false;
      message.textContent='';
      settings.photo.preset=name;
      update();
      return;
    }
    presetPending=true;
    message.textContent='正在读取图片…';
    onChange();
    try{
      const image=new Image();
      image.src=presetUrl(name);
      await image.decode();
      if(ticket!==presetRevision)return;
      presetPhoto=image;
      settings.photo.preset=loadedPreset=name;
      message.textContent='';
    }catch{
      if(ticket===presetRevision)message.textContent='背景图片加载失败，请重试。';
    }finally{
      if(ticket===presetRevision){presetPending=false;update();}
    }
  }

  for (const button of modeButtons) button.onclick=()=>{
    settings.type=button.dataset.paperMode;
    update();
    if(settings.type==='photo'&&settings.photo.source==='preset')openPresets();
  };
  for(const button of photoSources)button.onclick=()=>{
    settings.photo.source=button.dataset.photoSource;
    update();
    if(settings.photo.source==='preset')openPresets();
  };
  chooseSwatch(el('papers'),colors.map(([label,value])=>({label,color:value,value})),settings.solid,value=>{
    settings.solid=value;update();
  });
  for (const [name,first,second] of gradientPresets) {
    const button=document.createElement('button');
    button.type='button';
    button.setAttribute('aria-label',name);
    button.title=name;
    button.style.background=`linear-gradient(135deg,${first},${second})`;
    button.onclick=()=>{settings.gradient.first=first;settings.gradient.second=second;update();};
    presetButtons.set(button,[first,second]);
    el('gradient-presets').append(button);
  }
  for (const control of colorControls) control.oninput=()=>{
    const [section,key]=control.dataset.paperColor.split('.');
    if(key)settings[section][key]=control.value;
    else settings[section]=control.value;
    update();
  };
  function setAngle(angle) {
    if(angle===settings.gradient.angle)return;
    settings.gradient.angle=angle;
    update();
  }
  function angleFromPointer(event) {
    const bounds=dial.getBoundingClientRect();
    const x=event.clientX-bounds.left-bounds.width/2;
    const y=event.clientY-bounds.top-bounds.height/2;
    if(Math.hypot(x,y)<5)return;
    const degrees=Math.atan2(x,-y)*180/Math.PI;
    setAngle((Math.round(degrees)+360)%360);
  }
  angleControl.oninput=()=>setAngle(angleControl.valueAsNumber);
  dial.addEventListener('pointerdown',event=>{
    if(event.button!==0||!event.isPrimary)return;
    angleControl.focus({preventScroll:true});
    dial.setPointerCapture(event.pointerId);
    angleFromPointer(event);
  });
  dial.addEventListener('pointermove',event=>{
    if(dial.hasPointerCapture(event.pointerId))angleFromPointer(event);
  });
  el('dot-size').oninput=event=>{settings.dots.size=event.target.valueAsNumber;update();};
  el('dot-density').oninput=event=>{settings.dots.density=event.target.valueAsNumber;update();};
  for (const key of ['zoom','x','y']) el('avatar-photo-'+key).oninput=event=>{
    settings.photo[key]=event.target.valueAsNumber;update();
  };
  function resetPhotoPosition() {
    Object.assign(settings.photo,{zoom:100,x:50,y:50});
  }
  el('avatar-photo-reset').onclick=()=>{resetPhotoPosition();update();};
  el('avatar-photo-choose').onclick=()=>el('avatar-photo-file').click();

  async function loadPhoto(source, file) {
    const ticket=++revision;
    const message=el('avatar-photo-status');
    pending=true;
    if(file)message.textContent='正在读取图片…';
    onChange();
    try {
      const image=new Image();
      image.src=source;
      await image.decode();
      if(ticket!==revision)return;
      if(!image.naturalWidth||!image.naturalHeight)throw Error();
      if(file) {
        const ratio=Math.min(1,1440/Math.max(image.naturalWidth,image.naturalHeight));
        const upload=document.createElement('canvas');
        upload.width=Math.max(1,Math.round(ratio*image.naturalWidth));
        upload.height=Math.max(1,Math.round(ratio*image.naturalHeight));
        upload.getContext('2d').drawImage(image,0,0,upload.width,upload.height);
        photo=upload;
        resetPhotoPosition();
        try {
          const data=upload.toDataURL('image/webp',.82);
          if(data.length>800000)throw Error();
          localStorage.setItem(photoKey,data);
          message.textContent='';
        } catch {
          try {localStorage.removeItem(photoKey);}catch{}
          message.textContent='图片可在本次使用，刷新后需重新选择。';
        }
      } else {
        photo=image;
        message.textContent='';
      }
    } catch {
      if(ticket===revision)message.textContent='无法读取图片，请换一张重试。';
    } finally {
      if(file)URL.revokeObjectURL(source);
      if(ticket===revision){pending=false;update();}
    }
  }
  el('avatar-photo-file').onchange=event=>{
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    if(file.size>=25*1024*1024){
      el('avatar-photo-status').textContent='请选择小于 25 MB 的图片。';
      return;
    }
    loadPhoto(URL.createObjectURL(file),file);
  };
  el('avatar-photo-remove').onclick=()=>{
    ++revision;
    photo=null;
    pending=false;
    resetPhotoPosition();
    try {localStorage.removeItem(photoKey);}catch{}
    el('avatar-photo-status').textContent='';
    update();
    el('avatar-photo-choose').focus();
  };

  restore({});
  return {
    texture,
    restore,
    loadStoredPhoto(){
      let data;
      try {data=localStorage.getItem(photoKey);}catch{}
      if(data)loadPhoto(data);
    },
    get settings(){return structuredClone(settings);},
    get pending(){return settings.type==='photo'&&(settings.photo.source==='preset'?presetPending:pending);},
    frame(x,y){
      texture.repeat.set(x,y);
      texture.offset.set((1-x)/2,(1-y)/2);
    }
  };
}
