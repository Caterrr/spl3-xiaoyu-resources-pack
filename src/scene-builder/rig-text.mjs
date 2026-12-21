const labels={
 nearby:['选择关节','Choose a joint','関節を選択','관절 선택'],
 keys:['方向键选择关节，回车选择重叠的关节','Use arrows to move between joints and Enter to choose overlapping joints','矢印キーで関節を移動、Enterで重なる関節を選択','방향키로 관절을 이동하고 Enter로 겹친 관절 선택'],
 Root:['根骨骼','Root','ルート','루트'],nw4f_root:['全局根骨骼','Scene root','全体ルート','전체 루트'],
 Spawner_Root:['生成点','Spawn point','出現位置','생성 위치'],Root_Model:['模型根骨骼','Model root','モデルルート','모델 루트'],
 Head_Root:['头部根骨骼','Head root','頭のルート','머리 루트'],Tank_Root:['墨罐','Ink tank','インクタンク','잉크 탱크'],
 Weapon:['武器','Weapon','ブキ','무기'],mouthPart:['嘴部模型','Mouth','口モデル','입 모델'],
 Elbow:['肘部辅助','Elbow helper','ひじ補助','팔꿈치 보조'],Knee:['膝盖辅助','Knee helper','ひざ補助','무릎 보조'],
 Arm_Assist:['手臂辅助','Arm helper','腕補助','팔 보조'],Wrist_Assist:['手腕辅助','Wrist helper','手首補助','손목 보조'],
 Leg_Assist:['腿部辅助','Leg helper','脚補助','다리 보조'],Ankle_Assist:['脚踝辅助','Ankle helper','足首補助','발목 보조'],
 Head_Intercostal:['头部辅助 1','Head helper 1','頭補助 1','머리 보조 1'],Head_Intercostal_1:['头部辅助 2','Head helper 2','頭補助 2','머리 보조 2'],
 Hair_Mount:['头发挂点','Hair mount','髪の取付点','머리 연결점'],crotch:['髋关节','Hip joint','股関節','고관절'],
 Leg_1_sub:['大腿辅助','Thigh helper','太もも補助','허벅지 보조'],Leg_2_sub:['小腿辅助','Shin helper','すね補助','종아리 보조'],
 Arm_1_sub:['上臂辅助','Upper arm helper','上腕補助','위팔 보조'],Arm_2_sub:['前臂辅助','Forearm helper','前腕補助','아래팔 보조'],
 eye_sqd:['眼部辅助','Eye helper','目の補助','눈 보조'],Glove_Root:['手套','Glove','グローブ','장갑'],
 Assist_Charm:['挂饰','Charm','チャーム','장식'],Teeth_Lower:['下牙','Lower teeth','下の歯','아랫니'],Teeth_Upper:['上牙','Upper teeth','上の歯','윗니'],
 Pouch:['腰包','Pouch','ポーチ','파우치'],Z_Pouch:['腰包末端','Pouch tip','ポーチ先端','파우치 끝'],Assist_Pouch:['腰包辅助','Pouch helper','ポーチ補助','파우치 보조'],
 Head:['头部','Head','頭','머리'],Neck:['颈部','Neck','首','목'],Spine_3:['胸部','Chest','胸','가슴'],
 Spine_2:['躯干','Torso','胴体','몸통'],Spine_1:['腰部','Lower back','腰','허리'],
 Skl_Root:['骨盆','Pelvis','骨盤','골반'],Waist:['胯部','Hips','股関節','엉덩이'],
 Clavicle:['肩膀','Shoulder','肩','어깨'],Arm_1:['上臂','Upper arm','上腕','위팔'],Arm_2:['手肘','Elbow','肘','팔꿈치'],
 Wrist:['手腕','Wrist','手首','손목'],Leg_1:['大腿','Thigh','太もも','허벅지'],Leg_2:['膝盖','Knee','膝','무릎'],
 Ankle:['脚踝','Ankle','足首','발목'],Toe:['脚尖','Toes','つま先','발끝'],
 Gaze:['双眼','Both eyes','両目','두 눈'],eye:['眼','Eye','目','눈'],Ear:['耳朵','Ear','耳','귀'],
 Head_Eyeblow:['眉毛','Brow','眉','눈썹'],Head_Cheek:['脸颊','Cheek','頬','볼'],Mouth_Corner:['嘴角','Mouth corner','口角','입꼬리'],
 Mouth_Joe:['下巴','Chin','あご','턱'],mouth00:['嘴巴','Mouth','口','입'],
 HairRoot:['全部头发','All hair','髪全体','전체 머리'],front:['刘海','Bangs','前髪','앞머리'],nape:['后颈','Nape','襟足','뒷목'],
 back:['后发','Back','後ろ髪','뒷머리'],strand:['发束','Lock','毛束','머리 다발'],side:['侧发','Side','横髪','옆머리'],
 center:['中束','Center','中央','가운데'],tip:['发梢','Tip','毛先','머리끝'],scaler:['发量','Volume','ボリューム','볼륨'],
 top:['头顶','Crown','頭頂','정수리'],under:['下层','Lower hair','内側','안쪽 머리'],bottom:['底部','Base','下部','아래쪽'],
 tail:['发辫','Tail','結び髪','묶은 머리'],knot:['发结','Knot','結び目','매듭'],neckline:['发际','Hairline','生え際','헤어라인'],
 hairall:['全部发束','All locks','髪束全体','전체 머리 다발'],phisicsroot:['发根','Hair roots','根元','모근'],
 naperoot:['后发根部','Nape roots','襟足の根元','뒷머리 뿌리'],fronttop:['前额上方','Upper bangs','前髪上部','윗 앞머리'],
 scalertop:['头顶发量','Crown volume','頭頂のボリューム','정수리 볼륨'],scalerrear:['后发量','Back volume','後ろ髪の量','뒷머리 볼륨'],
 scalerf:['前发量','Front volume','前髪の量','앞머리 볼륨'],
 L:['左','Left ','左','왼쪽 '],R:['右','Right ','右','오른쪽 '],
 digit0:['拇指','Thumb','親指','엄지'],digit1:['食指','Index','人差し指','검지'],digit2:['中指','Middle','中指','중지'],
 digit3:['无名指','Ring','薬指','약지'],digit4:['小指','Pinky','小指','소지'],combined:['其余三指','Last three','残りの3本','나머지 세 손가락'],
 horizontal:['左右','Horizontal','左右','좌우'],vertical:['上下','Vertical','上下','상하'],depth:['前后','Depth','前後','앞뒤'],
 blink:['闭眼','Close eyes','閉じる','눈 감기'],turn:['转向','Turn','回す','회전'],tilt:['侧倾','Tilt','傾ける','기울기'],
 nod:['俯仰','Pitch','前後に傾ける','숙이기'],bend:['弯曲','Bend','曲げる','굽힘'],swivel:['弯曲方向','Bend direction','曲げる方向','굽힘 방향'],
 upperTwist:['上段扭转','Upper twist','上部のひねり','위쪽 비틀기'],lowerTwist:['下段扭转','Lower twist','下部のひねり','아래쪽 비틀기'],
 roll:['脚掌滚动','Foot roll','足のロール','발 굴리기'],rolls:['弯曲与扭转','Bend and twist','曲げとひねり','굽힘 및 비틀기'],
 Grip:['手握拳','hand grip','手の握り','주먹'],gripHint:['向下拖动握拳，向上松开','Drag down to close, up to open','下にドラッグで握る、上で開く','아래로 끌면 쥐고 위로 끌면 펴요'],
 twist:['扭转','Twist','ひねり','비틀기'],grip:['握紧','Grip','握る','쥐기'],custom:['手动','Custom','手動','수동'],
 curl:['手指弯曲','Finger curl','指の曲げ','손가락 굽힘'],mirror:['左右镜像','Mirror','左右対称','좌우 대칭'],
 pin:['固定双脚','Plant feet','足を固定','양발 고정'],reset:['还原','Reset','戻す','초기화'],
 resetArm:['还原手臂','Reset arm','腕を戻す','팔 초기화'],resetLeg:['还原腿部','Reset leg','脚を戻す','다리 초기화'],
 focus:['放大查看','Zoom in on','拡大','확대'],unfocus:['恢复取景','Restore view','元の視点','시점 복원'],
 rings:['旋转环','Rotate','回転','회전'],mode:['在画面中调整','Edit on canvas','画面で調整','화면에서 조절'],
 fixed:['固定视线','Lock gaze','視線を固定','시선 고정'],camera:['看镜头','Look at camera','カメラを見る','카메라 보기'],
 bendHint:['横拖调方向，竖拖调弯曲','Drag sideways to swivel, up to bend','左右で向き、上下で曲げる','좌우로 방향, 위아래로 굽힘'],
 drag:['拖动调整，点 ＋ 选关节','Drag to pose. Tap + to choose.','ドラッグで調整、＋で選択','끌어서 조절하고 ＋로 선택'],
 aim:['拖动眼圈调整视线','Drag the eyes to aim','目をドラッグして視線を調整','눈을 끌어 시선 조절'],
 ringHint:['沿彩环拖动旋转','Drag a colored ring to rotate','色の輪に沿って回転','컬러 고리를 끌어 회전'],
};
export const rigText=(key,lang)=>labels[key]?.[lang]??key;
export function jointName(c,lang){
 const t=k=>rigText(k,lang);
 const {id,side,digit}=c;
 const prefix=side?t(side):'';
 if(c.group==='other'){
  const key=side?id.slice(0,-2):id;
  const mouth=/^mouth(\d+)(?:_Model)?$/i.exec(key);
  if(mouth)return t('mouthPart')+' '+mouth[1];
  const pouch=/^Assist_Pouch_(\d+)$/.exec(key);
  if(pouch)return prefix+t('Assist_Pouch')+' '+pouch[1];
  const name=({root:'Root',weapon:'Weapon',tank_root:'Tank_Root'})[key]||key;
  return labels[name]?prefix+t(name):id;
 }
 if(digit)return prefix+t(digit.index===2&&id.startsWith('finger')?'combined':'digit'+digit.index)+' '+digit.segment;
 if(c.group==='hair'&&id!=='HairRoot'){
  const key=id.replace(/_\d{4}$/,'');
  const clean=side?key.replace(/_?[LR]$/i,''):key;
  const keyName=clean.replaceAll('_','').toLowerCase();
  if(/^z_/i.test(clean))return prefix+t('tip');
  if(keyName==='scalerr')return prefix+t('scalerrear');
  if(labels[keyName]&&keyName!=='hair')return prefix+t(keyName);
  const match=/^(front|hair|back|side|center|nape|scaler|tail|knot|neckline|bottom)([a-e]?\d*[cftr]?)$/.exec(keyName);
  if(!match)return id;
  const name=match[1]==='hair'?'strand':match[1];
  return prefix+t(name)+(match[2]?' '+match[2].toUpperCase():'');
 }
 const k=side?id.slice(0,-2):id;
 return prefix+t(k==='Gaze'&&side?'eye':k==='ear'?'Ear':/^eyebrow/i.test(k)?'Head_Eyeblow':k);
}
