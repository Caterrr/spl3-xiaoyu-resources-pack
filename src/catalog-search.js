const ascii = value => String(value??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[\s_./:·-]+/g,' ').trim();
export function matchesCatalog(query, ...values) {
  const words=ascii(query).split(' ').filter(Boolean);
  if(!words.length)return true;
  const fields=values.flat(Infinity).filter(x=>typeof x==='string'||typeof x==='number').map(ascii);
  return words.every(word=>fields.some(field=>field.includes(word)||field.replace(/ /g,'').includes(word)));
}
// Keep one card per item, but show the form the visitor searched for.
export function catalogResult(query, group, aliases) {
  if (!query) return group;
  // Localized names belong to individual forms. Flattening them onto the card
  // makes a search for a special edition select the regular model instead.
  const fields = (item,label) => [item.name,item.englishName,...(aliases?.(item,label)??[])];
  const names = [group.id,group.source,...fields(group)];
  const common = matchesCatalog(query, names);
  const forms = group.mapVariants;
  if (!forms?.length) return common ? group : null;
  const term = ascii(query);
  let hit, best = 0;
  for (const form of forms) {
    const {item, label} = form;
    const own = fields(item,label);
    if (!matchesCatalog(query, names, label, item.id, item.source, own)) continue;
    if (term === ascii(item.id)) { hit = item; break; }
    const text = ascii(label);
    // An exact model name outranks a shared package, then the longest label wins.
    const score = term && own.some(v=>ascii(v)===term) ? term.length + 3
      : term && ascii(item.source)===term ? term.length + 2
      : text && (' ' + term + ' ').includes(' ' + text + ' ') ? text.length + 1
      : common ? 0 : 1;
    if (score > best || (score && score === best && item.id === group.mapDefaultVariantId)) {
      best = score; hit = item;
    }
  }
  if (!hit) return common ? group : null;
  return {...group, mapDefaultVariantId: hit.id, poster: hit.poster || group.poster};
}
export function makeCatalogSearch({label,value='',immediate=false,empty='找不到符合的项目',changed}){
 const wrapper=document.createElement('div');wrapper.className='catalog-search';
 wrapper.setAttribute('role','search');wrapper.setAttribute('aria-label',label);
 const icon=document.createElement('span');icon.className='catalog-search-icon';icon.setAttribute('aria-hidden','true');
 const input=document.createElement('input');input.type='search';input.autocomplete='off';input.spellcheck=false;
 input.setAttribute('aria-label',label);input.value=value;
 const clear=document.createElement('button');clear.type='button';clear.className='catalog-search-clear';clear.textContent='×';clear.setAttribute('aria-label','清除搜索');clear.hidden=!value;
 wrapper.addEventListener('click',event=>{if(event.target===wrapper)input.focus();});
 wrapper.append(icon,input,clear);
 const status=document.createElement('p');status.className='catalog-search-status';status.setAttribute('role','status');status.hidden=true;
 let timer=0;
 function update(now=false){
  clear.hidden=!input.value;
  clearTimeout(timer);
  if(immediate||now)changed(input.value.trim());else timer=setTimeout(()=>changed(input.value.trim()),135);
 }
 input.addEventListener('input',event=>{if(!event.isComposing)update();});
 input.addEventListener('compositionend',()=>update());
 input.addEventListener('keydown',event=>{if(event.key==='Escape'&&input.value){event.preventDefault();event.stopPropagation();input.value='';update(true);}});
 clear.addEventListener('click',()=>{input.value='';update(true);input.focus();});
 return {wrapper,input,status,query:()=>input.value.trim(),reset(){clearTimeout(timer);input.value='';clear.hidden=true;status.hidden=true;},report(n){status.hidden=!input.value.trim();status.textContent=n?'找到 '+n+' 项':empty;}};
}
