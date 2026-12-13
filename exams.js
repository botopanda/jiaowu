/* ══════════════════════════════════════════════════════════════
   考试日程（2026-11-08，数据库第 45 步）
   · 考试记在「升学与出愿」对应的目标学校里：一次结果 / 笔试 / 面试 / 结果 各一天，每场能写时间、备注
   · 教务：课表上点「考」看详情、修改、删除；「＋ 加考试」或排课弹窗顶上切到「加考试」
   · 学生、家长、任课老师：课表上能看到（显示在 app.js 的 schedule / agenda，周视图在 week.js）
   ══════════════════════════════════════════════════════════════ */

// 排课弹窗和加考试弹窗顶上的切换
const exSwitch = on => `<div class="seg ex-sw" role="group" aria-label="排课还是加考试">
  <button type="button" class="${on==='lesson'?'on':''}" ${on==='lesson'?'':'data-act="ex-to-lesson"'}>排课</button>
  <button type="button" class="${on==='exam'?'on':''}" ${on==='exam'?'':'data-act="ex-new" data-v="al"'}>加考试</button></div>`;

const exTarget = tid => (DB.targets||[]).find(x => x.id===tid);
// 一场考试的「日期｜时间｜备注」，和数据库 app.exam_key 一样（第 63 步，用来对旧窗口）
const exKeyOf = (t, k) => `${t[k] || ''}|${((t.exam_info || {})[k] || {}).time || ''}|${((t.exam_info || {})[k] || {}).note || ''}`;
const exKeyLabel = k => (EXAM_KEYS.find(x => x[0]===k) || [k,k])[1];
// 这所学校的整条考试日程：一次结果 11/25 → 面试 12/5 → 最终结果 1/7
const exChain = (t, hi) => EXAM_KEYS.filter(([k]) => t[k]).sort((a,b) => t[a[0]].localeCompare(t[b[0]]))
  .map(([k]) => `<span class="${t[k]===hi?'ex-hi':''}">${exLabel(t,k)} ${sMD(t[k])}</span>`).join(' → ');

/* ───────── 详情：点课表上的「考」 ───────── */
function examModal(tid, date){
  const t = exTarget(tid); if (!t) { closeModal(); return; }
  const items = examsOf(t.student_id).filter(e => e.tid===tid && e.date===date);
  if (!items.length) { closeModal(); return; }
  lastModal = () => examModal(tid, date);
  openModal(`${mHead(`<b class="exk">考</b> ${esc(stu(t.student_id).name)} · ${fmtMD(date)}`)}
  <div><b style="font-family:var(--f-disp);font-size:15px">${esc(t.school)}</b>${t.exam_way?`<div class="muted small">${esc(t.exam_way)}</div>`:''}</div>
  <div class="list">${items.map(e => `<div class="li"><div class="grow"><b>${e.label}</b>${e.time?` <span class="num">${esc(e.time)}</span>`:''}${e.note?`<div class="small" style="white-space:pre-wrap">${esc(e.note)}</div>`:''}</div>
    ${isAdmin()?`<button class="btn sm" data-act="ex-edit" data-v="${tid}|${e.kind}">修改</button><button class="btn sm danger" data-act="ex-del" data-v="${esc(`${tid}|${e.kind}|${exKeyOf(t, e.kind)}`)}">删除</button>`:''}</div>`).join('')}</div>
  <div class="small"><span class="muted">这所学校的日程</span> ${exChain(t, date)}</div>
  ${t.next_step?`<div class="small"><span class="muted">下一步</span> ${esc(t.next_step)}</div>`:''}
  ${isAdmin()?`<div class="row"><button class="btn sm" data-act="ex-new" data-v="${date}|${t.student_id}|${tid}">＋ 这所学校再加一场</button><button class="btn sm" data-act="student-tab" data-v="${t.student_id}|target">去「升学与出愿」看这所</button></div>
  <div class="muted xs">删除只删这一场的日期、时间、备注，这所学校还留在「升学与出愿」里。</div>`:''}`);
}

/* ───────── 加考试 / 修改一场 ───────── */
// o = {date, sid, tid, kind}；有 tid 和 kind ＝修改那一场
function examForm(o={}){
  const t = o.tid ? exTarget(o.tid) : null, editing = !!(t && o.kind);
  const sid = t ? t.student_id : (o.sid || (S.calType==='s' && S.calId) || '');
  const studs = DB.students.filter(s => s.active!==false || s.id===sid).slice().sort((x, y) => pyCmp(x.name, y.name));
  const inf = editing ? ((t.exam_info||{})[o.kind] || {}) : {};
  // 加考试：默认选这所学校还没有的那一种（都有了就选笔试）
  const kind = o.kind || (t && EXAM_KEYS.map(x => x[0]).find(k => !t[k])) || 'written_date';
  lastModal = null;
  openModal(`${mHead(editing ? '修改考试' : '加考试')}
  ${editing || o.tid ? '' : exSwitch('exam')}
  <div class="muted xs">考试记在这位学生「升学与出愿」对应的学校里，课表上用红色「考」显示，不算课。学生、家长和任课老师都能看到，备注也能看到。</div>
  <div class="fields">
    <label class="field"><span>日期</span><input type="date" id="ex-d" value="${esc(o.date||TODAY)}" data-change="ex-warn"></label>${editing ? `<input type="hidden" id="ex-was" value="${esc(o.date||'')}"><input type="hidden" id="ex-keys" value="${esc(JSON.stringify(Object.fromEntries(EXAM_KEYS.map(x => [x[0], exKeyOf(t, x[0])]))))}">` : ''}
    <label class="field"><span>学生</span><select id="ex-stu" data-change="ex-stu" ${t?'disabled':''}><option value="">选择学生…</option>${studs.map(s => `<option value="${s.id}" ${s.id===sid?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>
  </div>
  <div class="field"><span>学校</span><select id="ex-tg" data-change="ex-tg" ${t?'disabled':''}>${exTgOpts(sid, o.tid)}</select>
    <div id="ex-new-box" style="display:flex;flex-direction:column;gap:4px;margin-top:4px" hidden>
      <input type="text" id="ex-school" maxlength="200" list="dl-ex-prog" placeholder="打字搜院校库，或直接写学校名（例：東京工芸大学 留学生Ⅰ期）">
      <datalist id="dl-ex-prog"></datalist>
      <span class="muted xs" id="ex-prog-tip">院校库里有的会自动关联；没有的照写也行。新学校先记成「目标」，之后可以在「升学与出愿」里改。</span></div></div>
  <div class="field"><span>这天是</span><div class="seg" role="group" aria-label="考试类型">${EXAM_KEYS.map(([k,l]) => `<button type="button" class="${k===kind?'on':''}" data-act="ex-kind" data-v="${k}">${l}</button>`).join('')}</div>
    <input type="hidden" id="ex-k" value="${kind}"><input type="hidden" id="ex-old" value="${editing?o.kind:''}"></div>
  <div id="ex-warn" class="xs" style="color:var(--warn)"></div>
  <div class="fields">
    <label class="field"><span>时间（可以不填）</span><input type="text" id="ex-time" maxlength="40" value="${esc(inf.time||'')}" placeholder="例：9:30–11:30"></label>
    <label class="field" style="flex:2"><span>备注（可以不填）</span><input type="text" id="ex-note" maxlength="300" value="${esc(inf.note||'')}" placeholder="例：要带漫画原稿；面试 12/22 或 12/23，12/20 公布"></label>
  </div>
  <div class="row"><button class="btn pri" data-act="ex-save" data-v="${editing?`${o.tid}|${o.kind}`:''}">保存</button>${editing?`<button class="btn sm" data-act="exam" data-v="${o.tid}|${t[o.kind]}">返回</button>`:''}</div>`);
  exTgChanged();
}
// 现在说的是哪一所：选了已有的就是它；选「新学校」但手填的名字和这位学生已有的一模一样，也算那一所（数据库就是这样认的，2026-12-13）
const exCur = () => { const tg = val('ex-tg'); if (tg !== '__new') return exTarget(tg); const n = val('ex-school').trim().slice(0, 200); return n && val('ex-stu') ? targetsOf(val('ex-stu')).find(x => x.school === n) : null; };
// 加考试（不是修改）时：选的学校已经有这种考试，就把原来的时间、备注带出来（自己改过框里的字就不动）
function exPrefill(){
  if (val('ex-old')) return;
  const t = exCur(), k = val('ex-k'), inf = t && t[k] ? ((t.exam_info||{})[k] || {}) : {};
  [['ex-time', inf.time], ['ex-note', inf.note]].forEach(([id, v]) => { const el = document.getElementById(id); if (el && !el.dataset.dirty) el.value = v || ''; });
}
function exTgOpts(sid, tid){
  if (!sid) return '<option value="">先选学生…</option>';
  const ts = targetsOf(sid);
  return ts.map(t => `<option value="${t.id}" ${t.id===tid?'selected':''}>${esc(t.school)}</option>`).join('')
    + `<option value="__new" ${!ts.length?'selected':''}>＋ 新学校…</option>`;
}
// 选了「新学校」：显示输入框，顺便把院校库读进来给输入框做提示
async function exTgChanged(){
  const box = document.getElementById('ex-new-box'); if (!box) return;
  const isNew = val('ex-tg')==='__new';
  box.hidden = !isNew;
  exPrefill(); exWarn();
  if (!isNew) return;
  try {
    const list = await progLoad(), dl = document.getElementById('dl-ex-prog');   // 2026-12-01：只读目录就够（学校＋专业名）
    if (dl) dl.innerHTML = list.map(p => `<option value="${esc(exProgText(p))}"></option>`).join('');
  } catch(e) { const tip = document.getElementById('ex-prog-tip'); if (tip) tip.textContent = '院校库暂时读不出来，直接写学校名就行。'; }
}
const exProgText = p => `${p.school}／${progName(p)}`;
// 这所学校这种考试原来已经有别的日子：提醒保存后会改成这天（一所学校每种只记一天）
function exWarn(){
  const box = document.getElementById('ex-warn'); if (!box) return;
  const t = exCur(), k = val('ex-k'), old = val('ex-old'), d = val('ex-d');
  box.dataset.seen = t ? `${t.id}|${exKeyOf(t, k)}` : '';   // 记下现在给他看的是哪一所、那一场原来是什么：保存时对一下
  box.textContent = (t && tgOff(t) ? '这所学校标了「已放弃」或者已经有结果了，课表上不会显示它以后的考试。' : '') + (!t || !t[k] || k===old ? ''
    : t[k]===d ? `这所学校这天已经有「${exLabel(t,k)}」，保存会更新这一场${old?'':'（下面带出了原来的时间、备注）'}。`
    : `这所学校的「${exLabel(t,k)}」原来是 ${sMD(t[k])}${[exInfoOf(t,k).time, exInfoOf(t,k).note].filter(Boolean).map(x => ' ' + x).join('')}，保存后改成 ${d ? sMD(d) : '这天'}${old?'':'（原来的时间、备注已带出来）'}。一所学校每种只记一天；另有一天的话，写在备注里。如果是另一轮，选「新学校」，学校名后面写上是哪一轮（比如 Ⅱ期）。`);
}

async function exSave(v){
  const d = {kind: val('ex-k'), date: val('ex-d'), time: val('ex-time').trim(), note: val('ex-note').trim()};
  if (!d.date) { toast('请填日期', true); return; }
  if (v) { const [tid, old] = v.split('|'); d.target_id = tid; d.old_kind = old; d.was = val('ex-was');
    try { const ks = JSON.parse(val('ex-keys') || '{}'); if (old in ks) d.was_key = ks[old]; if (d.kind !== old && d.kind in ks) d.was_to = ks[d.kind]; } catch(e) {} }   // 打开时的日期：别人改过了就不覆盖（第 60 步）
  else {
    const tg = val('ex-tg');
    if (!val('ex-stu')) { toast('请选学生', true); return; }
    { const t = exCur(), now = t ? `${t.id}|${exKeyOf(t, d.kind)}` : '', box = document.getElementById('ex-warn');   // 窗口开着的时候别人刚加了同一所 / 改了这一场：先给他看，不直接盖
      if (box && (box.dataset.seen || '') !== now) { exPrefill(); exWarn(); toast('这所学校刚刚有人记过，请看一下窗口里的提醒再保存', true, 7000); return; } }
    const same = exCur();   // 已有的学校（包括手填了同一个名字的）：带上打开时看到的那一场，别人中途改过就不盖
    if (same) { d.target_id = same.id; d.was_key = exKeyOf(same, d.kind); }
    else {
      d.student_id = val('ex-stu'); d.school = val('ex-school').trim();
      if (!d.school) { toast('请选或填写学校', true); return; }
      const p = (PROG||[]).find(x => exProgText(x)===d.school); if (p) d.program_id = p.id;
    }
  }
  const tid = await act('exam_set', {d}, '考试已保存');
  // 课表跳到考试那个月 / 那一周（周视图同一个月里换周也要跳）
  if (S.page==='calendar') { let moved = false;
    if (!d.date.startsWith(S.month)) { S.month = d.date.slice(0,7); moved = true; }
    if (S.calView==='week' && typeof wkMon==='function' && S.week !== wkMon(d.date)) { S.week = wkMon(d.date); moved = true; }
    // 2026-11-28：新版「老师 × 一周」也跟着跳到考试那一周（以前加了别的周的考试，课表还停在原地，看着像没存上）
    if (exV2()) { if (S.v2wk !== v2WkMon(d.date)) { S.v2wk = v2WkMon(d.date); moved = true; } if (S.v2day !== d.date) { S.v2day = d.date; moved = true; } }
    if (moved) render(); }
  examModal(tid, d.date);
}
// 现在是不是在新版的「老师 × 一周」课表上
const exV2 = () => typeof V2 !== 'undefined' && V2.ver === 'new' && document.body.classList.contains('v2') && S.page === 'calendar' && (S.v2cal || 'grid') === 'grid' && typeof v2WkMon === 'function';
// 新版周课表上点「＋ 加考试」：正在看的那一周不是本周，日期就先填那一周（手机上填正在看的那一天）
function exV2Date(){
  const mon = S.v2wk || v2WkMon(TODAY), sun = addDay(mon, 6);
  if (TODAY >= mon && TODAY <= sun && !(v2Phone() && S.v2day && S.v2day >= mon && S.v2day <= sun)) return TODAY;
  return v2Phone() && S.v2day && S.v2day >= mon && S.v2day <= sun ? S.v2day : mon;
}

document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act, v = a.dataset.v || '';
  try {
    if (k==='exam') { const [tid, d] = v.split('|'); examModal(tid, d); }
    if (k==='ex-new') {
      if (v==='al') examForm({date: val('al-d') || TODAY, sid: val('al-stu')});          // 排课弹窗顶上切过来：带上日期和学生
      else if (v) { const [d, sid, tid] = v.split('|'); examForm({date: d, sid, tid}); }  // 详情里「这所学校再加一场」，周视图考试栏点空白（只有日期）
      else examForm({date: exV2() ? exV2Date() : S.page==='calendar' && !TODAY.startsWith(S.month) ? `${S.month}-01` : TODAY});
    }
    if (k==='ex-to-lesson') { S.alPre = {d: val('ex-d') || TODAY, s: '18:00', e: '20:00'}; addLessonModal(); }
    if (k==='ex-kind') {
      document.getElementById('ex-k').value = v;
      a.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b===a));
      exPrefill(); exWarn();
    }
    if (k==='ex-edit') { const [tid, kd] = v.split('|'), t = exTarget(tid); if (t) examForm({tid, kind: kd, date: t[kd]}); }
    if (k==='ex-save') await exSave(v);
    if (k==='ex-del') {
      const [tid, kd, ...rk] = v.split('|'), wk = rk.length ? rk.join('|') : null, t = exTarget(tid); if (!t) return;
      const d = t[kd];
      if (!confirm(`删除 ${stu(t.student_id).name}「${t.school}」${sMD(d)} 的${exLabel(t,kd)}？\n这所学校还会留在「升学与出愿」里。`)) return;
      await act('exam_clear', {xid: tid, kd, ...(d ? {was: d} : {}), ...(wk !== null ? {was_key: wk} : {})}, '已删除这一场');
      examModal(tid, d);
    }
  } catch(err) { /* act() 已经提示过 */ }
});
// 自己在时间、备注框里打过字：之后换类型、换学校时不再自动带出原来的
document.addEventListener('input', e => { if (e.target.id==='ex-time' || e.target.id==='ex-note') e.target.dataset.dirty = '1'; if (e.target.id==='ex-school') { exPrefill(); exWarn(); } });
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]'); if (!el) return;
  const k = el.dataset.change;
  if (k==='ex-stu') { const sel = document.getElementById('ex-tg'); if (sel) sel.innerHTML = exTgOpts(el.value); exTgChanged(); }
  if (k==='ex-tg') exTgChanged();
  if (k==='ex-warn') { exPrefill(); exWarn(); }
});
