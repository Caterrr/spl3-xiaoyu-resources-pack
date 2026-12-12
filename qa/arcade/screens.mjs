import {chromium} from 'playwright-core';
import {mkdirSync} from 'node:fs';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const base='https://caterrr.github.io/spl3-xiaoyu-resources-pack/';
mkdirSync('screens',{recursive:true});
const errors=[];
for(let attempt=0;attempt<30;attempt++){
  const res=await fetch(base+'games/rush/?check='+Date.now());
  if(res.ok&&(await res.text()).includes('event.viewTransition'))break;
  if(attempt===29)throw Error('Waiting for the Pages deployment');
  await new Promise(resolve=>setTimeout(resolve,8000));
}
for(const [width,height,mobile] of [[1366,800,false],[390,844,true],[320,568,true],[844,390,true]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>{const msg=[width,page.url(),e.name,e.message,e.stack].join(' ');console.log('JS-ERROR',msg);errors.push(msg)});
  page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',width,m.text().slice(0,180),m.location().url?.slice(0,140))});
  await page.route('**/*',async route=>{
    const req=route.request();
    if(req.isNavigationRequest()&&req.url().includes('/games/')){
      const url=new URL(req.url());url.searchParams.set('check','f94198f8');
      return route.continue({url:url.toString()});
    }
    if(['GET','OPTIONS','HEAD'].includes(req.method()))return route.continue();
    if(req.url().includes('/api/guestbook/games/'))return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'https://caterrr.github.io'},body:JSON.stringify({score:req.postDataJSON().score})});
    return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'https://caterrr.github.io','Access-Control-Allow-Credentials':'true'}});
  });
  page.on('response',r=>{if(r.url().includes('/guestbook/games/')||r.status()>=400)console.log('HTTP',r.status(),r.url().slice(0,160))});
  const hit=selector=>mobile?page.tap(selector):page.click(selector);
  async function shot(name){
    await page.evaluate(()=>document.fonts.ready);
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))errors.push(width+' horizontal overflow: '+name);
    await page.waitForTimeout(700);
    if(['rush','spray'].includes(name))console.log('TRANSITION',name,await page.evaluate(()=>document.documentElement.innerHTML.includes('event.viewTransition')));
    const path='screens/'+width+'-'+name+'.jpg';
    const bytes=await page.screenshot({path,type:'jpeg',quality:78});
    console.log('CHECK',path,(await page.locator('body').innerText()).slice(0,110),await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]));
    if(['games','menu','rush','spray','spray-board','rush-board','replay'].includes(name)){
      const small=await page.evaluate(async data=>{
        const img=new Image();img.src='data:image/jpeg;base64,'+data;await img.decode();
        const c=document.createElement('canvas');c.width=Math.min(800,innerWidth);c.height=c.width*innerHeight/innerWidth;
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        return c.toDataURL('image/jpeg',.62).split(',')[1];
      },bytes.toString('base64'));
      for(let k=0;k<small.length;k+=5000)console.log('PREVIEW',width+'-'+name,k,small.slice(k,k+5000));
    }
  }
  for(const section of ['menu','rush','spray']){
    try{
      if(section==='menu'){
        await page.goto(base+'index.html?lang=zh',{waitUntil:'domcontentloaded'});await page.waitForTimeout(1200);
        await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
        await hit('.feature-menu>.game-menu-trigger');await shot('menu');
        await hit('[data-nav-next=games]');await shot('games');
        await hit('#nav-games a');await page.waitForURL('**/games/rush/**');await page.waitForTimeout(650);
      }else if(section==='rush'){
        if(!page.url().startsWith(base+'games/rush/'))await page.goto(base+'games/rush/');
        await page.waitForSelector('#loading',{state:'hidden'});
        await shot('rush');
        await hit('#best-button');await shot('rush-board');await hit('#rank-back');await page.waitForTimeout(300);
        if(mobile)await page.touchscreen.tap(width/2,height/2);
        else await page.keyboard.press('Space',{delay:80});
        await page.waitForTimeout(1000);
        await page.keyboard.press('Space',{delay:1500});
        await page.waitForTimeout(1300);
        if(await page.isVisible('#replay')){await shot('replay');await hit('#replay');}
        await hit('#open-picker');await shot('picker');
      }else{
        await page.goto(base+'index.html?lang=zh',{waitUntil:'domcontentloaded'});
        await page.waitForTimeout(800);
        await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
        await hit('.feature-menu>.game-menu-trigger');await hit('[data-nav-next=games]');await hit('#nav-games a[href*="spray"]');await page.waitForURL('**/games/spray/**');
        await page.waitForSelector('#shop[aria-busy=false]');
        await page.waitForTimeout(600);await shot('spray');
        if(mobile)await page.touchscreen.tap(width/2,height/2);
        else{await page.mouse.move(width/2,height/2);await page.mouse.down();await page.mouse.move(width*.65,height*.53,{steps:15});await page.mouse.up()}
        await hit('#rank');await shot('spray-board');
        await hit('#tabs button:last-child');await shot('totals');await hit('#closer');await hit('#library');await shot('library');await hit('#closer');
      }
    }catch(e){errors.push(width+' '+section+' '+e.message);await shot(section+'-error')}
  }
  await page.close();
}
await browser.close();
if(errors.length)throw Error(errors.join('\n'));
