import {session} from './account.js?v=1e2a4621f8bd';
import {api,avatarURL,guestToken,store} from './guestbook/client.js?v=5c1b74234c81';
import {boardIcon} from './guestbook/icons.js?v=e235c2fe9312';

const language = () => document.documentElement.lang.split('-')[0];
const labels = {
  zh: ['赞','取消点赞','评论','昵称','写下评论…','发表评论','加载更多评论','删除','删除这条评论？','暂时无法加载更新日志，刷新后重试。','互动暂时不可用，请重试。'],
  en: ['Like','Unlike','Comments','Nickname','Write a comment…','Post comment','Load more comments','Delete','Delete this comment?','Could not load the changelog. Refresh to retry.','Could not load interactions. Please try again.'],
  ja: ['いいね','いいねを取り消す','コメント','ニックネーム','コメントを書く…','コメントを投稿','コメントをもっと見る','削除','このコメントを削除しますか？','更新履歴を読み込めません。再読み込みしてください。','コメントやいいねを読み込めません。もう一度お試しください。'],
  ko: ['좋아요','좋아요 취소','댓글','닉네임','댓글을 작성하세요…','댓글 등록','댓글 더 보기','삭제','이 댓글을 삭제하시겠습니까?','업데이트 기록을 불러오지 못했습니다. 새로고침해 주세요.','좋아요와 댓글을 불러오지 못했습니다. 다시 시도해 주세요.']
};
const copy = () => labels[language()] || labels.zh;
const make = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
function byline(name, photo, date, value) {
  const author = make('div', 'gb-author');
  const image = make('img');
  image.alt = '';
  image.src = photo;
  image.loading = 'lazy';
  const meta = make('div');
  const time = make('time', '', date);
  time.dateTime = value;
  meta.append(make('strong', '', name), time);
  author.append(image, meta);
  return author;
}
let guestPhoto;
function visitorPhoto() {
  const saved = store.getItem('ink-board-avatar');
  if (saved?.startsWith('data:image/png;base64,')) return saved;
  if (!guestPhoto) {
    const avatar = document.createElement('canvas');
    avatar.width = avatar.height = 128;
    const ctx = avatar.getContext('2d');
    ctx.fillStyle = '#343434';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#aaa';
    ctx.beginPath();
    ctx.arc(64, 45, 21, 0, 2 * Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(64, 103, 37, 29, 0, 0, 2 * Math.PI);
    ctx.fill();
    guestPhoto = avatar.toDataURL();
  }
  return guestPhoto;
}

const stream = document.querySelector('.changelog-stream');
const cards = new Map();
let indexRequest;
function loadIndex() {
  if (!indexRequest) indexRequest = (async () => {
    const days = [...cards.keys()];
    for (let i=0; i<days.length; i+=32) {
      const query = new URLSearchParams({days:days.slice(i,i+32).join(',')});
      const {items} = await api('changelog?' + query);
      for (const row of items) cards.get(row.day).update(row);
    }
  })().finally(() => { indexRequest = null; });
  return indexRequest;
}
function mountDay(day, translations) {
  const article = make('article', 'gb-post');
  const list = make('ul');
  const actions = make('div', 'gb-actions changelog-actions');
  const like = make('button'), comment = make('button');
  like.type = comment.type = 'button';
  const likeLabel = make('span'), commentLabel = make('span');
  like.append(boardIcon('heart'), likeLabel);
  comment.append(boardIcon('reply'), commentLabel);
  actions.append(like, comment);
  const status = make('p', 'gb-feedback changelog-status');
  status.setAttribute('role', 'status');
  const discussion = make('section', 'changelog-discussion');
  discussion.id = 'discussion-' + day;
  discussion.hidden = true;
  comment.setAttribute('aria-controls', discussion.id);
  comment.setAttribute('aria-expanded', 'false');

  const replies = make('div', 'gb-replies');
  replies.hidden = true;
  const more = make('button', 'gb-more');
  more.type = 'button';
  more.hidden = true;
  const form = make('form', 'changelog-form');
  const nickname = make('input'), body = make('textarea'), send = make('button', 'gb-send');
  nickname.maxLength = 24;
  nickname.autocomplete = 'nickname';
  body.maxLength = 500;
  body.required = true;
  body.rows = 2;
  send.type = 'submit';
  const nameField = make('label', 'gb-field'), bodyField = make('label', 'gb-field');
  nameField.append(nickname);
  bodyField.append(body);
  form.append(nameField, bodyField, send);
  discussion.append(replies, more, form);
  article.append(byline('小鱼','./assets/changelog-author.png?v=d4a602875fb4',day,day), list, actions, status, discussion);
  stream.append(article);

  let topic, next, pending, loading = false, submitting = false;
  const rows = new Map();
  const count = (label, value) => value ? `${label} ${value}` : label;
  function updateActions() {
    const [likeText, unlikeText, commentText] = copy();
    likeLabel.textContent = count(likeText, topic?.likes);
    like.setAttribute('aria-pressed', String(!!topic?.liked));
    like.setAttribute('aria-label', count(topic?.liked ? unlikeText : likeText, topic?.likes));
    commentLabel.textContent = count(commentText, topic?.replies);
  }
  function updateAuthor() {
    const user = session()?.profile;
    nameField.hidden = !!user;
    nickname.required = !user;
    if (!user && !nickname.value) nickname.value = store.getItem('ink-board-name') || '';
  }
  function renderReplies() {
    replies.hidden = !rows.size;
    replies.replaceChildren(...[...rows.values()].sort((a,b) => a.id-b.id).map(row => {
      const el = make('article', 'gb-reply');
      const created = new Date(row.created);
      el.append(byline(row.author,avatarURL(row.avatar),created.toLocaleString(language(),{dateStyle:'short',timeStyle:'short'}),created.toISOString()));
      el.append(make('p', 'gb-body', row.body));
      if (row.canDelete) {
        const actions = make('div','gb-actions'), remove = make('button','gb-delete',copy()[7]);
        remove.type = 'button';
        remove.onclick = async () => {
          if (loading || !confirm(copy()[8])) return;
          remove.disabled = true;
          await run(async () => {
            await api('messages/'+row.id,'DELETE');
            rows.delete(row.id);
            topic.replies = Math.max(0,topic.replies-1);
            renderReplies();
            updateActions();
          });
          remove.disabled = false;
        };
        actions.append(remove);
        el.append(actions);
      }
      return el;
    }));
  }
  function localize() {
    const words = copy();
    list.replaceChildren(...(translations[language()] || translations.zh).map(text=>make('li','',text)));
    nickname.placeholder = words[3];
    nickname.setAttribute('aria-label', words[3]);
    body.placeholder = words[4];
    body.setAttribute('aria-label', words[4]);
    send.textContent = words[5];
    more.textContent = words[6];
    updateActions();
    renderReplies();
  }
  async function run(action) {
    status.textContent = '';
    try {
      if (!topic) await loadIndex();
      if (!topic) throw new Error(copy()[10]);
      await action();
    } catch(error) {
      status.textContent = error.message || copy()[10];
    }
  }
  async function loadReplies(cursor) {
    if (loading || submitting) return;
    loading = more.disabled = send.disabled = true;
    await run(async () => {
      const query = new URLSearchParams({thread:topic.id});
      if (cursor) query.set('cursor',cursor);
      const result = await api('messages?' + query);
      if (!cursor) rows.clear();
      for (const row of result.items) rows.set(row.id,row);
      next = result.next;
      more.hidden = !next;
      renderReplies();
    });
    loading = more.disabled = send.disabled = false;
  }
  more.onclick = () => loadReplies(next);
  like.onclick = async () => {
    like.disabled = true;
    await run(async () => {
      const value = !topic.liked;
      Object.assign(topic, await api('messages/'+topic.id+'/like','PUT',{liked:value}));
      updateActions();
    });
    like.disabled = false;
  };
  comment.onclick = () => {
    discussion.hidden = !discussion.hidden;
    comment.setAttribute('aria-expanded', String(!discussion.hidden));
    if (!discussion.hidden) {
      updateAuthor();
      loadReplies();
    }
  };
  form.addEventListener('submit',async event => {
    event.preventDefault();
    if (loading || submitting || !body.value.trim() || (nickname.required && !nickname.value.trim())) return;
    submitting = send.disabled = body.readOnly = nickname.readOnly = true;
    await run(async () => {
      const payload = {
        parent:topic.id, body:body.value.trim(),
        author:nickname.required ? nickname.value.trim() : session()?.profile.name,
        avatar:nickname.required ? visitorPhoto() : undefined
      };
      const key = JSON.stringify(payload);
      if (pending?.key !== key) pending = {key,ticket:guestToken()};
      const row = await api('messages','POST',{...payload,ticket:pending.ticket});
      if (nickname.required) {
        try { store.setItem('ink-board-name',payload.author); } catch {}
      }
      topic.replies = row.replies;
      rows.set(row.id,{...row,body:payload.body,canDelete:true});
      renderReplies();
      updateActions();
      body.value = '';
      pending = null;
    });
    submitting = send.disabled = body.readOnly = nickname.readOnly = false;
  });
  window.addEventListener('ink-account',updateAuthor);
  updateAuthor();
  localize();
  return {localize, update(row) {
    topic = row;
    updateActions();
  }};
}

try {
  const response = await fetch('./changelog-data.json', {cache:'no-cache'});
  if (!response.ok) throw new Error();
  const days = await response.json();
  for (const [day,translations] of Object.entries(days).sort(([a],[b])=>b.localeCompare(a))) {
    cards.set(day, mountDay(day,translations));
  }
  loadIndex().catch(()=>{});
  window.addEventListener('ink-account',()=>loadIndex().catch(()=>{}));
  new MutationObserver(()=>cards.forEach(card=>card.localize())).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
} catch {
  const status = make('p','gb-feedback',copy()[9]);
  status.setAttribute('role','status');
  stream.append(status);
}
