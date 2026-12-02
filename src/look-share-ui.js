import {sharedLookURL} from './look-share-data.js?v=ca5c2543f638';

let shareDialog,revision=0;

export async function openLookShare(look, image) {
  shareDialog ??= createDialog();
  const {dialog,copy,card,status,fallback}=shareDialog;
  if (dialog.open) return;
  copy.disabled = card.disabled = true;
  fallback.hidden = true;
  fallback.value = '';
  status.textContent = '';
  const ticket=++revision;
  const active=()=>dialog.open&&ticket===revision;
  const urlTask = sharedLookURL(look);
  dialog.showModal();
  try {
    const url = await urlTask;
    if (!active()) return;
    fallback.value = url;
    copy.disabled = card.disabled = false;
    copy.onclick = async () => {
      status.textContent = '';
      try {
        await navigator.clipboard.writeText(url);
        if(active())status.textContent = '搭配链接已复制。';
      } catch {
        if(!active())return;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
        status.textContent = '请手动复制搭配链接。';
      }
    };
    card.onclick = async () => {
      card.disabled = true;
      status.textContent = '正在生成分享卡…';
      try {
        const [{makeShareCard},snapshot] = await Promise.all([
          import('./look-share-card.js?v=3337f365d961'),image()
        ]);
        if (!active()) return;
        const png = await makeShareCard({look,url,image:snapshot});
        if (!active()) return;
        const href = URL.createObjectURL(png);
        const download = document.createElement('a');
        download.href = href;
        download.download = (look.name || '搭配').replace(/[\\/:*?"<>|]/g,'-')+'-share.png';
        document.body.append(download);
        download.click();
        download.remove();
        setTimeout(()=>URL.revokeObjectURL(href),60000);
        status.textContent = '分享卡已生成。';
      } catch {
        if(active())status.textContent = '分享卡生成失败，请重试。';
      } finally {
        if(active())card.disabled = false;
      }
    };
  } catch {
    if(active())status.textContent = '无法分享这套搭配。';
  }
}

function createDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'look-share-dialog';
  dialog.setAttribute('aria-labelledby','look-share-title');
  dialog.innerHTML = `
    <header><h2 id="look-share-title">分享搭配</h2>
      <form method="dialog"><button class="look-share-close" aria-label="关闭" autofocus>×</button></form></header>
    <div class="look-share-options">
      <button type="button" data-copy>复制搭配链接</button>
      <button type="button" data-card>保存分享卡</button>
    </div>
    <input type="url" readonly hidden aria-label="搭配链接">
    <p role="status"></p>`;
  document.body.append(dialog);
  return {dialog,copy:dialog.querySelector('[data-copy]'),card:dialog.querySelector('[data-card]'),
    status:dialog.querySelector('[role=status]'),fallback:dialog.querySelector('input')};
}
