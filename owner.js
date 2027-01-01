/* ══════════════════════════════════════════════════════════════
   总管理：两本账（Project K / Panda）
   · 只有总管理的链接会用到这里的东西；潘、金、普通教务的数据库根本不会给「Panda」学生
   · 右上角切换「全部 / Project K / Panda」，切换只是筛选显示，本机记住
   ══════════════════════════════════════════════════════════════ */
let DB_ALL = null;
try { S.book = localStorage.getItem('jw_book') || 'all'; } catch(e) { S.book = 'all'; }
const isOwner = () => !!(DB_ALL ? DB_ALL.me : DB.me)?.owner;
const curBook = () => isOwner() && S.book === 'mine' ? 'mine' : 'K';     // 工资结算记在哪本账
const isMine = s => !!(s && s.private);
const ownerUI = () => isOwner() && S.book !== 'K';   // Project K 视图要和潘、金看到的一模一样，总管理的小标签、按钮都藏起来

// 按当前选的账本筛选数据（全部 / Project K / Panda）
function bookView(all){
  if (!all.me.owner || S.book === 'all') return all;
  const want = S.book === 'mine';
  const sids = new Set(all.students.filter(s => !!s.private === want).map(s => s.id));
  const courses = all.courses.filter(c => sids.has(c.student_id)), cids = new Set(courses.map(c => c.id));
  const lessons = all.lessons.filter(l => cids.has(l.course_id)), lids = new Set(lessons.map(l => l.id));
  const usedT = new Set(courses.map(c => c.teacher_id));
  // 老师归属：K / mine(Panda) / both。Project K 看不到只教 Panda 的老师；Panda 看不到只教 Project K 的老师
  const teachers = all.teachers.filter(t => usedT.has(t.id) || (want ? t.book !== 'K' : t.book !== 'mine'));
  const tids = new Set(teachers.map(t => t.id));
  return {...all,
    students: all.students.filter(s => sids.has(s.id)), courses, lessons,
    teachers,
    feedbacks: all.feedbacks.filter(f => lids.has(f.lesson_id)),
    requests: all.requests.filter(q => lids.has(q.lesson_id)),
    plans: all.plans.filter(m => cids.has(m.course_id)),
    notes: all.notes.filter(n => sids.has(n.student_id)),
    scores: (all.scores||[]).filter(x => sids.has(x.student_id)),
    targets: (all.targets||[]).filter(x => sids.has(x.student_id)),
    ...(all.target_profs ? {target_profs: all.target_profs.filter(x => sids.has(x.student_id))} : {}),
    reviews: (all.reviews||[]).filter(x => sids.has(x.student_id)),
    followups: (all.followups||[]).filter(x => sids.has(x.student_id)),
    files: (all.files||[]).filter(x => sids.has(x.student_id)),
    changes: (all.changes||[]).filter(x => cids.has(x.course_id)),
    pay: (all.pay||[]).filter(x => (x.book || 'K') === (want ? 'mine' : 'K')).map(x => want || !x.snap ? x : {...x, snap: kSnap(x.snap, all)}),
    people: (all.people||[]).filter(x => x.role === 'grader' ? !!x.priv === want : want   // 评估老师：各归各的账
      // Panda：自己、Panda 学生和家长、Panda 老师的完整链接
      ? (x.owner || (x.student_id && sids.has(x.student_id)) || (x.teacher_id && x.full_view && tids.has(x.teacher_id)))
      // Project K：和潘、金看到的一样——没有总管理、没有完整链接、没有 Panda 学生和 Panda 老师
      : (!x.owner && !x.full_view && (!x.student_id || sids.has(x.student_id)) && (!x.teacher_id || tids.has(x.teacher_id)))).map(x => want || x.role !== 'teacher' ? x : kSeen(x, all)),
  };
}
// K 视图里老师链接的「最近打开」：和潘、金看到的同一个算法——这位老师所有链接里最近的一次（数据库 app_load）
const kSeen = (x, all) => { const ls = (all.people || []).filter(y => y.role === 'teacher' && y.teacher_id === x.teacher_id && y.last_seen).sort((a, b) => String(b.last_seen).localeCompare(String(a.last_seen))); return ls.length ? {...x, last_seen: ls[0].last_seen, devices: ls[0].devices} : x; };
// 和数据库 app.pay_snap_k（第 63 步）同一个规则：课还在 → 看它的学生现在是不是 Panda；课删了 → 看明细里记的学生；都没有的留着
function kSnap(s, all){
  if (!s || !Array.isArray(s.rows)) return s;
  const priv = new Set(all.students.filter(x => x.private).map(x => x.id)), cs = new Map(all.courses.map(c => [c.id, c.student_id]));
  const ls = new Map(all.lessons.map(l => [l.id, cs.get(l.course_id)]));
  const rows = s.rows.filter(r => r.pv !== true && (ls.has(r.id) ? !priv.has(ls.get(r.id)) : r.sid ? !priv.has(r.sid) : true));   // 第 70 步：转进 Panda 时打了记号的也不算（学生以后删掉了也认得出）
  if (rows.length === s.rows.length) return s;   // 第 70 步：没有行被藏掉，就原样用当时存的小时和金额，不重算（和数据库一样）
  const n = x => Number.isFinite(+x) ? +x : 0, amt = {};
  rows.forEach(r => { const c = r.cur === 'JPY' ? 'JPY' : 'CNY'; amt[c] = (amt[c] || 0) + curRound(n(r.h) * n(r.rate), c); });
  return {...s, rows, h: +rows.reduce((a, r) => a + n(r.h), 0).toFixed(2), amt};
}
// 2026-11-28：反过来（Panda 账结算过、学生后来转进 Project K）的那几行不藏：看 Panda 账时照样拿它们和这些课现在的样子比，
//   转账本本身不算改动，之后改了时长、单价或者删了课才报（见 extras.js 的 payDetail）
function bookSwitch(){
  ownerSync();
  return `<div class="seg book-seg" role="group" aria-label="账本">${[['all','全部'],['K','Project K'],['mine','Panda']].map(([k, t]) =>
    `<button class="${S.book===k?'on':''}" data-act="book" data-v="${k}">${t}</button>`).join('')}</div>`;
}

// 撞课提醒：同一位老师、同一时间，Project K 和「Panda」两边都排了课（潘、金那边不会被挡，所以要总管理来调）
function ownerClashes(){
  if (!ownerUI() || !DB_ALL) return [];
  const priv = new Set(DB_ALL.students.filter(s => s.private).map(s => s.id));
  const cs = new Map(DB_ALL.courses.map(c => [c.id, c]));
  const ls = DB_ALL.lessons.filter(l => l.status === 'scheduled' && l.date >= TODAY);
  const out = [];
  for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
    const a = ls[i], b = ls[j]; if (a.date !== b.date) continue;
    const ca = cs.get(a.course_id), cb = cs.get(b.course_id);
    if (!ca || !cb || ca.teacher_id !== cb.teacher_id) continue;
    if (priv.has(ca.student_id) === priv.has(cb.student_id)) continue;   // 同一本账的撞课系统本来就会挡
    if (a.start < b.end && b.start < a.end) out.push([a, b]);
  }
  return out;
}
function ownerClashBlock(){
  const xs = ownerClashes(); if (!xs.length) return ownerTeacherWarn();
  const nm = l => { const c = DB_ALL.courses.find(x => x.id === l.course_id), s = DB_ALL.students.find(x => x.id === c.student_id);
    return `${esc(s.name)}${s.private ? ' <span class="tag gold">Panda</span>' : ''} ${l.start}–${l.end}`; };
  return ownerTeacherWarn() + `<section class="card" style="border-left:4px solid var(--seal)"><h3>撞课提醒 <span class="muted xs" style="font-weight:400">两本账之间的撞课，潘老师、金老师那边看不到，需要你来调</span></h3>
    <div class="list">${xs.map(([a, b]) => { const c = DB_ALL.courses.find(x => x.id === a.course_id);
      return `<div class="li"><span class="tag seal">撞课</span><div class="grow"><b>${esc((DB_ALL.teachers.find(t => t.id === c.teacher_id) || {}).name || '')}</b> · ${fmtMD(a.date)}<br><span class="small">${nm(a)} ／ ${nm(b)}</span></div>
        <button class="btn sm" data-act="lesson" data-v="${isMine(DB_ALL.students.find(s => s.id === c.student_id)) ? a.id : b.id}">调 Panda 这节</button></div>`; }).join('')}</div></section>`;
}

// 学生 / 老师表单里的「归属」（只有总管理看得到）
const ownerStudentField = s => ownerUI() ? `<label class="field"><span>归属（只有你看得到这一项）</span><select id="sf-book"><option value="K" ${s.private?'':'selected'}>Project K（潘老师、金老师能看到）</option><option value="mine" ${s.private || (!s.id && S.book==='mine') ? 'selected' : ''}>Panda（只有我能看到）</option></select></label>` : '';
const T_BOOK = [['K','Project K（只教 Project K 的学生）'],['mine','Panda（只教 Panda 的学生，潘老师、金老师看不到）'],['both','两边都教']];
const ownerTeacherField = t => { if (!ownerUI()) return ''; const cur = t.id ? (t.book || 'K') : (S.book === 'mine' ? 'mine' : 'K');
  return `<label class="field"><span>归属（只有你看得到这一项）</span><select id="tf-book">${T_BOOK.map(([k, l]) => `<option value="${k}" ${k===cur?'selected':''}>${l}</option>`).join('')}</select></label>`; };
const tBookTag = t => !ownerUI() ? '' : t.book === 'mine' ? '<span class="tag gold">Panda</span>' : t.book === 'both' ? '<span class="tag blue">两边都教</span>' : '';
async function ownerAfterSave(kind, id, before){
  if (!isOwner()) return;
  if (kind === 'teacher') {
    const el = document.getElementById('tf-book'); if (!el) return;   // K 视图没有这一项：不改归属
    const bk = el.value; if ((before || 'K') === bk) return;
    return ownerBookChange(id, bk);   // 和链接页同一套：要另发完整链接时先提醒、再复制（复查 R-02）
  } else {
    const el = document.getElementById('sf-book'); if (!el) return;
    const want = el.value === 'mine'; if (!!before === want) return;
    await rpc('owner_set_private', {kind, xid: id, on_: want});
    if (want) { await load(); render(); toast('已转进 Panda。这位学生和家长的链接、登录名都换成新的了，旧的打不开——请到「链接与备份 → 链接与权限」复制新的重新发给他们', false, 8000); return 'moved'; }   // 第 59 步
  }
  await load(); render();
}
// 归属「Panda」的老师却排了 Project K 学生的课 → 潘、金那边会看到这位老师，提醒一下
function ownerTeacherWarn(){
  if (!ownerUI() || !DB_ALL) return '';
  const priv = new Set(DB_ALL.students.filter(s => s.private).map(s => s.id));
  const xs = DB_ALL.teachers.filter(t => t.book === 'mine' && DB_ALL.courses.some(c => c.teacher_id === t.id && !priv.has(c.student_id)));
  // 2026-11-26：反过来——归属写的是「Project K」、却排了 Panda 学生的课：潘、金那边照常看到这位老师，只是删不掉他；工资也要分两本账结
  const ys = DB_ALL.teachers.filter(t => (t.book || 'K') === 'K' && DB_ALL.courses.some(c => c.teacher_id === t.id && priv.has(c.student_id)));
  return (xs.length ? `<div class="note warn">${xs.map(t => `<b>${esc(t.name)}</b>`).join('、')} 归属是「Panda」，但也在教 Project K 的学生，所以潘老师、金老师那边能看到这位老师（看不到你的学生）。如果是两边都教，建议把归属改成「两边都教」。</div>` : '')
    + (ys.length ? `<div class="note warn">${ys.map(t => `<b>${esc(t.name)}</b>`).join('、')} 归属是「Project K」，但也在教 Panda 的学生。请把归属改成「两边都教」：不改的话，这位老师用现在的链接看不到 Panda 的学生。</div>` : '');
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a || a.dataset.act !== 'book') return;
  S.book = a.dataset.v; try { localStorage.setItem('jw_book', S.book); } catch(err) {}
  S.sel.clear(); if (typeof LOGX !== 'undefined') LOGX.who = '';   // 2026-11-19：另一边勾的、筛的不带过来
  // 2026-11-25：另一边搜过的名字（搜索框会原样显示）、课表「只看某个学生 / 老师」也不带过来
  if (S.v2q) S.v2q = {}; S.v2lnQ = ''; S.v2lgQ = ''; if (S.calId) { S.calType = 'all'; S.calId = ''; }
  DB = bookView(DB_ALL); render(); ownerSync(true);
});
// 告诉数据库总管理现在在哪一边：在 Panda 视图做的事记成「Panda」，其余记成「潘老师」（第 28 步）
function ownerSync(force){
  if (!(DB_ALL && DB_ALL.me && DB_ALL.me.owner) || (ownerSync.done && !force)) return;
  ownerSync.done = true; rpc('owner_set_view', {b: S.book}).catch(() => {});
}

/* ───────── 老师链接：一位老师一行（总管理在「全部 / Panda」里看） ─────────
   两边都教的老师有两条链接：老师自己用的完整链接，和一条只给潘、金看的普通链接（总管理这边不显示）。
   切换归属时，数据库会自动处理这两条链接。第 40 步起：从 Project K 改成「两边都教 / Panda」时另生成一条完整链接，
   原来那条（潘、金可能看过）不升级，留作只看 Project K 的普通链接。 */
const T_BOOK_TAG = {K: ['mute', '只属于 Project K'], mine: ['gold', '只属于 Panda'], both: ['blue', '两边都教 · 完整链接']};
// 只给潘、金看的那条普通链接（两边都教的老师才有）
const ownerShadow = p => ownerUI() && p.role === 'teacher' && (tea(p.teacher_id) || {}).book === 'both' && !p.full_view;
// 老师自己用的那条链接
function teacherRealLink(t){
  const ls = (DB.people || []).filter(x => x.role === 'teacher' && x.teacher_id === t.id && x.active);
  return ownerUI() && t.book !== 'K' ? (ls.find(x => x.full_view) || ls[0]) : (ls.find(x => !x.full_view) || ls[0]);
}
const ownerLinkTag = p => { if (ownerUI() && p.role === 'grader' && p.priv) return ` <span class="tag ${T_BOOK_TAG.mine[0]}">${T_BOOK_TAG.mine[1]}</span>`; if (!ownerUI() || p.role !== 'teacher') return ''; const [c, l] = T_BOOK_TAG[(tea(p.teacher_id) || {}).book || 'K']; return ` <span class="tag ${c}">${l}</span>`; };
const ownerLinkToggle = p => ownerUI() && p.role === 'teacher'
  ? `<select class="t-book-sel" data-tid="${p.teacher_id}" aria-label="老师归属">${[['K','只属于 Project K'],['mine','只属于 Panda'],['both','两边都教']].map(([k, l]) => `<option value="${k}" ${((tea(p.teacher_id) || {}).book || 'K') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : '';
const ownerFullLinkBtn = t => '';
// 改老师归属（链接页的下拉、老师资料表单都走这里）。第 40 步起：改成「两边都教 / Panda」时如果还没有可用的完整链接，
// 数据库另生成一条（原来的链接不升级，只看 Project K）——先提醒，生成后自动复制，要发给老师
async function ownerBookChange(tid, bk){
  const t = tea(tid);
  const fullOf = () => ((DB_ALL || DB).people || []).find(x => x.role === 'teacher' && x.teacher_id === tid && x.full_view && x.active);
  const newFull = bk !== 'K' && !fullOf();
  if (newFull && !confirm(`${t.name} 改成${bk === 'both' ? '两边都教' : '只属于 Panda'}：系统会另外生成一条完整链接（看得到 Panda 学生），要发给老师，请他以后用新链接。${bk === 'both' ? '老师原来那条链接以后只看得到 Project K 的学生。' : '老师原来那条链接会作废，打不开了。'}老师设过登录名的，要用新链接重新设一个。确定吗？`)) { render(); toast('归属没有改'); return 'cancel'; }
  const msg = {K: `${t.name} 改成只属于 Project K。老师的链接以后只看得到 Project K 的学生`,
               mine: `${t.name} 改成只属于 Panda。潘老师、金老师那边看不到这位老师了`,
               both: `${t.name} 改成两边都教。潘老师、金老师那边看到的是一条只看 Project K 的链接`}[bk];
  try {
    await act('owner_set_teacher_book', {tid, bk}, newFull ? '' : msg);
    const f = newFull && fullOf();
    if (f) copyText(linkOf(f.key), `已生成 ${t.name} 的新完整链接并复制，发给老师时告诉他「以后用这条」`);
    else if (newFull) toast(`归属已改好，但没找到 ${t.name} 的完整链接，请到「链接与备份」看一下`, true);
    return 'ok';
  } catch(err) { render(); return 'fail'; }   // act() 已经提示过错误；老师资料表单看到 'fail' 就不关，可以重试
}
document.addEventListener('change', async e => {
  const el = e.target; if (!el.classList || !el.classList.contains('t-book-sel')) return;
  await ownerBookChange(el.dataset.tid, el.value);
});
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  try {
    if (a.dataset.act === 'link-full') {
      const [pid, on] = a.dataset.v.split('|');
      if (on === '0' && !confirm('改成普通链接后，这位老师用这条链接就看不到你的学生了，潘老师、金老师也能看到这条链接。确定吗？')) return;
      await act('admin_link_update', {pid, d: {full: on === '1'}}, on === '1' ? '已改成完整链接，潘老师、金老师看不到它了' : '已改成普通链接');
    }
    if (a.dataset.act === 'link-normal-new') {
      const t = tea(a.dataset.v);
      await act('admin_link_create', {d: {name: t.name, role: 'teacher', teacher_id: t.id, full: false}}, `已给 ${t.name} 补了一条普通链接，潘老师、金老师那边能看到了`);
    }
    if (a.dataset.act === 'link-full-new') {
      const t = tea(a.dataset.v);
      const nk = await act('admin_link_create', {d: {name: t.name, role: 'teacher', teacher_id: t.id, full: true}});
      copyText(linkOf(nk), `已生成 ${t.name} 的完整链接并复制。发给老师时告诉他「以这条为准」`);
    }
  } catch(err) { /* act() 已经提示过 */ }
});
