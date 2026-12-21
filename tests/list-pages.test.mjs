import {test} from 'node:test';
import assert from 'node:assert/strict';
import {showList, watchEnd} from '../src/list-pages.js';

function fixture(t) {
  const observers = [];
  const original = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = class {
    constructor(callback,options) { this.options=options; this.notify = (isIntersecting=true) => callback([{isIntersecting}]); }
    observe(element) { this.element = element; observers.push(this); }
    disconnect() { this.closed = true; }
  };
  t.after(() => {
    if (original) globalThis.IntersectionObserver = original;
    else delete globalThis.IntersectionObserver;
  });
  const list = {
    rows: [],
    get lastElementChild() { return this.rows.at(-1); },
    append(...rows) { this.rows.push(...rows); },
    replaceChildren() { this.rows.length = 0; }
  };
  return {list,observers,render:id=>({id,isConnected:true})};
}

test('scrolling appends once per batch, preserves existing items and stops at the end',t=>{
  const {list,observers,render} = fixture(t);
  showList(list,[1,2,3,4,5],2,render);
  const first = list.rows[0];
  assert.equal(observers[0].element,list.lastElementChild);
  observers[0].notify(false);
  assert.equal(list.rows.length,2);
  observers[0].notify();
  observers[0].notify();
  assert.equal(list.rows.length,4);
  assert.ok(observers[0].closed);
  observers[1].notify();
  assert.equal(list.rows[0],first);
  assert.deepEqual(list.rows.map(x=>x.id),[1,2,3,4,5]);
  assert.equal(observers.length,2);
  assert.ok(observers[1].closed);
});

test('filter changes, empty results and closed panels cancel queued loads',t=>{
  const {list,observers,render} = fixture(t);
  showList(list,[1,2,3],1,render);
  showList(list,[8,9],1,render);
  observers[0].notify();
  assert.deepEqual(list.rows.map(x=>x.id),[8]);
  showList(list,[],1,render);
  observers[1].notify();
  assert.equal(list.rows.length,0);
  list.append(render(4));
  watchEnd(list,()=>assert.fail('closed panel requested another page'));
  watchEnd(list);
  observers[2].notify();
  watchEnd(list,()=>assert.fail('detached row requested another page'));
  list.lastElementChild.isConnected=false;
  observers[3].notify();
});

test('a dense picker limits prefetch on every page and retains previously visible rows',t=>{
  const {list,observers,render}=fixture(t);
  const preload={rootMargin:'96px 0px'},counts=[];
  showList(list,[1,2,3,4,5,6],2,render,{initial:3,onCount:n=>counts.push(n),preload});
  assert.equal(list.rows.length,3);
  assert.equal(observers[0].options,preload);
  observers[0].notify();
  assert.equal(observers[1].options,preload);
  observers[1].notify();
  assert.deepEqual(counts,[3,5,6]);
});
