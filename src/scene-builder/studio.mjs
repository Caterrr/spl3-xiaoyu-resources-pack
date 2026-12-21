import {currentWeapon, groupPoses, poseCaption, poseClass, poseGroups} from '../weapon-poses.js';
import {groupModels} from '../catalog-visibility.mjs';
import {selection,weaponKey,weaponControls,weaponLabel,weaponFile} from '../weapon-forms.js';
import {createRigPanel} from './rig-panel.mjs';
import {mountHairGradient,bindColorInput} from '../hair-gradient-control.js';
import {mountHeadgearControls} from '../customizer-headgear-controls.js';
import {catalogEnglish,interfaceText} from '../customizer-language.js';
import weaponNames from '../weapon-display-names.js';
import {createGearBrandFilter} from '../gear-brand-filter.js';
import {makeCatalogSearch,catalogResult} from '../catalog-search.js';
import {showList,watchEnd} from '../list-pages.js';
import {projectText as pt} from './project-text.mjs';
import {assets,checkGLB,checkPhoto,commitProject,configuration,localProject,openProjectFile,packageProject} from './project-files.mjs';
import {readSceneHandoff,clearSceneHandoff} from './handoff.mjs';
import {loadProfile} from '../look-profiles.js';
import {savedLooks, syncLooks, changeLook as changeSavedLook} from '../account.js';
import {readLookInput,saveNewLook} from '../look-library.js';
import {createProjectPreviews} from './project-previews.mjs';
import {createScenePreviews} from './look-previews.mjs';
import {poseThumbnail} from '../pose-thumbnails.js';
import {listWeapons,compatibleWeapon} from './weapons.mjs';
import {saveModelFile,loadModelFile} from '../model-files.js';
import {presetCatalog,presetThumbnail} from '../background-presets.mjs';
import {wallpaperImage,wallpaperKey} from './wallpaper-image.mjs';
import {imageSettings,modelFormats} from './output.mjs';
import {makeStage,findItem,listModels,resource,drawBackground} from './render.mjs';
import {actor,project,readProjects,saveProjects,normalizeProject,uuid,copy,outputSize,sizes,swapFrame,limits,lights,games,modelSections,binary,clamp,initialCamera} from './project.mjs';

const $=id=>document.getElementById(id), panel=$('inspector'), dlg=$('scene-dialog'), body=$('dialog-body');
const nameOfLook=()=>selected()?.name??'搭配';
const previews=createScenePreviews({loadProfile,resource,hasWebGL:()=>Boolean(stage)});
const projectPreviews=createProjectPreviews({
 makeStage,drawBackground,hasWebGL:()=>Boolean(stage),
 currentStage:p=>p===doc&&!busy?stage:null
});
dlg.addEventListener('close',()=>{if(!dlg.open)projectPreviews.clear();});
const state=readProjects(),hadSaved=state.projects.length>0;
if(!state.projects.length){const p=project(pt('untitled'));p.selected=p.actors[0].id;state.projects.push(p);state.current=p.id;}
let doc=state.projects.find(p=>p.id===state.current)||state.projects[0];
const intakeUrl=new URL(location.href),carryToken=intakeUrl.searchParams.get('carry');
let importedLook=false,carryIssue='';
if(carryToken){
 try{
  const incoming=readSceneHandoff(sessionStorage,carryToken);
  if(incoming){
   if(hadSaved&&state.projects.length>=limits.projects)throw Error('PROJECT_LIMIT');
   const fresh=project(pt('portrait'),false),a=actor(incoming.game,'角色 1');
   a.state=incoming.state;a.pose=incoming.pose||'rest';a.weapon=incoming.weapon||'';
   fresh.actors=[a];fresh.selected=a.id;
   const normalized=normalizeProject(fresh);
   const target={projects:[...(hadSaved?state.projects:[]),normalized],current:normalized.id};
   saveProjects(target);
   state.projects=target.projects;state.current=target.current;doc=normalized;importedLook=true;
   clearSceneHandoff(sessionStorage);
  }else carryIssue='没有读到要带入的角色。请从奇迹鱿鱿再试一次。';
 }catch(e){carryIssue=e.message==='PROJECT_LIMIT'?'项目已满。请从「项目」清理一个项目后再带入角色。':'未能带入角色；原来的项目没有被替换。';}
 if(importedLook){
  intakeUrl.searchParams.delete('carry');history.replaceState(history.state,'',intakeUrl);
 }
}
let workspace='create', view='character', tool='view', axis='free', busy=false, openLibVersion=0, uiVersion=0, started=hadSaved, stage, cachedImage=null, imageKey=null;
let past=[],future=[],dragBase=null,lastCamera,saveTimer,backdropStamp,backdropImage;
const selected=()=>doc.actors.find(a=>a.id===doc.selected)||null;
let statusTimer,missingImage=false,imageRequest=0;
const note=(s,quiet=false)=>{
 clearTimeout(statusTimer);
 const el=$('status');el.textContent=s;el.dataset.quiet=String(quiet);
 if(s===t('started'))statusTimer=setTimeout(()=>el.dataset.quiet='true',3500);
};
const error=e=>note(e?.message||String(e));
const make=(tag,content='',attrs={})=>{const e=document.createElement(tag);if(content)e.textContent=content;for(const [k,v] of Object.entries(attrs))if(v!=null)e.setAttribute(k,v);return e;};
const option=(label,value)=>new Option(label,value), row=(...elements)=>{const e=make('div','',{class:'sb-row'});e.append(...elements);return e;};
const btn=(s,action,attrs={})=>{const e=make('button',s,{type:'button',...attrs});e.addEventListener('click',()=>Promise.resolve().then(action).catch(error));return e;};
const help=s=>make('p',s,{class:'sb-help'});
const copyByLang={
 builder:['专业模式','Pro Mode','プロモード','전문가 모드'],beta:['测试版','Beta','ベータ版','베타'],
 skip:['跳到场景工作区','Skip to scene','シーンへ移動','장면 작업 영역으로 건너뛰기'],
 background:['背景','Background','背景','배경'],scene:['场景','Scene','シーン','장면'],
 projects:['项目','Projects','プロジェクト','프로젝트'],
 firstAdd:['＋ 添加模型','＋ Add a model','＋ モデルを追加','＋ 모델 추가'],
 add:['添加角色或道具','Add a character or prop','キャラや小物を追加','캐릭터 또는 소품 추가'],
 models:['场景模型','Models in this scene','シーンのモデル','장면 속 모델'],modelActions:['模型操作','Model actions','モデルの操作','모델 작업'],
 addSpl2:['喷2角色','Splatoon 2 character','スプラ2のキャラ','스플래툰 2 캐릭터'],
 addSpl3:['喷3角色','Splatoon 3 character','スプラ3のキャラ','스플래툰 3 캐릭터'],addRaiders:['涂击队角色','Raiders character','レイダースのキャラ','레이더스 캐릭터'],
 library:['从模型库添加','Choose from library','ライブラリから選ぶ','라이브러리에서 선택'],import:['导入 GLB','Import GLB','GLB を読み込む','GLB 가져오기'],
 preview:['场景预览，拖动旋转或移动所选模型','Scene preview. Drag to rotate or move the selected model.','シーンのプレビュー。ドラッグで視点またはモデルを動かします。','장면 미리 보기. 드래그해 시점이나 선택한 모델을 움직입니다.'],
 resize:['调整预览高度','Resize preview','プレビューの高さを調整','미리 보기 높이 조절'],
 fit:['适配全景','Fit all models','全体を表示','전체 모델 맞춤'],fullscreen:['全屏预览','Full screen','全画面','전체 화면'],exitFull:['退出全屏','Exit full screen','全画面を終了','전체 화면 종료'],
 undo:['撤销','Undo','元に戻す','실행 취소'],redo:['重做','Redo','やり直す','다시 실행'],
 gestures:['拖动画面时','Drag to','ドラッグで操作','드래그 동작'],view:['视角','View','視点','시점'],move:['移动','Move','移動','이동'],axes:['方向','Axis','方向','방향'],
 poseTool:['姿势','Pose','ポーズ','포즈'],
 duplicate:['复制','Duplicate','複製','복제'],rename:['重命名','Rename','名前を変更','이름 바꾸기'],remove:['移除','Remove','取り除く','제거'],
 settings:['场景设置','Scene settings','シーン設定','장면 설정'],place:['摆放','Place','配置','배치'],style:['穿搭','Style','衣装','꾸미기'],
 character:['角色','Character','キャラ','캐릭터'],appearanceTab:['外观','Appearance','外見','외형'],favorites:['收藏','Favorites','お気に入り','즐겨찾기'],
 quality:['画质','Quality','画質','화질'],hair:['发型','Hair','髪型','헤어'],brows:['眉毛','Brows','眉','눈썹'],colors:['颜色','Colors','色','색상'],
 pose:['姿势','Pose','ポーズ','포즈'],camera:['镜头','Camera','カメラ','카메라'],light:['光照','Light','照明','조명'],canvas:['画布','Canvas','画面','캔버스'],
 position:['位置','Position','位置','위치'],leftRight:['左右 X','X · Left/right','X · 左右','X · 좌우'],upDown:['高度 Y','Y · Height','Y · 高さ','Y · 높이'],backFront:['前后 Z','Z · Depth','Z · 前後','Z · 앞뒤'],
 ground:['贴地','Snap to floor','床に合わせる','바닥에 맞춤'],reset:['复位','Reset','リセット','초기화'],orientation:['旋转与比例','Rotation and scale','回転と大きさ','회전 및 크기'],
 hide:['隐藏模型','Hide model','モデルを隠す','모델 숨기기'],show:['显示模型','Show model','モデルを表示','모델 표시'],pin:['锁定位置','Lock position','位置を固定','위치 잠금'],unpin:['解锁位置','Unlock position','位置の固定を解除','위치 잠금 해제'],
 modelForm:['模型形态','Model form','モデルの形態','모델 형태'],
 searchModel:['查找模型','Search models','モデルを検索','모델 검색'],
 wearCategory:['服装分类','Clothing category','服の種類','의상 분류'],wearSearch:['搜索服装','Search clothes','服を検索','의상 검색'],wearTools:['搭配工具','Look tools','コーデの操作','코디 도구'],appearance:['角色外观','Character details','キャラの外見','캐릭터 외형'],
 poseCategory:['姿势分类','Pose category','ポーズの種類','포즈 분류'],poseSearch:['搜索姿势','Search poses','ポーズを検索','포즈 검색'],commonPoses:['常用姿势','Common poses','よく使うポーズ','자주 쓰는 포즈'],allPoses:['全部','All','すべて','모두'],bodyPose:['整体姿势','Body','全身ポーズ','전체 포즈'],hands:['手势','Hands','手の形','손 모양'],joints:['骨骼','Rig','ボーン','본'],
 randomPose:['随机姿势','Random pose','ランダム','무작위 포즈'],resetPose:['还原姿势','Reset pose','ポーズを戻す','포즈 초기화'],
 leftHand:['左手','Left hand','左手','왼손'],rightHand:['右手','Right hand','右手','오른손'],
 joint:['关节','Joint','関節','관절'],clearJoints:['清除关节细调','Reset joints','関節の調整をリセット','관절 초기화'],
 full:['全身','Full body','全身','전신'],
 half:['半身','Half body','上半身','상반신'],
 closeShot:['特写','Close-up','アップ','클로즈업'],
 resetView:['重置视角','Reset view','視点をリセット','시점 초기화'],
 fov:['视野角度','Field of view','画角','시야각'],
 lockView:['锁定视角','Lock view','視点を固定','시점 고정'],
 coordinates:['精确坐标','Camera position','カメラ位置','카메라 위치'],
 face:['转向','Turn','向き','방향'],
 modelScale:['大小','Scale','大きさ','크기'],
 pitch:['前倾','Pitch','前後の傾き','앞뒤 기울기'],
 roll:['侧倾','Roll','左右の傾き','좌우 기울기'],
 upright:['竖直','Upright','立てる','세우기'],
 lieFlat:['放平','Lay flat','寝かせる','눕히기'],
 noBinding:['不绑定','None','なし','연결 안 함'],
 jointTarget:['挂点','Attach at','取付位置','부착 위치'],
 attachment:['绑定到角色','Attach to character','キャラに取り付ける','캐릭터에 부착'],
 studio:['摄影棚','Studio','スタジオ','스튜디오'],
 soft:['柔光','Soft','ソフト','부드러운 빛'],
 sunset:['日落','Sunset','夕焼け','석양'],
 neon:['霓虹','Neon','ネオン','네온'],
 daylight:['日光','Daylight','昼光','자연광'],
 dramatic:['戏剧光','Dramatic','ドラマチック','드라마틱'],
 flat:['平光','Flat','フラット','플랫'],
 manual:['手动调光','Adjust lighting','照明を調整','조명 조정'],
 ownLight:['独立补光','Model lighting','モデル別の照明','모델별 조명'],
 enabled:['启用','Enable','有効にする','사용'],
 ambient:['环境光','Ambient','環境光','환경광'],
 key:['主光','Key light','キーライト','주광'],
 azimuth:['主光方向','Key angle','主光の向き','주광 방향'],
 elevation:['主光高度','Key height','主光の高さ','주광 높이'],
 fill:['补光','Fill light','補助光','보조광'],
 rim:['轮廓光','Rim light','リムライト','윤곽광'],
 rimAzimuth:['轮廓光方向','Rim angle','リムの向き','윤곽광 방향'],
 rimElevation:['轮廓光高度','Rim height','リムの高さ','윤곽광 높이'],
 exposure:['曝光','Exposure','露出','노출'],
 shadowOpacity:['阴影浓度','Shadow depth','影の濃さ','그림자 농도'],
 softness:['阴影柔度','Softness','影の柔らかさ','그림자 부드러움'],
 sky:['天空','Sky','空','하늘'],
 bounce:['地面反光','Ground bounce','地面の反射光','지면 반사광'],
 keyColor:['主光色','Key color','主光の色','주광 색상'],
 fillColor:['补光色','Fill color','補助光の色','보조광 색상'],
 rimColor:['轮廓光色','Rim color','リムの色','윤곽광 색상'],
 shadows:['显示阴影','Show shadows','影を表示','그림자 표시'],
 tone:['色调映射','Tone mapping','トーンマッピング','톤 매핑'],
 neutral:['中性','Neutral','ニュートラル','중립'],
 linear:['线性','Linear','リニア','선형'],
 radial:['径向渐变','Radial gradient','円形グラデーション','방사형 그라데이션'],
 angle:['角度','Angle','角度','각도'],
 photo:['背景照片','Background photo','背景写真','배경 사진'],
 blur:['模糊','Blur','ぼかし','흐림'],
 dim:['压暗','Darken','暗さ','어둡게'],
 loadingScene:['正在装配场景…','Loading scene…','シーンを読み込み中…','장면 불러오는 중…'],
 emptyScene:['空白场景','Empty scene','空のシーン','빈 장면'],
 sceneReady:['场景就绪','Scene ready','シーンの準備完了','장면 준비 완료'],
 retry:['重试','Retry','再試行','다시 시도'],
 encodeError:['浏览器无法生成图片，请降低分辨率后重试。','Unable to create the image. Try a lower resolution.','画像を作成できません。解像度を下げてください。','이미지를 만들 수 없어요. 해상도를 낮춰 보세요.'],
 previewExport:['预览与导出','Preview & export','プレビューと書き出し','미리 보기 및 내보내기'],
 exportPreview:['导出预览','Export preview','書き出しプレビュー','내보내기 미리 보기'],
 backToCreate:['返回创作','Back to edit','編集に戻る','편집으로'],
 moreDownloads:['更多下载选项','More downloads','その他のダウンロード','추가 다운로드'],
 download:['下载 {type}','Download {type}','{type} を保存','{type} 저장'],
 downloading:['正在生成…','Preparing…','作成中…','준비 중…'],
 started:['已开始下载','Download started','ダウンロードを開始しました','다운로드를 시작했어요'],
 share:['分享上次图片','Share last image','前回の画像を共有','마지막 이미지 공유'],
 reference:['下载参考图','Reference images','参考画像を保存','참고 이미지 저장'],
 modelOutput:['下载模型','Download model','モデルを保存','모델 다운로드'],
 modelTarget:['选择模型','Choose model','モデルを選択','모델 선택'],
 lineart:['线稿','Line art','線画','선화'],depth:['深度','Depth','深度','깊이'],normal:['法线','Normals','法線','노멀'],clay:['白模','Clay','白モデル','클레이'],
 ratio:['画布比例','Aspect ratio','縦横比','화면 비율'],swap:['交换宽高','Swap width and height','幅と高さを入れ替え','너비와 높이 바꾸기'],
 frameWidth:['宽度','Width','幅','너비'],frameHeight:['高度','Height','高さ','높이'],
 custom:['自定义','Custom','カスタム','사용자 지정'],
 scale:['分辨率倍率','Resolution scale','解像度倍率','해상도 배율'],precision:['渲染精度','Render quality','レンダリング品質','렌더링 품질'],
 standard:['标准','Standard','標準','표준'],high:['高','High','高','높음'],ultra:['极致','Ultra','最高','최고'],
 format:['图片格式','Image format','画像形式','이미지 형식'],
 alpha:['透明背景仅支持 PNG','Transparency requires PNG','透過背景は PNG のみ','투명 배경은 PNG만 지원'],
 limit:['已按画布上限调整尺寸','Size reduced to fit the canvas limit','キャンバスの上限に合わせて縮小しました','캔버스 한도에 맞게 크기가 조정되었어요'],
 noContent:['在「场景」添加或显示模型，或更换背景。','Add or show a model in Scene, or choose a background.','「シーン」でモデルを追加・表示するか、背景を選んでください。','장면에서 모델을 추가하거나 표시하거나, 배경을 선택하세요.'],
 presetFailed:['背景加载失败，请重新选择。','Background unavailable. Select it to retry.','背景を読み込めません。もう一度選択してください。','배경을 불러올 수 없습니다. 다시 선택해 주세요.'],
 noPhoto:['请先选择背景照片。','Choose a background photo first.','背景写真を選んでください。','배경 사진을 먼저 선택하세요.']
};
let langIndex=0;
const t=key=>copyByLang[key][langIndex];
const displayName=a=>a.kind==='character'&&/^角色 \d+$/.test(a.name)?a.name.replace('角色',t('character')):a.name;
function setLanguage(){
 langIndex=({en:1,ja:2,ko:3})[document.documentElement.lang.split('-')[0]]??0;
 for(const e of document.querySelectorAll('[data-scene-copy]'))e.textContent=t(e.dataset.sceneCopy);
 for(const e of document.querySelectorAll('[data-scene-aria]')){
  const label=t(e.dataset.sceneAria);e.setAttribute('aria-label',label);
  if(e.hasAttribute('title'))e.title=label;
 }
 const wrap=[0,2].includes(langIndex) ? ['（','）'] : [' (',')'];
 document.title=t('builder')+wrap[0]+t('beta')+wrap[1]+' · 奇迹鱿鱿';
 document.querySelector('#surface canvas')?.setAttribute('aria-label',t('preview'));
}
const disclosureState=new Set();
function disclosure(key,title,...items){
 const d=make('details','',{class:'sb-disclosure'});d.open=disclosureState.has(key);
 d.append(make('summary',title),...items);
 d.addEventListener('toggle',()=>{if(!d.isConnected)return;d.open?disclosureState.add(key):disclosureState.delete(key);});
 return d;
}
function updateProjectBadge(){ $('projects').title=doc.name; }

function field(label,e){const l=make('label');l.append(make('span',label),e);return l;}
function group(title,...elements){const f=make('fieldset');if(title)f.append(make('legend',title));f.append(...elements);return f;}
function menu(title,list,value,onChange){const e=make('select','',{'aria-label':title});e.replaceChildren(...list.map(([v,s])=>option(s,v)));e.value=String(value??'');e.addEventListener('change',()=>Promise.resolve(onChange(e.value)).catch(error));return field(title,e);}
function textField(title,value,fn,{type='text',min,max,step,maxLength=100}={}){const e=make('input','',{type,'aria-label':title,min,max,step,maxlength:maxLength});e.value=value??'';e.addEventListener('change',()=>Promise.resolve(fn(type==='number'?+e.value:e.value)).catch(error));return field(title,e);}
function slider(title,value,min,max,step,fn){
 const e=make('input','',{type:'range',min,max,step,'aria-label':title}), l=make('label','',{class:'sb-slider'}), h=make('span',title), n=make('output',String(value));l.append(h,e,n);e.value=value;
 e.addEventListener('input',()=>{n.textContent=e.value;fn(+e.value,false);});e.addEventListener('change',()=>fn(+e.value,true));return l;
}
function flag(title,value,fn){const l=make('label','',{class:'sb-toggle'}),e=make('input','',{type:'checkbox','aria-label':title});e.checked=!!value;l.append(e,title);e.addEventListener('change',()=>fn(e.checked));return l;}
function colorInput(title,value,fn){const i=make('input','',{type:'color','aria-label':title});i.value=value;i.addEventListener('change',()=>fn(i.value));return i;}
function swatch(title,value,fn){return field(title,colorInput(title,value,fn));}
function put(target,saved=doc){
 const index=state.projects.findIndex(p=>p.id===saved.id);if(index>=0)state.projects[index]=saved;else state.projects.push(saved);
 state.current=target;try{saveProjects(state);}catch{note(pt('storageError'));}
}
function save(){doc.updated=Date.now();clearTimeout(saveTimer);put(doc.id);updateProjectBadge();}
function postpone(){clearTimeout(saveTimer);saveTimer=setTimeout(save,240);}
function push(before=copy(doc)){past.push(before);if(past.length>65)past.shift();future=[];buttons();}
function change(fn,{rebuild=false,redraw=true}={}){
 if(busy)return;push();fn(doc);save();if(redraw)refresh();if(rebuild)void buildScene();else updateVisual();
}
function liveEdit(fn,final,rebuild=false){
 if(busy)return;
 dragBase??=copy(doc);fn(doc);if(final){push(dragBase);dragBase=null;save();}else postpone();
 if(rebuild){if(final)void buildScene();}else updateVisual();if(final)buttons();
}
function replace(from,to){
 if(busy)return;
 rigPanel.cancel();if(!from.length)return;
 const previous=doc;
 to.push(copy(doc));doc=normalizeProject(from.pop());save();
 resume(stage?.focused()&&previous.selected===doc.selected&&JSON.stringify(previous.camera)===JSON.stringify(doc.camera));
}
function buttons(){
 $('undo').disabled=busy||!past.length;$('redo').disabled=busy||!future.length;
 for(const id of ['remove','rename','duplicate','toggle-visible','toggle-locked'])$(id).disabled=!selected()||busy;
 $('projects').disabled=previewButton.disabled=backButton.disabled=busy;
 $('inspector-panel').inert=busy;
 $('surface').inert=busy;
 $('fit').disabled=busy;
 $('stage-panel').querySelector('.sb-stagebar').inert=busy;
 syncDownload();
 const a=selected();
 document.querySelector('[data-tool=move]').disabled=!a||busy;
 document.querySelector('[data-tool=pose]').disabled=a?.kind!=='character'||a.hidden||!stage?.entry(a.id)?.ready||busy;
}
function select(id){
 if(id===doc.selected)return;
 if(!doc.actors.some(a=>a.id===id)||busy)return;rigPanel.beginActor();doc.selected=id;save();refresh();stage?.mark(id);
}
function updateVisual(){
 if(!stage)return;
 stage.setupLight(doc.lighting);
 const entry=selected();stage.mark(entry?.id);updateWallpaper();
}
const characterTabs=['character','style','pose','favorites'];
function tabs(){
 const a=selected();
 if(characterTabs.includes(view)&&view!=='favorites'&&a?.kind!=='character')view='actor';
 for(const b of document.querySelectorAll('[data-tab]')){
  b.hidden=b.dataset.sectionMode!=='both'&&b.dataset.sectionMode!==workspace;
  b.disabled=characterTabs.includes(b.dataset.tab)&&b.dataset.tab!=='favorites'&&a?.kind!=='character';
  b.setAttribute('aria-pressed',String(b.dataset.tab===view));
 }
}
const axisSets={
 view:[['free',['自由','Free','自由','자유']],['x',['平移','Pan','左右','좌우']],['y',['升降','Lift','上下','상하']],['z',['推拉','Zoom','ズーム','줌']],['rotate',['环绕','Orbit','回転','회전']]],
 move:[['free',['地面','Ground','地面','바닥']],['x',['左右','Sides','左右','좌우']],['y',['高度','Height','高さ','높이']],['z',['前后','Depth','奥行き','깊이']],['rotate',['转向','Turn','向き','방향']]]
};
const axisToggle=$('axis-toggle'), axisPicker=$('axis-chips');
function showAxis(open,{focus=false}={}){
 axisPicker.hidden=!open;axisToggle.setAttribute('aria-expanded',String(open));
 if(open&&focus)axisPicker.querySelector('[aria-pressed=true]')?.focus();
}
function applyTool(next,nextAxis){
 if(tool!==next){rigPanel.cancel();showAxis(false);}
 if(next!=='pose')rigPanel.hide();
 axis=nextAxis??(tool===next?axis:'free');
 tool=next;
 stage?.mode(tool,axis);
 for(const b of document.querySelectorAll('button[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
 const choices=axisSets[tool];
 $('gesture-direction').hidden=!choices;
 if(!choices){showAxis(false);return;}
 const direction=choices.find(([k])=>k===axis)?.[1][langIndex]??t('axes');
 const activeAxis=axis==='rotate'?'↻':axis.toUpperCase();
 const axisText=axis==='free'?t('axes'):activeAxis;
 $('axis-label').textContent=axisText;
 axisToggle.setAttribute('aria-label',t('axes')+' · '+direction);
 axisToggle.title=t('axes')+' · '+direction;
 axisPicker.replaceChildren(...choices.map(([k,labels])=>{
  const mark={x:'X ',y:'Y ',z:'Z ',rotate:'↻ '}[k]||'';
  return btn(mark+labels[langIndex],()=>{axis=k;applyTool(tool);showAxis(false);axisToggle.focus({preventScroll:true});},{'data-axis':k,'aria-pressed':String(axis===k)});
 }));
}
axisToggle.addEventListener('click',event=>showAxis(axisPicker.hidden,{focus:!event.detail}));
document.addEventListener('click',e=>{
 if(!axisPicker.hidden&&!e.target.closest('.sb-direction'))showAxis(false);
});
function refresh(){
 const active=selected();const list=$('objects');
 $('roster').hidden=!doc.actors.length||(workspace==='export'&&!['actor','light'].includes(view));
 const focused=document.activeElement?.dataset.sceneObject;
 const previousScroll=list.scrollLeft;
 list.replaceChildren(...doc.actors.map((a,i)=>{
  const li=make('li'), type=a.kind==='character'?games[a.game]:'GLB',stateLabel=a.hidden?t('hide'):a.anchored?t('pin'):'';
  const b=btn('',()=>select(a.id),{'aria-pressed':String(a===active),'data-scene-object':a.id,title:[a.name,type,stateLabel].filter(Boolean).join(' · ')});
  b.append(make('small',a.hidden?'○':a.anchored?'◇':String(i+1),{'aria-hidden':'true'}),make('span',displayName(a),{class:'name'}));li.append(b);return li;
 }));
 list.scrollLeft=previousScroll;
 const selectedChip=[...list.querySelectorAll('button')].find(b=>b.dataset.sceneObject===active?.id);
 if(focused&&selectedChip)selectedChip.focus({preventScroll:true});
 if(selectedChip&&selectedChip.offsetLeft+selectedChip.offsetWidth>list.scrollLeft+list.clientWidth)list.scrollLeft=selectedChip.offsetLeft+selectedChip.offsetWidth-list.clientWidth;
 $('selection-tools').hidden=!active;
 $('toggle-visible').textContent=t(active?.hidden?'show':'hide');
 $('toggle-locked').textContent=t(active?.anchored?'unpin':'pin');
 $('scene-empty').hidden=!!doc.actors.length||workspace==='export';
 if((!active&&tool==='move')||(tool==='pose'&&(active?.kind!=='character'||active.hidden||view!=='pose'||poseArea!=='joints')))applyTool('view');
 tabs();updateProjectBadge();modelDownloads();const ready=inspector();buttons();return ready;
}
let buildVersion=0,projectChange=0;
async function buildScene({fit=false}={}){
 if(!stage)return;
 const v=++buildVersion, first=!started,pid=projectChange;
 note(t(doc.actors.length?'loadingScene':'emptyScene'));
 const pending=stage.sync(doc.actors);modelDownloads();syncDownload();
 const r=await pending;
 // Older builds can finish last and release the final loading lock.
 if(r.stale||v!==buildVersion||pid!==projectChange){syncDownload();return;}
 if((fit||first)&&doc.actors.length&&!r.errors.length){started=true;stage.frame();}else if(!r.errors.length&&doc.actors.length)started=true;
 $('retry-scene').hidden=!r.errors.length;note(r.errors.length?r.errors.join('；'):t(doc.actors.length?'sceneReady':'emptyScene'),!r.errors.length);
 if(missingImage&&doc.wallpaper.background==='photo'&&!r.errors.length)note(pt('missingPhoto'));
 updateVisual();modelDownloads();buttons();
 projectPreviews.refresh(doc);
 // The actor panel may need newly loaded skeleton/pose options.
 if(view==='character')previewEyes($('eye-swatches'),selected());
 if(view==='pose'||(view==='actor'&&selected()?.attach))void inspector();
}
function resume(keepView=false){
 rigPanel.cancel();projectChange++;dragBase=null;lastCamera=null;
 if(!keepView)stage?.setCamera(doc.camera);
 refresh();updateWallpaper();void buildScene();
}

function resize(){
 if(busy)return;
 $('inspector-panel').style.setProperty('--stage-space',$('stage-panel').offsetHeight+'px');
 const box=$('stage-box'),frame=$('frame');
 let w=box.clientWidth,h=box.clientHeight;
 if(workspace==='export'){
  const size=outputSize(doc.wallpaper),ratio=size.width/size.height;
  const maxW=w-18,maxH=h-18;
  w=Math.max(1,Math.round(Math.min(maxW,maxH*ratio)));
  h=Math.max(1,Math.round(Math.min(maxH,maxW/ratio)));
  frame.style.width=w+'px';frame.style.height=h+'px';
 }else if(frame.style.width){frame.style.width='';frame.style.height='';}
 const c=$('backdrop'), d=Math.min(devicePixelRatio||1,2);
 if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.max(1,Math.round(w*d));c.height=Math.max(1,Math.round(h*d));stage?.resize(w,h);}
 const stamp=JSON.stringify([c.width,c.height,doc.wallpaper]);
 if(stamp!==backdropStamp||cachedImage!==backdropImage){
  const ctx=c.getContext('2d');if(ctx)drawBackground(ctx,doc.wallpaper,cachedImage);
  backdropStamp=stamp;backdropImage=cachedImage;
 }
}
function updateWallpaper(){
 const w=doc.wallpaper,key=wallpaperKey(w);
 if(imageKey!==key){
  const request=++imageRequest;
  imageKey=key;missingImage=false;cachedImage?.close?.();cachedImage=null;
  if(key)wallpaperImage(w).catch(()=>null).then(img=>{
   if(request!==imageRequest){img?.close?.();return;}
   cachedImage=img;missingImage=!img;
   if(!img&&w.background==='photo')note(pt('missingPhoto'));
   resize();syncDownload();
  });
  syncDownload();
 }
 resize();
}
function add(a){
 if(doc.actors.length>=limits.actors)throw Error('一个场景最多放 '+limits.actors+' 件物件');
 const empty=!doc.actors.length;
 change(d=>{d.actors.push(a);d.selected=a.id;view='actor';},{redraw:true});
 void buildScene({fit:empty||!doc.camera.locked});
}
function addCharacter(g,look){
 const x=doc.actors.filter(a=>a.kind==='character').length;
 const a=actor(g,look?.name||'角色 '+(x+1),x===0?0:((x%2)?1:-1)*Math.ceil(x/2)*.87);
 if(look){a.state={...look.state};a.pose=look.state.pose||'rest';a.weapon=look.state.weapon||'';}
 add(a);
}
function duplicate(){
 const a=selected();if(!a)return;const n=copy(a);n.id=uuid();n.name=(n.name+' 副本').slice(0,72);n.x+=.42;add(n);
}
function rename(){
 const a=selected();if(!a)return;const v=prompt('物件名称',a.name);
 if(v?.trim())change(()=>{a.name=v.trim().slice(0,72);});
}
function remove(){
 const a=selected();if(!a)return;
 change(d=>{d.actors=d.actors.filter(n=>n!==a);for(const e of d.actors)if(e.attach?.to===a.id)e.attach=null;d.selected=d.actors[0]?.id||null;},{rebuild:true});
}
async function importModel(f){
 if(!f)return;
 try{await checkGLB(f);}catch(e){throw Error(pt(e.message));}
 const id=uuid();await binary(id,f);add({...actor('spl3',f.name.replace(/\.glb$/i,''),.65),kind:'import',assetId:id});
}
function open(title,...items){$('dialog-title').textContent=title;body.replaceChildren(...items);if(!dlg.open)dlg.showModal();}
function weaponTitle(item,game,english=langIndex===1){
 const local=weaponNames[game+'/'+item.name]||item.name||item.id;
 const label=english?catalogEnglish(item,game):local;
 const level=/Wmn_Shooter_Msn0Lv(\d+)-/.exec(item.id);
 return (label===item.name?local:label)+(level?' Lv.'+level[1]:'');
}
function library(){
 let game='spl3',section='props';
 const search=makeCatalogSearch({label:t('searchModel'),immediate:true,changed:draw});
 const grid=make('div','',{class:'sb-library-list'}),stateText=make('p','',{role:'status'});
 const sectionMenu=menu('分类',modelSections(game),section,v=>{section=v;void draw();});
 const header=row(menu('游戏',Object.entries(games),game,v=>{
  game=v;const select=sectionMenu.querySelector('select');
  const available=modelSections(game);
  select.replaceChildren(...available.map(([value,label])=>option(label,value)));
  if(!available.some(([value])=>value===section))section=available[0][0];
  select.value=section;void draw();
 }),sectionMenu);
 open('模型库',header,search.wrapper,stateText,grid);
 async function draw(){
  const version=++openLibVersion,query=search.query().toLowerCase();
  stateText.textContent='正在读取目录…';watchEnd(grid);grid.replaceChildren();
  try{
   const list=await listModels(game,section);if(version!==openLibVersion||!dlg.open||!grid.isConnected)return;
   const weapons=section==='weapons';
   const aliases=(item,label)=>[label&&interfaceText(label),weapons&&weaponTitle(item,game,false),weapons&&weaponTitle(item,game,true)];
   const rows=groupModels(list).map(it=>catalogResult(query,it,aliases)).filter(Boolean);
   stateText.textContent='共 '+rows.length+' 件模型';
   showList(grid,rows,30,group=>{
    const card=make('article','',{class:'sb-model-card'}),title=weapons?weaponTitle(group,game):group.name||group.id;
    const img=make('img','',{alt:'',loading:'lazy'});
    card.append(img,make('h3',title));
    const forms=group.mapVariants||[];
    let current;
    function choose(id){
     const form=forms.find(v=>v.item.id===id);
     current=form?{...form.item,name:title+' · '+interfaceText(form.label)}:group;
     img.hidden=!current.poster;
     if(current.poster)img.src=resource(current.poster);
    }
    choose(group.mapDefaultVariantId||forms[0]?.item.id);
    if(forms.length>1){
     const select=make('select','',{'aria-label':title+' · '+t('modelForm')});
     select.replaceChildren(...forms.map(v=>option(v.label,v.item.id)));
     select.value=current.id;
     select.addEventListener('change',()=>choose(select.value));
     card.append(select);
    }
    card.append(btn('加入场景',()=>{
     const a={...actor(game,forms.length?current.name:title,doc.actors.length ? .65 : 0),kind:'prop',pose:'rest',section,itemId:current.id};
     dlg.close();add(a);
    },{class:'sb-add-prop'}));
    for(const [format,label] of [['glb','GLB'],['blend','Blender']])if(current[format])card.append(btn(label,async()=>{
     const item=current;
     note(t('downloading'));
     saveModelFile(await loadModelFile(item,format),safeName(item.name||title)+'.'+format);
     note(t('started'));
    }));
    return card;
   });
  }catch{
   if(version===openLibVersion&&grid.isConnected){
    stateText.textContent=interfaceText('模型列表加载失败。');
    grid.append(btn(t('retry'),draw));
   }
  }
 }
 void draw();
}
const safeName=name=>String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,80)||'奇迹鱿鱿';
async function chooseProject(id){
 if(busy)return;const n=state.projects.find(p=>p.id===id);if(!n)return;save();doc=normalizeProject(n);past=[];future=[];started=true;dlg.close();save();resume();
}
function projectList(){
 projectPreviews.clear();
 const rows=make('div','',{class:'sb-project-grid','data-language-notice':'projects'});
 const message=make('p','',{class:'sb-project-message',role:'status','data-language-notice':'projects',hidden:''});
 const live=()=>dlg.open&&message.isConnected;
 const report=key=>{
  message.hidden=!key;
  message.textContent=key?pt(key):'';
  if(key)message.scrollIntoView({block:'nearest'});
 };
 // Keep errors in the dialog. Closing it during an import cancels activation.
 const run=async(key,task)=>{
  if(!live()||body.inert)return;
  body.inert=true;report(key);
  try{await task();}
  catch(e){if(live())report(e.message);}
  finally{body.inert=false;}
 };
 const full=()=>state.projects.length>=limits.projects;
 function install(incoming,repair){
  return run('saving',async()=>{
   await commitProject(incoming,p=>{
    if(!live()||busy)throw Error('storageError');
    if(!repair&&full())throw Error('limit');
    const projects=state.projects.map(x=>x.id===doc.id?doc:x);
    if(repair){
     const index=projects.findIndex(x=>x.id===p.id);
     if(index<0)throw Error('invalidProject');
     projects[index]=p;
    }else{
     p.id=uuid();projects.push(p);
    }
    p.updated=Date.now();
    const next={projects,current:p.id};
    saveProjects(next);
    clearTimeout(saveTimer);Object.assign(state,next);doc=p;
   });
   past=[];future=[];started=true;dlg.close();updateProjectBadge();resume();
  });
 }
 function relink(incoming,repair=false){
  if(!live())return;
  report('');
  const missing=incoming.refs.filter(ref=>!ref.file);
  const files=make('div','',{class:'sb-missing-files','data-language-notice':'projects'});
  const apply=btn(pt(repair?'repair':'import'),()=>install(incoming,repair),{class:'sb-primary',disabled:''});
  for(const ref of missing){
   const photo=ref.kind==='photo',label=photo?pt('background'):ref.name+'.glb';
   const input=make('input','',{type:'file',accept:photo?'image/*':'.glb','aria-label':label});
   const choice=make('label','',{class:'sb-button'}),caption=make('span',pt('locate'));
   choice.append(caption,input);
   const line=row(make('span',label),choice);
   input.addEventListener('change',async()=>{
    const file=input.files[0];input.value='';if(!file)return;
    ref.file=null;apply.disabled=true;caption.textContent=pt('locate');
    await run('',async()=>{
     try{await (photo?checkPhoto:checkGLB)(file);}
     catch(e){input.focus();throw e;}
     ref.file=file;ref.fresh=true;caption.textContent=file.name;caption.title=file.name;
     apply.disabled=missing.some(r=>!r.file);
    });
   });
   files.append(line);
  }
  projectPreviews.clear();
  open(pt('repair'),files,message,row(btn(pt('back'),projectList),apply));
  dlg.scrollTop=0;
 }
 const addBlank=btn('',()=>{
  if(full())return report('limit');
  const n=project(pt('blank'),false);state.projects.push(n);void chooseProject(n.id);
 },{class:'sb-project-tile sb-new-project'});
 addBlank.append(make('span','＋',{class:'sb-tile-icon','aria-hidden':'true'}),make('strong',pt('create')));rows.append(addBlank);
 const file=make('input','',{type:'file',accept:'.json,.zip,application/json,application/zip','aria-label':pt('import')});
 const importLabel=make('label',pt('import'),{class:'sb-button','data-language-notice':'projects'});importLabel.append(file);
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];file.value='';if(!f)return;
  if(full())return report('limit');
  let incoming;
  await run('loading',async()=>{incoming=await openProjectFile(f);});
  if(!incoming||!live())return;
  if(incoming.refs.some(r=>!r.file))relink(incoming);
  else await install(incoming,false);
 });
 for(const p of [...state.projects].sort((a,b)=>b.updated-a.updated)){
  const hasFiles=assets(p).length>0;
  const choose=async()=>{
   if(!hasFiles)return chooseProject(p.id);
   let incoming;
   await run('',async()=>{incoming=await localProject(p);});
   if(!incoming||!live())return;
   if(incoming.refs.some(r=>!r.file))relink(incoming,true);
   else await chooseProject(p.id);
  };
  const el=make('article','',{class:'sb-project-card'}),tile=btn('',choose,{class:'sb-project-tile',title:p.name,'aria-current':p.id===doc.id?'true':null});
  const preview=make('canvas','',{class:'sb-project-preview','aria-hidden':'true'});
  const count=pt(p.actors.length===1?'item':'items',p.actors.length);
  tile.append(preview,make('strong',p.name),make('small',(p.id===doc.id?pt('current'):'')+count));
  projectPreviews.watch(preview,p);
  const actions=make('details'),summary=make('summary',pt('actions'));
  const renameProject=()=>{
   const v=prompt(pt('name'),p.name);
   if(v?.trim()){p.name=v.trim().slice(0,60);put(doc.id,p);updateProjectBadge();projectList();}
  };
  const duplicateProject=()=>{
   if(full())return report('limit');
   const n=copy(p);n.id=uuid();n.name=pt('copy',p.name).slice(0,60);n.updated=Date.now();put(doc.id,n);projectList();
  };
  const deleteProject=()=>{
   if(!confirm(pt('confirm',p.name)))return;
   state.projects=state.projects.filter(x=>x.id!==p.id);void projectPreviews.forget(p.id);
   if(p.id===doc.id){doc=state.projects[0]||project(pt('blank'),false);past=[];future=[];save();resume();}
   else save();
   projectList();
  };
  const download=()=>run('packing',async()=>{
   try{
    const bundle=await packageProject(p);
    if(live()){saveModelFile(bundle,safeName(p.name)+'.zip');report('');}
   }catch(e){
    if(e.message!=='missingFiles')throw e;
    relink(await localProject(p),true);
   }
  });
  const config=()=>run('',()=>saveModelFile(configuration(p),safeName(p.name)+'.json'));
  const tools=row(btn(t('rename'),renameProject),btn(t('duplicate'),duplicateProject));
  if(hasFiles)tools.append(btn(pt('bundle'),download,{'data-project-download':'zip'}));
  tools.append(btn(pt(hasFiles?'configOnly':'config'),config,{'data-project-download':'json'}),btn(pt('remove'),deleteProject));
  actions.append(summary,tools);el.append(tile,actions);rows.append(el);
 }
 open(t('projects'),rows,message,row(importLabel),help(pt('storage')));
}
function actorPatch(a,patch,rebuild=true){change(()=>{Object.assign(a,patch);if(!rebuild)stage?.applyPlacement(a);},{rebuild});}
function changeLook(a,patch){change(()=>{a.state={...a.state,...patch};},{rebuild:true});}
const handNames=[
 ['','原手势','Default','元の手の形','기본'],['open','展开','Open','開く','펼치기'],['relaxed','放松','Relaxed','自然','편하게'],
 ['fist','握拳','Fist','グー','주먹'],['grip','抓握','Grip','握る','잡기'],['point','指向','Point','指さす','가리키기'],
 ['peace','剪刀手','Peace','ピース','브이'],['thumb','点赞','Thumbs up','サムズアップ','엄지 척'],['rock','摇滚','Rock','ロック','록'],['ok','OK','OK','OK','OK']
];
let poseArea='bodyPose';
const rigPanel=createRigPanel({make,btn,menu,disclosure,lang:()=>langIndex,text:t,stage:()=>stage,selected,
 refresh:()=>void inspector(),patch:actorPatch,activate:()=>{if(tool!=='pose')applyTool('pose');}});
let filteredWeapon='',outfitRows=20,poseRows=20,poseGroup='common',poseQuery='',outfitQuery='',wearSelect='outfit';
const wearBrands=createGearBrandFilter(()=>{outfitRows=20;void inspector();});
let adjustingHeadgear=null;
const commonPoses=['rest','stand','crouch','Emote_WaveHands_EdWait','Emote_BlowKiss_EdWait',
 'Emote_SittingCrossedLegs_EdWait','Wait_Plaza_LeanWall00','win15'];
const wardrobeLabels={
 hair:['发型','Hair','髪型','헤어'],headgear:['头饰','Headgear','アタマ','헤드기어'],outfit:['衣服 / 套装','Clothes','フク','옷'],
 bottom:['裤子','Pants','ボトムス','바지'],shoes:['鞋子','Shoes','クツ','신발']
};
const actorWear=(cat,k)=>cat[{outfit:'clothes',bottom:'bottoms'}[k]||k]||(k==='outfit'?cat.outfits:[])||[];
const eligibleWear=(cat,k,n)=>actorWear(cat,k).filter(i=>(i.empty||!i.variants||i.variants[n.gender])&&(!i.species||i.species===n.species)&&(!i.hair||!Array.isArray(i.hair)||i.hair.includes(n.hair)));
const hairColors=['#ff5d1c','#f5cc26','#a5d83d','#25b89a','#3587ed','#6147d4','#b546da','#ef68ae','#eeeeee','#222222'];
function wearChoice(it,n,k,action,attrs={},imageOnly=false){
 const b=btn('',action,{'aria-pressed':String(n[k]===it.id),class:'sb-choice','data-scene-wear':String(it.id),title:it.name||String(it.id),...attrs});
 const poster=it.variants?.[n.gender]?.poster||it.poster;
 if(poster){const el=make('img','',{alt:'',loading:'lazy'});el.src=resource(poster);b.append(el);}
 if(!imageOnly)b.append(make('span',it.name||String(it.id)));
 if(imageOnly&&!poster)b.append(make('span','◌',{'aria-hidden':'true'}));
 if(imageOnly){b.classList.add('sb-image-choice');b.setAttribute('aria-label',it.name||String(it.id));b.removeAttribute('title');}
 return b;
}
// Several irises share one catalog fallback. Use the already loaded texture,
// including its pupil and outer ring, without fetching another preview.
function previewEyes(box,actor){
 const images=stage?.entry(actor?.id)?.made?.eyeImages;
 if(!box||!images)return;
 for(const [i,b] of Array.from(box.children).entries()){
  const image=images[i];
  if(!image||b.firstElementChild)continue;
  const canvas=make('canvas','',{width:64,height:64,'aria-hidden':true});
  const w=image.naturalWidth,h=image.naturalHeight;
  canvas.getContext('2d').drawImage(image,w*.3,h*.3,w*.4,h*.4,0,0,64,64);
  b.append(canvas);
 }
}
// Save one undo step per gesture while updating the selected character in place.
function appearanceEdits(a,{core,catalog},state,anchor,inputs,sync){
 let editing=false;
 function update(patch){
  if(busy||a!==selected()||!anchor.isConnected)return;
  const next=core.normalize({...state,...patch},catalog);
  if(!Object.keys(patch).some(k=>state[k]!==next[k])){sync();return;}
  if(!editing){push();editing=true;}
  Object.assign(state,next);
  for(const key of Object.keys(patch))a.state[key]=next[key];
  if('hairGradientStart' in patch)a.state.hairGradientLength=next.hairGradientLength;
  sync();stage?.updateAppearance(a,state);postpone();
 }
 function commit(){
  if(!editing)return;
  editing=false;
  if(a!==selected())return;
  save();buttons();
  if(stage?.entry(a.id)?.pending)void buildScene();
 }
 for(const input of inputs){
  input.addEventListener('change',commit);
  input.addEventListener('blur',commit);
  input.addEventListener('pointercancel',commit);
 }
 return {update,commit};
}
function colorPanel(a,{core,catalog},state){
 const fields=$('scene-colors').content.cloneNode(true),el=id=>fields.querySelector('#'+id);
 const gradient=el('hair-gradient'),picker=el('hair-color'),hex=el('hair-hex');
 const hair=el('hair-swatches'),eyes=el('eye-swatches');
 const skin=make('div','',{class:'swatches',id:'skin-swatches',role:'group','aria-label':interfaceText('肤色')});
 const skinColor=make('input','',{type:'color','aria-label':interfaceText('肤色')});
 const skinHex=make('input','',{type:'text',maxlength:7,spellcheck:'false','aria-label':interfaceText('肤色十六进制颜色值')});
 const custom=make('div','',{class:'color-inputs'});custom.append(skinColor,skinHex);
 const tones=group(interfaceText('肤色'),skin,custom);tones.className='color-field';fields.append(tones);
 const toggle=gradient.querySelector('.hair-gradient-toggle'),tip=el('hair-tip'),root=picker.parentElement;
 const syncGradient=mountHairGradient(gradient,patch=>update(patch));
 const pair=make('div','',{class:'sb-hair-pair'});
 pair.append(group(interfaceText('头发颜色'),root),tip);
 gradient.prepend(pair);
 const header=hair.parentElement.querySelector('legend');
 header.replaceWith(toggle);
 const inputs=fields.querySelectorAll('input');
 const marks=[];
 function palette(box,key,values,choose){
  for(const {id,color,name} of values){
   const label=interfaceText(name);
   const b=btn('',()=>{update(choose(id));commit();},{class:'swatch',title:label,'aria-label':label,'data-id':id});
   b.style.setProperty('--swatch',color);
   marks.push(()=>b.setAttribute('aria-pressed',String(state[key]===id)));
   box.append(b);
  }
 }
 palette(hair,'color',hairColors.map(color=>({color,name:color,id:color})),color=>({color}));
 palette(eyes,'eye',catalog.eyes.map((v,id)=>({...v,id})),eye=>({eye}));
 previewEyes(eyes,a);
 palette(skin,'skinPreset',core.SKIN_PRESETS.map((color,id)=>({color,name:interfaceText('肤色')+' '+(id+1),id})),
  skinPreset=>({skinPreset,skinColor:core.SKIN_PRESETS[skinPreset]}));
 bindColorInput(picker,hex,color=>update({color}));
 bindColorInput(skinColor,skinHex,skinColor=>update({skinColor,skinPreset:null}));
 const {update,commit}=appearanceEdits(a,{core,catalog},state,gradient,inputs,sync);
 function sync(){
  syncGradient(state);
  picker.value=hex.value=state.color;
  skinColor.value=skinHex.value=state.skinColor;
  for(const mark of marks)mark();
 }
 sync();return fields;
}
function wardrobe(parent,a,profile,n){
 const categories=['headgear','outfit','bottom','shoes'].filter(k=>actorWear(profile.catalog,k).length);
 const categoryLocale=k=>wardrobeLabels[k][langIndex];
 if(!categories.includes(wearSelect))wearSelect=categories.includes('outfit')?'outfit':categories[0]??'outfit';
 const f=group(null), grid=make('div','',{class:'sb-library-list'});
 const search=makeCatalogSearch({label:t('wearSearch'),value:outfitQuery,immediate:true,changed:value=>{outfitQuery=value;outfitRows=20;choices();}});
 const category=make('div','',{class:'sb-segment sb-wear-tabs',role:'group','aria-label':t('wearCategory')});
 const controls=make('div','',{class:'sb-wear-controls'});
 const warning=help('');warning.setAttribute('role','status');
 const {core,catalog}=profile,flags=core.wearFlags?.(catalog,n)||{};
 const filters=make('div','',{class:'sb-wear-filters'});
 filters.append(wearBrands.select,search.wrapper);
 const style=make('select','',{id:'headgear-style','aria-label':interfaceText('戴法'),hidden:''});
 style.append(option(interfaceText('戴法 1'),0),option(interfaceText('戴法 2'),1));
 style.value=String(n.headgearStyle||0);
 style.onchange=()=>equip({headgearStyle:Number(style.value)});
 controls.append(category,style,warning);f.append(controls,grid);
 const key=core.headgearAdjustmentKey(catalog,n),rules=core.headgearRules(catalog,n);
 const previous=adjustingHeadgear;
 adjustingHeadgear=null;
 function showFilters(editing){
  filters.hidden=editing||(wearBrands.select.hidden&&search.wrapper.hidden);
 }
 const gear=mountHeadgearControls(grid,style,value=>update({headgearAdjustment:value}),editing=>{
  adjustingHeadgear=editing?{actor:a.id,gear}:null;
  showFilters(editing);
 },filters);
 function syncGear(){
  const active=wearSelect==='headgear'||a.game==='raiders';
  style.hidden=!active||!flags.alternateHeadgear;
  gear.sync(active?key:'',n.headgearAdjustment,rules);
 }
 const inputs=f.querySelectorAll('.headgear-visibility input,.headgear-adjustment input');
 const {update,commit}=appearanceEdits(a,profile,n,controls,inputs,syncGear);
 f.querySelector('.headgear-adjustment-reset').addEventListener('click',commit);
 function equip(patch){
  if('headgear' in patch&&patch.headgear!==n.headgear)patch.headgearStyle=0;
  const next=core.normalize({...n,...patch},catalog);
  changeLook(a,{...patch,headgearAdjustment:next.headgearAdjustment});
 }
 function choices(){
  const query=outfitQuery.trim().toLowerCase(), all=eligibleWear(profile.catalog,wearSelect,n);
  const filtered=wearBrands.filter(all,a.game+'-'+wearSelect);
  const records=filtered.filter(i=>!query||(i.name+' '+i.id).toLowerCase().includes(query));
  const blocked={headgear:flags.integratedHeadgear,bottom:flags.hidePants,shoes:flags.integratedShoes}[wearSelect];
  warning.hidden=!blocked;
  warning.textContent=['这套服装已自带此部位。换下后可继续选择。','This outfit already includes this item. Change outfits to select one.','この衣装に含まれている部位です。衣装を変えると選べます。','이 의상에 포함된 부위입니다. 의상을 바꾸면 선택할 수 있습니다.'][langIndex];
  search.wrapper.hidden=a.game!=='raiders'&&all.length<=12&&!outfitQuery;
  showFilters(gear.editing);
  syncGear();
  for(const b of category.children)b.setAttribute('aria-pressed',String(b.dataset.wearKind===wearSelect));
  showList(grid,records,20,it=>wearChoice(it,n,wearSelect,()=>equip({[wearSelect]:it.id}),{disabled:blocked?'':null}),{initial:outfitRows,onCount:count=>outfitRows=count});
  if(!records.length)grid.append(help(['没有匹配项','No matches','見つかりません','검색 결과 없음'][langIndex]));
 }
 category.append(...categories.map(k=>btn(categoryLocale(k),()=>{wearSelect=k;outfitRows=20;outfitQuery='';search.reset();choices();},{'data-wear-kind':k})));
 category.hidden=categories.length<2;
 choices();
 if(previous?.actor===a.id)gear.edit(previous.gear.mode);
 parent.replaceChildren(f);
}
function poses(parent,a,core){
 const all=[{id:'rest',label:'初始姿势'},...core.previewPoses.filter(p=>p.id!=='rest')];
 const groups=poseGroups(all);
 const current=compatibleWeapon(a.pose,a.weapon);
 const filter=current?a.id+'/'+selection(current).key:'';
 if(current)groups.unshift(currentWeapon);
 if(filter!==filteredWeapon){
  filteredWeapon=filter;
  if(current){poseGroup=currentWeapon;poseQuery='';poseRows=20;}
  else if(poseGroup===currentWeapon)poseGroup=all.find(p=>p.id===a.pose)?.group||'common';
 }
 const byId=new Map(all.map(p=>[p.id,p]));
 const apply=(id,example='')=>{
  const weapon=compatibleWeapon(id,a.weapon)||example;
  if(id!==a.pose||weapon!==a.weapon)actorPatch(a,{pose:id,weapon});
 };
 const random=()=>{
  const options=(poseGroup===currentWeapon?groupPoses(all,poseGroup,current):all).filter(p=>p.id!=='rest'&&p.id!==a.pose);
  if(options.length)apply(options[Math.floor(Math.random()*options.length)].id);
 };
 const actions=row(btn(t('randomPose'),random,{'data-pose-action':'random'}),
  btn(t('resetPose'),()=>apply(byId.has('stand')?'stand':'rest'),{'data-pose-action':'reset'}));
 const common=commonPoses.map(id=>byId.get(id)).filter(Boolean);
 if(!['common','',...groups].includes(poseGroup))poseGroup='common';
 const search=makeCatalogSearch({label:t('poseSearch'),value:poseQuery,immediate:true,changed:value=>{poseQuery=value;poseRows=20;draw();}});
 const f=group(null),grid=make('div','',{class:'sb-library-list sb-pose-list'});
 function draw(){
  const query=poseQuery.trim().toLowerCase();
  const source=poseGroup==='common'?(query?all:common):groupPoses(all,poseGroup,current);
  const ps=source.filter(p=>!query||[p.label,p.id,p.group,interfaceText(p.label),interfaceText(p.group||'')].join(' ').toLowerCase().includes(query));
  showList(grid,ps,20,p=>{
   const mixed=(!poseGroup||poseGroup==='common')&&poseClass(p.id);
   const label=interfaceText(poseCaption(p,poseGroup));
   const action=mixed&&interfaceText(poseCaption(p,currentWeapon));
   const caption=action&&action!==label?label+' · '+action:label;
   const el=btn('',()=>apply(p.id,p.weapon),{class:'sb-choice','data-scene-pose':p.id,'aria-pressed':String(p.id===a.pose),title:caption});
   const im=poseThumbnail(p.id);
   if(im)el.append(im);
   else {const preview=make('span','',{class:'sb-pose-preview'});el.append(preview);
    previews.observe(preview,{game:a.game,state:{...a.state,pose:p.id,weapon:''}},'pose');}
   el.append(make('span',caption,{class:'sb-choice-label'}));return el;
  },{initial:poseRows,onCount:count=>poseRows=count});
  if(!ps.length)grid.append(help('没有匹配项'));
 }
 grid.addEventListener('keydown',e=>{
  const active=e.target.closest('[data-scene-pose]');if(!active)return;
  const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key];if(!delta)return;
  const buttons=[...grid.children];e.preventDefault();buttons[clamp(buttons.indexOf(active)+delta,0,buttons.length-1)]?.focus();
 });
 draw();
 const controls=make('div','',{class:'sb-picker-tools'});controls.append(
  menu(t('poseCategory'),[['common',t('commonPoses')],['',t('allPoses')],...groups.map(x=>[x,interfaceText(x)])],poseGroup,v=>{poseGroup=v;poseRows=20;draw();}),search.wrapper);
 const arms=make('div','',{class:'sb-pose-weapon',hidden:''});
 f.append(actions,controls,arms,grid);
 listWeapons(a.pose).then(r=>{
  if(!arms.isConnected||!r.length)return;
  const value=selection(a.weapon);
  arms.hidden=false;
  const names=r.map(x=>weaponTitle(x.item,x.game));
  const choices=r.map(({key,game},i)=>{
   const label=names[i],shared=names.indexOf(label)!==names.lastIndexOf(label);
   return [key,shared?label+' · '+interfaceText(games[game]):label];
  });
  arms.replaceChildren(menu(interfaceText('手持武器'),[['',interfaceText('不装备')],...choices],value.key,v=>actorPatch(a,{weapon:v})));
  if(value.key)arms.append(weaponControls(value.id,value,patch=>actorPatch(a,{weapon:weaponKey({...value,...patch})}),
   {held:true,item:r.find(x=>x.key===value.key)?.item,pose:a.pose,color:a.state.color||core.DEFAULTS.color,
    preview:hex=>stage?.previewWeapon(a.id,hex)}));
 }).catch(()=>{});
 parent.append(f);
}
function poseControls(f,a,core){
 const tabs=make('div','',{class:'sb-segment sb-pose-tabs',role:'group','aria-label':t('pose')});
 for(const key of ['bodyPose','hands','joints']){
  tabs.append(btn(t(key),()=>{
   if(poseArea===key&&key!=='joints')return;
   rigPanel.cancel();poseArea=key;
   if(key==='joints'&&!a.hidden)applyTool('pose');
   else if(tool==='pose')applyTool('view');
   void inspector();
  },{'aria-pressed':String(poseArea===key),'data-pose-area':key}));
 }
 f.append(tabs);
 if(poseArea==='bodyPose')poses(f,a,core);
 else if(poseArea==='hands')rigPanel.hands(f,a,handNames.map(([id,...names])=>[id,names[langIndex]]));
 else rigPanel.joints(f,a,tool==='pose');
}
async function inspector(){
 if(view!=='style')adjustingHeadgear=null;
 const version=++uiVersion,active=selected(), f=document.createDocumentFragment();
 const focused=document.activeElement;
 const focusAttr=panel.contains(focused)?['data-scene-pose','data-pose-area','data-pose-action','data-scene-wear','data-output','data-bg-option','data-ink-preset','data-ink-shuffle','aria-label'].find(k=>focused.hasAttribute(k)):null;
 const finish=()=>{
  if(version!==uiVersion)return;
  const keepFocus=focusAttr&&document.activeElement===focused;
  panel.replaceChildren(f);
  if(keepFocus)[...panel.querySelectorAll('['+focusAttr+']')].find(el=>el.getAttribute(focusAttr)===focused.getAttribute(focusAttr))?.focus({preventScroll:true});
 };
 if(view==='actor'){
  if(!active){if(workspace==='export')f.append(btn(t('firstAdd'),addMenu));}else{
  const a=active;
  if(a.kind==='prop'&&a.section==='weapons'){
   const value=selection(a.weapon||'prop/'+a.game+'/'+a.itemId);
   f.append(weaponControls(a.itemId,value,patch=>actorPatch(a,{weapon:weaponKey({...value,...patch})}),
    {item:findItem(a),preview:hex=>stage?.previewWeapon(a.id,hex)}));
  }
  const shift=(k,v,end)=>liveEdit(()=>{a[k]=v;stage?.applyPlacement(a);},end);
  const sliderFor=(title,k,min,max,step)=>slider(title,a[k]??0,min,max,step,(v,e)=>shift(k,v,e));
  const reset=()=>actorPatch(a,{x:0,y:0,z:0,rotation:0,pitch:0,roll:0,scale:1},false);
  const ground=()=>{
   if(!stage?.entry(a.id)?.ready)return;
   const lowest=stage.bounds(a.id).min.y;
   if(Number.isFinite(lowest))actorPatch(a,{y:a.y-lowest},false);
  };
  f.append(group(null,sliderFor(t('leftRight'),'x',-8,8,.01),sliderFor(t('upDown'),'y',-5,8,.01),sliderFor(t('backFront'),'z',-8,8,.01),
   row(btn(t('ground'),ground,{'data-scene-floor':''}),btn(t('reset'),reset,{'data-scene-place-reset':''}))));
  f.append(disclosure('orientation',t('orientation'),group(null,sliderFor(t('face'),'rotation',-360,360,1),sliderFor(t('modelScale'),'scale',.1,5,.01),
   sliderFor(t('pitch'),'pitch',-180,180,1),sliderFor(t('roll'),'roll',-180,180,1),
   row(btn(t('upright'),()=>actorPatch(a,{pitch:0,roll:0},false)),btn(t('lieFlat'),()=>actorPatch(a,{pitch:90,roll:0},false))),
   row(...[.5,1,2].map(v=>btn(v+'×',()=>actorPatch(a,{scale:v},false)))))));
  if(a.kind!=='character'){
   const chars=doc.actors.filter(x=>x.kind==='character');
   const g=group(null,menu(t('character'),[['',t('noBinding')],...chars.map(c=>[c.id,c.name])],a.attach?.to||'',id=>actorPatch(a,{attach:id?{to:id,bone:'Wrist_R'}:null,x:id?0:a.x,y:id?0:a.y,z:id?0:a.z})));
   if(a.attach){const bones=[];stage?.entry(a.attach.to)?.made?.rig?.traverse(b=>{if(b.isBone&&b.name&&!bones.includes(b.name))bones.push(b.name);});g.append(menu(t('jointTarget'),[...new Set(['Wrist_R','Wrist_L','Head','Spine_3',...bones])].map(x=>[x,x]),a.attach.bone,v=>actorPatch(a,{attach:{...a.attach,bone:v}})));}
   if(chars.length||a.attach)f.append(disclosure('attachment',t('attachment'),g));
  }
  }
 }else if(['character','style','pose'].includes(view)){
  if(active?.kind!=='character'){f.append(help('选择或添加角色。'));finish();return;}
  const a=active;
  const profile=await loadProfile(a.game).catch(e=>{f.append(help(e.message));return null;});
  if(version!==uiVersion)return;
  if(profile){
   const n=profile.core.normalize(a.state,profile.catalog),cat=profile.catalog;
   if(view==='character'){
    // Raiders stores the body type in its player ID, without species metadata.
    const avatar=(species,gender)=>cat.avatars?.find(x=>x.species===species&&x.gender===gender||x.id===profile.core.avatarId({species,gender}));
    const species=[['squid','鱿鱼'],['octopus','章鱼']].filter(([k])=>!cat.avatars?.length||avatar(k,n.gender));
    const picks=(key,list)=>{const grid=make('div','',{class:'sb-library-list sb-body-choices'});grid.append(...list.map(([id,name])=>{
      const img=avatar(key==='species'?id:n.species,key==='gender'?id:n.gender);
      return wearChoice({id,name,poster:img?.poster},n,key,()=>changeLook(a,{[key]:id}));
    }));return grid;};
    const bodyChoices=make('div','',{class:'sb-body-row'});
    bodyChoices.append(group(['种族','Species','種族','종족'][langIndex],picks('species',species)),group(['体型','Body','体型','체형'][langIndex],picks('gender',[['female','女'],['male','男']])));
    f.append(bodyChoices,row(btn('随机搭配',()=>{const fields={},pick=q=>q[Math.floor(Math.random()*q.length)];for(const k of Object.keys(wardrobeLabels)){
       const items=eligibleWear(cat,k,n);if(items.length)fields[k]=pick(items).id;
      }fields.color=pick(hairColors.slice(0,8));if(cat.eyes?.length)fields.eye=Math.floor(Math.random()*cat.eyes.length);changeLook(a,fields);}),
      btn('恢复默认',()=>actorPatch(a,{state:{},pose:'stand',joints:{},hands:{},weapon:''}))));
    const grid=make('div','',{class:'sb-library-list'});
    grid.append(...eligibleWear(cat,'hair',n).map(it=>wearChoice(it,n,'hair',()=>changeLook(a,{hair:it.id}),{},true)));
    f.append(group(t('hair'),grid));
    const brows=make('div','',{class:'sb-library-list'});
    const matched=(cat.brows||[]).filter(x=>x.species===n.species&&x.gender===n.gender);
    const options=matched.length?matched:[0,1,2,3].map(style=>({style,name:t('brows')+' '+(style+1)}));
    brows.append(...options.map(it=>wearChoice({...it,id:it.style},n,'brow',()=>changeLook(a,{brow:it.style}),{},true)));
    if(a.game!=='spl2')f.append(group(t('brows'),brows));
    f.append(colorPanel(a,profile,n));
   }else if(view==='style'){const wear=make('div');f.append(wear);wardrobe(wear,a,profile,n);}
  }
  if(profile&&view==='pose')poseControls(f,a,profile.core);
 }
 if(view==='actor'){
  const c=doc.camera;
  f.append(group(null,row(btn(t('full'),()=>stage?.frame('full',active?.id)),btn(t('half'),()=>stage?.frame('half',active?.id)),btn(t('closeShot'),()=>stage?.frame('close',active?.id))),
   btn(t('resetView'),()=>change(d=>{d.camera=copy(initialCamera);stage?.setCamera(d.camera);})) ,
   slider(t('fov'),c.fov,12,90,1,(v,e)=>liveEdit(()=>{c.fov=v;stage?.setCamera(c);},e)),flag(t('lockView'),c.locked,v=>change(()=>{doc.camera.locked=v;stage?.setCamera(doc.camera);}))));
  const g=group(null);for(const [i,k] of ['X','Y','Z'].entries())g.append(textField(t('camera')+' '+k,c.position[i],v=>change(()=>{c.position[i]=v;stage?.setCamera(c);}),{type:'number',step:.05}));f.append(disclosure('camera-position',t('coordinates'),g));
 }else if(view==='light'){
  const options=['studio','soft','sunset','neon','daylight','dramatic','flat'];
  const l=doc.lighting, set=p=>change(()=>Object.assign(doc.lighting,p));
  f.append(group(null,row(...options.map(v=>btn(t(v),()=>set({...lights.studio,...lights[v],preset:v}),{'aria-pressed':String(l.preset===v)})))));
  f.append(disclosure('light',t('manual'),lightControls(l,set,true)));
  if(active)f.append(disclosure('actor-light',t('ownLight'),flag(t('enabled'),!!active.ownLight,v=>actorPatch(active,{ownLight:v?{...l}:null},false)),
   ...(active.ownLight?[lightControls(active.ownLight,p=>actorPatch(active,{ownLight:{...active.ownLight,...p}},false),false)]:[])));
 }else if(view==='background'){
  f.append(backgroundSettings());
 }else if(view==='wallpaper'){
  f.append(canvasSettings());
 }else if(view==='favorites'){
  f.append(looksPanel(active?.kind==='character'?active:null));
 }
 finish();
}
function lightControls(l,set,global){
 const g=group(null);
 for(const [k,min,max,step] of [['ambient',0,6,.05],['key',0,8,.05],['azimuth',-180,360,1],['elevation',-85,85,1],['fill',0,6,.05],['rim',0,6,.05],['rimAzimuth',-180,360,1],['rimElevation',-85,85,1],['exposure',.1,4,.05],['shadowOpacity',0,1,.01],['softness',0,1,.01]]){
  if(!global&&!['key','azimuth','elevation','rim'].includes(k))continue;
  g.append(slider(t(k),l[k],min,max,step,(v,end)=>{if(end)set({[k]:v});else if(global)stage?.setupLight({...l,[k]:v});}));
 }
 for(const k of ['sky','ground','keyColor','fillColor','rimColor'])if(global||['keyColor','rimColor'].includes(k))g.append(swatch(t(k==='ground'?'bounce':k),l[k],v=>set({[k]:v})));
 if(global)g.append(flag(t('shadows'),l.shadow,v=>set({shadow:v})),menu(t('tone'),[['neutral',t('neutral')],['linear',t('linear')],['aces','ACES'],['agx','AgX']],l.tone,v=>set({tone:v})));
 return g;
}
function looksPanel(a){
 const host=make('div'),slot=make('div','',{class:'sb-favorite-list'});
 const apply=l=>actorPatch(a,{game:l.game,state:{...l.state},pose:l.state.pose||'rest',weapon:l.state.weapon||''});
 function list(){
  const rows=savedLooks().map(l=>{
   const card=make('article','',{class:'sb-favorite-card'}),thumb=make('div','',{class:'sb-favorite-thumb'});
   const text=make('div','',{class:'sb-favorite-caption'});text.append(make('strong',l.name),make('small',games[l.game]));
   const actions=row(btn('换上',()=>apply(l),{disabled:a?null:''}),btn('加入场景',()=>addCharacter(l.game,l)),btn('删除',()=>{if(confirm('删除收藏「'+l.name+'」？')){changeSavedLook(l,true);list();}}));
   card.append(thumb,text,actions);previews.observe(thumb,l,'outfit');return card;
  });
  slot.replaceChildren(...(rows.length?rows:[help('还没有收藏。保存当前搭配后，可以一键换回或加入场景。')]));
 }
 const code=make('input','',{type:'text',placeholder:'输入分享码或搭配链接','aria-label':'搭配分享码'});
 host.append(btn('收藏当前搭配',async()=>{const name=prompt('搭配名称',nameOfLook());if(!name?.trim())return;const profile=await loadProfile(a.game);await saveNewLook({name:name.trim(),game:a.game,state:{...profile.core.normalize(a.state,profile.catalog),pose:a.pose,weapon:a.weapon}});list();},{disabled:a?null:''}),slot,disclosure('look-import','导入搭配',code,row(btn('导入到当前角色',async()=>apply(await readLookInput(code.value.trim())),{disabled:a?null:''}),btn('导入为新角色',async()=>{const l=await readLookInput(code.value.trim());addCharacter(l.game,l);}))));
 list();void syncLooks().then(()=>{if(host.isConnected)list();}).catch(()=>{});return host;
}
function canvasSettings(){
 const w=doc.wallpaper,format=imageSettings(w).format;
 const set=patch=>change(()=>Object.assign(w,patch));
 const holder=make('div','',{class:'sb-canvas'});
 const presets=Object.keys(sizes).map(ratio=>[ratio,ratio]);
 presets.push(['custom',t('custom')]);
 const preset=menu(t('ratio'),presets,w.preset,v=>set({preset:v}));
 const swap=btn('',()=>set(swapFrame(w)),{class:'sb-swap','data-output':'swap','aria-label':t('swap'),title:t('swap')});
 swap.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h10v16H3zM16 4a6 6 0 0 1 5 6m-3-2 3 3 2-3M16 14h5v6h-5"/></svg>';
 const line=make('div','',{class:'sb-canvas-size'});line.append(preset,swap);holder.append(line);
 if(w.preset==='custom'){
  for(const [i,label] of ['frameWidth','frameHeight'].entries()){
   const key=['width','height'][i];
   const input=make('input','',{type:'number',min:64,max:limits.dimension,step:1,'aria-label':t(label),inputmode:'numeric'});
   input.value=w[key];
   input.oninput=()=>{
    if(input.validity.valid&&Number.isFinite(input.valueAsNumber)&&input.valueAsNumber!==w[key]){
     liveEdit(()=>w[key]=input.valueAsNumber,false);
     syncDownload();
    }
   };
   input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
   input.onchange=input.onblur=()=>{
    const n=clamp(Math.round(input.valueAsNumber)||w[key],64,limits.dimension);
    input.value=n;
    if(dragBase||n!==w[key])liveEdit(()=>w[key]=n,true);
   };
   holder.append(field(t(label),input));
  }
 }
 holder.append(menu(t('scale'),[.5,1,1.5,2,3,4].map(n=>[n,n+'×']),w.scale,v=>set({scale:+v})),
  // Older projects may call the same 1× rendering pass "draft".
  menu(t('precision'),['standard','high','ultra'].map(k=>[k,t(k)]),w.quality==='draft'?'standard':w.quality,v=>set({quality:v})));
 const caption=make('div','',{class:'sb-format-label'});caption.append(make('span',t('format')));
 const transparent=w.background==='transparent';
 if(transparent)caption.append(make('small',t('alpha')));
 const options=make('div','',{class:'sb-segment',role:'group','aria-label':t('format')});
 for(const key of ['png','jpeg']){
  options.append(btn(key.toUpperCase(),()=>{if(key!==format)set({format:key});},{
   'aria-pressed':String(format===key),'data-output':key,disabled:transparent&&key==='jpeg'?true:null
  }));
 }
 const formats=make('div','',{class:'sb-format'});formats.append(caption,options);
 holder.append(formats,make('p',t('limit'),{class:'sb-help',id:'canvas-limit',hidden:''}));
 return holder;
}
function backgroundSettings(){
 const w=doc.wallpaper,set=patch=>change(()=>Object.assign(w,patch));
 const names={
  nso:['预设','Presets','プリセット','프리셋'],spl3:['喷3','Splatoon 3','スプラトゥーン3','스플래툰 3'],raiders:['涂击队','Raiders','レイダース','레이더스'],
  background:['背景','Background','背景','배경'],solid:['纯色','Solid','単色','단색'],gradient:['渐变','Gradient','グラデーション','그라데이션'],
  pattern:['图案','Pattern','パターン','패턴'],photo:['照片','Photo','写真','사진'],transparent:['透明','Clear','透明','투명'],
  ink:['墨点','Ink','インク','잉크'],dot:['波点','Dots','ドット','도트'],stripe:['斜条纹','Stripes','斜め縞','사선'],
  grid:['网格','Grid','グリッド','격자'],checker:['棋盘','Check','市松','체커'],wave:['波浪','Waves','波','물결'],
  size:['大小','Size','サイズ','크기'],shuffle:['换一组墨点','Shuffle splats','インクをシャッフル','잉크 재배치'],
  colors:['配色','Colors','配色','배색'],inkColor:['图案色','Pattern color','模様の色','패턴 색'],baseColor:['底色','Base color','背景色','바탕색']
 };
 const label=k=>names[k][langIndex], chips=(className,key,options,value,fn)=>{
  const e=make('div','',{class:className,role:'group','aria-label':label(key)});
  e.append(...options.map(k=>btn(label(k),()=>fn(k),{'aria-pressed':String(k===value),'data-bg-option':k})));return e;
 };
 const bg=group(null);bg.className='sb-backdrop-settings';
 let attempt=0;
 const failure=make('p',t('presetFailed'),{class:'sb-help',role:'alert'});
 bg.append(chips('sb-backdrop-tabs','background',['nso','solid','gradient','pattern','photo','transparent'],w.background,async v=>{
  const ticket=++attempt;failure.remove();
  if(v!=='nso'){if(v!==w.background)set({background:v});return;}
  if(w.background==='nso'){if(missingImage){imageKey=null;updateWallpaper();}return;}
  try{
   const catalog=await presetCatalog();
   if(ticket!==attempt||!bg.isConnected||w!==doc.wallpaper)return;
   const first=selected()?.game==='raiders'?'raiders':'spl3';
   set({background:v,nso:w.nso||catalog[first][0]});
  }catch{if(ticket===attempt)bg.firstElementChild.after(failure);}
 }));
 if(w.background==='nso'){
  const grid=make('div','',{class:'sb-nso-grid',role:'group','aria-label':label('nso')});
  bg.append(grid);
  const fill=async()=>{
   let catalog;
   try{catalog=await presetCatalog();}
   catch{grid.replaceChildren(btn(t('retry'),fill));return;}
   if(!bg.isConnected)return;
   const first=catalog.raiders.includes(w.nso)?'raiders':'spl3';
   const group=chips('sb-segment','nso',['spl3','raiders'],first,draw);
   grid.before(group);
   function draw(game){
    for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.bgOption===game));
    const list=catalog[game];
    showList(grid,list,6,name=>{
     const button=btn('',()=>{
      if(w.nso===name&&!missingImage)return;
      if(missingImage)imageKey=null;
      if(w.nso!==name)change(()=>w.nso=name,{redraw:false});else updateWallpaper();
      grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      button.setAttribute('aria-pressed','true');
     },{'data-nso':name,'aria-label':label(game)+' · '+(list.indexOf(name)+1),'aria-pressed':String(name===w.nso)});
     presetThumbnail(button,name);return button;
    },{initial:Math.max(12,list.indexOf(w.nso)+1),preload:{rootMargin:'64px 0px'}});
   };
   draw(first);
  };
  void fill();
 }
 const card=(key,...elements)=>{const el=group(label(key),...elements);el.className='sb-backdrop-card';return el;};
 if(w.background==='solid')bg.append(card('colors',swatch(label('baseColor'),w.solid,v=>set({solid:v}))));
 if(w.background==='gradient'){
  const stops=w.colors.map((s,i)=>colorInput(label('colors')+' '+(i+1),s,v=>set({colors:w.colors.map((x,j)=>j===i?v:x)})));
  const gradient=card('colors',row(...stops),flag(t('radial'),w.radial,v=>set({radial:v})));
  if(!w.radial)gradient.append(slider(t('angle'),w.angle,0,360,1,(v,e)=>liveEdit(()=>w.angle=v,e)));
  bg.append(gradient);
 }
 if(w.background==='pattern'){
  const palettes=[['#ffffff','#25b89a'],['#ff4fa0','#1d1d3b'],['#f5cc26','#6147d4'],['#1c1c1e','#f5cc26'],['#ffffff','#ff5d1c'],['#a5d83d','#2a1a4a'],['#3587ed','#e9f3ff'],['#ffffff','#ef68ae']];
  const palette=make('div','',{class:'sb-ink-palettes'});
  palettes.forEach(([foreground,patternBase],i)=>{
   const b=btn('',()=>set({foreground,patternBase}),{'aria-label':label('colors')+' '+(i+1),'aria-pressed':String(w.foreground===foreground&&w.patternBase===patternBase),'data-ink-preset':String(i)});
   b.style.setProperty('--ink-fg',foreground);b.style.setProperty('--ink-bg',patternBase);palette.append(b);
  });
  const patternSize=slider(label('size'),w.patternScale,.25,3,.05,(v,e)=>liveEdit(()=>w.patternScale=v,e));
  const output=patternSize.querySelector('output'),range=patternSize.querySelector('input');
  const format=()=>{output.textContent=Number(range.value).toFixed(1)+'×';};format();range.addEventListener('input',format);
  bg.append(card('pattern',chips('sb-segment sb-pattern-chips','pattern',['ink','dot','stripe','grid','checker',...(w.pattern==='wave'?['wave']:[])],w.pattern,v=>set({pattern:v})),
   patternSize,...(w.pattern==='ink'?[btn('⤨  '+label('shuffle'),()=>set({seed:(w.seed+1+Math.floor(Math.random()*9998))%9999}),{'data-ink-shuffle':''})]:[])),
   card('colors',palette,row(swatch(label('inkColor'),w.foreground,v=>set({foreground:v})),swatch(label('baseColor'),w.patternBase,v=>set({patternBase:v})))));
 }
 if(w.background==='photo'){
  const f=make('input','',{type:'file',accept:'image/*','aria-label':t('photo')});
  f.addEventListener('change',async()=>{try{const b=f.files?.[0];if(!b)return;try{await checkPhoto(b);}catch(e){throw Error(pt(e.message));}const id=uuid();await binary(id,b);set({photo:id});}catch(e){error(e);}});
  bg.append(field(t('photo'),f),slider(t('blur'),w.blur,0,32,1,(v,e)=>liveEdit(()=>w.blur=v,e)),slider(t('dim'),w.dim,0,.9,.02,(v,e)=>liveEdit(()=>w.dim=v,e)));
 }
 return bg;
}
const downloadActions=$('download-actions'),downloadToggle=$('download-toggle'),downloadMenu=$('other-downloads');
function showDownloads(open,focus=false){
 downloadMenu.hidden=!open;
 downloadToggle.setAttribute('aria-expanded',String(open));
 if(focus){
  const target=open?downloadMenu.querySelector('section:not([hidden]) :is(select,button):enabled, #share-image:not([hidden])'):downloadToggle;
  target?.focus({preventScroll:true});
 }
}
downloadToggle.addEventListener('click',e=>showDownloads(downloadMenu.hidden,e.detail===0));
downloadToggle.addEventListener('keydown',e=>{
 if(e.key==='ArrowDown'){e.preventDefault();showDownloads(true,true);}
});
function dismissDownloads(e){
 if(!downloadMenu.hidden&&!downloadMenu.contains(e.target)&&!downloadToggle.contains(e.target))showDownloads(false);
}
document.addEventListener('pointerdown',dismissDownloads);
document.addEventListener('focusin',dismissDownloads);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!downloadMenu.hidden){e.preventDefault();showDownloads(false,true);}
});
const mimeOf=format=>format==='jpeg'?'image/jpeg':'image/png';
function canvasBlob(canvas,mime){return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error(t('encodeError'))),mime,.94));}
let take;
async function imageExport(pass='color'){
 if(!stage)return;
 if(stage.hasMissing())throw Error('场景仍有未加载的物件。重试或移除该物件后再导出。');
 const w=imageSettings(doc.wallpaper,pass);
 if(awaitingBackground(w))throw Error(t(w.background==='nso'?'presetFailed':'noPhoto'));
 const canvas=await stage.capture(w,{pass,photo:cachedImage});
 const name=safeName(doc.name)+(pass==='color'?'':'-'+pass)+(w.format==='jpeg'?'.jpg':'.png');
 const blob=await canvasBlob(canvas,mimeOf(w.format));
 saveModelFile(blob,name);
 take=null;
 if(navigator.share&&navigator.canShare){
  const file=new File([blob],name,{type:blob.type});
  if(navigator.canShare({files:[file]}))take={file,project:doc.id};
 }
}
async function modelExport(a,format){
 const e=stage?.entry(a.id);if(!modelFormats(a,e).includes(format))throw Error('先选中一个已经加载的角色或物件');
 if(a.kind==='prop'){
  const blob=e.weaponAsset?await weaponFile(e.weaponAsset,selection(a.weapon).ink,format):await loadModelFile(e.item,format);
  saveModelFile(blob,safeName(a.name)+'.'+format);return;
 }
 if(a.kind==='import'){const b=await binary(a.assetId);if(!b)throw Error('没有找到本地模型');saveModelFile(b,safeName(a.name)+'.glb');return;}
 const model=e.made,core=e.profile.core;let buffer;
 if(format==='vrm'){const {exportVRM}=await import('../customizer-vrm.js');buffer=await exportVRM(model,a.name);}
 else {
  const edited=Object.keys(a.joints).length||a.hands.left||a.hands.right;
  const pose=format==='glb'&&e.held?.equipped?{keepCurrent:true}:
   edited?{tracksFor:clone=>e.puppet.tracksFor(clone,format==='blend')}:e.pose;
  buffer=await core.exportCharacter(model,pose);
  if(format==='blend'){const {blenderCharacter}=await import('../customizer-blend.js');buffer=await blenderCharacter(buffer);}
 }
 const b=buffer instanceof Blob?buffer:new Blob([buffer],{type:'application/octet-stream'});saveModelFile(b,safeName(a.name)+'.'+format);
}
function awaitingBackground(w){
 return (w.background==='photo'||w.background==='nso')&&(!cachedImage||imageKey!==wallpaperKey(w));
}
function syncDownload(){
 if(workspace!=='export')return;
 const w=doc.wallpaper,size=outputSize(w),format=imageSettings(w).format.toUpperCase();
 const needsImage=awaitingBackground(w);
 const empty=!doc.actors.some(a=>!a.hidden);
 const pending=!stage||stage.loading()||stage.hasMissing();
 const label=t('download').replace('{type}',format);
 const dims=size.width+' × '+size.height;
 if($('output-size').textContent!==dims)$('output-size').textContent=dims;
 const buttonLabel=busy?t('downloading'):label;
 if($('download-label').textContent!==buttonLabel)$('download-label').textContent=buttonLabel;
 $('download').disabled=busy||pending||needsImage||(empty&&w.background==='transparent');
 $('download').setAttribute('aria-busy',String(busy));
 const message=empty&&w.background==='transparent'?t('noContent'):needsImage&&(!wallpaperKey(w)||missingImage)?
  t(w.background==='nso'?'presetFailed':'noPhoto'):'';
 if($('output-problem').textContent!==message)$('output-problem').textContent=message;
 $('output-problem').hidden=!message;
 $('reference-exports').hidden=empty;
 for(const b of $('reference-exports').querySelectorAll('button'))b.disabled=busy||pending;
 $('share-image').hidden=take?.project!==doc.id;
 downloadToggle.hidden=$('model-exports').hidden&&$('reference-exports').hidden&&$('share-image').hidden;
 downloadToggle.disabled=busy;
 if(busy||downloadToggle.hidden)showDownloads(false);
 if($('canvas-limit')){
  $('canvas-limit').hidden=!size.limited;
  panel.querySelector('.sb-swap').disabled=size.width===size.height;
 }
}

// A download choice does not change the actor being edited in the project.
let modelChoice;
function modelDownloads(){
 if(workspace!=='export')return;
 const options=$('model-options');
 const available=a=>modelFormats(a,stage?.entry(a.id));
 const actors=doc.actors.filter(a=>available(a).length);
 $('model-exports').hidden=!actors.length;
 options.replaceChildren();
 if(!actors.length)return;
 if(modelChoice?.selected!==doc.selected)modelChoice=null;
 const find=id=>actors.find(a=>a.id===id);
 const target=find(modelChoice?.id)||find(doc.selected);
 const labels={glb:'GLB',blend:'Blender',vrm:'VRM'},actions=row();
 function showFormats(actor){
  $('model-name').textContent=actor?displayName(actor):'';
  actions.hidden=!actor;
  if(!actor){actions.replaceChildren();return;}
  actions.replaceChildren(...available(actor).map(k=>btn(k==='blend'&&stage?.entry(actor.id)?.weaponAsset?.changed?labels[k]+' · '+weaponLabel('original'):labels[k],()=>exporting(()=>modelExport(actor,k)),{'data-scene-export':k})));
 }
 if(actors.length>1||!target){
  const list=actors.map(a=>[a.id,(doc.actors.indexOf(a)+1)+' · '+displayName(a)]);
  if(!target)list.unshift(['',t('modelTarget')]);
  options.append(menu(t('modelTarget'),list,target?.id||'',id=>{
   modelChoice={id,selected:doc.selected};
   showFormats(find(id));
  }));
 }
 options.append(actions);showFormats(target);
}

async function shareLast(){
 if(take?.project!==doc.id)return;
 showDownloads(false,true);
 try{await navigator.share({files:[take.file]});}catch(e){if(e.name!=='AbortError')error(e);}
}
async function exporting(doWork){
 if(workspace!=='export'||busy||!stage)return;
 const focused=downloadMenu.hidden?document.activeElement:downloadToggle;
 busy=true;buttons();note(t('downloading'));
 try{await doWork();note(t('started'));}catch(e){error(e);}
 finally{
  busy=false;buttons();resize();
  if(workspace==='export'&&document.activeElement===document.body&&downloadActions.contains(focused))focused.focus({preventScroll:true});
 }
}
$('download').addEventListener('click',()=>exporting(()=>imageExport()));
$('share-image').addEventListener('click',shareLast);
for(const b of $('reference-exports').querySelectorAll('button')){
 b.addEventListener('click',()=>exporting(()=>imageExport(b.dataset.sceneExport)));
}

try{
 stage=makeStage($('surface'),(c,end)=>{if(busy)return;if(!end){lastCamera??=copy(doc);doc.camera=c;postpone();}else{if(lastCamera)push(lastCamera);lastCamera=null;doc.camera=c;save();}},
  select,(id,patch,end)=>{
   const a=doc.actors.find(x=>x.id===id);
   if(!a||a.anchored&&!patch.joints)return;
   liveEdit(()=>Object.assign(a,patch),end);
   // Keep the next field and the mobile keyboard alive when an angle loses focus.
   if(end&&patch.joints&&view==='pose')rigPanel.sample(a.joints,true);
   else if(end&&view==='actor')void inspector();
  },
  rigPanel.select,values=>rigPanel.sample(values));
 stage.setCamera(doc.camera);
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe($('stage-box'));
}catch(e){note('当前浏览器无法开启 WebGL。请在支持硬件加速的浏览器中重试，项目和设置仍可打开。');}
$('retry-scene').addEventListener('click',()=>{stage?.retry();void buildScene();});
$('projects').addEventListener('click',projectList);
const addControl=$('add-model');
function addMenu(){
 const addGame=game=>{addCharacter(game);dlg.close();};
 const choices=make('div','',{class:'sb-add-options'});
 choices.append(btn(t('addSpl2'),()=>addGame('spl2'),{id:'add-spl2'}),btn(t('addSpl3'),()=>addGame('spl3'),{id:'add-spl3'}),btn(t('addRaiders'),()=>addGame('raiders'),{id:'add-raiders'}),
  btn(t('library'),library,{id:'open-library'}),btn(t('import'),()=>{dlg.close();$('import-model').click();},{id:'import-trigger'}));
 open(t('add'),choices);choices.querySelector('button').focus({preventScroll:true});
}
addControl.addEventListener('click',addMenu);
$('empty-add').addEventListener('click',addMenu);
document.addEventListener('click',e=>{
 const actions=$('selection-tools');if(actions.open&&!actions.contains(e.target))actions.open=false;
});
$('import-model').addEventListener('change',e=>{void importModel(e.target.files?.[0]).catch(error);e.target.value='';});
for(const [id,fn] of [['duplicate',duplicate],['rename',rename],['remove',remove],
 ['toggle-visible',()=>{const a=selected();if(a)actorPatch(a,{hidden:!a.hidden},false);}],
 ['toggle-locked',()=>{const a=selected();if(a)actorPatch(a,{anchored:!a.anchored},false);}]])
 $(id).addEventListener('click',()=>{const d=$('selection-tools');d.open=false;d.querySelector('summary').focus({preventScroll:true});try{fn();}catch(e){error(e);}});
$('undo').addEventListener('click',()=>replace(past,future));$('redo').addEventListener('click',()=>replace(future,past));$('fit').addEventListener('click',()=>stage?.frame());
function showPanelStart(){
 const tabs=document.querySelector('.sb-tabs');
 const first=tabs.parentElement.querySelector('.sb-tabs ~ :not([hidden])');
 const delta=first.getBoundingClientRect().top-tabs.getBoundingClientRect().bottom;
 if(delta < -1)window.scrollBy({top:delta,behavior:'instant'});
}
for(const b of document.querySelectorAll('button[data-tool]'))b.addEventListener('click',()=>{
 applyTool(b.dataset.tool);
 if(tool==='pose'&&workspace==='create'){view='pose';poseArea='joints';showPanelStart();refresh();updateWallpaper();}
 else if(view==='pose'&&poseArea==='joints')void inspector();
});
const previewButton=document.querySelector('[data-workspace=export]');
const backButton=document.querySelector('[data-workspace=create]');
let editPosition;
function showWorkspace(preview){
 if(preview===(workspace==='export'))return;
 if(dlg.open)dlg.close();
 if(preview){editPosition={view,tool,axis,scroll:scrollY};modelChoice=null;}
 workspace=preview?'export':'create';
 view=preview?'wallpaper':editPosition.view;
 $('create-title').hidden=$('projects').hidden=previewButton.hidden=preview;
 $('preview-title').hidden=$('output-size').hidden=downloadActions.hidden=backButton.hidden=!preview;
 showDownloads(false);
 const tabs=document.querySelector('.sb-tabs');
 if(preview)tabs.after($('roster'));else tabs.before($('roster'));
 $('selection-tools').open=false;
 if(!preview)$('output-problem').hidden=true;
 showAxis(false);
 applyTool(preview?'view':editPosition.tool,preview?'free':editPosition.axis);
 const ready=refresh();updateWallpaper();
 (preview?backButton:previewButton).focus({preventScroll:true});
 if(preview){
  window.scrollTo({top:Math.min(editPosition.scroll,$('scene-workspace').offsetTop),behavior:'instant'});
 }else{
  // Clothing and pose lists may not have their full height until the profile is ready.
  ready.then(()=>{if(workspace==='create')window.scrollTo({top:editPosition.scroll,behavior:'instant'});});
 }
}
previewButton.addEventListener('click',()=>{
 if(busy||workspace==='export')return;
 try{history.pushState({...history.state,scenePreview:doc.id},'');}catch{/* Keep in-page navigation available when history is restricted. */}
 showWorkspace(true);
});
backButton.addEventListener('click',()=>{
 if(history.state?.scenePreview===doc.id)history.back();
 else showWorkspace(false);
});
window.addEventListener('popstate',()=>showWorkspace(history.state?.scenePreview===doc.id));
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{
 showPanelStart();
 if(view===b.dataset.tab)return;
 view=b.dataset.tab;
 if(workspace==='create'&&view==='pose'&&poseArea==='joints'&&!selected()?.hidden)applyTool('pose');
 if(workspace==='export')applyTool('view');
 else{outfitQuery='';outfitRows=20;}
 refresh();updateWallpaper();
});
const handle=$('sheet-handle'), editor=document.querySelector('.sb');
let sheetDrag=null,didDrag=false,heightChoice=.34;
const heightStops=[.28,.34,.47];
function setHeight(part){
 heightChoice=part;editor.style.setProperty('--mobile-stage',Math.round(part*100)+'svh');
 $('stage-panel').toggleAttribute('data-tall',part>.4);
}
handle.addEventListener('pointerdown',e=>{sheetDrag={y:e.clientY,part:heightChoice};didDrag=false;handle.setPointerCapture(e.pointerId);});
handle.addEventListener('pointermove',e=>{if(!sheetDrag)return;const dy=e.clientY-sheetDrag.y;if(Math.abs(dy)>4)didDrag=true;if(didDrag)setHeight(clamp(sheetDrag.part+dy/document.documentElement.clientHeight,.25,.56));});
function finishSheet(e){if(!sheetDrag)return;const requested=sheetDrag.part+(e.clientY-sheetDrag.y)/document.documentElement.clientHeight;if(didDrag)setHeight(heightStops.reduce((a,b)=>Math.abs(b-requested)<Math.abs(a-requested)?b:a));sheetDrag=null;}
handle.addEventListener('pointerup',finishSheet);handle.addEventListener('pointercancel',finishSheet);
handle.addEventListener('click',()=>{if(didDrag){didDrag=false;return;}setHeight(heightStops.find(x=>x>heightChoice+.02)??heightStops[0]);});
const fullscreen=$('fullscreen'),stagePanel=$('stage-panel');
const titleBar=document.querySelector('.sb-title'),stackedLayout=matchMedia('(max-width:760px)');
let workspaceTop=0,stickyTop=0;
// The stage gains the space above the sticky title as the navigation scrolls away.
function fitStage(){
 const top=stackedLayout.matches?workspaceTop:Math.max(stickyTop,workspaceTop-Math.max(0,scrollY));
 stagePanel.style.setProperty('--stage-top',top+'px');
}
function measureChrome(){
 editor.style.setProperty('--sb-bar-height',titleBar.offsetHeight+'px');
 workspaceTop=stagePanel.parentElement.getBoundingClientRect().top+scrollY;
 const style=getComputedStyle(titleBar);
 stickyTop=titleBar.offsetHeight+parseFloat(style.top)+parseFloat(style.marginBottom);
 fitStage();
}
const chromeResize=new ResizeObserver(measureChrome);
for(const bar of document.querySelectorAll('.scene-page .site-header,.sb-title'))chromeResize.observe(bar);
window.addEventListener('resize',measureChrome);
window.addEventListener('scroll',()=>{if(!stackedLayout.matches)fitStage();},{passive:true});
measureChrome();

function fullscreenLabel(){
 const active=document.fullscreenElement===stagePanel||stagePanel.classList.contains('sb-immersive');
 rigPanel.fullscreen(active);
 fullscreen.setAttribute('aria-pressed',String(active));
 const label=t(active?'exitFull':'fullscreen');fullscreen.setAttribute('aria-label',label);fullscreen.title=label;
}
fullscreen.addEventListener('click',async()=>{
 if(document.fullscreenElement){await document.exitFullscreen();return;}
 if(stagePanel.classList.contains('sb-immersive')){stagePanel.classList.remove('sb-immersive');fullscreenLabel();return;}
 try{if(!stagePanel.requestFullscreen)throw Error();await stagePanel.requestFullscreen();}catch{stagePanel.classList.add('sb-immersive');fullscreenLabel();}
});
document.addEventListener('fullscreenchange',fullscreenLabel);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('selection-tools').open){$('selection-tools').open=false;$('selection-tools').querySelector('summary').focus();}
 if(e.key==='Escape'&&!axisPicker.hidden){showAxis(false);axisToggle.focus();}
 if(e.key==='Escape'&&stagePanel.classList.contains('sb-immersive')){stagePanel.classList.remove('sb-immersive');fullscreenLabel();}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea,select,[contenteditable]')){e.preventDefault();e.shiftKey?replace(future,past):replace(past,future);}
});
window.addEventListener('pagehide',save);
setLanguage();
new MutationObserver(()=>{setLanguage();fullscreenLabel();applyTool(tool);refresh();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
if(history.state?.scenePreview===doc.id)showWorkspace(true);
else{applyTool('view');refresh();updateWallpaper();}
if(stage)void buildScene({fit:!hadSaved||importedLook}).then(()=>{if(carryIssue)note(carryIssue);});
else if(carryIssue)note(carryIssue);
