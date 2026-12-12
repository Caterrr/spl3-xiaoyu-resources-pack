window.rushStandings = function(open, resume) {
  const el=id=>document.getElementById(id);
  const dialog=el('result'), panel=el('rank-panel'), back=el('rank-back');
  const status=el('rank-status'), retry=el('rank-retry'), list=el('rank-list');
  let fromGame=false, epoch=0;
  function hide() {
    ++epoch;
    panel.hidden=true;
    el('result-body').hidden=false;
    dialog.setAttribute('aria-labelledby','result-title');
    if(fromGame){
      fromGame=false;
      dialog.close();
      resume();
    }else el('open-rank').focus();
  }
  async function show(){
    const id=++epoch;
    el('result-body').hidden=true;
    panel.hidden=false;
    dialog.setAttribute('aria-labelledby','rank-title');
    back.setAttribute('aria-label',fromGame?'返回游戏':'返回结算页');
    if(!dialog.open)open(dialog);
    back.focus();
    list.replaceChildren();
    el('rank-scroll').scrollTop=0;
    el('rank-mine').hidden=retry.hidden=true;
    status.textContent='正在读取排名…';
    try {
      const {players,me}=await Arcade.query('rush');
      if(id!==epoch)return;
      status.textContent=players.length?'':'暂时还没有上榜玩家';
      el('rank-position').textContent=me?'第 '+me.rank+' 名':'暂无成绩';
      el('rank-personal-score').textContent=me?.score??'';
      el('rank-mine').hidden=false;
      for(const row of players){
        const li=document.createElement('li');
        if(row.rank<=3)li.dataset.medal=row.rank;
        if(row.mine)li.className='mine';
        for(const [tag,value] of [['b',row.rank],['span',row.nickname+(row.mine?'（我）':'')],['strong',row.score]]){
          const cell=document.createElement(tag);cell.textContent=value;li.append(cell);
        }
        list.append(li);
      }
    }catch{
      if(id!==epoch)return;
      status.textContent='暂时无法读取网页榜';
      el('rank-mine').hidden=false;
      el('rank-position').textContent='—';
      el('rank-personal-score').textContent='本机最高 '+el('best').textContent;
      retry.hidden=false;
    }
  }
  el('open-rank').hidden=false;
  el('open-rank').onclick=()=>{fromGame=false;show()};
  el('best-button').onclick=()=>{fromGame=true;show()};
  back.onclick=hide;retry.onclick=show;
  return {
    finish(score){
      const notice=el('rank-send');notice.hidden=true;
      const id=++epoch;
      Arcade.submit('rush',score).catch(()=>{
        if(id===epoch){notice.textContent='网页榜暂未同步';notice.hidden=false;}
      });
    },
    backIfOpen(){if(panel.hidden)return false;hide();return true;}
  };
};
