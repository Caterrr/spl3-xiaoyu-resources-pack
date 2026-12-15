const strings={
  create:['新建项目','New project','新規プロジェクト','새 프로젝트'],
  blank:['新场景','New scene','新しいシーン','새 장면'],
  untitled:['未命名场景','Untitled scene','無題のシーン','제목 없는 장면'],
  portrait:['角色合照','Group photo','集合写真','단체 사진'],
  current:['当前 · ','Current · ','編集中 · ','현재 · '],
  item:['{n} 件','{n} item','{n} 点','{n}개'],
  items:['{n} 件','{n} items','{n} 点','{n}개'],
  actions:['项目操作','Project actions','プロジェクト操作','프로젝트 작업'],
  name:['项目名称','Project name','プロジェクト名','프로젝트 이름'],
  copy:['{n} 副本','{n} copy','{n} のコピー','{n} 복사본'],
  remove:['删除','Delete','削除','삭제'],
  confirm:['删除项目「{n}」？','Delete project “{n}”?','プロジェクト「{n}」を削除しますか？','프로젝트 “{n}”을 삭제할까요?'],
  config:['下载项目配置','Download JSON','設定を保存','설정 다운로드'],
  configOnly:['仅下载配置','JSON only','設定のみ','설정만 다운로드'],
  bundle:['下载项目和素材','ZIP with files','素材込み ZIP','파일 포함 ZIP'],
  import:['导入项目','Import project','プロジェクトを読み込む','프로젝트 가져오기'],
  storage:['项目保存在此浏览器。','Projects are saved in this browser.','プロジェクトはこのブラウザに保存されます。','프로젝트는 이 브라우저에 저장됩니다.'],
  limit:['项目已达数量上限。','You’ve reached the project limit.','プロジェクト数が上限に達しました。','프로젝트 개수 제한에 도달했습니다.'],
  storageError:['无法保存项目，请检查浏览器存储空间。','Could not save. Check browser storage.','ブラウザの空き容量を確認してください。','브라우저 저장 공간을 확인해 주세요.'],
  loading:['正在读取项目…','Reading project…','読み込み中…','불러오는 중…'],
  packing:['正在打包素材…','Packing files…','素材をまとめています…','파일을 묶는 중…'],
  saving:['正在保存项目…','Saving project…','保存中…','저장 중…'],
  missingFiles:['缺少本地素材，请重新选择。','Choose the missing files.','見つからない素材を選択してください。','누락된 파일을 다시 선택해 주세요.'],
  missingPhoto:['缺少背景照片，请在「项目」中补齐素材。','Background photo missing. Relink it in Projects.','背景写真がありません。プロジェクトで再選択してください。','배경 사진이 없습니다. 프로젝트에서 다시 연결해 주세요.'],
  repair:['补齐素材','Relink files','素材を再選択','파일 다시 연결'],
  locate:['选择文件','Choose file','ファイルを選択','파일 선택'],
  back:['返回','Back','戻る','뒤로'],
  background:['背景照片','Background photo','背景写真','배경 사진'],
  invalidArchive:['项目包损坏或格式不支持，请选择本站下载的原始 ZIP。','Choose an intact ZIP downloaded from this site.','このサイトからダウンロードした元の ZIP を選択してください。','이 사이트에서 다운로드한 원본 ZIP을 선택해 주세요.'],
  invalidProject:['请选择有效的场景项目文件。','Choose a valid scene project.','有効なシーンファイルを選択してください。','올바른 장면 프로젝트를 선택해 주세요.'],
  projectSize:['项目文件过大。','The project file is too large.','プロジェクトファイルが大きすぎます。','프로젝트 파일이 너무 큽니다.'],
  modelSize:['请选择不超过 98 MB 的 GLB 文件。','Choose a GLB up to 98 MB.','98 MB 以下の GLB を選択してください。','98 MB 이하의 GLB를 선택해 주세요.'],
  invalidGLB:['请选择完整的 GLB 2.0 文件。','Choose a valid GLB 2.0 file.','有効な GLB 2.0 を選択してください。','올바른 GLB 2.0 파일을 선택해 주세요.'],
  embeddedOnly:['请选择已内嵌贴图和数据的 GLB。','Choose a GLB with embedded textures and data.','テクスチャとデータを埋め込んだ GLB を選択してください。','텍스처와 데이터가 포함된 GLB를 선택해 주세요.'],
  photoSize:['请选择不超过 24 MB 的背景照片。','Choose an image up to 24 MB.','24 MB 以下の画像を選択してください。','24 MB 이하의 사진을 선택해 주세요.'],
  invalidPhoto:['无法读取背景照片，请重新选择。','Could not read this photo. Choose another.','背景写真を読み込めません。選び直してください。','배경 사진을 불러올 수 없습니다. 다시 선택해 주세요.']
};
export function projectText(key,value=''){
  const i=({en:1,ja:2,ko:3})[document.documentElement.lang.split('-')[0]]??0;
  const labels=Object.hasOwn(strings,key)?strings[key]:strings.storageError;
  return labels[i].replace('{n}',()=>String(value));
}
