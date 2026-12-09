import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
let canHover=true;
const code=fs.readFileSync(new URL('../src/weapon-ink/picker.mjs',import.meta.url),'utf8').split('export function bindInkHover(')[1].split('export async function enableInk')[0];
const bind=vm.runInNewContext('('+ 'function bindInkHover('+code+')',{matchMedia:()=>({get matches(){return canHover}}),setTimeout,clearTimeout});
const delay=()=>new Promise(r=>setTimeout(r,175));
class Box extends EventTarget {
 summary=new EventTarget();
 ownerDocument={activeElement:null}; insideFocus=false; hidden=false; _open=false;
 querySelector(){return this.summary}
 matches(s){assert.equal(s,':focus-within');return this.insideFocus}
 get open(){return this._open}
 set open(v){if(v!==this._open){this._open=v;this.dispatchEvent(new Event('toggle'))}}
}
const box=new Box, c=new AbortController;bind(box,c.signal);
const pointer=(type,pointerType='mouse',target=box)=>{const e=new Event(type,{cancelable:true});Object.defineProperty(e,'pointerType',{value:pointerType});target.dispatchEvent(e);return e};
pointer('pointerenter','touch');assert.equal(box.open,false);
canHover=false;pointer('pointerenter');assert.equal(box.open,false);
canHover=true;pointer('pointerenter');assert.equal(box.open,true);
pointer('pointerleave');pointer('pointerenter');await delay();assert.equal(box.open,true,'can cross the gap');
pointer('pointerleave');box.insideFocus=true;box.ownerDocument.activeElement={};await delay();assert.equal(box.open,true,'focus in color field retains panel');
box.insideFocus=false;box.ownerDocument.activeElement=null;box.dispatchEvent(new Event('focusout'));await delay();assert.equal(box.open,false);
pointer('pointerenter');assert.equal(pointer('click','mouse',box.summary).defaultPrevented,true);
pointer('pointerleave');await delay();assert.equal(box.open,true,'explicit desktop click pins open');
assert.equal(pointer('click','mouse',box.summary).defaultPrevented,false,'second click native close');box.open=false;
assert.equal(pointer('click','touch',box.summary).defaultPrevented,false,'touch can open natively');box.open=true;
pointer('pointerenter');pointer('pointerleave');await delay();assert.equal(box.open,true,'native disclosure remains open');
box.open=false;pointer('pointerenter');pointer('pointerleave');c.abort();await delay();assert.equal(box.open,true,'abort clears outstanding close');
box.open=false;pointer('pointerenter');assert.equal(box.open,false);
console.log('PASS touch, no-hover, enter/leave, panel gap, focus, click-to-pin, and abort');
