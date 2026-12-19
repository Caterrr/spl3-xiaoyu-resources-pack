import index from './weapon-form-index.js';
import closedBrellas from './closed-brellas.js';

const words={
 brightness:['亮度','Brightness','明るさ','밝기'],reset:['重置亮度','Reset brightness','明るさをリセット','밝기 초기화'],
 original:['原始形态','Original form','元の形態','기본 형태'],
 form:['武器形态','Weapon form','ブキの形態','무기 형태'],light:['补光','Fill light','補助光','보조광'],
 auto:['跟随姿势','Match pose','ポーズに合わせる','포즈에 맞춤'],
 open:['撑开','Open','展開','펼치기'],closed:['收起','Closed','収納','접기'],
 vertical:['竖挥','Vertical','縦振り','세로 휘두르기'],side:['横挥','Horizontal','横振り','가로 휘두르기'],press:['压笔','Pressed','押し付け','누르기'],
 wide:['展开','Extended','展開','펼치기'],fold:['折叠','Folded','折りたたみ','접기'],
 case:['入鞘','Sheathed','納刀','납도'],draw:['拔刀','Drawn','抜刀','발도'],cut:['挥斩','Slash','斬撃','베기'],
 relax:['松弦','Relaxed','通常','기본'],half:['半拉弓','Partial draw','半引き','반 당김'],pull:['拉满','Full draw','最大まで引く','끝까지 당김'],
 base:['常态','Standard','通常','기본'],extend:['展开','Extended','展開','펼치기'],charge:['蓄力','Charged','チャージ','차지'],fire:['发射','Firing','発射','발사'],
 long:['长射程','Long range','長射程','장거리'],short:['短射程','Short range','短射程','단거리'],
 off:['关闭','Off','オフ','끄기'],soft:['柔和','Soft','弱','약하게'],medium:['明亮','Bright','中','밝게'],strong:['强光','Strong','強','강하게']
};
export function weaponLabel(key){
 const lang=document.documentElement.lang.split('-')[0];
 return words[key][{en:1,ja:2,ko:3}[lang]||0];
}
export function formOptions(id){
 return Object.hasOwn(index,id)?index[id].slice(1):[];
}
// Keep saved looks, shared codes and project handoffs compatible with the original family/game/id.
export function selection(value=''){
 const [key,form='',light]=String(value||'').split('~'),id=key.split('/')[2];
 return {key,id,form:formOptions(id).includes(form)?form:'',light:[1,2,3].includes(+light)?+light:0};
}
export function weaponKey({key,form,light}){
 if(!key)return '';
 return key+(form||light?'~'+(form||''):'')+(light?'~'+light:'');
}
export function resolveForm(id,form,pose){
 const options=formOptions(id);
 if(options.includes(form))return form;
 return options[0]==='open'&&/^Emote_Win_Shlt0[13]_EdWait$/.test(pose)?'closed':options[0];
}
export function formAsset(item,form){
 if(form!=='closed'||!Object.hasOwn(closedBrellas,item.id))return item;
 const variant=closedBrellas[item.id];
 return {...item,...variant,glb:new URL(variant.glb,import.meta.url).href,glbManifest:false};
}
let pending;
async function recipes(){
 return pending??=fetch(new URL('./weapon-ink/forms.json',import.meta.url)).then(r=>{
  if(!r.ok)throw Error('武器形态加载失败');
  return r.json();
 }).catch(error=>{pending=undefined;throw error;});
}
export async function shapeWeapon(blob,item,form){
 const choices=formOptions(item.id);
 if(!choices.includes(form)||!item.glbSha256?.startsWith(index[item.id][0]))return blob;
 if(form==='closed'&&Object.hasOwn(closedBrellas,item.id))return blob;
 if(form===choices[0]&&(form!=='open'||Object.hasOwn(closedBrellas,item.id)))return blob;
 const data=choices[0]==='open'?{canopy:form}:(await recipes())[item.id]?.[form];
 if(!data)throw Error('武器形态数据不可用');
 const {applyForm}=await import('./weapon-ink/shape.mjs');
 return applyForm(blob,data);
}

// Extra indirect light only on the weapon. Never change its colour textures or exported materials.
export function weaponFill(root,level){
 const intensity=[0,0.18,0.42,0.85][level];
 if(!intensity)return;
 const seen=new Set();
 root.traverse(o=>{
  if(!o.isMesh)return;
  for(const m of [o.material].flat()){
   if(seen.has(m)||!m.isMeshStandardMaterial)continue;
   seen.add(m);
   m.onBeforeCompile=shader=>{
    shader.uniforms.weaponFill={value:intensity};
    shader.fragmentShader='uniform float weaponFill;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',
     '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * weaponFill;');
   };
  }
 });
}

export function weaponControls(id,{form='',light=0},change,held=false){
 const options=formOptions(id);
 const row=document.createElement('div');row.className='weapon-controls';
 function field(key,choices,value){
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=weaponLabel(key);select.setAttribute('aria-label',label.textContent);
  select.className='weapon-'+key;
  for(const [v,name] of choices)select.add(new Option(weaponLabel(name),v));
  select.value=value;
  select.onchange=()=>change({[key]:key==='light'?+select.value:select.value});
  label.append(select);row.append(label);
 }
 if(options.length){
  const choices=options.map(k=>[k,k]);
  if(held&&options[0]==='open')choices.unshift(['','auto']);
  field('form',choices,choices.some(([k])=>k===form)?form:choices[0][0]);
 }
 field('light',['off','soft','medium','strong'].map((k,i)=>[i,k]),light);
 return row;
}

// Always start from the verified source, never from a previously deformed pose.
export async function weaponModel(item,choice,signal){
 const form=resolveForm(item.id,choice),asset=formAsset(item,form);
 const {loadModelFile}=await import('./model-files.js');
 const source=await loadModelFile(asset,'glb',{signal});
 const blob=await shapeWeapon(source,item,form);
 signal.throwIfAborted();
 return {asset,blob,changed:asset!==item||blob!==source};
}
