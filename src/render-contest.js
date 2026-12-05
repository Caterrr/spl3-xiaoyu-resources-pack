import {savedLooks,syncLooks,session} from './account.js?v=1e2a4621f8bd';
import {saveNewLook,editorURL,readLookInput} from './look-library.js?v=ebd05beb2b03';
import {decodeSharedLook,canonicalLookToken} from './look-share-data.js?v=89630afd86fc';

const service='https://ink-render-contest.cater-dcy.chatgpt.site';
const limit=100_000_000, $=id=>document.getElementById(id);
const adminStorage='ink-render-organizer-v1';
let adminKey='',look=null,preview=null,previewVersion=0,currentUpload=null;
let reviewCursor=null,reviewBusy=false;
const mediaTypes={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',avif:'image/avif',
  heic:'image/heic',heif:'image/heif',mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm'};
const supported=new Set(Object.values(mediaTypes));
const status=(id,message)=>{$(id).textContent=message;};
async function request(path,opts={}){
  const res=await fetch(service+path,{...opts,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
  if(!res.ok){const data=await res.json().catch(()=>({}));throw Error(data.error||'请求失败，请重试。');}return res;
}
function admin(path,opts={}){return request(path,{...opts,headers:{...opts.headers,'x-organizer-key':adminKey}});}
const dataPost=data=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
function typeOf(f){return supported.has(f.type)?f.type:mediaTypes[f.name.split('.').pop().toLowerCase()];}
function filesInfo(files){
  if(!files.length)throw Error('请选择图片或视频。');
  if(files.reduce((sum,f)=>sum+f.size,0)>limit)throw Error('文件合计超过 100 MB，请减少文件或压缩后再试。');
  return files.map(f=>{const type=typeOf(f);if(!type||!f.size)throw Error('请选择有效的图片或视频。');return {name:f.name,size:f.size,type};});
}
function selected(){
  const files=Array.from($('files').files);$('selected').replaceChildren();
  for(const f of files){const li=document.createElement('li');li.textContent=f.name+' · '+Math.max(.01,f.size/1e6).toFixed(2)+' MB';$('selected').append(li);}
  $('selected').hidden=!files.length;try{if(files.length)filesInfo(files);$('files').setCustomValidity('');status('submit-status','');}
  catch(e){$('files').setCustomValidity(e.message);status('submit-status',e.message);}
}
async function character(){
  const ticket=++previewVersion;
  const config=await (await request('/character')).json();
  if(ticket!==previewVersion)return;
  look=config?await decodeSharedLook(config.token):null;
  $('character-stage').hidden=!look;$('remix').hidden=!look;$('entry-fields').disabled=!look;
  $('subject-title').textContent=look?.name||'本期角色';
  status('character-status',look?'':'参赛角色准备中，公布后即可导入和投稿。');
  if(!look)return;
  const [{createLookPreview},{loadProfile}]=await Promise.all([import('./look-preview.js?v=b3f1e9b471b5'),import('./look-profiles.js?v=67129ef5b250')]);
  if(ticket!==previewVersion)return;
  preview??=createLookPreview($('character-stage'),loadProfile,{interactive:true});
  await preview.show(look);
}
$('remix').onclick=()=>{
  try{const {row}=saveNewLook({...look,name:look.name||'参赛角色'});location.assign(editorURL(row));}
  catch{status('character-status','导入失败，请检查浏览器存储后重试。');}
};
$('files').addEventListener('change',selected);
$('entry-form').addEventListener('input',()=>{currentUpload=null;});
$('entry-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!look||$('entry-fields').disabled)return;
  const author=$('author').value.trim(),files=Array.from($('files').files);
  if(!author){status('submit-status','请填写作品署名。');$('author').focus();return;}
  $('entry-fields').disabled=true;
  try{
    const specs=filesInfo(files);
    if(!currentUpload){
      const info=await (await request('/uploads',dataPost({character:canonicalLookToken(look),author,description:$('description').value.trim(),files:specs}))).json();
      currentUpload={...info,parts:specs.map(()=>[])};
    }
    const u=currentUpload,total=files.reduce((a,f)=>a+f.size,0);
    const headers={'x-upload-key':u.secret};let done=0;
    $('upload-progress').hidden=false;
    for(const [i,f] of files.entries()){
      for(let start=0,n=1;start<f.size;start+=u.chunk,n++){
        const part=f.slice(start,Math.min(f.size,start+u.chunk));
        status('submit-status','正在上传 '+(i+1)+' / '+files.length+' · '+f.name);
        if(!u.parts[i][n-1])u.parts[i][n-1]=await (await request('/uploads/'+u.id+'/'+i+'/'+n,{method:'PUT',headers,body:part})).json();
        done+=part.size;$('upload-progress').value=100*done/total;
      }
    }
    const opts=dataPost({parts:u.parts});Object.assign(opts.headers,headers);
    await request('/uploads/'+u.id+'/finish',opts);currentUpload=null;
    $('files').value='';$('description').value='';selected();status('submit-status','投稿成功，主办方已收到你的作品。');
  }catch(e){status('submit-status',e.message==='Failed to fetch'?'连接中断，请点「提交作品」继续上传。':e.message);}
  finally{$('entry-fields').disabled=!look;$('upload-progress').hidden=true;$('upload-progress').value=0;}
});

function updateChoices(){
  const select=$('choose-look'),previous=select.value;select.replaceChildren(new Option('选择已收藏的搭配',''));
  for(const row of savedLooks())select.add(new Option(row.name,row.id));
  if(Array.from(select.options).some(o=>o.value===previous))select.value=previous;
}
$('character-form').onsubmit=async event=>{
  event.preventDefault();const button=event.submitter;button.disabled=true;
  try{
    const text=$('paste-look').value.trim();
    const row=text?await readLookInput(text):savedLooks().find(x=>x.id===$('choose-look').value);
    if(!row)throw Error('请选择一套收藏，或粘贴角色的搭配链接。');
    await admin('/character',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:canonicalLookToken(row)})});
    status('host-status','参赛角色已发布。');$('paste-look').value='';await character();
  }catch(e){status('host-status',e.message);}finally{button.disabled=false;}
};
function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function entry(row){
  const article=document.createElement('article');article.className='entry';
  const author=document.createElement('h3');author.textContent=row.author;article.append(author);
  const time=document.createElement('time');time.dateTime=new Date(row.created).toISOString();time.textContent=new Date(row.created).toLocaleString();article.append(time);
  if(row.description){const p=document.createElement('p');p.textContent=row.description;article.append(p);}
  const files=document.createElement('div');article.append(files);
  row.files.forEach((f,i)=>{const button=document.createElement('button');button.textContent='下载 '+f.name;button.type='button';button.onclick=async()=>{
    button.disabled=true;try{const res=await admin('/entries/'+row.id+'/'+i);download(await res.blob(),f.name);}
    catch(e){status('review-status',e.message);}finally{button.disabled=false;}
  };files.append(button);});
  return article;
}
async function list(cursor){return (await admin('/entries'+(cursor?'?cursor='+encodeURIComponent(cursor):''))).json();}
async function review(reset){
  if(reviewBusy)return;reviewBusy=true;
  try{const page=await list(reset?null:reviewCursor);if(reset)$('entries').replaceChildren();
    $('entries').append(...page.entries.map(entry));reviewCursor=page.cursor;$('more').hidden=!reviewCursor;
    status('review-status',$('entries').children.length?'':'暂时还没有投稿。');
  }catch(e){status('review-status',e.message);}finally{reviewBusy=false;}
}
$('refresh').onclick=()=>review(true);$('more').onclick=()=>review(false);
$('export').onclick=async()=>{
  const btn=$('export');btn.disabled=true;
  try{const rows=[['投稿编号','投稿时间','署名','作品介绍','文件名']];let cursor;
    do{const p=await list(cursor);for(const r of p.entries)rows.push([r.id,new Date(r.created).toISOString(),r.author,r.description,r.files.map(f=>f.name).join('\n')]);cursor=p.cursor;}while(cursor);
    const quote=v=>'"'+String(v).replace(/^[\t\r\n =+@-]/,s=>"'"+s).replaceAll('"','""')+'"';
    download(new Blob(['\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'小鱼渲染大赛-署名清单.csv');
  }catch(e){status('review-status',e.message);}finally{btn.disabled=false;}
};
async function organizer(){
  const params=new URLSearchParams(location.hash.slice(1)),newKey=params.get('manage');
  if(newKey){history.replaceState(null,'',location.pathname+location.search);adminKey=newKey;}
  else{try{adminKey=localStorage.getItem(adminStorage)||'';}catch{}}
  if(!adminKey)return;
  try{await admin('/role');if(newKey){try{localStorage.setItem(adminStorage,adminKey);}catch{}}
    $('organizer').hidden=false;updateChoices();window.addEventListener('ink-looks',updateChoices);window.addEventListener('ink-account',updateChoices);
    syncLooks().then(updateChoices).catch(()=>{});await review(true);
  }catch(e){if(newKey)status('submit-status',e.message);}
}
$('author').value=session()?.profile?.name||'';
window.addEventListener('pagehide',e=>{if(!e.persisted)preview?.stop();},{once:true});
organizer();character().catch(()=>status('character-status','参赛角色暂时无法加载，请刷新重试。'));
