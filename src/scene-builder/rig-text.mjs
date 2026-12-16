const labels={
 group:['部位','Area','部位','부위'],body:['身体','Body','体','몸'],face:['表情','Face','表情','표정'],
 fingers:['指节','Fingers','指','손가락'],hair:['头发','Hair','髪','머리카락'],other:['其他骨骼','Other bones','その他のボーン','기타 본'],
 Head:['头部','Head','頭','머리'],Neck:['颈部','Neck','首','목'],Spine_3:['胸部','Chest','胸','가슴'],
 Spine_2:['躯干','Torso','胴体','몸통'],Spine_1:['腰部','Lower back','腰','허리'],
 Skl_Root:['骨盆','Pelvis','骨盤','골반'],Waist:['胯部','Hips','股関節','엉덩이'],
 Clavicle:['肩膀','Shoulder','肩','어깨'],Arm_1:['上臂','Upper arm','上腕','위팔'],Arm_2:['手肘','Elbow','肘','팔꿈치'],
 Wrist:['手腕','Wrist','手首','손목'],Leg_1:['大腿','Thigh','太もも','허벅지'],Leg_2:['膝盖','Knee','膝','무릎'],
 Ankle:['脚踝','Ankle','足首','발목'],Toe:['脚尖','Toes','つま先','발끝'],
 Gaze:['双眼','Both eyes','両目','두 눈'],eye:['眼','Eye','目','눈'],Ear:['耳朵','Ear','耳','귀'],
 Head_Eyeblow:['眉毛','Brow','眉','눈썹'],Head_Cheek:['脸颊','Cheek','頬','볼'],Mouth_Corner:['嘴角','Mouth corner','口角','입꼬리'],
 Mouth_Joe:['下巴','Chin','あご','턱'],mouth00:['嘴巴','Mouth','口','입'],
 HairRoot:['整体','All hair','髪全体','전체 머리'],front:['刘海','Bangs','前髪','앞머리'],nape:['后颈','Nape','襟足','뒷목'],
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
 drag:['拖动圆点摆姿势','Drag a point to pose','点をドラッグして調整','점을 끌어 자세 조정'],
 aim:['拖动眼圈调整视线','Drag the eyes to aim','目をドラッグして視線を調整','눈을 끌어 시선 조절'],
 turnHint:['拖动圆点转动关节','Drag a point to turn','点をドラッグして回転','점을 끌어 회전'],
 ringHint:['沿彩环拖动旋转','Drag a colored ring to rotate','色の輪に沿って回転','컬러 고리를 끌어 회전'],
};
export const rigText=(key,lang)=>labels[key]?.[lang]??key;
export function jointName(c,lang){
 const t=k=>rigText(k,lang);
 const {id,side,digit}=c;
 const prefix=side?t(side):'';
 if(c.group==='other')return id;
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
