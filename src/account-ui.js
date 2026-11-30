import {session,photoURL,defaultPhoto,authenticate,validateCredentials,logout,refreshProfile,syncLooks} from './account.js?v=52b9739029fc';
const header=document.querySelector('.social-links,.studio-bar')||document.querySelector('header');
const trigger=document.createElement('button'),icon=document.createElement('img');
trigger.type='button';trigger.className='ink-user-button';trigger.setAttribute('aria-haspopup','dialog');
icon.alt='';trigger.append(icon);
if(header?.classList.contains('studio-bar')){
  const group=document.createElement('div');group.className='ink-profile-actions';
  const looks=header.querySelector('.studio-files')||header.querySelector('#open-looks');header.append(group);if(looks)group.append(looks);group.append(trigger);
}else header?.append(trigger);
const dialog=document.createElement('dialog');
dialog.className='ink-account-dialog';dialog.setAttribute('aria-labelledby','ink-account-title');
dialog.innerHTML=`<header><h2 id="ink-account-title"></h2><button type="button" class="ink-dismiss" aria-label="关闭">×</button></header>
<form><label>账号<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
<label>密码<input type="text" name="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
<label hidden>确认密码<input type="text" name="repeatPassword" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" disabled></label>
<p class="ink-registration-note" hidden>账号可用中文、英文字母或数字。密码可用英文字母或数字。</p>
<button class="ink-primary" type="submit"></button><button class="ink-switch" type="button"></button></form>
<section hidden><img class="ink-profile-photo" alt=""><a class="ink-primary">更换头像</a><button type="button" class="ink-logout">退出登录</button></section>
<p class="ink-account-status" role="status"></p>`;
document.body.append(dialog);
const reminder=document.createElement('dialog');
reminder.className='ink-account-dialog ink-registration-reminder';
reminder.setAttribute('aria-labelledby','ink-reminder-title');
reminder.setAttribute('aria-describedby','ink-reminder-message');
reminder.innerHTML=`<header><h2 id="ink-reminder-title">请保存账号和密码</h2></header>
<p id="ink-reminder-message">账号或密码一旦遗忘，将无法找回。</p>
<dl><dt>账号</dt><dd></dd><dt>密码</dt><dd></dd></dl>
<div class="ink-reminder-actions"><button type="button" class="ink-switch">返回修改</button><button type="button" class="ink-primary">已记住，注册</button></div>`;
document.body.append(reminder);
const $=q=>dialog.querySelector(q),form=$('form'),info=$('.ink-account-status'),panel=$('section');
const fallback=defaultPhoto();
let register=false,busy=false;
function draw(){
  const user=session()?.profile;
  if(user&&reminder.open)reminder.close();
  icon.src=user?photoURL(user.avatar):localStorage.getItem('ink-board-avatar')||fallback;
  trigger.setAttribute('aria-label',user?'账号：'+user.name:'登录或注册账号');trigger.title=trigger.getAttribute('aria-label');
  $('#ink-account-title').textContent=user?user.name:register?'注册账号':'登录';
  panel.hidden=!user;form.hidden=!!user;
  if(user){
    $('.ink-profile-photo').src=photoURL(user.avatar);
    const studio=new URL('./avatar-studio.html',import.meta.url);
    studio.searchParams.set('from','account');$('.ink-primary[href],section a').href=studio;
  }else{
    $('.ink-registration-note').hidden=!register;
    form.repeatPassword.closest('label').hidden=!register;
    form.repeatPassword.disabled=!register;
    form.repeatPassword.required=register;
    form.password.autocomplete=register?'new-password':'current-password';
    form.querySelector('.ink-primary').textContent=register?'注册并登录':'登录';
    $('.ink-switch').textContent=register?'已有账号？登录':'注册新账号';
  }
}
trigger.onclick=()=>{register=false;info.textContent='';form.reset();draw();dialog.showModal();if(!session())form.username.focus();else refreshProfile().catch(e=>info.textContent=e.message);};
$('.ink-dismiss').onclick=()=>dialog.close();
$('.ink-switch').onclick=()=>{if(busy)return;register=!register;form.password.value='';form.repeatPassword.value='';info.textContent='';draw();form.username.focus();};
async function act(task){
  if(busy)return;busy=true;
  const buttons=[...dialog.querySelectorAll('form button, .ink-logout')];buttons.forEach(b=>b.disabled=true);
  info.textContent='处理中…';
  try{await task();info.textContent='';form.reset();dialog.close();}catch(e){info.textContent=e.message;}
  finally{busy=false;buttons.forEach(b=>b.disabled=false);}
}
form.onsubmit=e=>{
  e.preventDefault();
  if(busy||reminder.open)return;
  const name=form.username.value.trim(),password=form.password.value;
  if(!register){act(()=>authenticate(name,password,false));return;}
  try{validateCredentials(name,password,true);}catch(error){info.textContent=error.message;return;}
  if(form.repeatPassword.value!==password){
    info.textContent='两次输入的密码不一致，请再确认。';
    form.repeatPassword.focus();return;
  }
  info.textContent='';
  const [accountText,passwordText]=reminder.querySelectorAll('dd');
  accountText.textContent=name;passwordText.textContent=password;
  reminder.showModal();
};
reminder.querySelector('.ink-switch').onclick=()=>reminder.close();
reminder.querySelector('.ink-primary').onclick=()=>{
  if(!reminder.open||busy||session())return;
  reminder.close();
  act(()=>authenticate(form.username.value.trim(),form.password.value,true));
};
reminder.addEventListener('close',()=>{for(const field of reminder.querySelectorAll('dd'))field.textContent='';});
$('section a').onclick=()=>{sessionStorage.setItem('ink-avatar-return',location.href);};
$('.ink-logout').onclick=()=>act(logout);
dialog.addEventListener('close',()=>{if(reminder.open)reminder.close();form.reset();});
window.addEventListener('ink-account',draw);
draw();refreshProfile().catch(()=>{});
window.addEventListener('focus',()=>{if(session())refreshProfile().catch(()=>{});});
if(session())syncLooks().catch(()=>{});
