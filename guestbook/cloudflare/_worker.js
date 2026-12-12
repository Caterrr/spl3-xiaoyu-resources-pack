const site='https://caterrr.github.io';
const prefix='/api/guestbook/';
const changelogSource=site+'/spl3-xiaoyu-resources-pack/changelog-data.json';
const changelogViewer='system:changelog';
const schema=[
  'CREATE TABLE IF NOT EXISTS arcade_scores(game TEXT,owner TEXT,score INTEGER NOT NULL,counts TEXT,reached INTEGER NOT NULL,PRIMARY KEY(game,owner))',
  'CREATE INDEX IF NOT EXISTS arcade_rank ON arcade_scores(game,score DESC,reached,owner)',
  'CREATE TABLE IF NOT EXISTS avatars(id TEXT PRIMARY KEY,png BLOB NOT NULL)',
  'CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,login TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,verifier TEXT NOT NULL,avatar TEXT NOT NULL REFERENCES avatars(id))',
  'CREATE INDEX IF NOT EXISTS accounts_avatar ON accounts(avatar)',
  'CREATE TABLE IF NOT EXISTS account_sessions(token TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(id),expires INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS account_session_expiry ON account_sessions(expires)',
  'CREATE TABLE IF NOT EXISTS account_looks(owner TEXT NOT NULL REFERENCES accounts(id),id TEXT NOT NULL,name TEXT,game TEXT,state TEXT,PRIMARY KEY(owner,id))',
  'CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,thread INTEGER REFERENCES messages(id),parent INTEGER REFERENCES messages(id),author TEXT NOT NULL,avatar TEXT NOT NULL REFERENCES avatars(id),body TEXT NOT NULL,created INTEGER NOT NULL,viewer TEXT NOT NULL,ticket TEXT NOT NULL,UNIQUE(viewer,ticket))',
  'CREATE TABLE IF NOT EXISTS guestbook_pins(rank INTEGER PRIMARY KEY AUTOINCREMENT,message INTEGER NOT NULL UNIQUE REFERENCES messages(id))',
  "CREATE TRIGGER IF NOT EXISTS guestbook_remove_pin AFTER UPDATE OF avatar ON messages WHEN NEW.avatar='removed' BEGIN DELETE FROM guestbook_pins WHERE message=NEW.id; END",
  'CREATE TABLE IF NOT EXISTS moderators(viewer TEXT PRIMARY KEY)',
  'CREATE INDEX IF NOT EXISTS guestbook_avatar_refs ON messages(avatar)',
  'CREATE INDEX IF NOT EXISTS message_thread ON messages(thread,id)',
  'CREATE TABLE IF NOT EXISTS likes(message INTEGER NOT NULL REFERENCES messages(id),viewer TEXT NOT NULL,PRIMARY KEY(message,viewer))',
  'CREATE TABLE IF NOT EXISTS quota(bucket INTEGER NOT NULL,source TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(bucket,source))'
];
const removed='removed';
const permission='(m.viewer IN (?1,?4) OR EXISTS(SELECT 1 FROM moderators WHERE viewer=?4))';
const liveReplies="SELECT count(*) FROM messages r WHERE r.thread=m.id AND r.avatar!='removed'";
const select="SELECT m.id,m.thread,m.parent,m.author,CASE WHEN m.avatar='removed' THEN m.avatar ELSE COALESCE(a.avatar,m.avatar) END AS avatar,m.body,m.created,NULLIF(p.author,'') AS target,"+
  "COALESCE(pin.rank,0) AS pinOrder,(m.thread IS NULL AND m.avatar!='removed' AND EXISTS(SELECT 1 FROM moderators WHERE viewer=?4)) AS canPin,"+
  "(m.avatar='removed') AS deleted,(m.avatar!='removed' AND "+permission+") AS canDelete,"+
  '(SELECT count(*) FROM likes WHERE message=m.id) AS likes,EXISTS(SELECT 1 FROM likes WHERE message=m.id AND viewer=?1) AS liked,'+
  "("+liveReplies+") AS replies FROM messages m LEFT JOIN accounts a ON a.id=substr(m.viewer,9) AND substr(m.viewer,1,8)='account:' LEFT JOIN messages p ON p.id=m.parent LEFT JOIN guestbook_pins pin ON pin.message=m.id ";

function feedQuery(url,viewer,device){
  const thread=id(url.searchParams.get('thread'),true);
  const cursor=url.searchParams.get('cursor');
  if(thread){
    return {thread,sql:select+"WHERE m.thread=?2 AND m.id>?3 AND m.avatar!='removed' ORDER BY m.id LIMIT 21",args:[viewer,thread,id(cursor,true)||0,device]};
  }
  let rank=Number.MAX_SAFE_INTEGER, message=Number.MAX_SAFE_INTEGER;
  if(cursor!==null){
    const parts=cursor.split(':');
    if(parts.length>2 || parts.some(part=>!/^\d+$/.test(part)))fail(400,'分页位置无效。');
    message=id(parts.at(-1));
    rank=parts.length===2?id(parts[0]):0;
  }
  const sql=select+'WHERE '+visibleThread+' AND (COALESCE(pin.rank,0),m.id)<(?2,?3) ORDER BY pin.rank DESC,m.id DESC LIMIT 21';
  return {thread,sql,args:[viewer,rank,message,device]};
}
function feedPage(rows,thread){
  const items=rows.slice(0,20), last=items.at(-1);
  const next=rows.length>20?(!thread && last.pinOrder?last.pinOrder+':'+last.id:last.id):null;
  return {items,next};
}
const moderatorCheck='EXISTS(SELECT 1 FROM moderators WHERE viewer=?1)';
const availableMessage="EXISTS(SELECT 1 FROM messages WHERE id=?2 AND thread IS NULL AND avatar!='removed' AND viewer!='"+changelogViewer+"')";
function pinStatements(db,viewer,message,pinned){
  const allowed=moderatorCheck+' AND '+availableMessage;
  const write=pinned?'INSERT OR IGNORE INTO guestbook_pins(message) SELECT ?2 WHERE '+allowed:
    'DELETE FROM guestbook_pins WHERE message=?2 AND '+allowed;
  const read='SELECT '+moderatorCheck+' AS allowed,'+availableMessage+' AS available,COALESCE((SELECT rank FROM guestbook_pins WHERE message=?2),0) AS pinOrder';
  return [write,read].map(sql=>db.prepare(sql).bind(viewer,message));
}
function pinReceipt(row){
  if(!row.allowed)fail(403,'只有网站作者可以置顶留言。');
  if(!row.available)fail(404,'这条主留言已不存在。');
  return json({pinOrder:row.pinOrder});
}

const visibleThread="m.thread IS NULL AND m.viewer!='"+changelogViewer+"' AND (m.avatar!='removed' OR EXISTS(SELECT 1 FROM messages r WHERE r.thread=m.id AND r.avatar!='removed'))";
const token=/^[0-9a-f]{32}$/;
const dbReady=new WeakMap();
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function ready(db) {
  if(!db)fail(503,'留言服务正在连接数据库。');
  if(!dbReady.has(db))dbReady.set(db,db.batch(schema.map(sql=>db.prepare(sql))).catch(e=>{dbReady.delete(db);throw e;}));
  await dbReady.get(db);
}
function fail(status,message){throw Object.assign(new Error(message),{status});}
function word(value,max,message){
  if(typeof value!=='string'||!value.trim()||value.trim().length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))fail(400,message);
  return value.trim();
}
function id(value,optional=false){
  if(value==null && optional)return null;
  const n=Number(value);if(!Number.isSafeInteger(n)||n<1)fail(400,'留言编号无效。');return n;
}
async function digest(bytes){
  if(typeof bytes==='string')bytes=new TextEncoder().encode(bytes);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
function avatarPng(value){
  if(typeof value!=='string'||value.length>110000||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value))fail(400,'请重新选择头像。');
  let bytes;
  try{bytes=Uint8Array.from(atob(value.slice(22)),c=>c.charCodeAt(0));}catch{fail(400,'头像格式无效。');}
  const u=new DataView(bytes.buffer);
  if(bytes.length<45||u.getUint32(0)!==0x89504e47||u.getUint32(4)!==0x0d0a1a0a||u.getUint32(8)!==13||u.getUint32(12)!==0x49484452||
    u.getUint32(16)!==128||u.getUint32(20)!==128||u.getUint32(bytes.length-12)!==0||u.getUint32(bytes.length-8)!==0x49454e44||u.getUint32(bytes.length-4)!==0xae426082)fail(400,'请选择 128 像素的留言头像。');
  return bytes;
}
async function payload(req){
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'请求格式无效。');
  const reader=req.body?.getReader();if(!reader)fail(400,'请求内容为空。');
  const decoder=new TextDecoder();let count=0,raw='';
  try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>118000){await reader.cancel();fail(413,'内容过大。');}raw+=decoder.decode(value,{stream:true});}
    const obj=JSON.parse(raw+decoder.decode());if(!obj||typeof obj!=='object')fail(400,'请求格式无效。');return obj;
  }catch(e){if(e.status)throw e;fail(400,'请求格式无效。');}
}
async function limit(req,db,group,max,viewer,byViewer=false){
  const bucket=Math.floor(Date.now()/300000);
  const source=await digest([bucket,group,byViewer?viewer:req.headers.get('CF-Connecting-IP')||viewer].join('|'));
  const [,record]=await db.batch([
    db.prepare('DELETE FROM quota WHERE bucket < ?').bind(bucket-1),
    db.prepare('INSERT INTO quota VALUES(?,?,1) ON CONFLICT(bucket,source) DO UPDATE SET n=n+1 WHERE n < ? RETURNING n').bind(bucket,source,max)
  ]);
  if(!record.results.length)fail(429,'操作太频繁，请稍后再试。');
}
// The browser stretches the password first. This second, independently salted
// verifier also protects the reusable login proof if the database is disclosed.
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
function randomKey(size) { return hex(crypto.getRandomValues(new Uint8Array(size))); }
async function verifier(proof,salt) {
  const utf8 = new TextEncoder();
  const key = await crypto.subtle.importKey('raw',utf8.encode(proof),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:utf8.encode(salt),iterations:100000},key,256));
}
async function identity(req,db) {
  const header=req.headers.get('Authorization');
  if(!header)return null;
  const match=/^Bearer ([a-f0-9]{64})$/.exec(header);
  const row=match && await db.prepare('SELECT a.id,a.name,a.avatar FROM account_sessions s JOIN accounts a ON a.id=s.owner WHERE s.token=? AND s.expires>?')
    .bind(await digest(match[1]),Date.now()).first();
  if(!row)fail(401,'登录已过期，请重新登录。');
  return row;
}
function validateLook(data,id) {
  if(!['spl3','raiders'].includes(data.game)||!data.state||typeof data.state!=='object'||Array.isArray(data.state))fail(400,'搭配格式无效。');
  const name=word(data.name,32,'请输入搭配名称。');
  const state=JSON.stringify(data.state);
  if(state.length>8192||Object.values(data.state).some(v=>v!==null&&!['string','number','boolean'].includes(typeof v)))fail(400,'搭配内容无效。');
  return {id,name,game:data.game,state};
}
async function accountAPI(req,db,path,url) {
  const action=path.slice('account/'.length);
  if(req.method==='POST' && (action==='register'||action==='login')){
    await limit(req,db,'account-'+action,action==='register'?6:40,'anonymous');
    const data=await payload(req), name=data.name;
    if(typeof name!=='string'||!name||[...name].length>24||/[^A-Za-z0-9\p{Script=Han}]/u.test(name))fail(400,'账号限 1–24 个字符，可用汉字、英文字母或数字。');
    if(!HEX64.test(data.proof||''))fail(400,'登录信息无效。');
    const key=name.toLowerCase(),register=action==='register';
    if(!register)await limit(req,db,'account-name',25,key,true);
    const row=await db.prepare('SELECT id,name,salt,verifier,avatar FROM accounts WHERE login=?').bind(key).first();
    if(register&&row)fail(409,'这个账号名已被使用。');
    const salt=row?.salt||randomKey(16),check=await verifier(data.proof,salt);
    if(!register){
      // Fixed-size digests; examine every byte even when the first byte differs.
      let diff=0;
      const expected=row?.verifier||'0'.repeat(64);
      for(let i=0;i<64;i++)diff|=check.charCodeAt(i)^expected.charCodeAt(i);
      if(!row||diff)fail(401,'账号或密码不正确。');
    }
    const owner=row?.id||crypto.randomUUID(),token=randomKey(32),now=Date.now();
    const session=db.prepare('INSERT INTO account_sessions(token,owner,expires) VALUES(?,?,?)')
      .bind(await digest(token),owner,now+30*86400000);
    const steps=[db.prepare('DELETE FROM account_sessions WHERE expires<=?').bind(now)];
    let avatar=row?.avatar;
    if(register){
      const bytes=avatarPng(data.avatar);
      avatar=await digest(bytes);
      steps.push(db.prepare('INSERT OR IGNORE INTO avatars(id,png) VALUES(?,?)').bind(avatar,bytes.buffer),
        db.prepare('INSERT INTO accounts(id,login,name,salt,verifier,avatar) VALUES(?,?,?,?,?,?)').bind(owner,key,name,salt,check,avatar));
    }
    try{await db.batch([...steps,session]);}
    catch(e){if(register&&await db.prepare('SELECT 1 FROM accounts WHERE login=?').bind(key).first())fail(409,'这个账号名已被使用。');throw e;}
    return json({token,profile:{id:owner,name:row?.name||name,avatar}},register?201:200);
  }
  const profile=await identity(req,db);
  if(!profile)fail(401,'请先登录。');
  if(action==='me'&&req.method==='GET')return json(profile);
  if(action==='logout'&&req.method==='POST'){
    await db.prepare('DELETE FROM account_sessions WHERE token=?').bind(await digest(req.headers.get('Authorization').slice(7))).run();
    return json({ok:true});
  }
  if(action==='avatar'&&req.method==='PUT'){
    await limit(req,db,'account-avatar',30,profile.id);
    const bytes=avatarPng((await payload(req)).avatar),avatar=await digest(bytes);
    await db.batch([db.prepare('INSERT OR IGNORE INTO avatars(id,png) VALUES(?,?)').bind(avatar,bytes.buffer),
      db.prepare('UPDATE accounts SET avatar=? WHERE id=?').bind(avatar,profile.id),
      db.prepare('DELETE FROM avatars WHERE id=? AND NOT EXISTS(SELECT 1 FROM accounts WHERE avatar=?1) AND NOT EXISTS(SELECT 1 FROM messages WHERE avatar=?1)').bind(profile.avatar)]);
    return json({...profile,avatar});
  }
  if(action==='looks'&&req.method==='GET'){
    const after=url.searchParams.get('after')||'';
    const {results}=await db.prepare('SELECT id,name,game,state FROM account_looks WHERE owner=? AND id>? AND state IS NOT NULL ORDER BY id LIMIT 101').bind(profile.id,after).all();
    const rows=results.slice(0,100).map(r=>({...r,state:JSON.parse(r.state)}));
    return json({rows,next:results.length>100?rows.at(-1).id:null});
  }
  const lookId=action.startsWith('looks/')&&action.slice(6);
  if(lookId&&UUID.test(lookId)&&['PUT','DELETE'].includes(req.method)){
    if(req.method==='DELETE'){
      // A tombstone prevents an offline device from re-creating a deleted ID.
      await db.prepare('INSERT INTO account_looks(owner,id) VALUES(?,?) ON CONFLICT(owner,id) DO UPDATE SET name=NULL, game=NULL, state=NULL').bind(profile.id,lookId).run();
    }else{
      const row=validateLook(await payload(req),lookId);
      await db.prepare('INSERT OR IGNORE INTO account_looks(owner,id,name,game,state) VALUES(?,?,?,?,?)').bind(profile.id,lookId,row.name,row.game,row.state).run();
    }
    return json({ok:true});
  }
  fail(404,'找不到这个操作。');
}

async function changelogThreads(url,db,viewer) {
  const days=[...new Set((url.searchParams.get('days')||'').split(','))];
  if(days.length>32||days.some(day=>!/^\d{4}-\d{2}-\d{2}$/.test(day)))fail(400,'更新日期无效。');
  const query=db.prepare(
    'SELECT m.id,m.ticket AS day,('+liveReplies+') AS replies,'+
    '(SELECT count(*) FROM likes WHERE message=m.id) AS likes,'+
    'EXISTS(SELECT 1 FROM likes WHERE message=m.id AND viewer=?) AS liked '+
    'FROM messages m WHERE m.viewer=? AND m.ticket IN ('+days.map(()=>'?').join(',')+')'
  ).bind(viewer,changelogViewer,...days);
  const {results}=await query.all();
  if(results.length===days.length)return json({items:results});

  // Each published date has a private root in the existing discussion store.
  const existing=new Set(results.map(row=>row.day));
  const response=await fetch(changelogSource,{cf:{cacheTtl:30}});
  if(!response.ok)fail(503,'更新日志互动暂时不可用。');
  const published=await response.json();
  const missing=days.filter(day=>!existing.has(day)&&Object.hasOwn(published,day));
  if(!missing.length)return json({items:results});
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO avatars(id,png) VALUES('changelog',X'')"),
    ...missing.map(day=>db.prepare(
      "INSERT OR IGNORE INTO messages(author,avatar,body,created,viewer,ticket) VALUES('小鱼','changelog','',?,?,?)"
    ).bind(Date.parse(day),changelogViewer,day))
  ]);
  return json({items:(await query.all()).results});
}
// Separate web standings. Never expose the device key or accept a player name from the request.
async function gameBoard(req,db,game){
  const key=req.headers.get('X-Guest-Id');
  if(!HEX64.test(key||''))fail(400,'玩家标识无效。');
  const owner=await digest('arcade/v1/'+key);
  if(req.method==='POST'){
    const {score,counts}=await payload(req);
    if(!Number.isSafeInteger(score)||score<1||score>1000000)fail(400,'成绩无效。');
    if(game==='spray'&&(!Array.isArray(counts)||counts.length!==65||
        counts.some(n=>!Number.isSafeInteger(n)||n<0||n>score)||counts.reduce((a,b)=>a+b,0)!==score))
      fail(400,'统计无效。');
    await limit(req,db,'web-games',90,owner);
    const row=await db.prepare(`INSERT INTO arcade_scores(game,owner,score,counts,reached) VALUES(?,?,?,?,?)
      ON CONFLICT(game,owner) DO UPDATE SET score=excluded.score,counts=excluded.counts,reached=excluded.reached
      WHERE excluded.score>arcade_scores.score RETURNING score`)
      .bind(game,owner,score,game==='spray'?JSON.stringify(counts):null,Date.now()).first();
    return json(row||await db.prepare('SELECT score FROM arcade_scores WHERE game=? AND owner=?').bind(game,owner).first());
  }
  if(req.method!=='GET')fail(405,'不支持此操作。');
  const queries=[
    db.prepare(`SELECT owner,score FROM arcade_scores WHERE game=? ORDER BY score DESC,reached,owner LIMIT 100`).bind(game),
    db.prepare(`SELECT score,1+(SELECT count(*) FROM arcade_scores b WHERE b.game=a.game AND
      (b.score>a.score OR (b.score=a.score AND (b.reached,b.owner)<(a.reached,a.owner)))) AS rank
      FROM arcade_scores a WHERE a.game=? AND a.owner=?`).bind(game,owner)
  ];
  if(game==='spray')queries.push(db.prepare(`SELECT j.key AS idx,sum(j.value) AS n
    FROM arcade_scores s,json_each(s.counts) j WHERE s.game='spray' GROUP BY j.key`));
  const [list,personal,totals]=await db.batch(queries);
  const players=list.results.map((r,i)=>({rank:i+1,score:r.score,mine:r.owner===owner,
    nickname:['鱿鱼','章鱼','水母','墨鱼'][parseInt(r.owner[0],16)%4]+r.owner.slice(1,6).toUpperCase()}));
  const sums=totals?Array(65).fill(0):undefined;
  for(const row of totals?.results||[])sums[row.idx]=row.n;
  return json({players,me:personal.results[0]||null,sums});
}

async function dispatch(req,env,url){
  if(!url.pathname.startsWith(prefix))return env.ASSETS ? env.ASSETS.fetch(req) : json({error:'找不到这个页面。'},404);
  const path=url.pathname.slice(prefix.length),db=env.DB;
  await ready(db);
  if(path==='games/rush'||path==='games/spray')return gameBoard(req,db,path.slice(6));
  if(path.startsWith('account/'))return accountAPI(req,db,path,url);
  if(req.method==='GET'&&path==='health'){
    await db.prepare('SELECT id FROM messages LIMIT 1').first();return json({ready:true,moderation:1,pinning:1,accounts:1});
  }
  const photo=/^avatars\/([0-9a-f]{64})$/.exec(path);
  if(req.method==='GET'&&photo){
    const rec=await db.prepare('SELECT png FROM avatars WHERE id=?').bind(photo[1]).first();
    if(!rec)fail(404,'找不到头像。');
    return new Response(new Uint8Array(rec.png),{headers:{'Content-Type':'image/png','X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=31536000,immutable'}});
  }
  const who=req.headers.get('x-guest-id')||'';
  if(!token.test(who))fail(400,'无法识别访客，请刷新页面。');
  const device=await digest(who),profile=await identity(req,db);
  const viewer=profile?'account:'+profile.id:device;
  // Only the authenticated D1 dashboard can enroll an author's browser.
  if(req.method==='GET' && path==='device'){
    const admin=await db.prepare('SELECT 1 AS yes FROM moderators WHERE viewer=?').bind(device).first();
    return json({fingerprint:device,moderator:!!admin});
  }
  if(req.method==='GET' && path==='changelog')return changelogThreads(url,db,viewer);
  const deletion=/^messages\/(\d+)$/.exec(path);
  if(req.method==='DELETE' && deletion){
    const message=id(deletion[1]);
    const row=await db.prepare('SELECT m.avatar,'+permission+' AS allowed FROM messages m WHERE m.id=?2 AND m.viewer!=?3').bind(viewer,message,changelogViewer,device).first();
    if(!row)fail(404,'这条留言已不存在。');
    if(!row.allowed)fail(403,'你没有删除这条留言的权限。');
    if(row.avatar===removed)return json({deleted:true});
    await limit(req,db,'delete',100,viewer);
    const allowed='(viewer IN (?,?) OR EXISTS(SELECT 1 FROM moderators WHERE viewer=?))';
    const [,update]=await db.batch([
      db.prepare("INSERT OR IGNORE INTO avatars(id,png) VALUES('removed',X'')"),
      db.prepare("UPDATE messages SET author='',body='',avatar='removed' WHERE id=? AND avatar!='removed' AND "+allowed+" RETURNING id").bind(message,viewer,device,device),
      db.prepare("DELETE FROM likes WHERE message=? AND EXISTS(SELECT 1 FROM messages WHERE id=? AND avatar='removed')").bind(message,message),
      db.prepare('DELETE FROM avatars WHERE id=? AND NOT EXISTS(SELECT 1 FROM messages WHERE avatar=?1) AND NOT EXISTS(SELECT 1 FROM accounts WHERE avatar=?1)').bind(row.avatar)
    ]);
    if(!update.results.length){
      const current=await db.prepare('SELECT avatar FROM messages WHERE id=?').bind(message).first();
      if(current?.avatar!==removed)fail(403,'删除权限已变更，请刷新。');
    }
    return json({deleted:true});
  }
  if(req.method==='GET' && path==='messages'){
    const {sql,args,thread}=feedQuery(url,viewer,device);
    const {results}=await db.prepare(sql).bind(...args).all();
    return json(feedPage(results,thread));
  }
  if(req.method==='POST'&&path==='messages'){
    const data=await payload(req);
    const author=profile?.name||word(data.author,24,'请输入 1–24 个字符的昵称。'),body=word(data.body,500,'留言长度为 1–500 个字符。');
    const parent=id(data.parent,true);if(!token.test(data.ticket||''))fail(400,'发送标记无效。');
    const bytes=profile?null:avatarPng(data.avatar),avatar=profile?.avatar||await digest(bytes);
    const lookup=db.prepare('SELECT id,thread,parent,author,body,avatar,created,(SELECT count(*) FROM messages r WHERE r.thread=m.thread AND r.avatar!=\'removed\') AS replies FROM messages m WHERE viewer=? AND ticket=?').bind(viewer,data.ticket);
    const receipt=(row,status)=>{if(!row||row.parent!==parent||row.author!==author||row.body!==body||(!profile&&row.avatar!==avatar))fail(409,'同一次发送的内容已更改。');return json({id:row.id,thread:row.thread,author:row.author,avatar:row.avatar,created:row.created,replies:row.replies},status);};
    const old=await lookup.first();if(old)return receipt(old,200);
    const target=parent&&await db.prepare("SELECT COALESCE(thread,id) AS thread FROM messages WHERE id=? AND avatar!='removed'").bind(parent).first();
    if(parent&&!target)fail(404,'原留言已不存在。');
    await limit(req,db,'post',20,viewer);
    const liveParent="(? IS NULL OR EXISTS(SELECT 1 FROM messages WHERE id=? AND avatar!='removed'))";
    const [,insert,read]=await db.batch([
      profile?db.prepare('SELECT 1'):db.prepare('INSERT OR IGNORE INTO avatars(id,png) SELECT ?,? WHERE '+liveParent).bind(avatar,bytes.buffer,parent,parent),
      db.prepare('INSERT OR IGNORE INTO messages(thread,parent,author,avatar,body,created,viewer,ticket) SELECT ?,?,?,?,?,?,?,? WHERE '+liveParent)
        .bind(target?.thread??null,parent,author,avatar,body,Date.now(),viewer,data.ticket,parent,parent),lookup]);
    if(!read.results.length)fail(404,'原留言已删除。');
    return receipt(read.results[0],insert.meta.changes?201:200);
  }
  const pin=/^messages\/(\d+)\/pin$/.exec(path);
  if(req.method==='PUT' && pin){
    const message=id(pin[1]),data=await payload(req);
    if(typeof data.pinned!=='boolean')fail(400,'置顶状态无效。');
    const [,read]=await db.batch(pinStatements(db,device,message,data.pinned));
    return pinReceipt(read.results[0]);
  }
  const like=/^messages\/(\d+)\/like$/.exec(path);
  if(req.method==='PUT'&&like){
    const n=id(like[1]),data=await payload(req);if(typeof data.liked!=='boolean')fail(400,'点赞状态无效。');
    await limit(req,db,'like',100,viewer);
    const change=data.liked
      ? db.prepare("INSERT OR IGNORE INTO likes(message,viewer) SELECT id,? FROM messages WHERE id=? AND avatar!='removed'").bind(viewer,n)
      : db.prepare('DELETE FROM likes WHERE message=? AND viewer=?').bind(n,viewer);
    const [,read]=await db.batch([change,db.prepare("SELECT (SELECT count(*) FROM likes WHERE message=?1) AS likes,EXISTS(SELECT 1 FROM likes WHERE message=?1 AND viewer=?2) AS liked FROM messages WHERE id=?1 AND avatar!='removed'").bind(n,viewer)]);
    if(!read.results.length)fail(404,'原留言已删除。');
    return json({likes:read.results[0].likes,liked:!!read.results[0].liked});
  }
  fail(404,'找不到这个操作。');
}
export default {async fetch(req,env){
  const url=new URL(req.url),origin=req.headers.get('Origin');
  if(origin && origin!==site && origin!==url.origin)return json({error:'请从留言板页面操作。'},403);
  let res;
  try{res=req.method==='OPTIONS'?new Response(null,{status:204}):await dispatch(req,env,url);}
  catch(e){if(!e.status)console.error('guestbook: '+e.name);res=json({error:e.status?e.message:'留言服务暂时不可用。'},e.status||503);}
  if(origin && url.pathname.startsWith(prefix)){res.headers.set('Access-Control-Allow-Origin',origin);res.headers.set('Vary','Origin');res.headers.set('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');res.headers.set('Access-Control-Allow-Headers','Content-Type, X-Guest-Id, Authorization');res.headers.set('Access-Control-Max-Age','86400');}
  return res;
}};
