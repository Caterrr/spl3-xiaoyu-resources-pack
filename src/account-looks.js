import {openLookShare} from './look-share-ui.js?v=fc71185a9bfb';
import {savedLooks} from './account.js?v=ddaa33156f04';
import {createLookPreview} from './look-preview.js?v=37dc153f558e';
import {loadProfile} from './look-profiles.js?v=84d4d30766b4';

const gameNames = {spl3:'喷3',raiders:'涂击队'};

export function mountAccountLooks(panel) {
  const empty = panel.querySelector('.ink-looks-empty');
  const layout = panel.querySelector('.ink-looks-layout');
  const list = layout.querySelector('.ink-look-list');
  const stage = layout.querySelector('.ink-look-stage');
  const share=layout.querySelector('.look-share-trigger');
  let preview, selection, visibleRows, previewTask;
  share.onclick=()=>{
    const row=savedLooks().find(look=>look.id===selection);
    if(!row)return;
    const pending=previewTask;
    openLookShare(row,async()=>{
      await pending;
      if(selection!==row.id)throw Error('Look preview changed');
      return preview.capture();
    });
  };

  function select(row) {
    selection = row.id;
    for (const button of list.querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(button.dataset.look===selection));
    }
    preview ??= createLookPreview(stage,loadProfile);
    previewTask=preview.show(row);
  }

  return {
    draw({loading,error}) {
      const rows = savedLooks();
      empty.hidden = rows.length>0;
      layout.hidden = !rows.length;
      empty.textContent = loading ? '正在同步搭配…' : error || '还没有保存的搭配。';
      if (!rows.length) {
        this.stop();
        return;
      }
      const key = JSON.stringify(rows);
      if (visibleRows===key) return;
      visibleRows = key;
      const refocus = list.contains(document.activeElement) ? document.activeElement.dataset.look : null;
      const matching = rows.find(row => row.id===selection);
      const buttons = rows.map(row => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        const name = document.createElement('span');
        const game = document.createElement('small');
        button.type = 'button';
        button.dataset.look = row.id;
        button.setAttribute('aria-pressed',String(row.id===selection));
        name.dataset.userName = '';
        name.textContent = row.name;
        game.textContent = gameNames[row.game];
        button.append(name,game);
        item.append(button);
        button.onclick = () => { if (row.id!==selection) select(row); };
        return item;
      });
      list.replaceChildren(...buttons);
      if (!matching) select(rows[0]);
      if (refocus) {
        const target = [...list.querySelectorAll('button')].find(button => button.dataset.look===refocus)
          ?? list.querySelector('[aria-pressed=true]');
        target?.focus({preventScroll:true});
      }
    },
    stop() {
      preview?.stop();
      visibleRows = selection = null;
      list.replaceChildren();
    },
  };
}
