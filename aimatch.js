/* ══════════════════════════════════════════════════════════════
   院校库：按学生情况找（AI 帮你初筛）　2026-12-02　（数据库第 77 步 ＋ Supabase 小程序 plan-draft 的 match_parse / match_judge）
   · 教务把学生的情况写成一段话 → AI 整理成条件（不带任何院校资料）
   · 网页用院校库现成的筛选，在目录里挑出还有轮次没截止的候选专业（最多 40 个，截止近的在前）
   · 把候选专业的编号发给小程序：数据库按编号取完整资料，AI 对着要求逐个分「能考 / 要确认 / 不符合」，写一句理由、摘一句原文
   学校、日期都来自院校库；AI 只负责理解和判断，不会自己报学校。只有教务能用；「打开看看」里不能用。
   ══════════════════════════════════════════════════════════════ */
const AIM = {draft: '', more: '', text: '', busy: '', on: false, cond: null, cand: [], total: 0, dead: 0, yearMiss: '', skipped: 0, res: null, tab: '', err: '', failAt: ''};
const AIM_MAX = 40;
const AIM_V = {ok: ['能考', 'aim-ok'], ask: ['要确认', 'aim-mid'], no: ['不符合', 'aim-no']};
const aimPeek = () => typeof PEEK !== 'undefined' && PEEK;

async function aimCall(body){
  let r; const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 170000);   // 最多等不到 3 分钟（小程序自己的时限也差不多）
  try { r = await fetch(`${SB_URL}/functions/v1/plan-draft`, {method: 'POST', headers: {'Content-Type': 'application/json', apikey: SB_KEY}, body: JSON.stringify({k: KEY, ...body}), signal: ac.signal}); }
  catch (e) { clearTimeout(timer); throw new Error(ac.signal.aborted ? 'AI 等了快 3 分钟还没回来，这次先停了。可以把条件写细一点（候选少一些）再试' : '网络不太稳定，没连上，请稍后再试'); }
  let j = null; try { j = await r.json(); } catch (e) { j = null; } finally { clearTimeout(timer); }   // 计时一直管到内容读完
  if (!r.ok) throw new Error((j && j.error) || 'AI 这会儿没连上，请稍后再试');
  if (!j || (body.kind === 'match_parse' ? !(j.cond && typeof j.cond === 'object') : !Array.isArray(j.results))) throw new Error('AI 回来的内容不完整，请再试一次');   // 内容读坏了：不当成「没有条件」「没有结果」
  return j;
}

/* ───────── 按 AI 整理出来的条件，在院校库目录里挑候选 ───────── */
// 这位学生能考、而且还没截止的轮次里，出愿截止最近的那一天（没有这样的轮次＝''）
function aimDue(p, visa, intake){   // intake＝学生要的入学时期：明确写着别的月份入学的那一轮不算（哪边没写都先算上）
  const rs = (p.rounds || []).filter(r => visaOk(r, visa) && !roundOver(r) && (!intake || !roundIntake(p, r) || roundIntake(p, r) === intake));
  if (!rs.length) return '';
  return rs.map(r => r.apply_end || '9998-12-31').sort()[0];
}
function aimPick(c){
  const years = pfOpts('year').map(String), yr = c.year && years.includes(String(c.year)) ? String(c.year) : '';   // 院校库里没有这个年度的资料：不按年度卡（不然一个都出不来），结果页上会写明
  const f = {track: c.track || '', art: c.track === '艺术' ? (c.art || '') : '', level: c.level || '', year: yr, visa: c.visa || '', school_type: c.school_type || ''};
  const arr = v => (Array.isArray(v) ? v : []).map(x => String(x || '').trim()).filter(Boolean);
  const regs = arr(c.regions), kws = arr(c.keywords), schs = arr(c.schools), it = c.intake || '';
  const kwHit = p => kws.filter(w => fzHit(w, progHay(p))).length;
  let list = progMatch(f);
  // 地区按都道府县对（「京都」不能把「东京都」也算进来）：两边都认得出是哪个都道府县就比是不是同一个，认不出来才看字面
  const pref = typeof v2PrefNo === 'function' ? v2PrefNo : () => -1;
  const regHit = (p, w) => { const a = pref(p.region), b = pref(w); return a >= 0 && b >= 0 ? a === b : fz(p.region || '').includes(fz(w)); };
  if (regs.length) list = list.filter(p => regs.some(w => regHit(p, w)));
  const nameHay = p => p._nh || (p._nh = fz([p.school, pv(p, 'school_cn'), pv(p, 'school_en')].join(' ')) + ' ' + fzAliases(p.school));   // 点名的学校只对校名（中文名、英文名、简称），不对学部、备注
  if (schs.length) list = list.filter(p => schs.some(w => fzHit(w, nameHay(p))));
  if (kws.length && !f.art) list = list.filter(p => kwHit(p) > 0);   // 没分出大类的时候，方向的词当成必须沾一个；分了大类的只拿来排前后
  const total = list.length, live = list.filter(p => aimDue(p, f.visa, it));
  live.sort((a, b) => (kwHit(b) - kwHit(a)) || aimDue(a, f.visa, it).localeCompare(aimDue(b, f.visa, it)) || progCmpAll(a, b));
  return {f, total, dead: total - live.length, live, yearMiss: c.year && !yr ? String(c.year) : ''};
}

/* ───────── 跑一次 ───────── */
async function aimRun(text, reuse){   // reuse＝上一次是第二步（判断）没成：条件已经整理好了，不再重做第一步
  text = String(text || '').trim();
  if (AIM.busy) return;
  if (aimPeek()) { toast('现在是「打开看看」，只能看，不能用 AI 找学校', true); return; }
  if (text.length < 6) { toast('请把学生的情况写具体一点：想学什么、考学部还是大学院、哪年入学、有没有留学签证、日语成绩', true); return; }
  if (text.length > 3000) { toast(`这段话太长了（${text.length} 字，最多 3000 字）。请删掉和报考无关的内容再找`, true, 7000); return; }
  const keep = reuse && AIM.cond && AIM.text === text ? AIM.cond : null;
  Object.assign(AIM, {text, on: true, busy: keep ? 'judge' : 'parse', err: '', failAt: '', cond: keep, cand: [], total: 0, dead: 0, yearMiss: '', skipped: 0, res: null, tab: '', more: ''});
  render(); window.scrollTo(0, 0);
  try {
    if (!PROG) await progLoad();
    if (!keep) { AIM.failAt = 'parse'; const a = await aimCall({kind: 'match_parse', text}); AIM.cond = a.cond || {}; }
    const pick = aimPick(AIM.cond);
    Object.assign(AIM, {cand: pick.live.slice(0, AIM_MAX), total: pick.live.length, dead: pick.dead, yearMiss: pick.yearMiss});
    if (AIM.cand.length) {
      AIM.busy = 'judge'; AIM.failAt = 'judge'; if (S.page === 'schools') render();
      const b = await aimCall({kind: 'match_judge', cond: AIM.cond, ids: AIM.cand.map(p => p.id)});   // 只发整理好的要点和专业编号，不再发原话
      const ids = new Set(AIM.cand.map(p => p.id));
      AIM.res = (b.results || []).filter(r => ids.has(r.id) && AIM_V[r.verdict]);   // 只认刚才发出去的那几个专业
      AIM.skipped = +b.skipped || 0;
      AIM.tab = ['ok', 'ask', 'no'].find(v => AIM.res.some(r => r.verdict === v)) || 'ok';
    }
    AIM.failAt = '';
  } catch (e) { AIM.err = (e && e.message) || '出错了，请再试一次'; }
  AIM.busy = '';
  if (S.page === 'schools') render();
}

/* ───────── 搜索首页上的那个框 ───────── */
function aimBox(){
  if (typeof ME !== 'function' || ME().role !== 'admin') return '';
  return `<div class="aim-box"><h3>按学生情况找 <span class="aim-badge">AI 帮你初筛</span></h3>
    <p>把学生的情况写成一段话：想学什么、考学部还是大学院、哪年入学、有没有留学签证、日语和英语成绩。AI 在院校库里挑出能考的、要确认的。<b>请先删掉姓名、电话、微信号</b>（这段话会发给 AI）。</p>
    <textarea id="aim-text" class="aim-ta" placeholder="例：艺术生，想考动画方向的学部，2027 年 4 月入学。人在国内，没有留学签证，也不打算专门来日本考。日语 N2，EJU 日语 280，没有英语成绩。">${esc(AIM.draft)}</textarea>
    <div class="aim-row"><button type="button" class="btn pri" data-act="aim-go" ${aimPeek() ? 'disabled' : ''}>帮我找</button><span class="muted">要等一会儿（候选多的时候可能一两分钟）· 学校和日期只来自院校库 · AI 的判断可能有错，报名前要核对</span></div></div>`;
}

/* ───────── 结果页 ───────── */
function aimChips(c){
  const visa = Object.fromEntries(VISA_SIT), arr = v => (Array.isArray(v) ? v : []).filter(Boolean), out = [], add = (l, v, q) => out.push(`<span class="aim-chip${q ? ' q' : ''}">${l}：<b>${esc(v)}</b></span>`);
  if (c.track) add('文理艺', c.track + (c.track === '艺术' && c.art ? ' · ' + artLabel(c.art) : ''));
  if (arr(c.keywords).length) add('方向的词', arr(c.keywords).join('、'));
  if (c.level) add('类别', c.level);
  if (c.year || c.intake) add('入学', [c.year ? c.year + ' 年度' : '', c.intake].filter(Boolean).join(' '));
  if (c.visa) add('学生情况', String(visa[c.visa] || '').replace(/^学生情况：/, ''));
  if (c.jlpt) add('日语', c.jlpt);
  if (c.eju_jp) add('EJU 日语', c.eju_jp);
  if (c.en) add('英语', c.en);
  if (arr(c.regions).length) add('地区', arr(c.regions).join('、'));
  if (c.school_type) add('学校类型', c.school_type);
  if (arr(c.schools).length) add('点名的学校', arr(c.schools).join('、'));
  if (c.other) add('其他', c.other);
  if (!c.visa) add('学生情况', '没说有没有留学签证，不按这一条筛', true);
  arr(c.unclear).forEach(u => add('要确认', u, true));
  return out.join('');
}
function aimItem(r){
  const p = (PROG || []).find(x => x.id === r.id) || AIM.cand.find(x => x.id === r.id); if (!p) return '';
  const v = AIM_V[r.verdict], rd = r.round_id ? (p.rounds || []).find(x => x.id === r.round_id) : null;   // 只显示小程序核对过的那一轮（这位学生还能报的）；没有就不显示
  const tag = rd ? `<span class="tag ${r.verdict === 'no' ? 'mute' : 'warn'}">${esc(rd.name)}${rd.apply_end ? ` · ${dS(rd.apply_end)} 截止${rd.apply_end >= TODAY ? `（还有 ${dBetween(TODAY, rd.apply_end)} 天）` : ''}` : rd.apply_start ? ` · ${dS(rd.apply_start)} 开始出愿` : ''}</span>` : '';
  return `<div class="aim-item"><div class="aim-top"><span class="aim-st ${v[1]}">${v[0]}</span><b>${esc(p.school)}</b><span>${esc(progName(p))}</span><span class="tag mute">${p.year}</span><span class="aim-due">${tag}</span></div>
    <div class="aim-why">${esc(r.reason || '')}</div>
    <div class="aim-src">${r.quote ? `院校库里写的：「${esc(r.quote)}」　` : ''}<button type="button" class="ps-link" data-act="aim-open" data-v="${p.id}">看这个专业的全部资料 ›</button></div></div>`;
}
function aimView(){
  const back = '<div class="ps-res aim-wrap"><button type="button" class="ps-link" data-act="aim-back">‹ 回到搜索首页</button></div>';
  const c = AIM.cond, res = AIM.res || [], n = v => res.filter(r => r.verdict === v).length;
  let body = `<div class="aim-ask"><small>你写的</small>${esc(AIM.text).replace(/\n/g, '<br>')}</div>`;
  if (c) body += `<div class="aim-und"><div class="lab">AI 是这样理解的（不对的话，在最下面补一句再找一次）</div><div class="aim-chips">${aimChips(c)}</div></div>`;
  if (AIM.busy === 'parse') body += '<div class="aim-wait">① 正在理解学生的情况……</div>';
  else if (AIM.busy === 'judge') body += `<div class="aim-wait">② 院校库里挑出 ${AIM.cand.length} 个候选专业，AI 正在对着每个专业的要求看……（要等一会儿，候选多的时候可能一两分钟，请不要关掉这一页）</div>`;
  else if (AIM.err) body += `<div class="aim-wait aim-err">没找成：${esc(AIM.err)}　<button type="button" class="ps-link" data-act="aim-again">再试一次</button></div>`;
  else if (c && !AIM.cand.length) body += `<div class="aim-wait">按上面这些条件，在院校库现有的资料里没有挑出候选${AIM.dead ? `（条件对得上的有 ${AIM.dead} 个，但这位学生能考的轮次都已经截止、或者还没填轮次）` : ''}。这不等于没有学校可报——可能是院校库还没录、或者条件理解得太窄。可以在下面补一句放宽一点，或者回搜索首页自己筛。</div>`;
  else if (AIM.res) {
    body += `<div class="aim-sum">院校库里条件对得上、而且还有轮次没截止的专业有 <b>${AIM.total}</b> 个${AIM.total > AIM.cand.length ? `，这次先看了其中 ${AIM.cand.length} 个（方向最对口的在前，其次是出愿截止近的；想看别的，在下面补一句把范围缩小）` : ''}。AI 对着每个专业的要求看了一遍${AIM.skipped ? `（有 ${AIM.skipped} 个资料太长没来得及看，放在「要确认」里）` : ''}：</div>
      ${AIM.yearMiss ? `<div class="aim-warn">院校库里没有 ${esc(AIM.yearMiss)} 年度的资料，下面是库里现有年度的，只能参考——所以都放在「要确认」里，每一条的理由里写着是哪个年度。</div>` : ''}
      <div class="aim-tabs">${['ok', 'ask', 'no'].map(v => `<button type="button" class="aim-tab ${AIM.tab === v ? 'on' : ''}" data-act="aim-tab" data-v="${v}">${AIM_V[v][0]}<span class="n">${n(v)}</span></button>`).join('')}</div>
      <div id="aim-list">${res.filter(r => r.verdict === AIM.tab).map(aimItem).join('') || '<div class="aim-wait">这一类没有。</div>'}</div>`;
  }
  if (!AIM.busy && c) body += `<div class="aim-more"><input type="text" id="aim-more" value="${esc(AIM.more)}" placeholder="再补充一句，比如：只看东京的 / 下次 EJU 能考到 300 的话呢？" aria-label="再补充一句"><button type="button" class="btn pri sm" data-act="aim-more">再找一次</button></div>`;
  body += '<div class="aim-foot">这是 AI 做的初筛，可能有看错的地方：学校和日期来自院校库，理由是 AI 对着院校库里写的要求判断的，引的原文核对过确实出自那个专业。报名前请点开看全部资料，并以学校的募集要项为准。</div>';
  return back + `<div class="aim-wrap">${body}</div>`;
}

/* ───────── 按钮 ───────── */
document.addEventListener('click', async e => {
  const a = e.target.closest && e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
  if (k === 'aim-go') { const t = document.getElementById('aim-text'); AIM.draft = t ? t.value : AIM.draft; aimRun(AIM.draft); }
  if (k === 'aim-again') aimRun(AIM.text, AIM.failAt === 'judge');   // 第二步没成：条件已经有了，只重做第二步
  if (k === 'aim-more') { const m = String((document.getElementById('aim-more') || {}).value || '').trim(); if (!m) { toast('先写一句要补充的', true); return; } AIM.draft = AIM.text + '\n补充：' + m; aimRun(AIM.draft); }
  if (k === 'aim-back') { if (AIM.busy) { toast('AI 还在找，等它找完再回去', true); return; } AIM.on = false; render(); window.scrollTo(0, 0); }
  if (k === 'aim-tab') { AIM.tab = a.dataset.v; render(); }
  if (k === 'aim-open') {   // 弹一个窗口看这个专业的全部资料（结果页留在下面）
    const id = a.dataset.v, p = (PROG || []).find(x => x.id === id); if (!p) return;
    document.body.classList.add('busy');
    try { await progNeed([id], true); } catch (err) { toast('这个专业的资料没读出来：' + err.message, true); return; } finally { document.body.classList.remove('busy'); }
    const full = PFULL.get(id); if (!full) { toast('这个专业刚刚被删掉了', true); return; }
    openModal(`${mHead(esc(`${p.school}　${progName(p)}`))}<div class="pg-card aim-modal">${progBody(full)}</div>`, 'xl');   // 标题里的校名、专业名当成文字（不当成网页代码） if (typeof labelTables === 'function') labelTables();
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target && e.target.id === 'aim-more') { e.preventDefault(); document.querySelector('[data-act="aim-more"]')?.click(); } });
document.addEventListener('input', e => { if (e.target && e.target.id === 'aim-text') { AIM.draft = e.target.value; S.dirtyMain = false; } if (e.target && e.target.id === 'aim-more') { AIM.more = e.target.value; S.dirtyMain = false; } });   // 写的这段话记着（页面重画了还在）；不算「填了一半没保存」
