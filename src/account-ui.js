import {session,photoURL,defaultPhoto,authenticate,validateCredentials,logout,refreshProfile,syncLooks} from './account.js?v=ddaa33156f04';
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
dialog.innerHTML=`<header>
  <div class="ink-account-identity"><img class="ink-profile-photo" alt="" hidden><h2 id="ink-account-title"></h2></div>
  <button type="button" class="ink-dismiss" aria-label="关闭">×</button>
</header>
<form class="ink-signin">
  <label>账号<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
  <div class="ink-login-password">
    <label>密码<input type="password" name="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
    <button type="button" class="ink-login-reveal" aria-pressed="false">查看密码</button>
  </div>
  <label hidden>确认密码<input type="password" name="repeatPassword" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" disabled></label>
  <p class="ink-registration-note" hidden>账号可用中文、英文字母或数字。密码可用英文字母或数字。</p>
  <button class="ink-primary" type="submit"></button><button class="ink-switch" type="button"></button>
</form>
<div class="ink-profile" hidden>
  <div class="ink-profile-tabs" role="tablist" aria-label="个人中心">
    <button type="button" id="ink-tab-account" role="tab" aria-controls="ink-panel-account" aria-selected="true">账号资料</button>
    <button type="button" id="ink-tab-looks" role="tab" aria-controls="ink-panel-looks" aria-selected="false" tabindex="-1">我的搭配</button>
  </div>
  <div class="ink-profile-pages">
    <section id="ink-panel-account" role="tabpanel" aria-labelledby="ink-tab-account">
      <dl class="ink-account-details">
        <div><dt>账号</dt><dd class="ink-account-name" data-user-name></dd><dd><button type="button" class="ink-copy-name">复制账号</button></dd></div>
        <div><dt>密码</dt><dd class="ink-saved-password" data-user-name>••••••••</dd><dd><button type="button" class="ink-view-password" aria-pressed="false">查看密码</button></dd></div>
      </dl>
      <p class="ink-credential-status" role="status"></p>
      <div class="ink-profile-actions-row">
        <a class="ink-primary ink-change-avatar">更换头像</a>
        <button type="button" class="ink-logout">退出登录</button>
      </div>
    </section>
    <section id="ink-panel-looks" role="tabpanel" aria-labelledby="ink-tab-looks" hidden>
      <p class="ink-looks-empty" role="status"></p>
      <div class="ink-looks-layout" hidden>
        <div class="ink-look-stage"><p role="status"></p></div>
        <ul class="ink-look-list" aria-label="我的搭配"></ul>
      </div>
    </section>
  </div>
</div>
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
const $=q=>dialog.querySelector(q),form=$('form'),info=$('.ink-account-status'),profilePanel=$('.ink-profile');
const fallback=defaultPhoto(),credentialInfo=$('.ink-credential-status'),reveal=$('.ink-view-password');
const savedPassword=$('.ink-saved-password'),loginReveal=$('.ink-login-reveal');
const tabs=[...$('.ink-profile-tabs').children];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const avatarStudio=new URL('./avatar-studio.html?from=account',import.meta.url);
$('.ink-change-avatar').href=avatarStudio.href;
const masked='••••••••';
let register=false,busy=false,accountId,activeTab=0,lookView,loadingLooks=false,lookError='',passwordRequest,closeAnimation;

function hidePassword(){
  passwordRequest?.abort();
  passwordRequest=undefined;
  savedPassword.textContent=masked;
  reveal.textContent='查看密码';
  reveal.setAttribute('aria-pressed','false');
  reveal.removeAttribute('aria-busy');
  credentialInfo.textContent='';
}
function showLoginPassword(show){
  form.password.type=form.repeatPassword.type=show?'text':'password';
  loginReveal.textContent=show?'隐藏密码':'查看密码';
  loginReveal.setAttribute('aria-pressed',String(show));
}
function canUseSavedPasswords(){
  return typeof window.PasswordCredential==='function' && !!navigator.credentials;
}

async function drawLooks(){
  if(!dialog.open||activeTab!==1||!session())return;
  try{
    if(!lookView){
      const {mountAccountLooks}=await import('./account-looks.js?v=cbdcc7b8dbf5');
      if(!dialog.open||activeTab!==1||!session())return;
      lookView??=mountAccountLooks($('#ink-panel-looks'));
    }
    lookView.draw({loading:loadingLooks,error:lookError});
  }catch{
    $('#ink-panel-looks .ink-looks-empty').textContent='搭配预览加载失败。';
  }
}
function activateTab(index){
  activeTab=index;
  hidePassword();
  tabs.forEach((tab,i)=>{
    tab.setAttribute('aria-selected',String(i===index));
    tab.tabIndex=i===index?0:-1;
    $('#'+tab.getAttribute('aria-controls')).hidden=i!==index;
  });
  if(index===1)drawLooks();
  else lookView?.stop();
}
tabs.forEach((tab,i)=>{
  tab.onclick=()=>{if(activeTab!==i)activateTab(i);};
  tab.onkeydown=e=>{
    const next={ArrowLeft:1-i,ArrowRight:1-i,Home:0,End:tabs.length-1}[e.key];
    if(next===undefined)return;
    e.preventDefault();tabs[next].focus();activateTab(next);
  };
});

function draw(){
  const user=session()?.profile;
  if(user&&reminder.open)reminder.close();
  if(accountId!==user?.id){accountId=user?.id;activateTab(0);}
  icon.src=user?photoURL(user.avatar):localStorage.getItem('ink-board-avatar')||fallback;
  trigger.setAttribute('aria-label',user?'账号：'+user.name:'登录或注册账号');trigger.title=trigger.getAttribute('aria-label');
  $('#ink-account-title').textContent=user?'个人中心':register?'注册账号':'登录';
  $('.ink-profile-photo').hidden=!user;
  profilePanel.hidden=!user;form.hidden=!!user;
  dialog.classList.toggle('ink-account-signed-in',!!user);
  if(user){
    $('.ink-profile-photo').src=photoURL(user.avatar);
    $('.ink-account-name').textContent=user.name;
  }else{
    $('.ink-profile-photo').removeAttribute('src');
    $('.ink-account-name').textContent='';
    $('.ink-registration-note').hidden=!register;
    form.repeatPassword.closest('label').hidden=!register;
    form.repeatPassword.disabled=!register;
    form.repeatPassword.required=register;
    form.password.autocomplete=register?'new-password':'current-password';
    form.querySelector('.ink-primary').textContent=register?'注册并登录':'登录';
    $('.ink-switch').textContent=register?'已有账号？登录':'注册新账号';
  }
}
function refreshLooks(){
  loadingLooks=true;lookError='';
  syncLooks().then(()=>{lookError='';},error=>{lookError=error.message;}).finally(()=>{
    loadingLooks=false;drawLooks();
  });
}
trigger.onclick=()=>{
  register=false;info.textContent='';form.reset();showLoginPassword(false);activateTab(0);draw();
  dialog.showModal();
  if(!session())form.username.focus();
  else {
    tabs[0].focus();
    refreshProfile().catch(e=>{if(dialog.open)info.textContent=e.message;});
    refreshLooks();
  }
};
function closeProfile(){
  if(!dialog.open||dialog.dataset.closing)return;
  hidePassword();
  if(reducedMotion.matches){dialog.close();return;}
  dialog.dataset.closing='true';
  const animation=closeAnimation=dialog.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(4px)'}],{duration:140,easing:'ease-in',fill:'forwards'});
  animation.finished.catch(()=>{}).then(()=>{if(closeAnimation===animation)dialog.close();});
}
$('.ink-dismiss').onclick=closeProfile;
dialog.addEventListener('cancel',e=>{e.preventDefault();closeProfile();});
$('.ink-switch').onclick=()=>{
  if(busy)return;
  register=!register;form.password.value='';form.repeatPassword.value='';showLoginPassword(false);
  info.textContent='';draw();form.username.focus();
};
loginReveal.onclick=()=>showLoginPassword(form.password.type==='password');

$('.ink-copy-name').onclick=async()=>{
  const user=session()?.profile;
  if(!user)return;
  try{await navigator.clipboard.writeText(user.name);credentialInfo.textContent='账号已复制。';}
  catch{credentialInfo.textContent='可选中账号名复制。';}
};
reveal.onclick=async()=>{
  if(reveal.getAttribute('aria-pressed')==='true'){hidePassword();return;}
  if(passwordRequest)return;
  const current=session();
  if(!current)return;
  if(!canUseSavedPasswords()){
    credentialInfo.textContent='请在浏览器的密码管理器中查看已保存的密码。';
    return;
  }
  credentialInfo.textContent='';
  const request=passwordRequest=new AbortController();
  reveal.setAttribute('aria-busy','true');
  try{
    const stored=await navigator.credentials.get({password:true,mediation:'required',signal:request.signal});
    if(passwordRequest!==request||!dialog.open||activeTab!==0||session()?.token!==current.token||document.hidden)return;
    if(!stored?.password||stored.id?.toLowerCase()!==current.profile.name.toLowerCase()){
      credentialInfo.textContent='未找到本账号的已保存密码。';
      return;
    }
    savedPassword.textContent=stored.password;
    reveal.setAttribute('aria-pressed','true');
    reveal.textContent='隐藏密码';
  }catch{
    if(passwordRequest===request)credentialInfo.textContent='请在浏览器的密码管理器中查看已保存的密码。';
  }finally{
    if(passwordRequest===request){passwordRequest=undefined;reveal.removeAttribute('aria-busy');}
  }
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&reveal.getAttribute('aria-pressed')==='true')hidePassword();
});

async function signIn(name,password,createAccount){
  await authenticate(name,password,createAccount);
  if(canUseSavedPasswords()){
    try{
      navigator.credentials.store(new PasswordCredential({id:name,password})).catch(()=>{});
    }catch{}
  }
}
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
  if(!register){act(()=>signIn(name,password,false));return;}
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
  act(()=>signIn(form.username.value.trim(),form.password.value,true));
};
reminder.addEventListener('close',()=>{for(const field of reminder.querySelectorAll('dd'))field.textContent='';});
$('.ink-change-avatar').onclick=()=>{sessionStorage.setItem('ink-avatar-return',location.href);};
$('.ink-logout').onclick=()=>act(logout);
dialog.addEventListener('close',()=>{
  closeAnimation?.cancel();closeAnimation=undefined;
  delete dialog.dataset.closing;
  if(reminder.open)reminder.close();
  hidePassword();lookView?.stop();form.reset();showLoginPassword(false);
  trigger.focus({preventScroll:true});
});
window.addEventListener('ink-account',draw);
window.addEventListener('ink-looks',drawLooks);
draw();refreshProfile().catch(()=>{});
window.addEventListener('focus',()=>{if(session())refreshProfile().catch(()=>{});});
if(session())syncLooks().catch(()=>{});
