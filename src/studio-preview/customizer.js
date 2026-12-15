import {makeCatalogSearch,matchesCatalog} from '../catalog-search.js';
import {catalogEnglish} from '../customizer-language.js';
import {mountCharacterEditor} from '../character-editor.js';
import {handoff,handoffURL} from './studio-store.js';

const gameKey=new URLSearchParams(location.search).get('game')==='spl3'?'spl3':'raiders';
const transfer=handoff();
const edit=typeof transfer?.edit==='string'&&typeof transfer.project==='string'?transfer:null;
if(edit){
  document.querySelector('#open-studio').textContent='应用到摄影棚';
  const cancel=document.querySelector('#cancel-studio-edit');
  cancel.hidden=false;
  cancel.href=handoffURL('./index.html',{project:edit.project,game:edit.entryGame||gameKey});
}

function openScene(selection){
  const query={game:edit?.entryGame||gameKey};
  if(edit)query.project=edit.project;
  const url=handoffURL('./index.html',query,{...selection,edit:edit?.edit});
  if(edit)location.replace(url);else location.assign(url);
}

let search;
function filter(entries,changed){
  if(!search){
    search=makeCatalogSearch({label:'搜索服装',changed});
    document.querySelector('#outfit-choices').before(search.wrapper,search.status);
  }
  const query=search.query();
  if(query)entries=entries.filter(e=>matchesCatalog(query,e.name,e.id,e.source,e.accessibleName,catalogEnglish(e,gameKey)));
  search.report(entries.length);
  return entries;
}

mountCharacterEditor({
  gameKey,openScene,
  readStart:(core,saved)=>({state:(edit?edit.state:core.restoreSkinSave(saved))||core.DEFAULTS}),
  studio:{edit,filter,resetSearch:()=>search?.reset()}
});
