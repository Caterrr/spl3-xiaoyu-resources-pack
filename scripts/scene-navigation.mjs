import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

export function installSceneNavigation(dir) {
  const name='场景搭建（维护中）';
  let home=readFileSync(join(dir,'index.html'),'utf8');
  const header=home.match(/<header class="site-header">[\s\S]*?<\/header>/)?.[0];
  if(!header)throw Error('Site navigation template not found');
  const social=home.match(/<dialog id="social-dialog"[\s\S]*?<\/dialog>/)?.[0]||'';
  function update(folder){
    for(const entry of readdirSync(folder,{withFileTypes:true})){
      const file=join(folder,entry.name);
      if(entry.isDirectory()){if(!['vendor','assets'].includes(entry.name))update(file);continue;}
      if(!entry.name.endsWith('.html'))continue;
      let html=readFileSync(file,'utf8');
      if(entry.name==='scene-builder.html')html=html.replace('<!-- scene-site-header -->',header.replace(' aria-current="page"','')).replace('<!-- scene-social-dialog -->',social);
      html=html.replace(/(<ul\b[^>]*\bid="feature-subnavigation"[^>]*>[\s\S]*?)(<\/ul>)/, (all,open,close)=>{
        if(open.includes('data-scene-builder'))return all;
        const prefix=folder===dir?'./':'../';
        const current=entry.name==='scene-builder.html'?' aria-current="page"':'';
        return open+'<li style="--menu-order:4"><a data-scene-builder href="'+prefix+'scene-builder.html"'+current+'><span class="menu-spectrum">'+name+'</span></a></li>\n'+close;
      });
      html=html.replace(/(<ul\b[^>]*\bid="contact-subnavigation"[^>]*>)([\s\S]*?)(<\/ul>)/, (all,open,items,close)=>{
        if(items.includes('data-x-contact'))return all;
        const x='<li style="--menu-order:3"><a class="contact-option" data-x-contact href="https://x.com/cater255?s=11" target="_blank" rel="noopener noreferrer" aria-label="X" title="X"><svg class="social-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 4h4l12 16h-4L4 4zm16 0-6.8 7.7M4 20l6.6-7.5"/></svg><span>X</span></a></li>\n';
        const github=/<li style="--menu-order:3">(?=<a class="contact-option" href="https:\/\/github.com\/Caterrr")/;
        return open+(github.test(items)?items.replace(github,x+'<li style="--menu-order:4">'):items+x)+close;
      });
      writeFileSync(file,html);
    }
  }
  update(dir);
}
