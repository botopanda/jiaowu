/* ══════════════════════════════════════════════════════════════
   「想和老师说的话」（学生留言，数据库第 31 步）
   · 学生：「我的」最上面写，选「只有教务老师能看到」或「教务老师和任课老师都能看到」；
           首页最下面有个入口；能看到自己写过的和「已读」
   · 教务：菜单「学生留言」——看、标已读、对任课老师屏蔽 / 取消屏蔽、删除
   · 任课老师：「我的学生」最上面，只看得到学生选了「任课老师也能看」、没被屏蔽的
   · 家长：看不到学生写的（家长自己也可以写，第 32 步）
   2026-12-07（数据库第 80 步）：老师可以回复、任课老师可以点「已阅」
   · 教务、看得到这条留言的任课老师都可以回复；写留言的人在「我写过的」里看得到回复，首页入口提示有新回复
   · 任课老师点「已阅」（回复了也算），教务在留言上看得到是哪位老师、什么时候看的；学生那边写「任课老师已读」
   ══════════════════════════════════════════════════════════════ */
let MSGS = [], MSGS_OK = true;
async function msgLoad(){
  MSGS = []; MSGS_OK = true;
  if (!['admin','teacher','student','parent'].includes(DB.me.role)) return;
  try { MSGS = await rpc('msg_load') || []; } catch(e) { MSGS = []; MSGS_OK = false; }   // 没读出来：顶上会提示（2026-11-19）
}
const msgWhen = iso => { const t = new Date(iso).toLocaleString('sv-SE', {timeZone: 'Asia/Shanghai'}).slice(0, 16); return `${+t.slice(5,7)}/${+t.slice(8,10)} ${t.slice(11)}`; };
const msgUnread = () => ME().role === 'admin' ? msgShown().filter(m => !m.read_at).length : 0;
// 网页上能看到的留言（总管理切「Project K / Panda」时跟着筛）
const msgShown = () => MSGS.filter(m => DB.students.some(s => s.id === m.student_id) || ['student','parent'].includes(ME().role));
const msgWho = m => m.from_role === 'parent' ? '家长' : '学生';

/* ───────── 回复、已阅（第 80 步）：三边共用的几块 ───────── */
const MSG_NEW = {t: '', to: '0'};   // 学生、家长自己要发的那条：写了一半去看作业再回来还在，发出去才清掉（2026-12-13）
const MSG_DRAFT = {};   // 回复写了一半的，按留言记着：页面重画以后还在
const msgV80 = m => Array.isArray(m.replies);   // 数据库到第 80 步了没有（没到就不出回复、已阅，免得点了报错）
const msgRs = m => Array.isArray(m.replies) ? m.replies : [];
const msgRO = () => typeof PEEK !== 'undefined' && !!PEEK;   // 「打开看看」：只看，不出按钮
// 留言下面的回复。who＝谁在看：admin（教务）/ teacher（任课老师）/ me（写留言的学生、家长）
function msgReplyList(m, who){
  const rs = msgRs(m); if (!rs.length) return '';
  return `<div class="msg-rs">${rs.map(r => { const isT = r.role === 'teacher', name = who === 'me' ? r.who : r.by, del = !msgRO() && (who === 'admin' || (who === 'teacher' && r.mine));
    return `<div class="msg-r${who === 'me' && r.new ? ' new' : ''}" data-rid="${r.id}"><div class="row xs"><b>${esc(name || '')}</b>${who === 'me' && !isT ? '' : `<span class="tag ${isT ? 'warn' : 'mute'}">${isT ? '任课老师' : '教务'}</span>`}<span class="muted">${msgWhen(r.created_at)} 回复</span>${who === 'me' && r.new ? '<span class="tag seal">新</span>' : ''}${who === 'admin' ? `<span class="muted">· ${msgWho(m)}${r.seen ? '看过了' : '还没看'}</span>` : ''}${del ? `<button type="button" class="msg-rdel" data-act="msg-rdel" data-v="${r.id}">删除</button>` : ''}</div>
      <div class="msg-t">${esc(r.text)}</div></div>`; }).join('')}</div>`;
}
// 回复框（先收着，点「回复」展开；写了一半的重画以后还在）
function msgReplyForm(m){
  if (msgRO() || !msgV80(m)) return '';
  if (m.reach === false) return `<div class="muted xs">写这条留言的链接已经不在了（很早以前的留言，或者链接停用了），在这里回复对方看不到，请直接联系${msgWho(m)}。</div>`;
  const to = msgWho(m), d = MSG_DRAFT[m.id] || '';
  return `<details class="msg-rf" ${d ? 'open' : ''}><summary>回复${to}</summary>
    <textarea id="msg-r-${m.id}" data-msgr="${m.id}" rows="3" maxlength="2000" placeholder="写给${to}的回复。发出去以后，${to}在自己的页面上看得到">${esc(d)}</textarea>
    <div class="row"><button class="btn pri sm" data-act="msg-reply" data-v="${m.id}">发送回复</button></div></details>`;
}
// 写留言的人：还没看过的新回复有几条
const msgNewReplies = () => ['student','parent'].includes(ME().role) ? MSGS.reduce((n, m) => n + msgRs(m).filter(r => r.new).length, 0) : 0;
// 任课老师：还没点「已阅」的有几条（全部留言都算，不只最近 20 条）
const msgTUnread = () => ME().role === 'teacher' ? msgShown().filter(m => msgV80(m) && !m.my_read).length : 0;
// 写留言的人看到新回复了：告诉数据库「看过了」（「打开看看」不算）。
//   每条新回复自己计时：真的露在屏幕上（「我写过的」开着、页面在前台、回复开头那一段在窗口里、没被手机底栏之类的东西挡住）连续满 1 秒才报；
//   中途滑走、被挡住就重新计。没滑到的不算——往下滑到了、停下来看了才记（任务71 高 3、任务72 高、任务73 高 1、2）
const MSG_DWELL = new Map(), MSG_SENDING = new Set();   // 这条回复从哪一刻起一直露在屏幕上；正在报的
function msgSeenShown(el){
  const r = el.getBoundingClientRect(), h = window.innerHeight || document.documentElement.clientHeight, w = window.innerWidth || document.documentElement.clientWidth;
  const head = Math.min(r.height, 48);   // 回复开头这一段（名字、时间和第一行）
  if (!(r.height > 0 && r.width > 0 && r.top >= 0 && r.top + head <= h)) return false;
  const x = Math.min(Math.max(r.left + Math.min(r.width / 2, 60), 1), w - 2), hit = y => { const t = document.elementFromPoint(x, y); return !!t && el.contains(t); };
  return hit(r.top + 3) && hit(r.top + head - 3);   // 开头这一段的上下两头都点得到它自己：没被底栏、弹窗之类的盖住
}
function msgSeenTick(){
  clearTimeout(msgSeenTick.t); msgSeenTick.t = 0;
  if (msgRO()) return;
  const box = document.querySelector('#m-msg .msg-mine'), now = Date.now();
  if (now - (msgSeenTick.last || 0) > 1200) MSG_DWELL.clear();   // 上一次检查是很久以前（手机锁屏、页面被冻住，定时器停了）：中间那段不算，从这一刻重新计（任务74 高）
  msgSeenTick.last = now;
  if (!box || !box.open || document.visibilityState !== 'visible' || now < (msgSeenTick.pause || 0)) { MSG_DWELL.clear(); return; }
  const live = new Set(), due = [];
  box.querySelectorAll('.msg-r.new[data-rid]').forEach(el => { const id = el.dataset.rid; if (MSG_SENDING.has(id) || !msgSeenShown(el)) return; live.add(id);
    if (!MSG_DWELL.has(id)) MSG_DWELL.set(id, now); else if (now - MSG_DWELL.get(id) >= 1000) due.push(id); });
  [...MSG_DWELL.keys()].forEach(id => { if (!live.has(id)) MSG_DWELL.delete(id); });   // 滑走了、被挡住了：下次重新计
  if (due.length) msgSeenSend(due);
  if (MSG_DWELL.size) msgSeenTick.t = setTimeout(msgSeenTick, 300);   // 还有露在屏幕上、没满 1 秒的：接着看；没有就停，等下一次滑动
}
async function msgSeenSend(ids){
  ids.forEach(id => { MSG_SENDING.add(id); MSG_DWELL.delete(id); });
  try { await rpc('msg_seen', {ids}); }
  catch(e) { ids.forEach(id => MSG_SENDING.delete(id)); msgSeenTick.pause = Date.now() + 15000; setTimeout(msgSeenMaybe, 15300); return; }   // 没记上（断网之类）：歇 15 秒，到时候自己再看一遍
  ids.forEach(id => MSG_SENDING.delete(id));
  MSGS.forEach(m => msgRs(m).forEach(r => { if (ids.includes(r.id)) r.new = false; }));
  // 页面上这几条的「新」拿掉，「我写过的」旁边的数字跟着变（不整页重画，免得打断正在写的留言）
  document.querySelectorAll('#m-msg .msg-r.new[data-rid]').forEach(el => { if (ids.includes(el.dataset.rid)) { el.classList.remove('new'); const t = el.querySelector('.tag.seal'); if (t) t.remove(); } });
  const n = msgNewReplies(), nw = document.querySelector('#m-msg .msg-nw'); if (nw) { if (n) nw.textContent = ` · 老师回复了，有 ${n} 条新回复`; else nw.remove(); }
}
// 刚画出来、「我写过的」点开、往下滑、改窗口大小、从后台切回来：看一遍（正在看着的就不重复排）
const msgSeenMaybe = () => { if (!msgSeenTick.t && !msgRO() && typeof DB !== 'undefined' && DB && DB.me && ['student', 'parent'].includes(DB.me.role)) msgSeenTick.t = setTimeout(msgSeenTick, 150); };
const msgSeenSoon = msgSeenMaybe;
document.addEventListener('toggle', e => { if (e.target && e.target.matches && e.target.matches('#m-msg .msg-mine')) msgSeenMaybe(); }, true);
document.addEventListener('scroll', msgSeenMaybe, {capture: true, passive: true});
window.addEventListener('resize', msgSeenMaybe);
// 点了一下、按了一下键：可能是关掉了挡着回复的弹窗——这时候没有滑动，也要看一遍（任务74 中）
document.addEventListener('click', msgSeenMaybe, true);
document.addEventListener('keyup', msgSeenMaybe, true);
// 切到后台（锁屏、换到别的应用）：马上停表、排着的检查取消，回到前台从零计（任务74 高）
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') { clearTimeout(msgSeenTick.t); msgSeenTick.t = 0; MSG_DWELL.clear(); } else msgSeenMaybe(); });

/* ───────── 学生 ───────── */
function sMsgBox(s){
  const pr = ME().role === 'parent', nw = msgNewReplies();
  if (nw) msgSeenSoon();
  return `<section class="card msg-box" id="m-msg"><h3 class="sh-h">想和老师说的话</h3>
    <div class="muted small">${pr ? '对孩子学习的想法、想了解的地方、希望调整的地方，都可以写在这里。' : '上课的感受、遇到的困难、想调整的地方，都可以写在这里。'}</div>
    <textarea id="msg-text" rows="4" maxlength="2000" placeholder="想说什么都可以，写完点「发送」">${esc(MSG_NEW.t)}</textarea>
    <div class="msg-to">
      <label><input type="radio" name="msg-to" value="0" ${MSG_NEW.to==='1'?'':'checked'}> 只有教务老师能看到</label>
      <label><input type="radio" name="msg-to" value="1" ${MSG_NEW.to==='1'?'checked':''}> 教务老师和任课老师都能看到</label>
    </div>
    <div class="row"><button class="btn pri" data-act="msg-send">发送</button></div>
    ${MSGS.length ? `<details class="msg-mine" ${nw ? 'open' : ''}><summary class="muted small">我写过的（${MSGS.length} 条）${nw ? `<b class="msg-nw"> · 老师回复了，有 ${nw} 条新回复</b>` : ''}</summary>${MSGS.map(m => `<div class="msg-i">
      <div class="row xs"><span class="muted">${msgWhen(m.created_at)}</span><span class="muted">· ${m.to_teacher ? '教务和任课老师能看到' : '只有教务老师能看到'}</span>${m.read ? '<span class="tag ok" style="margin-left:auto">教务老师已读</span>' : ''}${m.t_read ? `<span class="tag ok"${m.read ? '' : ' style="margin-left:auto"'}>任课老师已读</span>` : ''}</div>
      <div class="msg-t">${esc(m.text)}</div>${msgReplyList(m, 'me')}</div>`).join('')}</details>` : ''}
  </section>`;
}
function sMsgEntry(){
  const n = msgNewReplies();
  if (n) return `<button class="msg-entry has-new" data-act="msg-go">老师回复了你的留言（${n} 条新回复）›</button>`;
  return `<button class="msg-entry" data-act="msg-go">${ME().role === 'parent' ? '对孩子的学习有什么想法？写给老师 ›' : '有什么想和老师说的？写在这里 ›'}</button>`;
}

// 教务看的「任课老师已阅：某某（时间）」那一行（留言现在给任课老师看、或者已经有老师看过的才有）
function msgTReadLine(m){
  const tr = Array.isArray(m.t_reads) ? m.t_reads : [], toT = m.to_teacher && !m.hidden_by;
  return msgV80(m) && (tr.length || toT) ? `<div class="xs msg-tr ${tr.length ? '' : 'muted'}">${tr.length ? `任课老师已阅：${tr.map(x => `<b>${esc(x.name)}</b>（${msgWhen(x.at)}）`).join('、')}` : '任课老师还没点「已阅」'}</div>` : '';
}
// 学生档案「按时间看」里的留言下面带的那一块（2026-12-07）：老师已阅、回复、标已读、回复框——在学生自己的页面上就能看全、直接回，不用回「待处理」找
function msgAdminExtra(m){
  if (!msgV80(m)) return '';
  const x = msgTReadLine(m) + msgReplyList(m, 'admin') + (!m.read_at && !msgRO() ? `<div class="row"><button class="btn pri sm" data-act="msg-do" data-v="${m.id}|read">标为已读</button></div>` : '') + msgReplyForm(m);
  return x ? `<div class="msg-x">${x}</div>` : '';
}

/* ───────── 教务：「学生留言」页 ───────── */
function pgMsgs(){
  const list = msgShown(), un = list.filter(m => !m.read_at).length;
  return `<div class="ph"><h2>学生和家长留言</h2>${un ? `<button class="btn sm" data-act="msg-all-read">全部标为已读（${un}）</button>` : ''}</div>${scopeNote()}
  <details class="msg-rule"><summary>谁能看到这些留言</summary><div>学生写的家长看不到，家长写的学生看不到。选了「任课老师也能看到」的，那位学生的任课老师也看得到、可以回复，看过会点「已阅」；不想让老师看的，点「对任课老师屏蔽」。教务的回复，对方在自己的页面上看得到。</div></details>
  ${list.length ? `<div class="list">${list.map(m => { const s = stu(m.student_id), toT = m.to_teacher && !m.hidden_by, tr = Array.isArray(m.t_reads) ? m.t_reads : [];
    return `<section class="card msg-a ${m.read_at ? '' : 'unread'}"><div class="row"><b>${esc(s.name)}${m.from_role === 'parent' ? '的家长' : ''}</b><span class="tag ${m.from_role === 'parent' ? 'gold' : 'mute'}">${msgWho(m)}写的</span><span class="muted small">${msgWhen(m.created_at)}</span>
        <span class="tag ${toT ? 'warn' : 'mute'}">${toT ? '任课老师也能看到' : m.to_teacher ? '已对任课老师屏蔽' : '只有教务能看到'}</span>
        ${m.read_at ? `<span class="muted xs" style="margin-left:auto">${esc(m.read_by || '')} 已读</span>` : '<span class="tag seal" style="margin-left:auto">未读</span>'}</div>
      <div class="msg-t">${esc(m.text)}</div>
      ${m.hidden_by ? `<div class="muted xs">${esc(m.hidden_by)} 对任课老师屏蔽了这条</div>` : ''}
      ${msgTReadLine(m)}
      ${msgReplyList(m, 'admin')}
      <div class="row">${m.read_at ? `<button class="btn sm" data-act="msg-do" data-v="${m.id}|unread">标为未读</button>` : `<button class="btn pri sm" data-act="msg-do" data-v="${m.id}|read">标为已读</button>`}
        ${m.to_teacher ? (m.hidden_by ? `<button class="btn sm" data-act="msg-do" data-v="${m.id}|unhide">取消屏蔽（任课老师又能看到）</button>` : `<button class="btn sm" data-act="msg-do" data-v="${m.id}|hide">对任课老师屏蔽</button>`) : ''}
        <button class="btn sm danger" style="margin-left:auto" data-act="msg-do" data-v="${m.id}|delete">删除</button></div>
      ${msgReplyForm(m)}</section>`; }).join('')}</div>`
    : '<div class="card empty">还没有学生留言</div>'}`;
}

/* ───────── 任课老师：「我的学生」最上面 ───────── */
function msgTeacherBox(){
  const all = msgShown(), list = all.filter((m, i) => i < 20 || (msgV80(m) && !m.my_read)), old = all.filter(m => !list.includes(m));
  const item = m => `<div class="msg-i${msgV80(m) && !m.my_read ? ' unread' : ''}"><div class="row xs"><b>${esc(stu(m.student_id).name)}${m.from_role === 'parent' ? '的家长' : ''}</b><span class="muted">${msgWhen(m.created_at)}</span>${!msgV80(m) ? '' : m.my_read ? '<span class="tag ok" style="margin-left:auto">已阅</span>' : msgRO() ? '' : `<button type="button" class="btn sm" style="margin-left:auto" data-act="msg-tread" data-v="${m.id}">已阅</button>`}</div>
      <div class="msg-t">${esc(m.text)}</div>${msgReplyList(m, 'teacher')}${msgReplyForm(m)}</div>`;
  return all.length ? `<section class="card"><h3 class="msg-th" style="font-size:15px">学生想和老师说的话</h3><div class="muted xs">教务老师也能看到。${all.some(msgV80) ? '看过了点「已阅」，也可以直接回复。' : ''}</div>
    ${list.map(item).join('')}${old.length ? `<details class="msg-old"><summary class="muted small">更早的留言（${old.length} 条）</summary>${old.map(item).join('')}</details>` : ''}</section>` : '';
}

document.addEventListener('input', e => { const t = e.target; if (t && t.id === 'msg-text') MSG_NEW.t = t.value; });
document.addEventListener('change', e => { const t = e.target; if (t && t.name === 'msg-to' && t.checked) MSG_NEW.to = t.value; });
document.addEventListener('input', e => { const t = e.target && e.target.closest ? e.target.closest('[data-msgr]') : null; if (t) MSG_DRAFT[t.dataset.msgr] = t.value; });
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act; if (!k.startsWith('msg-')) return;
  try {
    if (k === 'msg-go') { S.tab = 'e'; render(); setTimeout(() => document.getElementById('m-msg')?.scrollIntoView({block: 'start'}), 50); }
    if (k === 'msg-send') {
      const txt = val('msg-text').trim(), toT = document.querySelector('input[name="msg-to"]:checked')?.value === '1';
      if (!txt) { toast('先写点什么再发送', true); return; }
      if (toT && !confirm('这条留言你选了「任课老师也能看到」，确定发送吗？')) return;
      const keep = {...MSG_NEW}; MSG_NEW.t = ''; MSG_NEW.to = '0';   // 先清再发：发成功页面会重画，写的字不能又回到框里；没发成再放回去
      try { await act('msg_send', {txt, to_teacher: toT}, toT ? '已发送，教务老师和任课老师能看到' : '已发送，只有教务老师能看到'); }
      catch(err) { MSG_NEW.t = keep.t || txt; MSG_NEW.to = toT ? '1' : '0'; throw err; }
    }
    if (k === 'msg-do') {
      const [id, what] = a.dataset.v.split('|');
      if (what === 'delete' && !confirm('删除这条留言？删掉后学生那边也看不到了（下面的回复也一起删掉），不能恢复。')) return;
      await act('msg_admin', {mid: id, what}, {read: '已标为已读', unread: '已标为未读', hide: '已屏蔽，任课老师看不到这条了', unhide: '已取消屏蔽', delete: '已删除'}[what]);
    }
    if (k === 'msg-all-read') {
      const ids = msgShown().filter(m => !m.read_at).map(m => m.id);
      document.body.classList.add('busy');
      let n = 0; try { for (const id of ids) { try { await rpc('msg_admin', {mid: id, what: 'read'}); n++; } catch(e) {} } } finally { document.body.classList.remove('busy'); }
      await load(); render(); toast(n === ids.length ? `已把 ${n} 条标为已读` : `已把 ${n} 条标为已读，还有 ${ids.length - n} 条没标上，再点一次试试`, n !== ids.length);
    }
    if (k === 'msg-reply') {   // 教务 / 任课老师回复
      const id = a.dataset.v, box = a.closest('.msg-rf'), el = (box && box.querySelector('textarea')) || document.getElementById('msg-r-' + id), txt = String(el ? el.value : MSG_DRAFT[id] || '').trim();   // 取这个按钮自己那个框里的字
      if (!txt) { toast('先写点什么再回复', true); if (el) el.focus(); return; }
      // 先把框清空再发：发成功以后页面重画，写的字不能又被放回框里；没发成功再放回去
      delete MSG_DRAFT[id]; if (el) el.value = '';
      try { await act('msg_reply', {mid: id, txt}, '已回复，对方在自己的页面上看得到'); }
      catch(err) { MSG_DRAFT[id] = txt; const x = el && el.isConnected ? el : document.getElementById('msg-r-' + id); if (x) x.value = txt; throw err; }
    }
    if (k === 'msg-rdel') {
      if (!confirm('删除这条回复？删掉后对方那边也看不到了，不能恢复。')) return;
      await act('msg_reply_del', {rid: a.dataset.v}, '已删除这条回复');
    }
    if (k === 'msg-tread') await act('msg_tread', {mid: a.dataset.v, v: true}, '已标为已阅，教务老师那边看得到');
  } catch(err) { /* act() 已经提示过 */ }
});
