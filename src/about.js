import {socialDialog} from './social.js';

// One state for desktop hover, keyboard navigation, and touch/narrow click.
const aboutRows=[...document.querySelectorAll('.about-section')];
const hoverAnswers=matchMedia('(hover:hover) and (pointer:fine) and (width > 1080px)');
let activeAnswer,answerCloseTimer;
function setAnswer(row){
  clearTimeout(answerCloseTimer);
  for(const item of aboutRows){
    const open=item===row;
    item.dataset.open=String(open);
    item.querySelector('.about-trigger').setAttribute('aria-expanded',String(open));
    item.querySelector('.about-answer').inert=!open;
  }
  activeAnswer=row;
}
function scheduleAnswerClose(row){
  clearTimeout(answerCloseTimer);
  answerCloseTimer=setTimeout(()=>{
    if(socialDialog.open)return;
    const keyboardInside=row.contains(document.activeElement)&&document.activeElement.matches(':focus-visible');
    if(activeAnswer===row&&!row.matches(':hover')&&!keyboardInside)setAnswer(null);
  },140);
}
for(const row of aboutRows){
  const trigger=row.querySelector('.about-trigger');
  let triggerPointer;
  trigger.addEventListener('pointerdown',event=>{triggerPointer=event.pointerType;});
  row.addEventListener('pointerenter',event=>{if(hoverAnswers.matches&&event.pointerType==='mouse')setAnswer(row);});
  row.addEventListener('pointerleave',event=>{if(hoverAnswers.matches&&event.pointerType==='mouse')scheduleAnswerClose(row);});
  trigger.addEventListener('click',event=>{
    const keepOpen=hoverAnswers.matches&&(event.detail===0||(event.pointerType||triggerPointer)==='mouse');
    setAnswer(keepOpen||activeAnswer!==row?row:null);
  });
  row.addEventListener('focusin',event=>{if(hoverAnswers.matches&&event.target.matches(':focus-visible'))setAnswer(row);});
  row.addEventListener('focusout',()=>{
    setTimeout(()=>{if(activeAnswer===row&&!row.contains(document.activeElement)&&!row.matches(':hover')&&!socialDialog.open)setAnswer(null);},0);
  });
  trigger.addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      const step=event.key==='ArrowDown'?1:-1,index=aboutRows.indexOf(row);
      aboutRows[(index+step+aboutRows.length)%aboutRows.length].querySelector('.about-trigger').focus();
    }
  });
}
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&activeAnswer&&!socialDialog.open){
    const trigger=activeAnswer.querySelector('.about-trigger');trigger.focus({preventScroll:true});setAnswer(null);
  }
});
hoverAnswers.addEventListener('change',()=>setAnswer(null));
