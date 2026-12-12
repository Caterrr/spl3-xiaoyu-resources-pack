window.asset=path=>'./'+path;
window.Records=function(names,rerender){
 const key='spray.save',data={counts:names.map(()=>0),cart:[],cleaner:0,place:0,inks:names.map(()=>null)};
 const count=()=>data.counts.reduce((a,b)=>a+b,0);
 let offline=false;
 function apply(val){
  if(!val)return;
  if(typeof val==='string')val=JSON.parse(val);
  if(!val||!Array.isArray(val.counts))return;
  data.counts=data.counts.map((v,i)=>v+(Number.isSafeInteger(val.counts[i])&&val.counts[i]>0?val.counts[i]:0));
  if(Array.isArray(val.cart))data.cart=val.cart.filter(i=>Number.isInteger(i)&&i>=0&&i<names.length).concat(data.cart);
  if(Array.isArray(val.inks))data.inks=data.inks.map((c,i)=>c||(/^#[0-9a-f]{6}$/i.test(val.inks[i])?({'#ff217c':'#ff1e80','#8834ff':'#9834ff','#ff5517':'#ff5724'}[val.inks[i]]||val.inks[i]):null));
  if([0,1,2,3].indexOf(val.cleaner)>=0)data.cleaner=val.cleaner;
  if([0,1,2].indexOf(val.place)>=0)data.place=val.place
 }

 function save(){offline=!Arcade.set(key,data)}
 function load(){apply(Arcade.get(key));rerender()}
 function win(i){
   data.counts[i]++;
   save();
   Arcade.submit('spray',count(),data.counts.slice()).catch(()=>{});
 }
 const query=()=>Arcade.query('spray').catch(()=>({message:'unavailable'}));
 Object.assign(this,{data,save,load,count,win,query,offline:()=>offline});
};
