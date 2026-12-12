import {chromium} from 'playwright-core';
import {mkdirSync} from 'node:fs';
import {memoryDB} from './local-db.mjs';
import worker from '../../guestbook/cloudflare/_worker.js';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const env={DB:memoryDB()};
const base='http://127.0.0.1:4200/';
mkdirSync('screens',{recursive:true});
const errors=[];
for(const [width,height,mobile] of [[1366,800,false],[390,844,true],[320,568,true],[844,390,true]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(width+' '+e.stack));
  await page.route('**/*',async route=>{
    const req=route.request();
    if(req.url().startsWith(base))return route.continue();
    if(!req.url().includes('/api/guestbook/games/'))return route.abort();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':base.slice(0,-1),'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}});
    const res=await worker.fetch(new Request(req.url(),{method:req.method(),headers:{...req.headers(),origin:'https://caterrr.github.io'},body:req.postData()||undefined}),env);
    await route.fulfill({status:res.status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':base.slice(0,-1)},body:await res.text()});
  });
  const hit=selector=>mobile?page.tap(selector):page.click(selector);
  async function shot(name){
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(450);
    const path='screens/'+width+'-'+name+'.jpg';
    const bytes=await page.screenshot({path,type:'jpeg',quality:78});
    console.log('CHECK',path,await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]));
    if(width>=1000||width===390){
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
        await page.goto(base+'index.html?lang=zh');
        await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
        await hit('.feature-menu>.game-menu-trigger');await shot('menu');
        await hit('[data-nav-next=games]');await shot('games');
        await hit('#nav-games a');await page.waitForURL('**/games/rush/');
      }else if(section==='rush'){
        await page.goto(base+'games/rush/');
        await page.waitForSelector('#loading',{state:'hidden'});
        await shot('rush');
        await hit('#best-button');await shot('rush-board');await hit('#rank-back');
        if(mobile)await page.touchscreen.tap(width/2,height/2);
        else await page.keyboard.press('Space',{delay:80});
        await page.waitForTimeout(700);
      }else{
        await page.goto(base+'games/spray/');
        await page.waitForSelector('#shop[aria-busy=false]');
        await page.waitForTimeout(600);await shot('spray');
        if(mobile)await page.touchscreen.tap(width/2,height/2);
        else{await page.mouse.move(width/2,height/2);await page.mouse.down();await page.mouse.move(width*.65,height*.53,{steps:15});await page.mouse.up()}
        await hit('#rank');await shot('spray-board');
        await hit('#tabs button:last-child');await shot('totals');await hit('#closer');
      }
    }catch(e){errors.push(width+' '+section+' '+e.message);await shot(section+'-error')}
  }
  await page.close();
}
await browser.close();
if(errors.length)throw Error(errors.join('\n'));
