/* ══════════════════════════════════════════════════════════════
   作品评估（教务 / 任课老师）＋ AI 看画（学生）＋ 外部链接 ＋ 几家 AI 的开关。数据库第 82、83 步，小程序 art-review。
   · 作品评估：教务新建一份评估 → 上传作品（图片直接传；PDF 在浏览器里拆成一页一张图再传）→ 写这次的评估标准 →
     AI 初评（开着的几家各评各的，在后台评，页面隔一会儿自己看好了没有）→ 老师点评 → 最终评估（把初评和老师点评合起来，内部看）→
     给别人看的文字（选给学生 / 家长 / 合作方看，写上要求，AI 照着写；想写几版都行）。
     任课老师只看得到自己在教的学生的评估，可以写老师点评。
   · AI 看画：学生传一张画，AI 指出哪里画得不好、怎么改。教务、任课老师在「学生的 AI 看画」里看得到。
   · 外部链接（教务·管理）：给没有账号的人发一个链接，对方点开 ai.html 就能传画让 AI 看；每个链接定张数和期限，记录在这里看。
   · AI 设置：哪几家开着、各做什么、学生每天几张——教务·管理改；加一家 / 换型号只有总管理能改。
   依赖 app.js 里的工具和数据（rpc、toast、openModal、esc、DB…）。
   ══════════════════════════════════════════════════════════════ */
const ART = {data: null, p: null, sqp: null, bk: '', err: '', view: 'list', tab: 'reviews', cur: null, curTab: '', timer: 0, up: '', draft: {}, set: null, setKey: '学部', qsid: '', qdata: null, sq: null, sqBusy: '', gl: null, glp: null, glErr: '', glOpen: '', glItems: null, glSet: false};
const ART_FIELDS = ['纯艺', '设计', '动漫', '映像', '服装'];
const ARTQ_KINDS = ['素描', '速写', '色彩', '构成', '板绘', '漫画 / 插画', '其他'];
const ART_FOCUS = {find: '找问题', advise: '改进建议', both: '都做'};
const ART_EFFORT = {low: '浅', medium: '中', high: '深'};
const ART_KIND_CN = {gemini: 'Gemini', openai: 'OpenAI', anthropic: 'Claude', compat: '别家（OpenAI 兼容）'};
const ART_RUBRIC_CN = {'学部': '学部 · 通用', '学部/纯艺': '学部 · 纯艺', '学部/设计': '学部 · 设计', '学部/动漫': '学部 · 动漫', '学部/映像': '学部 · 映像', '学部/服装': '学部 · 服装', '大学院': '大学院 · 通用', quick: '学生的 AI 看画'};
const artRubName = k => ART_RUBRIC_CN[k] || (String(k).startsWith('大学院/') ? '大学院 · ' + String(k).slice(4) : String(k));
const artRubSub = k => String(k).startsWith('大学院/');   // 大学院某个专业的那一套（没有自带的，写了才有）
const artGradSubs = () => [...new Set([...artSubs(), ...Object.keys((ART.data && ART.data.rubrics) || {}).filter(artRubSub).map(k => String(k).slice(4))])];   // 大学院的专业：院校库那份清单 ＋ 已经单独写了标准的
const artRubDraft = k => (ART.draft.rubs || {})[k === undefined ? ART.setKey : k];   // 设置里写到一半还没保存的标准：每一套各留各的，切到别的再切回来还在
const artSubs = () => typeof ART_SUBS !== 'undefined' ? ART_SUBS : ['绘画', '雕塑', '视觉设计', '产品设计', '空间设计', '建筑', '服装', '动画', '漫画', '插画', '游戏', '写真', '电影', '影像'];
const artUrl = p => `${SB_URL}/storage/v1/object/public/files/${String(p).split('/').map(encodeURIComponent).join('/')}`;
const artG = () => ME().role === 'grader';   // 评估老师：专门请来评作品的，打开链接只有这一页（2026-12-13，数据库第 85 步）
const artStaff = () => ME().role === 'admin' || artG();
const artOwn = r => !artG() || !!r.own;   // 教务交给 TA 的那几份：能评、能点评，不能改作品和删除
const artWho = r => r.student_id ? stu(r.student_id).name : (r.who || '（没写称呼）');
const artTime = t => { const d = new Date(t); return isNaN(d) ? '' : `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const artP = t => esc(t || '').replace(/\n/g, '<br>');
const artRunning = r => !!r.hid || (r.runs || []).some(u => u.status === 'queued' || u.status === 'running');

// 调小程序 art-review
async function artFn(body, signal){
  if (PEEK) throw new Error('现在是「打开看看」，只能看不能改');
  if (typeof ownerViewSync === 'function') await ownerViewSync('art_fn');   // 总管理：先把现在选的账本同步过去（小程序那头的入口也按它给东西）
  let r;
  try { r = await fetch(`${SB_URL}/functions/v1/art-review`, {method: 'POST', headers: {'Content-Type': 'application/json', apikey: SB_KEY}, body: JSON.stringify({k: KEY, ...body}), signal}); }
  catch(e) { throw new Error('网络不太稳定，没连上，请稍后再试'); }
  let j = null; try { j = await r.json(); } catch(e) {}
  if (!r.ok) throw new Error((j && (j.error || j.message)) || (r.status === 404 ? 'AI 评估的小程序还没有部署' : 'AI 服务暂时用不了，请稍后再试'));
  return j || {};
}
const artBk = () => ME().owner ? {bk: (typeof S !== 'undefined' && S.book) || 'all'} : {};   // 存的时候带上这个窗口停在哪本账（数据库第 84 步）：两个窗口各停一本账时也不会记错
const artBook = () => (typeof S !== 'undefined' && S.book) || '';
const artSeq = () => ART.seq || 0;
// 总管理切了账本（全部 / Project K / Panda）：上一本账读来的东西全部撤掉、重新读
function artBookCheck(){
  if (ART.bk === artBook()) return;
  clearTimeout(ART.timer); ART.timer = 0;
  Object.assign(ART, {bk: artBook(), seq: artSeq() + 1, data: null, err: '', view: 'list', cur: null, curTab: '', set: null, qsid: '', qdata: null, p: null, gl: null, glp: null, glErr: '', glOpen: '', glItems: null, glSet: false}); delete ART.draft.gl;
}
// 同一时间只读一次：正在读的时候再来要，拿到的是同一次（以前会让页面一直重画、卡住）
function artLoad(){
  if (ART.p) return ART.p;
  const sq = artSeq();
  ART.at = Date.now();
  const p = ART.p = (async () => {
    let d = null, err = '';
    try { d = await rpc('art_list'); } catch(e) { err = e.message; }
    if (ART.p === p) ART.p = null;
    if (sq !== artSeq()) return;   // 读的时候切了账本：这一份不要了
    if (/链接无效/.test(err)) { keyDead(); return; }   // 链接停用了：名单也不留在页面上
    if (d) { artBookFilter(d); ART.data = d; ART.err = ''; } else ART.err = err;
  })();
  return p;
}
// 总管理：按现在选的账本再筛一遍（数据库是按「上一次同步过去的视图」给的——同步慢了、或者另一个窗口刚切过账本时，不该出现的在这里挡掉）
const artBookOk = priv => !(typeof priv === 'boolean' && ((artBook() === 'K' && priv) || (artBook() === 'mine' && !priv)));
// 模板：只有 K 视图不显示 Panda 那边存的；Panda 视图里共用的模板照样能套
function artBookFilter(d){ d.reviews = (d.reviews || []).filter(r => artBookOk(r.priv)); d.tpls = (d.tpls || []).filter(t => !(artBook() === 'K' && t.priv === true)); if (artBook() === 'K') d.usage = null; return d; }
// ART.gen：每次重新读一份、每次动手改（上传、保存、让 AI 评……）都加 1。后台读的那一份回来时编号变了，说明中间有更新的，不要了
const artTouch = () => ART.gen = (ART.gen || 0) + 1;
async function artOpen(id, keepTab, quiet){
  const sq = artSeq(), my = artTouch();
  let r = null, err = '';
  try { r = await rpc('art_get', {rid: id}); } catch(e) { err = e.message; }
  if (sq !== artSeq() || my !== ART.gen) return;
  if (r && !artBookOk(r.priv)) { r = null; err = '找不到这份评估，可能已经删掉了'; }
  if (r) { ART.cur = r; ART.view = 'detail'; if (!keepTab) ART.curTab = ''; }
  else if (/^网络/.test(err) && ART.cur && ART.cur.id === id && ART.view === 'detail') {   // 断网：留在这一份上，不退回列表；过几秒自己再读一次，读到了就换成新的
    if (!quiet) toast('网络断了一下，页面上的可能不是最新的，正在重新读', true);
    const again = async () => { ART.timer = 0; if (!ART.cur || ART.cur.id !== id || ART.view !== 'detail' || !artOnPage()) return; if (ART.busy || ART.upBusy) { ART.timer = setTimeout(again, 2000); return; } await artOpen(id, true, true); if (artOnPage()) artPatch(); };
    clearTimeout(ART.timer); ART.timer = setTimeout(again, 5000); return; }
  else { toast(err, true); ART.cur = null; ART.view = 'list'; await artLoad(); }
  artWatch();
}
const artOnPage = () => !!document.getElementById('art-first');   // 现在画着的是不是一份评估
// 有还在评的：隔一会儿让小程序去各家看一眼，再把这一份重新读回来（只换「AI 初评」「最终评估」两块，不动正在写的字）
function artWatch(){
  clearTimeout(ART.timer); ART.timer = 0;
  const r = ART.cur;
  if (!r || ART.view !== 'detail' || !artRunning(r)) return;
  ART.timer = setTimeout(async () => {
    ART.timer = 0;
    const id = r.id, sq = artSeq(), gen = ART.gen;
    if (!artOnPage()) return;   // 已经去别的页面了：不问了，也不重画（回到这一页时 pgArt 会接着问）
    if (document.visibilityState === 'visible' && !PEEK && artStaff()) { try { await artFn({kind: 'poll', rid: id}); } catch(e) { if (/页面上点按钮/.test(e.message)) { toast('现在问不到 AI 评好了没有，请联系教务', true, 8000); return; } } }   // 去问 AI 的只有教务的页面；任课老师只是把这一份重新读一遍
    if (!ART.cur || ART.cur.id !== id || ART.view !== 'detail' || sq !== artSeq() || !artOnPage()) return;
    try { const n = await rpc('art_get', {rid: id}); if (ART.cur && ART.cur.id === id && sq === artSeq() && gen === ART.gen && !ART.upBusy && artBookOk(n.priv)) { ART.cur = n; artPatch(); } } catch(e) { if (artGone(id, e.message)) return; }
    artWatch();
  }, artOutBusy(r) ? 6000 : 12000);   // 写一段文字比评一整本快，勤问一点
}
// 只换「AI 初评」「最终评估」两块（不动正在写的字）；这两块不在页面上就什么都不做
function artPatch(){
  const a = document.getElementById('art-first'), b = document.getElementById('art-final');
  if (!a || !b || !ART.cur) return;
  a.innerHTML = artFirstBox(ART.cur); b.innerHTML = artFinalBox(ART.cur);
  const g = document.getElementById('art-pgs'), c = document.getElementById('art-cms'); if (g) g.innerHTML = artPagesBox(ART.cur); if (c) c.innerHTML = artCmList(ART.cur);   // 作品、点评名单也换（输入框在外面，正在打的字不动）
  const j = document.getElementById('art-jump'); if (j) j.innerHTML = artJump(ART.cur);
  artOutPatch();
}
// 评估页很长：顶上放几个跳转，顺便写清楚每一步到哪了（2026-12-13）
function artJump(r){
  const of = st => (r.runs || []).filter(u => u.stage === st), busy = xs => xs.some(u => u.status === 'queued' || u.status === 'running');
  const f = of('first'), z = of('final'), n = (r.comments || []).length;
  const st = (xs, none) => busy(xs) ? '评估中' : xs.some(u => u.status === 'ok') ? '评好了' : xs.length ? '没成功' : none;
  const o = artOuts(r), on = o.filter(u => u.status === 'ok').length;
  return [['first', 'AI 初评', st(f, '还没评')], ['cm', '老师点评', n ? `${n} 条` : '还没写'], ['final', '最终评估', st(z, '还没出')], ...(artStaff() || o.length ? [['out', '给别人看的文字', busy(o) ? '正在写' : on ? `${on} 版` : '还没写']] : [])]
    .map(([k, t, s]) => `<button type="button" data-act="art-jump" data-v="${k}">${t}<small>${s}</small></button>`).join('');
}
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-act="art-jump"]'); if (a) document.getElementById('art-s-' + a.dataset.v)?.scrollIntoView({behavior: 'smooth', block: 'start'}); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (ART.cur && ART.view === 'detail' && artOnPage() && !ART.timer) artWatch(); artBack(); });
// 正开着的这一份看不到了（教务收回了、删掉了、链接停用了）：退回列表，说清楚；是这种情况就回 true
function artGone(id, msg){
  if (/链接无效|已停用/.test(msg || '')) { clearTimeout(ART.timer); ART.timer = 0; keyDead(); return true; }
  if (!/找不到这份评估/.test(msg || '') || !ART.cur || ART.cur.id !== id) return false;
  clearTimeout(ART.timer); ART.timer = 0; ART.cur = null; ART.view = 'list'; toast(artG() ? '这份评估教务收回了（或者删掉了），所以看不到了' : '这份评估已经删掉了，或者不在你的范围里了', true, 7000);
  artLoad().then(() => render()); return true;
}
// 切回这个网页：名单、打开着的这一份重新读一次（教务可能刚把一份交给评估老师、收回了，或者别人写了点评）。没有变化就不重画；正在打字的只换 AI 那两块
async function artBack(){
  if (!ART.data || ART.busy || ART.upBusy || ART.backing || document.querySelector('.modal') || !(artOnPage() || document.getElementById('art-home')) || Date.now() - (ART.backAt || 0) < 4000) return;
  ART.backing = true; ART.backAt = Date.now(); const sq = artSeq(), gen = ART.gen;
  try {
    if (ART.view === 'detail' && ART.cur) { const id = ART.cur.id, was = JSON.stringify(ART.cur); let n = null, er = '';
      try { n = await rpc('art_get', {rid: id}); } catch(e) { er = e.message; }
      if (sq !== artSeq() || !ART.cur || ART.cur.id !== id || ART.view !== 'detail' || ART.busy || ART.upBusy || gen !== ART.gen) return;
      if (/^网络/.test(er)) toast('网络断了，页面上的可能不是最新的', true);
      if (artGone(id, er || (n && !artBookOk(n.priv) ? '找不到这份评估' : ''))) return;
      if (n && JSON.stringify(n) !== was) { ART.cur = n; if (/^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement?.tagName || '')) artPatch(); else render(); } }
    else if (ART.view === 'list') { const was = JSON.stringify([ART.data.reviews, ART.err]); await artLoad(); if (ART.view === 'list' && sq === artSeq() && document.getElementById('art-home') && JSON.stringify([ART.data.reviews, ART.err]) !== was) render(); }
  } finally { ART.backing = false; }
}

/* ───────── 页面：教务、任课老师 ───────── */
function pgArt(){
  const me = ME();
  if (!['admin', 'teacher', 'grader'].includes(me.role)) return '';
  artBookCheck();
  if (!ART.data){
    if (!ART.err && !ART.p) artLoad().then(() => render());   // 只有发起读取的那一次，读完以后重画
    return `<h2 class="art-h">作品评估</h2><div class="empty">${ART.err ? `${esc(ART.err)}<br><button class="btn sm" data-act="art-retry">再读一次</button>` : '正在读取…'}</div>`; }
  if (ART.view === 'detail' && ART.cur) { if (!ART.timer && artRunning(ART.cur)) setTimeout(() => { if (!ART.timer) artWatch(); }, 0); return artDetail(ART.cur); }
  if (ART.view === 'set' && isTop()) return artSet();
  if (!ART.p && Date.now() - (ART.at || 0) > 60000) { const was = JSON.stringify([ART.data.reviews, ART.err]); artLoad().then(() => { if (ART.view === 'list' && document.getElementById('art-home') && ART.data && JSON.stringify([ART.data.reviews, ART.err]) !== was) render(); }); }   // 隔了一会儿再进来：先显示手上的，后台读一次新的
  const d = ART.data, tabs = artG() ? [] : [['reviews', '作品评估'], ['quick', '学生的 AI 看画'], ...(isTop() ? [['links', '外部链接']] : [])];
  return `<div class="art-top" id="art-home"><h2 class="art-h">作品评估</h2><span class="art-acts">
      ${artStaff() ? `<button class="btn pri" data-act="art-new" ${PEEK ? 'disabled' : ''}>新建评估</button>` : ''}${isTop() ? `<button class="btn" data-act="art-graders">评估老师</button><button class="btn" data-act="art-set">AI 设置</button>` : ''}</span></div>
    <div class="art-tabs" ${tabs.length ? '' : 'hidden'}>${tabs.map(([k, t]) => `<button class="${ART.tab === k ? 'on' : ''}" data-act="art-tab" data-v="${k}">${t}</button>`).join('')}</div>
    ${ART.err ? `<p class="art-warn">${esc(ART.err)}。下面是上一次读到的，可能不是最新的 <button class="btn sm" data-act="art-retry">再读一次</button></p>` : ''}${ART.tab === 'quick' ? artQuickAdmin() : ART.tab === 'links' && isTop() ? artLinks() : artList(d)}`;
}
function artChips(r){
  const f = r.first || [], st = {ok: 'ok', failed: 'bad', queued: 'run', running: 'run'}, cn = {ok: '评好了', failed: '没成功', queued: '评估中', running: '评估中'};
  return (f.length ? f.map(u => `<span class="art-chip ${st[u.status]}">${esc(u.pname)} ${cn[u.status]}</span>`).join('') : '<span class="art-chip">还没有初评</span>')
    + (r.comments ? `<span class="art-chip ok">老师点评 ${r.comments} 条</span>` : '')
    + (r.final ? `<span class="art-chip ${st[r.final]}">最终评估${r.final === 'ok' ? '出来了' : r.final === 'failed' ? '没成功' : '评估中'}</span>` : '');
}
function artList(d){
  if (!d.reviews.length) return `<div class="empty">${artStaff() ? '还没有评估。点右上角「新建评估」，上传一份作品或作品集试试。' : '还没有你的学生的作品评估。教务建好以后会出现在这里，你可以在里面写老师点评。'}</div>`;
  return `<div class="art-list">${d.reviews.map(r => `<button class="art-card" data-act="art-open" data-v="${r.id}">
      <span class="art-cover">${r.cover ? `<img src="${artUrl(r.cover)}" alt="" loading="lazy">` : '<i>还没有作品</i>'}</span>
      <span class="art-meta"><b>${esc(artWho(r))}</b><span class="muted small">${esc(r.level)} · ${esc(r.field)}${r.target ? ' · ' + esc(r.target) : ''}</span>
        <span class="muted xs">${r.pages} 页 · ${artTime(r.created_at)}${r.created_name ? ' · ' + esc(r.created_name) + ' 建' : ''}</span><span class="art-chips">${artG() && !r.own ? '<span class="art-chip mid">教务交给你的</span>' : r.grader ? `<span class="art-chip mid">交给 ${esc(r.grader)}</span>` : ''}${artChips(r)}</span></span></button>`).join('')}</div>`;
}

/* ───────── AI 回来的内容：放进页面以前先整理成固定的样子 ─────────
   结果是存在数据库里的一段 JSON，理论上能被人改成别的形状。这里把每一栏都收成「文字 / 整数 / 清单」，
   后面画页面时只把它们当文字放进去（esc），不会因为形状不对画不出来，也不会把里面的字当成网页代码。 */
const artStr = (v, n = 6000) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').slice(0, n);
const artList0 = v => Array.isArray(v) ? v : [];
const artObjs = (v, n = 150) => artList0(v).filter(x => x && typeof x === 'object' && !Array.isArray(x)).slice(0, n);
const artStrs = (v, n = 60) => artList0(v).map(x => artStr(x, 2000)).filter(Boolean).slice(0, n);
const artInt = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const artSev = v => ['高', '中', '低'].includes(v) ? v : '中';
function artNorm(o){
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  return {
    overview: artStr(o.overview), summary: artStr(o.summary), level: artStr(o.level, 600), consistency: artStr(o.consistency), authenticity: artStr(o.authenticity), teacher: artStr(o.teacher), external: artStr(o.external, 12000),
    overall: artStr(o.overall), unsureText: artStr(o.unsure, 1000),
    scores: artObjs(o.scores, 16).map(x => ({dim: artStr(x.dim, 60), score: artInt(x.score, 0, 10), why: artStr(x.why, 600)})).filter(x => x.dim),
    top3: artStrs(o.top3, 30), todo: artStrs(o.todo, 50), unsure: artStrs(o.unsure, 30), dropped: artStrs(o.dropped, 60), good: artStrs(o.good, 8), next: artStrs(o.next, 8),
    items: artObjs(o.items).map(x => ({page: artInt(x.page, 0, 999), where: artStr(x.where, 300), problem: artStr(x.problem, 1500), severity: artSev(x.severity), fix: artStr(x.fix, 1500), from: artStr(x.from, 120),
      check: ['核对过', '存疑', '老师指出'].includes(x.check) ? x.check : ''})).filter(x => x.problem),
    strengths: artList0(o.strengths).map(x => typeof x === 'string' ? {page: 0, what: artStr(x, 1000)} : x && typeof x === 'object' ? {page: artInt(x.page, 0, 999), what: artStr(x.what, 1000)} : null).filter(x => x && x.what).slice(0, 40),
    interview: artObjs(o.interview, 30).map(x => ({q: artStr(x.q, 600), hint: artStr(x.hint, 1200)})).filter(x => x.q),
    problems: artObjs(o.problems, 12).map(x => ({where: artStr(x.where, 300), what: artStr(x.what, 1000), fix: artStr(x.fix, 1000)})).filter(x => x.what),
  };
}

/* ───────── 一份评估 ───────── */
// 点评写到一半：这台设备上也记一份（按人、按评估分开），刷新、关掉再打开还在；存上以后就清掉
const artCmKey = id => `jw_artcm_${ME().id}_${id}`;
function artCmStore(id, d){ try { if (d && String(d.comment || '').trim()) localStorage.setItem(artCmKey(id), JSON.stringify({t: d.comment, as: d.as_name || '', cid: d.cid || '', at: Date.now()})); else localStorage.removeItem(artCmKey(id)); } catch(e) {} }
function artDraft(id){
  if (ART.draft[id]) return ART.draft[id];
  const d = ART.draft[id] = {};
  if (!PEEK) try { const x = JSON.parse(localStorage.getItem(artCmKey(id)) || 'null'); if (x && typeof x.t === 'string' && Date.now() - x.at < 14 * 864e5) { d.comment = x.t; d.kept = true; if (x.as) d.as_name = String(x.as); if (x.cid) d.cid = String(x.cid); } } catch(e) {}
  return d;
}
async function artKeepComment(r){
  const dr = artDraft(r.id), t = String(dr.comment ?? '').trim(); if (!t) return false;
  const mine = (r.comments || []).find(c => dr.cid ? c.id === dr.cid : c.mine && c.role === 'teacher'); if (mine && mine.body === t && (artG() || (mine.as_name || '') === (dr.as_name || '').trim())) return false;
  await rpc('art_comment_save', {rid: r.id, cid: mine && dr.cid ? dr.cid : null, body: t, as_name: dr.as_name || ''});
  delete dr.comment; delete dr.cid; delete dr.as_name; delete dr.kept; artCmStore(r.id); return true;
}
// 「作品」「已经写的点评」两块：单独画，正在打字的时候也能换成新的
function artPagesBox(r){ const staff = artStaff(), own = staff && artOwn(r);
  return r.pages.length ? `<div class="art-pages">${r.pages.map(g => `<span class="art-pg"><button data-act="art-page" data-v="${g.no}" title="${esc(g.name)}"><img src="${artUrl(g.path)}" alt="第 ${g.no} 页" loading="lazy"></button><em>${g.no}</em>
          ${own && !PEEK ? `<button class="fdel" data-act="art-page-del" data-v="${g.id}" aria-label="删除第 ${g.no} 页">×</button>` : ''}</span>`).join('')}</div>`
        : `<div class="empty">${own ? '还没有作品。图片可以一次选很多张，也可以直接把文件拖到这一块里；PDF 会自动拆成一页一张图（最多 150 页）。' : '教务还没有上传作品。'}</div>`; }
function artCmList(r){ const adm = artStaff() && !artG();
  return (r.comments || []).map(c => `<div class="art-cm"><div class="row"><b>${esc(c.name)}</b>${c.by ? `<span class="muted xs">${esc(c.by)} 代填</span>` : ''}<span class="muted xs">${artTime(c.updated_at)}</span>
          ${c.mine && !PEEK ? `<span style="margin-left:auto">${adm ? `<button class="btn sm" data-act="art-cm-edit" data-v="${c.id}">改</button> ` : ''}<button class="btn sm" data-act="art-cm-del" data-v="${c.id}">删</button></span>` : ''}</div><p>${artP(c.body)}</p></div>`).join('') || '<p class="muted small">还没有老师点评。</p>'; }
function artDetail(r){
  const staff = artStaff(), gr = artG(), own = staff && artOwn(r), adm = staff && !gr, dr = artDraft(r.id), crit = dr.criteria !== undefined ? dr.criteria : r.criteria, tpls = (ART.data && ART.data.tpls) || [];
  if (dr.cid && !(r.comments || []).some(c => c.id === dr.cid)) delete dr.cid;   // 正在改的那一条已经被删掉：写的字留着，当成新的一条
  const mine = (r.comments || []).find(c => c.mine && c.role === 'teacher');
  const cbody = dr.comment !== undefined ? dr.comment : (!adm && mine ? mine.body : '');
  return `<div class="art-top"><button class="btn sm" data-act="art-back">‹ 返回</button><h2 class="art-h">${esc(artWho(r))}<small>${esc(r.level)} · ${esc(r.field)}</small></h2>
      ${own ? `<span class="art-acts"><button class="btn sm" data-act="art-edit" ${PEEK ? 'disabled' : ''}>修改信息</button><button class="btn sm danger" data-act="art-del" ${PEEK ? 'disabled' : ''}>删除</button></span>` : ''}</div>
    <nav class="art-jump" id="art-jump" aria-label="跳到">${artJump(r)}</nav>
    ${isTop() ? artAssign(r) : gr && !own ? '<p class="muted small">这份是教务交给你评的：可以让 AI 评、写点评、出最终评估。作品有要换的地方请告诉教务。</p>' : ''}
    ${r.target || r.note ? `<div class="art-info">${r.target ? `<div><span class="muted">目标</span>${esc(r.target)}</div>` : ''}${r.note ? `<div><span class="muted">背景</span>${artP(r.note)}</div>` : ''}</div>` : ''}
    <section class="card art-sec" ${own && !PEEK ? 'data-drop-for="art-file"' : ''}><h3>① 作品 <span class="muted small">${r.pages.length} 页</span>
        ${own ? `<span class="art-acts"><label class="btn sm pri ${PEEK ? 'off' : ''}" for="art-file">上传图片 / PDF</label><input type="file" id="art-file" accept="image/*,.pdf,application/pdf" multiple hidden ${PEEK ? 'disabled' : ''}>
          ${r.pages.length ? `<button class="btn sm" data-act="art-clear" ${PEEK ? 'disabled' : ''}>全部清空</button>` : ''}</span>` : ''}</h3>
      <div id="art-up" class="art-up">${esc(ART.up)}</div>
      <div id="art-pgs">${artPagesBox(r)}</div>
      ${staff ? '<p class="muted xs">AI 的意见按这里的页码写。作品上有学生姓名的，会跟着图一起发给 AI。</p>' : ''}</section>
    ${staff ? `<section class="card art-sec"><h3>② 评估标准</h3>
      ${gr ? '<p class="muted small">系统里已经有教务定好的评估标准，会自动用上。这一次有特别想看的，写在下面。</p>' : `<details class="art-rub"><summary>现在的评估标准（${esc(r.level === '大学院' ? (/【这个专业的标准/.test(r.rubric || '') ? '大学院通用＋' + r.field : '大学院通用；「' + r.field + '」还没有单独写') : '学部通用＋' + r.field)}）</summary><div>${artP(r.rubric)}</div></details>`}
      <label class="art-lab" for="art-crit">这一次的要求：重点看什么、怎么写（可以不写；初评和最终评估都会照着做）</label>
      <textarea id="art-crit" class="art-ta" maxlength="4000" placeholder="例：重点看人体的比例和重心；手绘和板绘水平差得大不大；总评写细一点，问题只挑最要紧的五条。" ${PEEK ? 'disabled' : ''}>${esc(crit)}</textarea>
      <div class="row art-row">${tpls.length ? `<select id="art-tpl" ${PEEK ? 'disabled' : ''}><option value="">套用模板…</option>${tpls.map(t => `<option value="${t.id}">${esc(t.title)}</option>`).join('')}</select>
          <button class="btn sm" data-act="art-tpl-del" ${PEEK ? 'disabled' : ''}>删掉选中的模板</button>` : ''}
        ${gr ? '' : `<button class="btn sm" data-act="art-tpl-save" ${PEEK ? 'disabled' : ''}>把上面这段存成模板</button>`}
        <button class="btn sm pri" data-act="art-crit-save" style="margin-left:auto" ${PEEK ? 'disabled' : ''}>保存评估标准</button></div></section>` : ''}
    <section class="card art-sec" id="art-s-first"><h3>${staff ? '③' : '②'} AI 初评</h3><div id="art-first">${artFirstBox(r)}</div></section>
    <section class="card art-sec" id="art-s-cm"><h3>${staff ? '④' : '③'} 老师点评</h3>
      <div id="art-cms">${artCmList(r)}</div>
      <label class="art-lab" for="art-cm">${adm ? (dr.cid ? '改这条点评' : '添一条老师点评（老师在微信里说的，可以贴在这里）') : (mine ? '改我的点评' : '写我的点评')}</label>
      ${dr.kept && cbody.trim() && cbody !== ((dr.cid ? (r.comments || []).find(c => c.id === dr.cid) : mine) || {}).body ? '<p class="art-warn">上次写了还没保存的，已经放回来了。看一下，没问题就点「保存点评」。</p>' : ''}
      <textarea id="art-cm" class="art-ta" maxlength="6000" placeholder="例：塑造还可以，形准问题比较大，第 3、5 页的透视要重画；手绘和板绘差距太大，审查教授会怀疑功底。最终评估里每张画都单独说一说，建议留两条就够。" ${PEEK ? 'disabled' : ''}>${esc(cbody)}</textarea>
      <div class="row art-row">${adm ? `<input type="text" id="art-as" maxlength="30" placeholder="这是谁的点评（比如：尤老师）" value="${esc(dr.as_name || '')}" ${PEEK ? 'disabled' : ''}>` : ''}
        ${adm && dr.cid ? `<button class="btn sm" data-act="art-cm-cancel">不改了</button>` : ''}
        <button class="btn sm pri" data-act="art-cm-save" style="margin-left:auto" ${PEEK ? 'disabled' : ''}>保存点评</button></div>
      <p class="muted xs">最终评估会把老师点评和 AI 初评合起来；两边说得不一样时，以老师点评为准。想让最终评估怎么写，也写在这里，会照着写。点评的内容会发给 AI（不带是谁写的），请不要写学生的姓名。</p></section>
    <section class="card art-sec" id="art-s-final"><h3>${staff ? '⑤' : '④'} 最终评估${staff ? ' <span class="muted small">内部看的</span>' : ''}</h3><div id="art-final">${artFinalBox(r)}</div></section>
    ${staff || artOuts(r).length ? `<section class="card art-sec" id="art-s-out">${artOutBox(r)}</section>` : ''}`;
}
/* ───────── 给别人看的文字：先选给谁看，再写要求，AI 照着写一版（2026-12-14，数据库第 86 步） ─────────
   最终评估只给内部看；给学生、家长、合作方看的，一种人一种写法，想写几版都行。框里先放好一段平时用的要求，可以随便改。
   写好的某一版还能「让 AI 改」：在那一版上改，出来的是新的一版，原来的留着。 */
const ART_AUD = {
  '学生': '说个大概就行，300 字以内。先说整体感觉和最好的一两处，再说最要补的两三个地方，最后说建议去补哪方面的课。不逐张讲，不打分。',
  '家长': '分三块写：整体来看；分作品来看（同一类的放在一起，稍微详细一点说，好在哪里、哪里还不够）；几点小建议（两三条）。以评价作品为主，建议少写。全部 1000 字以内。',
  '合作方': '只说大体感觉，150 字左右：现在大概什么水平，长处和短板各一两句，适合往哪个方向准备。不讲细节，不逐张讲。',
  '其他': ''};
const artAudCn = a => a === '其他' ? '其他人' : a;
const artOuts = r => (r.runs || []).filter(u => u.stage === 'out').sort((a, b) => new Date(b.started_at) - new Date(a.started_at));   // 新的在前
const artOutBusy = r => artOuts(r).find(u => u.status === 'queued' || u.status === 'running');
const artOutText = u => artStr(u.edited, 20000) || artStr(u.out && u.out.text, 20000);
// 给谁看：打开这份评估时定下来，之后只有自己点了才换（别的窗口写了别的版，这里不跟着变）
const artAud = r => { const d = artDraft(r.id); if (!(d.aud in ART_AUD)) { const a = (artOuts(r)[0] || {}).aud; d.aud = a in ART_AUD ? a : '学生'; } return d.aud; };
const artAskBase = aud => artStr(((ART.data && ART.data.asks) || {})[aud], 3000) || ART_AUD[aud] || '';   // 平时用的那段：自己定过的优先，没有就是自带的
const artBase = r => { const d = artDraft(r.id); return d.base && artOuts(r).find(x => x.id === d.base && x.status === 'ok') || null; };   // 正在哪一版上改
// 要改的那一版被删掉了：给谁看不变，写的字留在框里，换成「重新写一版」。是这种情况回 true
function artBaseGone(r){ const d = artDraft(r.id); if (!d.base || artBase(r)) return false;
  d.aud = d.baseAud in ART_AUD ? d.baseAud : '学生'; if ((d.baseAsk || '').trim()) (d.asks = d.asks || {})[d.aud] = d.baseAsk; delete d.base; delete d.baseAsk; return true; }
// 框里放什么：正在写的 → 这份评估里上一次给这类人写的要求（「再短一点」这种改法不算）→ 平时用的那段
function artAsk(r, aud){ const dr = artDraft(r.id); if (artBase(r)) return dr.baseAsk || ''; const d = (dr.asks || {})[aud]; if (d !== undefined) return d; const u = artOuts(r).find(x => x.aud === aud && x.ask && !x.base); return u ? u.ask : artAskBase(aud); }
// 框里放了什么就记住什么：以后以眼前框里的为准，别的窗口写了别的要求也不会悄悄换掉
function artAskKeep(r, t){ const d = artDraft(r.id); if (artBase(r)) d.baseAsk = t; else (d.asks = d.asks || {})[artAud(r)] = t; }
const artFinOk = r => (r.runs || []).filter(u => u.stage === 'final' && u.status === 'ok').slice(-1)[0];
function artOutGo(r){
  const busy = artOutBusy(r), aud = artAud(r), base = artBase(r), runs = r.runs || [], dis = PEEK ? 'disabled' : '', going = runs.some(u => u.stage !== 'out' && (u.status === 'queued' || u.status === 'running'));
  const fin = artFinOk(r), first = runs.some(u => u.stage === 'first' && u.status === 'ok'), cm = (r.comments || []).length || String(artDraft(r.id).comment || '').trim();
  const on = ((ART.data && ART.data.cfg && ART.data.cfg.providers) || []).some(p => p.on && p.final);
  const why = !r.pages.length ? '先上传作品' : !on ? '现在没有开着的 AI 可以写' + (isTop() ? '，请到「AI 设置」里打开' : '，请联系教务·管理') : going ? '上面还在评，等它评完再写' : !fin && !first && !cm ? '先让 AI 评，或者先写一条老师点评' : '';
  if (busy) return `<button class="btn sm" data-act="art-out-stop" data-v="${busy.id}" ${dis || (busy.id === 'new' ? 'disabled' : '')}>停止</button><span class="muted small">正在写给${esc(artAudCn(busy.aud))}看的，一般一两分钟，写好会出现在下面。</span>`;
  const own = artStr(((ART.data && ART.data.asks) || {})[aud], 3000), ask = artAsk(r, aud).trim(), diff = ask !== artAskBase(aud).trim(), usual = artAskBase(aud).trim();   // own：自己定过「平时用的那段」
  const tip = why || (!fin ? `还没有最终评估，会先按${[first && ' AI 初评', cm && '老师点评'].filter(Boolean).join('和')}来写` : artFinalOld(r, fin) ? '最终评估出完以后材料又改过，最好先重新出一次' : '');
  return `<button class="btn pri" data-act="art-out-go" ${dis || (why ? 'disabled' : '')}>${base ? '改一版' : '写一版'}</button><span class="muted small">${tip}</span>
    ${base || !(diff || own) ? '' : `<span class="art-acts" id="art-askb">${diff ? `<button class="btn sm" data-act="art-ask-back" ${dis}>${usual ? '换回平时那段' : '清空'}</button>` : ''}${diff && ask ? `<button class="btn sm" data-act="art-ask-set" ${dis}>以后给${esc(artAudCn(aud))}都用这段</button>` : ''}${own ? `<button class="btn sm" data-act="art-ask-reset" ${dis}>${ART_AUD[aud] ? '恢复系统自带的' : '不用固定的了'}</button>` : ''}</span>`}`;
}
// 写完以后，用到的材料变过没有：最终评估、初评重新出过，老师点评、评估标准、背景改过，作品页有增删
const artOutLate = (r, u) => { const t = new Date(u.started_at); return !!(artFinOk(r) || {}).rub_old || [(artFinOk(r) || {}).started_at, ...(r.runs || []).filter(x => x.stage === 'first' && x.status === 'ok').map(x => x.started_at), r.pages_at, r.mat_at].some(x => x && new Date(x) > t); };
function artOutList(r){
  const staff = artStaff(), dr = artDraft(r.id), list = artOuts(r).filter(u => u.status === 'ok' || u.status === 'failed'), dis = PEEK ? 'disabled' : '';
  return (list.some(u => u.status === 'ok' && artOutLate(r, u)) ? '<p class="muted small art-late">标着「评估有更新」的，写完以后评估、点评或者作品又改过。要按新的写，请再写一版。</p>' : '') + list.map(u => { const t = artOutText(u), ed = dr.outEd && dr.outEd.id === u.id;
    const head = `<div class="row"><span class="art-chip ${u.status === 'ok' ? 'run' : 'bad'}">${u.aud === '其他' ? '其他' : '给' + esc(u.aud)}</span><span class="muted xs">${artTime(u.done_at || u.started_at)}${u.by ? ` · ${esc(u.by)}` : ''}${u.status === 'ok' && !ed ? ` · ${t.replace(/\s/g, '').length} 字${u.edited ? ' · 自己改过' : ''}` : ''}</span>${u.status === 'ok' && artOutLate(r, u) ? '<span class="art-chip mid">评估有更新</span>' : ''}`;
    if (u.status === 'failed') return `<div class="art-out" data-id="${u.id}">${head}${staff ? `<span class="art-acts">${u.ask ? `<button class="btn sm" data-act="art-out-again" data-v="${u.id}" ${dis}>拿这段要求再试</button>` : ''}<button class="btn sm" data-act="art-out-del" data-v="${u.id}" ${dis}>删</button></span>` : ''}</div><p class="art-warn">${esc(u.error || '没有写成')}</p>${u.ask ? `<details class="art-oask"><summary>当时的要求</summary><div>${artP(u.ask)}</div></details>` : ''}</div>`;
    if (ed) return `<div class="art-out" data-id="${u.id}">${head}</div>${dr.outEd.other ? `<div class="art-ext art-other"><p class="t">别的地方刚改成这样：</p>${artExt(dr.outEd.other)}</div><p class="art-lab">你写的：</p>` : ''}<textarea id="art-out-ed" class="art-ta tall" maxlength="20000" aria-label="改文字">${esc(dr.outEd.text)}</textarea>
      <div class="row art-row"><button class="btn sm pri" data-act="art-out-save" style="margin-left:auto">保存</button><button class="btn sm" data-act="art-out-cancel">不改了</button></div></div>`;
    return `<div class="art-out" data-id="${u.id}">${head}<span class="art-acts"><button class="btn sm pri" data-act="art-out-copy" data-v="${u.id}">复制</button>${staff ? `<button class="btn sm" data-act="art-out-edit" data-v="${u.id}" ${dis}>自己改</button><button class="btn sm" data-act="art-out-base" data-v="${u.id}" ${dis}>让 AI 改</button><button class="btn sm" data-act="art-out-del" data-v="${u.id}" ${dis}>删</button>` : ''}</span></div>
      <div class="art-ext">${artExt(t)}</div>
      ${staff && u.out && artStr(u.out.note) ? `<p class="muted small art-onote"><b>AI 的说明（只有我们看得到）</b>${artP(artStr(u.out.note, 1000))}</p>` : ''}
      ${u.ask ? `<details class="art-oask"><summary>当时的要求</summary><div>${artP(u.ask)}</div></details>` : ''}</div>`; }).join('');
}
function artOutBox(r){ artBaseGone(r);
  const staff = artStaff(), aud = artAud(r), base = artBase(r), ask = artAsk(r, aud), dis = PEEK ? 'disabled' : ''; artAskKeep(r, ask);
  return `<h3>${staff ? '⑥' : '⑤'} 给别人看的文字</h3>${!staff ? '' : `
      ${base ? `<div class="art-base"><span>在「${base.aud === '其他' ? '其他' : '给' + esc(base.aud)} · ${artTime(base.done_at || base.started_at)}」那一版上改，原来的会留着</span><button class="btn sm" data-act="art-out-base" data-v="">不改了，重新写</button></div>`
      : `<div class="art-tabs art-aud" role="group" aria-label="给谁看">${Object.keys(ART_AUD).map(a => `<button type="button" class="${a === aud ? 'on' : ''}" aria-pressed="${a === aud}" data-act="art-aud" data-v="${a}">${a === '其他' ? '其他' : '给' + a}</button>`).join('')}</div>`}
      <label class="art-lab" for="art-oaskt">${base ? '想怎么改' : '我的要求（也可以直接提问）'}</label>
      <textarea id="art-oaskt" class="art-ta" maxlength="3000" placeholder="${base ? '例：再短一点；口气轻一点；第 3 页那段不要。' : aud === '其他' ? '例：给高中的班主任看，两三句话说说这个学生现在的情况。' : '想让对方知道什么、不用说什么、写多长'}" ${dis}>${esc(ask)}</textarea>
      <div class="row art-row" id="art-outgo">${artOutGo(r)}</div>`}
      <div id="art-outs">${artOutList(r)}</div>`;
}
// 只换这一块（换了给谁看、改文字、删一版）：别的地方正在打的字不动
function artOutDraw(){ const b = document.getElementById('art-s-out'); if (b && ART.cur) b.innerHTML = artOutBox(ART.cur); }
// 后台来了新的：按钮、名单换成新的；正在改的那一版不动（光标、没保存的字都留着），它上下的几版照样换
function artOutPatch(){
  const r = ART.cur, og = document.getElementById('art-outgo'), os = document.getElementById('art-outs'); if (og && artBaseGone(r)) { artOutDraw(); toast('要改的那一版已经删掉了。你写的还在框里，要重新写一版的话请补成完整的要求', true, 8000); return; }
  if (og) og.innerHTML = artOutGo(r); if (!os) return;
  const keep = document.getElementById('art-out-ed')?.closest('.art-out');
  if (!keep) { os.innerHTML = artOutList(r); return; }
  const t = document.createElement('div'); t.innerHTML = artOutList(r); const kids = [...t.children], at = kids.findIndex(x => x.dataset.id === keep.dataset.id);
  [...os.children].forEach(x => { if (x !== keep) x.remove(); });
  kids.forEach((x, i) => { if (i < at || at < 0 && x.classList.contains('art-late')) os.insertBefore(x, keep); else if (i !== at) os.append(x); });
}

/* ───────── 评估老师：开链接、把一份评估交给 TA（教务·管理） ───────── */
const artGraders = priv => (DB.people || []).filter(p => p.role === 'grader' && (p.priv == null || priv == null || !!p.priv === !!priv));
function artAssign(r){
  const gs = artGraders(r.priv).filter(p => p.active || p.id === r.grader_id); if (!gs.length) return '';
  return `<div class="art-give"><label for="art-gid">请哪位评估老师来评</label><select id="art-gid" ${PEEK ? 'disabled' : ''}><option value="">不用</option>${gs.map(p => `<option value="${p.id}" ${p.id === r.grader_id ? 'selected' : ''}>${esc(p.name)}${p.active ? '' : '（已停用）'}</option>`).join('')}</select><span class="muted xs">TA 打开自己的链接就看得到这一份（${r.student_id ? '学生名字、' : ''}作品、AI 初评、点评），看不到别的资料</span></div>`;
}
function graderModal(){
  const gs = artGraders(artBook() === 'mine' ? true : artBook() === 'K' ? false : null);
  openModal(`${mHead('评估老师')}
    <p class="muted small">给专门请来评作品的老师用。打开链接只有「作品评估」一页：自己建评估、上传整套作品集（图片或 PDF）、让 AI 评、写点评、出最终评估。学生资料、课表、工资、AI 设置都看不到；TA 做的评估，你这里都看得到。</p>
    ${gs.length ? `<div class="list">${gs.map(p => `<div class="li"><div class="grow"><b>${esc(p.name)}</b>${typeof ownerLinkTag === 'function' ? ownerLinkTag(p) : ''}${p.active ? '' : ' <span class="tag seal">已停用</span>'}<br><span class="muted xs">${seenTxt(p)}</span></div><span class="row"><button class="btn sm" data-act="copy-link" data-v="${p.key}" ${p.active ? '' : 'disabled'}>复制链接</button><button class="btn sm ${p.active ? 'danger' : ''}" data-act="art-gr-on" data-v="${p.id}" ${PEEK ? 'disabled' : ''}>${p.active ? '停用' : '恢复'}</button></span></div>`).join('')}</div>` : ''}
    <div class="row art-row"><input type="text" id="gr-name" maxlength="30" placeholder="老师的名字，例：尤老师" style="flex:1;min-width:160px" ${PEEK ? 'disabled' : ''}><button class="btn pri" data-act="art-gr-new" ${PEEK ? 'disabled' : ''}>生成链接并复制</button></div>
    <p class="muted xs">每人一条，别共用。换链接、删除在「链接与备份 › 链接与权限」。</p>`);
}
// 评估老师的整个网页：没有菜单，只有作品评估
function graderData(d){ const e = {}; ['teachers', 'students', 'courses', 'lessons', 'feedbacks', 'requests', 'plans', 'notes', 'scores', 'targets', 'reviews', 'followups', 'files', 'pay', 'people', 'changes'].forEach(k => { e[k] = []; }); return {...e, ...d}; }
function graderPage(){
  const me = ME(); document.body.classList.add('v2'); document.body.dataset.theme = 'notion'; document.title = '作品评估'; setTimeout(labelTables);
  document.getElementById('app').innerHTML = (PEEK ? `<div class="peek-bar" role="status"><span>正在用「打开看看」查看 <b>${esc(me.name)}</b> 的页面：只能看、不能改，不留登录记录。</span><button class="btn sm" data-act="peek-close">关掉这一页</button></div>` : '')
    + `<main class="gr-page"><div class="gr-top"><span class="logo" aria-hidden="true">评</span><span class="muted small">${esc(me.name)} · 有问题请联系教务</span>${typeof sgnLink === 'function' ? sgnLink('btn sm') : ''}${PEEK ? '' : '<button type="button" class="btn sm" data-act="logout" title="让这台设备忘掉你">退出</button>'}</div><div class="v2-legacy">${pgArt()}</div></main>`;
}
// 用到的标准（通用的，或这个方向 / 专业的）在评完以后改过
const artRubOld = u => u && u.rub_old ? '<p class="art-warn">评完以后，AI 设置里的评估标准（通用的那套，或者这个方向 / 专业的那套）改过。这份结果是按原来的标准评的，要按新标准请重新评一次。</p>' : '';
// 最终评估出完以后，材料有没有变过（老师点评增改删、评估标准、初评重评、作品页、这一类自带的标准）——变过就回提示的话，没变回空
function artFinalOld(r, u){
  if (!(u && u.status === 'ok')) return '';
  const lastC = (r.comments || []).map(c => c.updated_at).sort().slice(-1)[0], lastF = (r.runs || []).filter(x => x.stage === 'first').map(x => x.started_at).sort().slice(-1)[0];
  const mat = r.mat_at && new Date(r.mat_at) > new Date(u.started_at);   // 老师点评增、改、删，或者评估标准 / 背景改了
  return (mat || (lastC && new Date(lastC) > new Date(u.started_at)) ? '<p class="art-warn">出完最终评估以后，老师点评或者评估标准有改动（增、改、删都算）。下面这份是按原来的材料出的，要用新的请重新出一次。</p>' : '')
    + (lastF && new Date(lastF) > new Date(u.started_at) ? '<p class="art-warn">出完最终评估以后，初评重新评过。这份最终评估是按原来的初评出的，要用新的初评请重新出一次。</p>' : '') + artRubOld(u) + artStale(r, u);
}
// 评完以后作品又改过
const artStale = (r, u) => r.pages_at && u && u.started_at && new Date(r.pages_at) > new Date(u.started_at) ? '<p class="art-warn">评完以后作品页有增删，这份结果是按原来的页码写的。要按新的作品评，请重新评一次。</p>' : '';
function artStatus(u){
  if (u.status === 'ok') return `<span class="art-chip ok">${esc(u.pname)} 评好了</span>`;
  if (u.status === 'failed') return `<span class="art-chip bad">${esc(u.pname)} 没成功</span>`;
  return `<span class="art-chip run">${esc(u.pname)} 评估中…</span>`;
}
function artFirstBox(r){
  const staff = artStaff(), runs = (r.runs || []).filter(u => u.stage === 'first'), busy = runs.some(u => u.status === 'queued' || u.status === 'running');
  const cfg = (ART.data && ART.data.cfg) || {providers: []}, on = cfg.providers.filter(p => p.on && p.first);
  const cur = runs.find(u => u.id === ART.curTab) || runs.find(u => u.status === 'ok') || runs[0];
  const btn = !staff ? '' : `<div class="row art-row">${busy ? `<button class="btn sm" data-act="art-stop" data-v="first" ${PEEK ? 'disabled' : ''}>停止</button>`
      : `<button class="btn pri" data-act="art-run" data-v="first" ${PEEK || !r.pages.length || !on.length || artOutBusy(r) ? 'disabled' : ''}>${runs.length ? '重新初评' : '开始 AI 初评'}</button>`}
    <span class="muted small">${on.length ? `会用：${on.map(p => `${esc(p.name)}（${ART_FOCUS[p.focus] || '都做'}）`).join('、')}` : '现在没有开着的 AI 可以做初评' + (isTop() ? '，请到「AI 设置」里打开' : '，请联系教务·管理')}${!r.pages.length ? '。先上传作品' : !busy && artOutBusy(r) ? '。下面正在写给别人看的文字，等它写好' : ''}</span></div>`;
  if (!runs.length) return btn + (staff ? '' : '<p class="muted small">教务还没有让 AI 评。</p>');
  return btn + (busy ? `<p class="art-wait">${staff ? '正在初评，一般要几分钟。可以先离开，过一会儿再回来看。' : 'AI 正在评，评好以后这里会更新（要等教务那边打开过这一页）。'}</p>` : '')
    + `<div class="art-rtabs">${runs.map(u => `<button class="${cur && cur.id === u.id ? 'on' : ''}" data-act="art-rtab" data-v="${u.id}">${artStatus(u)}</button>`).join('')}</div>`
    + (cur ? `<div class="art-run">${cur.status === 'ok' ? artStale(r, cur) + artRubOld(cur) : ''}${cur.status === 'failed' ? `<p class="art-warn">${esc(cur.error || '没有评成')}</p>` : ''}
        ${staff && cur.status !== 'ok' && !busy ? `<button class="btn sm" data-act="art-run-one" data-v="${esc(cur.provider)}" ${PEEK ? 'disabled' : ''}>只让 ${esc(cur.pname)} 再评一次</button>` : ''}
        ${cur.status === 'ok' ? artFirstView(cur) + artFoot(cur) : ''}</div>` : '');
}
const artFoot = u => `<p class="muted xs art-foot">${artTime(u.done_at || u.started_at)} · 评了 ${u.pages} 页${u.model ? ` · ${esc(u.model)}` : ''}${u.in_tok ? ` · 用量 ${Math.round(u.in_tok / 1000)}k 进 / ${Math.round(u.out_tok / 1000)}k 出` : ''}
  <button class="btn sm" data-act="art-copy" data-v="${u.id}">复制成文字</button></p>`;
const artPgLink = n0 => { const n = artInt(n0, 0, 999); return n > 0 ? `<button class="art-pn" data-act="art-page" data-v="${n}">第 ${n} 页</button>` : '<span class="muted">整本</span>'; };
const artSevCls = s => s === '高' ? 'bad' : s === '低' ? '' : 'mid';
const artScores = a => (a || []).length ? `<div class="art-scores">${a.map(x => `<div><span>${esc(x.dim)}</span><i><b style="width:${artInt(x.score, 0, 10) * 10}%"></b></i><strong>${artInt(x.score, 0, 10)}</strong><small>${esc(x.why || '')}</small></div>`).join('')}</div>` : '';
const artUl = (t, a, ol) => (a || []).length ? `<h4>${t}</h4><${ol ? 'ol' : 'ul'} class="art-ul">${a.map(x => `<li>${artP(x)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>` : '';
// 给别人看的文字：【…】单独一行的当小标题，「▪」开头的一行是一组作品的标题，其余是正文
const artExt = t => String(t || '').split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => { const m = /^【([^【】]{1,40})】$/.exec(l);
  return m ? `<h5>${esc(m[1])}</h5>` : /^▪ /.test(l) ? `<p class="t">${esc(l.slice(2))}</p>` : `<p>${esc(l)}</p>`; }).join('');
const artText = (t, s) => s ? `<h4>${t}</h4><p>${artP(s)}</p>` : '';
const artItems = (a, final) => (a || []).length ? `<h4>问题清单（${a.length} 条，风险高的在前）</h4><div class="art-items">${a.map(x => `<div class="art-it"><div class="row">${artPgLink(x.page)}${x.where ? `<span class="muted small">${esc(x.where)}</span>` : ''}
    <span class="art-chip ${artSevCls(x.severity)}">风险${esc(x.severity)}</span>${final ? `${x.check ? `<span class="art-chip ${x.check === '存疑' ? 'mid' : 'ok'}">${esc(x.check)}</span>` : ''}${x.from ? `<span class="muted xs">${esc(x.from)}</span>` : ''}` : ''}</div>
    <p>${artP(x.problem)}</p>${x.fix ? `<p class="art-fix"><b>怎么改</b>${artP(x.fix)}</p>` : ''}</div>`).join('')}</div>` : '';
const artQa = a => (a || []).length ? `<h4>面试准备</h4><div class="art-qa">${a.map(x => `<div><b>${esc(x.q)}</b>${x.hint ? `<p>${artP(x.hint)}</p>` : ''}</div>`).join('')}</div>` : '';
function artFirstView(u){
  const o = artNorm(u.out);
  if (!o) return `<p class="muted small">这一家没有按固定的格式写，下面是它原样回的：</p><pre class="art-raw">${esc(u.raw || '')}</pre>`;
  return artText('总评', o.overview) + (o.level ? `<p class="art-level">${artP(o.level)}</p>` : '') + artScores(o.scores) + artUl('最要紧的问题', o.top3, true) + artItems(o.items)
    + (o.strengths.length ? `<h4>优点</h4><ul class="art-ul">${o.strengths.map(x => `<li>${x.page > 0 ? artPgLink(x.page) + ' ' : ''}${artP(x.what)}</li>`).join('')}</ul>` : '')
    + artText('各件作品水平是否一致（手绘和板绘）', o.consistency) + artText('作品的真实性', o.authenticity) + artUl('最该改的几件事', o.todo, true) + artQa(o.interview) + artUl('看不清、拿不准的', o.unsure);
}
function artFinalBox(r){
  const staff = artStaff(), u0 = (r.runs || []).filter(x => x.stage === 'final').slice(-1)[0], busy = u0 && (u0.status === 'queued' || u0.status === 'running'), u = artFinOk(r) || u0, prev = u && u !== u0;   // prev：新的还没出来（或者没出成），下面先放着原来那份
  const firstOk = (r.runs || []).some(x => x.stage === 'first' && x.status === 'ok'), firstBusy = (r.runs || []).some(x => x.stage === 'first' && (x.status === 'queued' || x.status === 'running'));
  const cfg = (ART.data && ART.data.cfg) || {providers: []}, on = cfg.providers.find(p => p.on && p.final), outBusy = artOutBusy(r), can = !firstBusy && !outBusy && on;
  const old = busy ? '' : artFinalOld(r, u);
  const btn = !staff ? '' : `<div class="row art-row">${busy ? `<button class="btn sm" data-act="art-stop" data-v="final" ${PEEK ? 'disabled' : ''}>停止</button>`
      : `<button class="btn pri" data-act="art-run" data-v="final" ${PEEK || !can ? 'disabled' : ''}>${u ? '重新出最终评估' : '出最终评估'}</button>`}
    <span class="muted small">${!on ? '现在没有开着的 AI 可以做最终评估' + (isTop() ? '，请到「AI 设置」里打开' : '') : firstBusy ? '初评还在评，等它评完' : outBusy ? '下面正在写给别人看的文字，等它写好' : !(firstOk || (r.comments || []).length) ? '先让 AI 初评，或者先写一条老师点评' : u && u.status === 'ok' ? '想改哪里，写在上面的「老师点评」里，再点这个按钮，会照着改' : `由 ${esc(on.name)} 对着作品把初评核对一遍，再和老师点评合起来`}</span></div>`;
  if (!u) return btn + (staff ? '' : '<p class="muted small">还没有最终评估。</p>');
  const top = btn + (busy ? `<p class="art-wait">正在出最终评估，一般要几分钟。可以先离开，过一会儿再回来看。${prev ? '下面是原来那一份，新的出来以后会换掉。' : ''}</p>` : u0.status === 'failed' ? `<p class="art-warn">${esc(u0.error || '没有评成')}${prev ? '。下面还是原来那一份' : ''}</p>` : '');
  if (u.status !== 'ok') return top;
  const o = artNorm(u.out);
  if (!o) return top + old + `<p class="muted small">AI 没有按固定的格式写，下面是它原样回的：</p><pre class="art-raw">${esc(String(u.raw || ''))}</pre>` + artFoot(u);
  return top + old + artText('总评', o.summary) + artScores(o.scores) + artUl('最要紧的问题', o.top3, true) + artItems(o.items, true) + artUl('优点', o.strengths.map(x => x.what))
    + artText('老师点评怎么用的', o.teacher) + artUl('最该改的几件事', o.todo, true) + artQa(o.interview) + artUl('初评里核对后没采用的', o.dropped)
    + (o.external ? `<h4>给学生和家长看的版本（以前出的）<button class="btn sm" data-act="art-copy-ext">复制</button></h4><div class="art-ext">${artExt(o.external)}</div>` : '') + artFoot(u);
}
// 复制成文字（贴进微信、文档）
function artAsText(u){
  const o = artNorm(u.out); if (!o) return String(u.raw || '');
  const L = [], sec = (t, a) => { if (a && a.length) L.push('', `【${t}】`, ...a); };
  const items = (o.items || []).map(x => `· ${x.page > 0 ? `第 ${x.page} 页` : '整本'}${x.where ? '（' + x.where + '）' : ''}［风险${x.severity}${x.check ? '・' + x.check : ''}］${x.problem}${x.fix ? '　→ ' + x.fix : ''}`);
  L.push('【总评】', o.summary || o.overview || ''); if (o.level) L.push(o.level);
  sec('打分', (o.scores || []).map(x => `· ${x.dim}：${x.score} 分　${x.why || ''}`)); sec('最要紧的问题', (o.top3 || []).map((x, i) => `${i + 1}. ${x}`)); sec('问题清单', items);
  sec('优点', o.strengths.map(x => `· ${(x.page > 0 ? `第 ${x.page} 页：` : '') + x.what}`));
  if (o.consistency) sec('各件作品水平是否一致', [o.consistency]); if (o.authenticity) sec('作品的真实性', [o.authenticity]); if (o.teacher) sec('老师点评怎么用的', [o.teacher]);
  sec('最该改的几件事', (o.todo || []).map((x, i) => `${i + 1}. ${x}`)); sec('面试准备', (o.interview || []).map(x => `· ${x.q}${x.hint ? '\n  ' + x.hint : ''}`));
  sec('看不清、拿不准的', (o.unsure || []).map(x => '· ' + x)); sec('初评里没采用的', (o.dropped || []).map(x => '· ' + x));
  if (o.external) sec('给学生和家长看的版本', [o.external]);
  return L.join('\n').trim();
}
// 复制最终评估以前：重新读一遍这份评估。已经重新出过 → 不复制、让人看新的；材料变过（别人刚改了点评、改了标准）→ 把提示显示出来，问一句还要不要复制旧的
async function artFinalFresh(runId){
  const cur = ART.cur, sq = artSeq(); if (!cur) return false;
  let n = null;
  try { n = await rpc('art_get', {rid: cur.id}); }
  catch(e) {
    // 真的没连上：页面上还开着同一份、没切过账本，才照常复制页面上这一份（等的这一会儿已经离开了就不复制）
    if (String(e && e.message) === '网络不太稳定，没连上，请稍后再试') return !!(ART.cur && ART.cur.id === cur.id && ART.view === 'detail' && sq === artSeq());
    // 数据库明确说不行（这份评估已经被删掉了、或者不在你的范围里了）：不复制，页面上这一份也撤掉
    if (ART.cur && ART.cur.id === cur.id) { clearTimeout(ART.timer); ART.timer = 0; ART.cur = null; ART.view = 'list'; render(); artLoad().then(() => { if (ART.view === 'list') render(); }); }
    toast(e.message, true, 6000); return false;
  }
  if (!ART.cur || ART.cur.id !== cur.id || ART.view !== 'detail' || sq !== artSeq() || !artBookOk(n.priv)) return false;
  const u = artFinOk(n);
  ART.cur = n; render(); artWatch();   // 整页重画：老师点评那一块也换成最新的（这时候人在点按钮，不在打字；没保存的字有草稿留着）
  if (!u || u.id !== runId || u.status !== 'ok') { toast('最终评估已经重新出过（或者正在重新出），请看页面上最新的', true, 6000); return false; }
  return !artFinalOld(n, u) || confirm('这份最终评估出完以后，材料又有改动（老师点评、评估标准、初评或者作品）。页面上已经标出来了。还要复制这份旧的吗？');
}
async function artCopy(t){ try { await navigator.clipboard.writeText(t); toast('已复制'); } catch(e) { toast('这个浏览器不让直接复制，请手动选中文字再复制', true); } }

/* ───────── 弹窗：新建 / 修改、看大图 ───────── */
function artForm(r){
  const lv = (r && r.level) || '学部', subs = artGradSubs(), f = (r && r.field) || '', other = lv === '大学院' && f && !subs.includes(f);
  const ss = DB.students.filter(s => s.active !== false || (r && r.student_id === s.id));
  openModal(mHead(r ? '修改评估的信息' : '新建评估') + `<div class="art-form">
    ${artG() ? '<input type="hidden" id="af-sid" value="">' : `<label>学生<select id="af-sid"><option value="">不选学生（还没签约的、只是看一份作品）</option>${ss.map(s => `<option value="${s.id}" ${r && r.student_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`}
    <label id="af-who-l" ${r && r.student_id ? 'hidden' : ''}>称呼（自己认得出就行，不会发给 AI）<input type="text" id="af-who" maxlength="40" value="${esc((r && r.who) || '')}" placeholder="例：咨询的同学 A"></label>
    <div class="art-seg" role="group" aria-label="学部还是大学院">${['学部', '大学院'].map(x => `<button type="button" class="${lv === x ? 'on' : ''}" data-act="af-level" data-v="${x}">${x}</button>`).join('')}</div>
    <input type="hidden" id="af-level" value="${lv}">
    <label>方向<select id="af-field">${(lv === '学部' ? ART_FIELDS : [...subs, '其他（自己写）']).map(x => `<option ${x === f || (other && x === '其他（自己写）') ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
    <label id="af-other-l" ${other ? '' : 'hidden'}>专业方向<input type="text" id="af-other" maxlength="40" value="${other ? esc(f) : ''}" placeholder="例：先端艺术表现"></label>
    <label>目标学校、专业（可以不写）<input type="text" id="af-target" maxlength="200" value="${esc((r && r.target) || '')}" placeholder="例：多摩美术大学 グラフィックデザイン学科"></label>
    <label>背景说明（可以不写；会发给 AI，请不要写姓名）<textarea id="af-note" maxlength="2000" placeholder="例：高三，学画两年；这是出愿前的第二版作品集。">${esc((r && r.note) || '')}</textarea></label>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-act="close">取消</button><button class="btn pri" data-act="af-save" data-v="${r ? r.id : ''}">${r ? '保存' : '建好，去上传作品'}</button></div></div>`);
}
function artLight(no){
  const r = ART.cur; if (!r) return;
  const i = r.pages.findIndex(g => g.no === +no); if (i < 0) { toast(`这份评估里没有第 ${no} 页`, true); return; }
  const g = r.pages[i], staff = artStaff() && artOwn(r) && !PEEK;
  openModal(mHead(`第 ${g.no} 页 / 共 ${r.pages.length} 页`) + `<div class="art-light"><img src="${artUrl(g.path)}" alt="第 ${g.no} 页">
    <div class="row" style="justify-content:center">${i > 0 ? `<button class="btn sm" data-act="art-page" data-v="${r.pages[i - 1].no}">‹ 上一页</button>` : ''}${i < r.pages.length - 1 ? `<button class="btn sm" data-act="art-page" data-v="${r.pages[i + 1].no}">下一页 ›</button>` : ''}
      ${staff && i > 0 ? `<button class="btn sm" data-act="art-move" data-v="${g.id}|-1">往前挪一页</button>` : ''}${staff && i < r.pages.length - 1 ? `<button class="btn sm" data-act="art-move" data-v="${g.id}|1">往后挪一页</button>` : ''}
      <a class="btn sm" href="${artUrl(g.path)}" target="_blank" rel="noopener">看原图</a></div></div>`, 'xl');
}

/* ───────── 上传：图片压成 JPG；PDF 在浏览器里拆成一页一张图 ───────── */
const ART_EDGE = 1800;   // 长边最多这么多像素（看形准、透视够用，三家 AI 也都收）
function artCanvasBlob(c){ return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('这张图转不了格式')), 'image/jpeg', 0.86)); }
async function artImage(file){
  let bmp;
  try { bmp = await createImageBitmap(file); } catch(e) { throw new Error(`「${file.name}」这个浏览器读不了（比如 HEIC 照片），请换成 JPG 或 PNG 再传`); }
  const k = Math.min(1, ART_EDGE / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return {blob: await artCanvasBlob(c), w: c.width, h: c.height};
}
let ART_PDFJS = null;
async function artPdfLib(){
  if (ART_PDFJS) return ART_PDFJS;
  const base = new URL('lib/pdfjs/', location.href).href;
  let lib;
  try { lib = await import(base + 'pdf.min.js'); } catch(e) { throw new Error('读 PDF 的部件没加载出来（网络不太稳定），请刷新后再试；或者先把 PDF 导成图片再传'); }
  lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
  return ART_PDFJS = {lib, base};
}
// 一页一页画出来，每画好一页就交给 each（传上去），不把整本都留在内存里
async function artPdf(file, room, each){
  if (file.size > 300 * 1024 * 1024) throw new Error(`「${file.name}」有 ${Math.round(file.size / 1048576)}MB，太大了（最多 300MB），请拆成几份，或者先导成图片再传`);
  const {lib, base} = await artPdfLib();
  let doc;
  try { doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer()), cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', iccUrl: base + 'iccs/'}).promise; }
  catch(e) { throw new Error(`「${file.name}」${/password/i.test(String(e && (e.name + e.message))) ? '有密码，请先去掉密码再传' : '打不开，可能文件坏了；可以先导成图片再传'}`); }
  const n = doc.numPages;
  if (n > room) { try { doc.destroy(); } catch(e) {} throw new Error(`「${file.name}」有 ${n} 页，这份评估还能放 ${room} 页（一份最多 150 页）。请拆开，或者先删掉一些页`); }
  try {
    for (let i = 1; i <= n; i++){
      const page = await doc.getPage(i), v0 = page.getViewport({scale: 1}), k = Math.min(4, ART_EDGE / Math.max(v0.width, v0.height)), vp = page.getViewport({scale: k});
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      await page.render({canvasContext: x, canvas: c, viewport: vp}).promise;
      await each({blob: await artCanvasBlob(c), w: c.width, h: c.height}, `${file.name.replace(/\.pdf$/i, '')} 第 ${i} 页`, i, n);
      page.cleanup(); c.width = c.height = 0;
    }
  } finally { try { doc.destroy(); } catch(e) {} }
}
async function artPut(path, blob){
  let r;
  try { r = await fetch(`${SB_URL}/storage/v1/object/files/${path}`, {method: 'POST', headers: {apikey: SB_KEY, 'Content-Type': 'image/jpeg', 'x-upsert': 'false'}, body: blob}); }
  catch(e) { throw new Error('没传上去，网络不太稳定'); }
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch(e) {} throw new Error('上传没成功' + (m ? `（${m}）` : '')); }
}
async function artUpload(files){
  const r = ART.cur; if (!r || ART.upBusy) return;
  ART.upBusy = true; artTouch(); document.body.classList.add('busy');
  const say = t => { ART.up = t; const el = document.getElementById('art-up'); if (el) el.textContent = t; };
  const list = [...files].sort((a, b) => a.name.localeCompare(b.name, 'zh', {numeric: true}));
  let no = r.pages.reduce((m, g) => Math.max(m, g.no), 0), done = 0; const fails = [], rid = r.id;
  const one = async (img, name) => { const pno = ++no; const path = await rpc('art_ticket', {rid, ext: 'jpg'}); await artPut(path, img.blob); await rpc('art_page_done', {fpath: path, fname: name, pno, pw: img.w, ph: img.h}); done++; };
  try {
    for (const f of list){
      const room = 150 - r.pages.length - done;
      if (room <= 0) { fails.push(`「${f.name}」没传：已经到 150 页了`); continue; }
      try {
        if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { let at = 0, all = 0;
          try { await artPdf(f, room, async (img, name, i, n) => { all = n; say(`正在处理「${f.name}」：第 ${i} / ${n} 页…`); await one(img, name); at = i; }); }
          catch(e) { throw at ? new Error(`「${f.name}」传到第 ${at + 1} 页（共 ${all} 页）时出错了：${e.message}。前 ${at} 页已经传上，剩下的请另存成一份 PDF 再传，不要整本重传`) : e; } }
        else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name)) { say(`正在上传「${f.name}」…（已传 ${done} 页）`); await one(await artImage(f), f.name); }
        else fails.push(`「${f.name}」不是图片也不是 PDF`);
      } catch(e) { fails.push(e.message); if (/网络/.test(e.message)) { const left = list.length - list.indexOf(f) - 1; if (left) fails.push(`后面 ${left} 个文件先没有传`); break; } }   // 断网了：后面的不用一个一个再试
    }
    try { if (done) await rpc('art_page_order', {rid, ids: null}); } catch(e) {}
  } finally { ART.upBusy = false; document.body.classList.remove('busy'); say(''); }
  if (done || !fails.length) await artOpen(rid, true);
  render();
  if (fails.length) toast(`传上了 ${done} 页；没传上的：${fails.join('；')}`, true, 12000); else toast(`传好了，共 ${done} 页`);
}

/* ───────── AI 设置（教务·管理） ───────── */
function artSet(){
  const d = ART.data, own = typeof ownerUI === 'function' ? ownerUI() : !!ME().owner;   // 总管理停在 Project K 视图时，和教务·管理看到的一样
  if (!ART.set) ART.set = JSON.parse(JSON.stringify(d.cfg || {providers: []}));
  const c = ART.set, rub = (d.rubrics || {})[ART.setKey] || {text: '', custom: false};
  // 能选的：学部通用＋五类；大学院通用＋各专业（院校库那份专业清单，加上已经单独写过的）；学生看画
  const subs = [...new Set([...artGradSubs().map(x => '大学院/' + x), ...Object.keys(ART.draft.rubs || {}).filter(artRubSub), ...(artRubSub(ART.setKey) ? [ART.setKey] : [])])];   // 写到一半还没保存的新专业也留在下拉里
  const rk = {ug: ['学部', ...ART_FIELDS.map(x => '学部/' + x)], gr: ['大学院', ...subs], other: ['quick']};
  const ck = (i, f, lab) => `<label class="art-ck"><input type="checkbox" data-art-p="${i}" data-f="${f}" ${c.providers[i][f] ? 'checked' : ''} ${PEEK ? 'disabled' : ''}>${lab}</label>`;
  return `<div class="art-top"><button class="btn sm" data-act="art-back">‹ 返回</button><h2 class="art-h">AI 设置</h2></div>
    <section class="card art-sec"><h3>用哪几家 AI</h3>
      <p class="muted small">哪家的额度用完了，把它的开关关掉就行，别的几家照常用。「最终评估、给别人看的文字」「学生看画」用的是勾了的第一家（从上往下数）；外部链接用哪一家，在「外部链接」的设置里选。${own ? '' : '加一家、换型号请联系系统负责人。'}</p>
      <div class="art-provs">${c.providers.map((p, i) => `<div class="art-prov ${p.on ? '' : 'off'}">
        <div class="row"><label class="art-sw"><input type="checkbox" data-art-p="${i}" data-f="on" ${p.on ? 'checked' : ''} ${PEEK ? 'disabled' : ''}><span></span></label>
          ${own ? `<input type="text" class="art-in" data-art-p="${i}" data-f="name" value="${esc(p.name)}" maxlength="20" aria-label="名字">` : `<b>${esc(p.name)}</b>`}
          <span class="muted xs">${ART_KIND_CN[p.kind] || esc(p.kind)}</span>
          ${own ? `<input type="text" class="art-in wide" data-art-p="${i}" data-f="model" value="${esc(p.model)}" maxlength="80" aria-label="型号">` : `<span class="muted small">${esc(p.model)}</span>`}
          <span style="margin-left:auto" class="row">${own ? `<button class="btn sm" data-act="art-p-up" data-v="${i}" ${i ? '' : 'disabled'} aria-label="往上挪">↑</button><button class="btn sm" data-act="art-p-del" data-v="${i}">删</button>` : ''}
            <button class="btn sm" data-act="art-test" data-v="${esc(p.id)}" ${PEEK ? 'disabled' : ''}>测试</button></span></div>
        <div class="row art-use">${ck(i, 'first', '初评')}<select data-art-p="${i}" data-f="focus" aria-label="初评侧重" ${PEEK ? 'disabled' : ''}>${Object.entries(ART_FOCUS).map(([k, t]) => `<option value="${k}" ${p.focus === k ? 'selected' : ''}>侧重：${t}</option>`).join('')}</select>
          ${ck(i, 'final', '最终评估、给别人看的文字')}${ck(i, 'quick', '学生看画')}
          ${own ? `<select data-art-p="${i}" data-f="effort" aria-label="想得多深">${Object.entries(ART_EFFORT).map(([k, t]) => `<option value="${k}" ${(p.effort || 'high') === k ? 'selected' : ''}>想得${t}</option>`).join('')}</select>` : ''}</div>
        ${own && p.kind === 'compat' ? `<div class="row art-use"><input type="text" class="art-in wide" data-art-p="${i}" data-f="base_url" value="${esc(p.base_url || '')}" placeholder="接口地址 https://…/v1" maxlength="200"><input type="text" class="art-in" data-art-p="${i}" data-f="key_env" value="${esc(p.key_env || '')}" placeholder="密钥名字 XXX_API_KEY" maxlength="48"></div>` : ''}
        <div class="art-test muted xs" id="art-test-${esc(p.id)}"></div></div>`).join('') || '<p class="muted">还没有 AI。</p>'}</div>
      ${own ? `<div class="row art-row"><span class="muted small">加一家：</span>${Object.entries(ART_KIND_CN).map(([k, t]) => `<button class="btn sm" data-act="art-p-add" data-v="${k}">${t}</button>`).join('')}</div>
        <p class="muted xs">钥匙不在这里填：到 Supabase 的 Edge Functions → Secrets 里加 GEMINI_API_KEY、OPENAI_API_KEY、ANTHROPIC_API_KEY；别家的用上面写的密钥名字。加好以后点「测试」。</p>` : ''}
      <h4>每天的上限（填 0 是不限）</h4>
      <div class="art-lims"><label>学生看画：每人每天<input type="number" min="0" max="100000" data-art-l="quick_limit" value="${+c.quick_limit || 0}" ${PEEK ? 'disabled' : ''}>张</label>
        <label>学生看画：所有学生合起来每天最多试<input type="number" min="0" max="100000" data-art-l="quick_cap" value="${+c.quick_cap || 0}" ${PEEK ? 'disabled' : ''}>次（保险用，没看成的也算，防止出错时一直跑）</label>
        <label>作品评估：每位教务每天（写给别人看的文字另算同样次数）<input type="number" min="0" max="100000" data-art-l="review_cap" value="${+c.review_cap || 0}" ${PEEK ? 'disabled' : ''}>次</label></div>
      <div class="row" style="justify-content:flex-end"><button class="btn pri" data-act="art-set-save" ${PEEK ? 'disabled' : ''}>保存设置</button></div></section>
    <section class="card art-sec"><h3>评估标准</h3><p class="muted small">AI 评的时候用两层：先是「通用」的那一套，再加上这个方向（学部）或这个专业（大学院）自己的那一套。大学院的专业没单独写的，只用通用的。每份评估里还可以另外手写「这次特别要看什么」（比如某所学校特别看重的）。</p>
      <div class="row art-row"><select id="art-rk">${[['学部', rk.ug], ['大学院', rk.gr], ['学生', rk.other]].map(([g, ks]) => `<optgroup label="${g}">${ks.map(k => `<option value="${esc(k)}" ${k === ART.setKey ? 'selected' : ''}>${esc(artRubName(k))}${(d.rubrics || {})[k] && d.rubrics[k].custom ? (artRubSub(k) ? '（已写）' : '（改过）') : ''}${artRubDraft(k) !== undefined && artRubDraft(k) !== ((d.rubrics || {})[k] || {text: ''}).text ? '（没保存）' : ''}</option>`).join('')}${g === '大学院' ? '<option value="__new">＋ 给别的专业写一套…</option>' : ''}</optgroup>`).join('')}</select></div>
      <textarea id="art-rub" class="art-ta tall" maxlength="4000" placeholder="${artRubSub(ART.setKey) ? '这个专业还没有单独的标准，评的时候只用「大学院 · 通用」。在这里写了，就会加在通用标准后面一起用。' : ''}" ${PEEK ? 'disabled' : ''}>${esc(artRubDraft() !== undefined ? artRubDraft() : rub.text)}</textarea>
      <div class="row" style="justify-content:flex-end">${rub.custom ? `<button class="btn" data-act="art-rub-reset" ${PEEK ? 'disabled' : ''}>${artRubSub(ART.setKey) ? '清空这个专业的' : '恢复自带的'}</button>` : ''}<button class="btn pri" data-act="art-rub-save" ${PEEK ? 'disabled' : ''}>保存这一套标准</button></div></section>
    ${!d.usage ? '' : `<section class="card art-sec"><h3>最近 30 天用了多少</h3>${d.usage.length ? `<table class="rt"><thead><tr><th>哪一家</th><th>次数</th><th>读进去</th><th>写出来</th></tr></thead><tbody>${d.usage.map(u => `<tr><td>${esc(u.pname || '—')}</td><td>${u.n}</td><td>${Math.round(u.in_tok / 1000)}k</td><td>${Math.round(u.out_tok / 1000)}k</td></tr>`).join('')}</tbody></table>
      <p class="muted xs">单位是 token（大约 1k ≈ 500～700 个汉字，一页作品图约 1k～2k）。只算现在还留着的评估和看画记录（删掉的不算）；花了多少钱以各家后台的账单为准。</p>` : '<p class="muted small">还没有用过。</p>'}</section>`}`;
}
function artSetRead(){
  const c = ART.set; if (!c) return;
  document.querySelectorAll('[data-art-p]').forEach(el => { const p = c.providers[+el.dataset.artP]; if (!p) return; p[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
  document.querySelectorAll('[data-art-l]').forEach(el => { c[el.dataset.artL] = Math.max(0, Math.round(+el.value || 0)); });
}

/* ───────── 学生的 AI 看画：教务、任课老师看 ───────── */
function artQuickAdmin(){
  const me = ME(), ss = DB.students.filter(s => s.active !== false && (me.role !== 'teacher' || DB.courses.some(c => c.student_id === s.id && c.teacher_id === me.teacher_id && c.active !== false)));
  const d = ART.qdata;
  return `<div class="row art-row"><select id="art-qsid"><option value="">选一位学生…</option>${ss.map(s => `<option value="${s.id}" ${ART.qsid === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      ${d ? `<span class="muted small">${d.agreed ? `今天看了 ${d.used} 张${d.limit ? ' / 每天最多 ' + d.limit + ' 张' : ''}` : '这位学生还没有用过（没点过同意）'}</span>` : ''}</div>
    ${!ART.qsid ? '<div class="empty">学生自己传画让 AI 看的记录在这里。选一位学生看看。</div>' : !d ? '<div class="empty">正在读取…</div>' : d.items.length ? d.items.map(q => artQuickItem(q, true)).join('') : '<div class="empty">这位学生还没有传过画。</div>'}`;
}
function artQuickItem(q, adminSide, big){   // big：刚看完的那一张，画放大、点评接在下面
  const o = artNorm(q.out), can = !PEEK && (adminSide ? artStaff() : true);
  return `<article class="card art-q ${big ? 'big' : ''}"><a class="art-qimg" href="${esc(artUrl(q.path))}" target="_blank" rel="noopener"><img src="${esc(artUrl(q.path))}" alt="传的画" loading="lazy"></a>
    <div class="art-qbody"><div class="row">${adminSide === 'guest' ? `<b>${esc(q.who || '（没写称呼）')}</b>` : ''}${q.kind ? `<span class="art-chip">${esc(q.kind)}</span>` : ''}<span class="muted xs">${artTime(q.created_at)}${adminSide && q.pname ? ' · ' + esc(q.pname) : ''}</span>
        ${can && !(adminSide === 'guest' && q.status === 'running') ? `<button class="btn sm" style="margin-left:auto" data-act="${adminSide === 'guest' ? 'art-gl-item-del' : 'aq-del'}" data-v="${q.id}">删除</button>` : ''}</div>
      ${q.ask ? `<p class="art-ask"><span class="muted">想问</span>${artP(q.ask)}</p>` : ''}
      ${q.status === 'running' ? '<p class="art-wait">AI 正在看这张画，大约半分钟到一分钟…</p>'
        : q.status === 'failed' ? `<p class="art-warn">${esc(q.error || 'AI 这次没有看成')}</p>${adminSide && q.detail ? `<p class="muted xs">${esc(q.detail)}</p>` : ''}${!adminSide && !PEEK && ART.sq && ART.sq.on && !sArtFull() ? `<button class="btn sm pri" data-act="aq-retry" data-v="${q.id}" ${ART.sqBusy ? 'disabled' : ''}>再试一次</button>` : ''}`
        : o ? `${o.overall ? `<p>${artP(o.overall)}</p>` : ''}${artUl('做得好的地方', o.good)}${(o.problems || []).length ? `<h4>可以改的地方</h4><div class="art-items">${o.problems.map(x => `<div class="art-it">${x.where ? `<b>${esc(x.where)}</b>` : ''}<p>${artP(x.what)}</p>${x.fix ? `<p class="art-fix"><b>怎么改</b>${artP(x.fix)}</p>` : ''}</div>`).join('')}</div>` : ''}${artUl('接下来可以练', o.next)}${o.unsureText ? `<p class="muted small">${artP(o.unsureText)}</p>` : ''}`
        : `<pre class="art-raw">${esc(String(q.raw || ''))}</pre>`}</div></article>`;
}

/* ───────── 外部链接：给没有账号的人用的 AI 看画（教务·管理） ───────── */
const artGuestUrl = tok => new URL('ai.html?g=' + tok, location.href).href;
const artDayCn = s => { const [y, m, d] = String(s).split('-').map(Number), now = new Date().getFullYear(); return `${y === now ? '' : y + ' 年 '}${m} 月 ${d} 日`; };
function artLinksLoad(){
  if (ART.glp) return ART.glp;
  const sq = artSeq();
  const p = ART.glp = (async () => {
    let d = null, err = '';
    try { d = await rpc('guest_links'); } catch(e) { err = e.message; }
    if (ART.glp === p) ART.glp = null;
    if (sq !== artSeq()) return;   // 读的时候切了账本：这一份不要了
    if (d) { d.links = d.links.filter(l => artBookOk(l.priv)); ART.gl = d; ART.glErr = ''; if (d.trash && !PEEK) artGuestClean(); } else ART.glErr = err;
  })();
  return p;
}
const artGuestClean = () => { artFn({kind: 'gclean'}).catch(() => {}); };   // 记录删掉以后，让小程序把图片文件也删掉（没删成的下次再删，不用等）
async function artLinkItems(id){   // 打开某个链接的记录
  const sq = artSeq(); let d = null, er = '';
  try { d = await rpc('guest_items', {lid: id}); } catch(e) { er = e.message; }
  if (ART.glOpen !== id || sq !== artSeq()) return;
  if (d) ART.glItems = d; else { toast(er, true); ART.glOpen = ''; ART.glItems = null; }
}
// 这个链接现在是什么状态
const artLinkState = l => !l.active ? ['已停掉', 'bad'] : l.expired ? ['过期了', ''] : l.used >= l.max_n ? ['用完了', 'mid'] : l.dead ? ['没看成的次数太多，停了', 'bad'] : !ART.gl.cfg.on ? ['没有开放', 'mid'] : ART.gl.cfg.full || l.up ? ['今天次数用完了', 'mid'] : ['能用', 'ok'];
const artWhole = id => { const s = (document.getElementById(id) || {}).value || ''; return /^\d{1,6}$/.test(s.trim()) ? +s : null; };   // 只收整数：0.4 不能变成 0（0 是不限）
// 「也能查院校库」这一项：改链接时没动过就不提交（空着＝数据库里是什么样就什么样），免得把别人刚改的又改回去
const artLibVal = () => { const c = document.getElementById('gl-lib'); return c.dataset.was !== '' && !!+c.dataset.was === c.checked ? null : c.checked; };
const artLinkOf = id => ((ART.gl && ART.gl.links) || []).find(x => x.id === id);
// 外部链接自己的设置：用哪一家、每天合起来几次、看画标准。写到一半的留着（ART.draft.gl），重画不丢
function artLinkSet(off){
  const c = {...ART.gl.cfg, ...(ART.draft.gl || {})};
  return `<section class="card art-sec art-glset"><h3>外部链接的设置</h3>
      <div class="art-lims"><label>用哪一家 AI<select id="gl-prov" ${off}><option value="">不开放</option>${ART.gl.provs.map(p => `<option value="${esc(p.id)}" ${c.provider === p.id ? 'selected' : ''}>${esc(p.name)}${p.on ? '' : '（在「AI 设置」里关着）'}</option>`).join('')}</select></label>
        <label>所有链接合起来，每天最多<input type="number" id="gl-cap" min="0" max="100000" value="${esc(c.cap)}" ${off}>次（没看成的也算；0 是不限）</label></div>
      <label class="art-lab" for="gl-rub">看画标准。外面的人有可能从 AI 嘴里套出这一段，请不要写内部的要点；老师写的评估标准不会用在这里。</label>
      <textarea id="gl-rub" class="art-ta" maxlength="4000" ${off}>${esc(c.rubric)}</textarea>
      <div class="row" style="justify-content:flex-end">${ART.gl.cfg.custom ? `<button class="btn" data-act="art-gl-rub0" ${off}>恢复自带的标准</button>` : ''}<button class="btn pri" data-act="art-gl-setsave" ${off}>保存</button></div></section>`;
}
function artLinks(){
  if (!ART.gl) { if (!ART.glErr && !ART.glp) artLinksLoad().then(() => render());
    return `<div class="empty">${ART.glErr ? `${esc(ART.glErr)}<br><button class="btn sm" data-act="art-gl-reload">再读一次</button>` : '正在读取…'}</div>`; }
  const off = PEEK ? 'disabled' : '';
  return `<div class="row art-row"><span class="muted small">发给没有账号的人：对方点开链接就能传画，AI 当场点评；勾了「也能查院校库」的还能查学校。</span>
      <span style="margin-left:auto" class="row"><button class="btn sm" data-act="art-gl-reload">刷新</button><button class="btn sm" data-act="art-gl-set" aria-expanded="${ART.glSet}">设置</button><button class="btn sm pri" data-act="art-gl-new" ${off}>发一个链接</button></span></div>
    ${ART.gl.cfg.on ? '' : '<p class="art-warn">现在没有开放：对方点开会看到「暂时没有开放」。请点「设置」选一家 AI（那一家在「AI 设置」里也要开着）。</p>'}
    ${ART.gl.cfg.on && ART.gl.cfg.full ? `<p class="art-warn">24 小时里所有链接合起来已经到 ${+ART.gl.cfg.cap} 次的上限，对方要过几个小时才能接着用。要放宽的话在「设置」里改。</p>` : ''}
    ${ART.glSet ? artLinkSet(off) : ''}
    ${!ART.gl.links.length ? '<div class="empty">还没有发过外部链接。</div>' : `<div class="art-gls">${ART.gl.links.map(l => { const [st, c] = artLinkState(l), on = ART.glOpen === l.id;
      return `<div class="art-gl ${on ? 'on' : ''}"><div class="art-glr">
          <button class="art-gln" data-act="art-gl-open" data-v="${l.id}" aria-expanded="${on}"><b>${esc(l.name)}</b>${l.lib && l.active && !l.expired ? `<span class="art-chip ok">院校库 · 能查</span><span class="art-chip ${c}">看画 · ${st}</span>` : `<span class="art-chip ${c}">${st}</span>${l.lib ? '<span class="art-chip">带院校库</span>' : ''}`}</button>
          <span class="art-glx">看了 ${l.used} / ${l.max_n} 张</span><span class="art-glx">用到 ${artDayCn(l.until)}</span>
          <span class="row art-gla"><button class="btn sm" data-act="art-gl-copy" data-v="${l.id}">复制链接</button><button class="btn sm" data-act="art-gl-edit" data-v="${l.id}" ${off}>改</button><button class="btn sm ${l.active ? 'danger' : ''}" data-act="art-gl-on" data-v="${l.id}" ${off}>${l.active ? '停掉' : '重新打开'}</button></span></div>
        ${on ? `<div class="art-glb">${!ART.glItems ? '<p class="muted small">正在读取…</p>' : ART.glItems.length ? ART.glItems.map(q => artQuickItem(q, 'guest')).join('') : `<p class="muted small">${l.people ? '打开过，还没有传画。' : l.lib ? '对方还没有用过 AI 看画（只查院校库不留记录）。' : '对方还没有打开过。'}</p>`}</div>` : ''}</div>`; }).join('')}</div>`}`;
}
function artLinkForm(l){
  const jst = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);   // 日本时间的日期
  openModal(mHead(l ? '改外部链接' : '发一个外部链接') + `<div class="art-form">
    <label>发给谁（自己看的，对方看不到）<input type="text" id="gl-name" maxlength="40" value="${esc(l ? l.name : '')}" placeholder="例：咨询的同学 A"></label>
    <label>一共能看几张<input type="number" id="gl-max" min="1" max="500" value="${l ? l.max_n : 10}"></label>
    <label>用到哪一天<input type="date" id="gl-until" min="${jst(0)}" max="${jst(366)}" value="${l ? l.until : jst(30)}"></label>
    <label class="row" style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" class="chk" id="gl-lib" data-was="${l ? (l.lib ? 1 : 0) : ''}" style="width:16px;flex:none" ${l && l.lib ? 'checked' : ''}><b>也能查院校库</b></label>
    <p class="muted xs" style="margin:-6px 0 0">勾上以后，对方在同一个链接里多一页「查院校库」：能搜学校和专业、看各轮日期、要求和官方页面。内部评估、内部备注看不到；看画的张数用完了也还能查，到期或停掉就一起打不开。</p>
    <div class="row" style="justify-content:flex-end">${l ? `<button class="btn danger" style="margin-right:auto" data-act="art-gl-del" data-v="${l.id}">删除</button>` : ''}<button class="btn" data-act="close">取消</button><button class="btn pri" data-act="art-gl-save" data-v="${l ? l.id : ''}">${l ? '保存' : '发链接'}</button></div></div>`);
}

/* ───────── 学生自己的 AI 看画 ───────── */
// sqWant：刚交给 AI、还没看到结果的那一张（没等到回话的时候，sqWantTo 之前都接着确认）；sqOld：它上一次是「没看成」，名单上的「没看成」可能还是上一次的
// sqShow：看好了、正放大显示的那一张；sqLost：连着几次没读到（断网），手上是旧名单，要接着读；sqAt：上一次去读是什么时候
const sArtFull = () => !!ART.sq && ART.sq.limit > 0 && ART.sq.used >= ART.sq.limit;
function sArtLoad(){
  if (ART.sqp) return ART.sqp;
  ART.sqAt = Date.now();
  const p = ART.sqp = (async () => { try { ART.sq = await rpc('quick_list', {sid: null}); ART.sqLost = 0; }
    catch(e) { if (ART.sq && !ART.sq.err && /^网络/.test(e.message)) { ART.sqLost = (ART.sqLost || 0) + 1; ART.sqWantTo = Date.now() + 30000; } else { ART.sq = {err: e.message, items: []}; ART.sqLost = 0; } }   // 断网：留着旧名单接着读；链接停用这类：照实写，不再读
    if (ART.sqp === p) ART.sqp = null; sArtWatch(); })();
  return p;
}
const sArtSig = () => JSON.stringify([ART.sq, !!ART.sqLost]);
const sArtFresh = async () => { if (ART.sqp) await ART.sqp; return sArtLoad(); };   // 刚交完、刚删完：已经在路上的那一次可能是之前的样子，等它回来再读一次
// 还有在看的（比如等的时候切出去回微信、连接断了），或者刚才没读到：停在这一页的话隔几秒自己再读，看好了自己显示出来
function sArtWatch(){
  clearTimeout(ART.sqT); ART.sqT = 0; const d = ART.sq;
  if (PEEK || ART.sqBusy || !d || d.err || !(ART.sqLost || d.items.some(q => q.status === 'running') || (ART.sqWant && Date.now() < ART.sqWantTo))) return;
  ART.sqT = setTimeout(async () => { if (S.tab !== 'g' || document.visibilityState !== 'visible' || ART.sqBusy) return sArtWatch();
    const was = sArtSig(); await sArtLoad(); if (ART.sqBusy) return; const want = ART.sqWant, got = sArtGot(); if (got || sArtSig() !== was) sArtDraw(got);   // 没有变化就不重画，免得正在看的图一闪一闪
    if (want && !ART.sqLost && !ART.sq.err && Date.now() >= ART.sqWantTo && !ART.sq.items.some(q => q.id === want)) { ART.sqWant = ''; if (!(ART.draft.qask || '').trim() && ART.sqAsk) { ART.draft.qask = ART.sqAsk; sArtDraw(); } toast('刚才那张没有交到 AI 那里，请再传一次', true, 7000); } }, Math.min(60000, 6000 * (ART.sqLost || 1)));
}
// 刚交的那一张看好了：排到最前面放大。正在写下一张想问的话，就不打断
function sArtGot(){
  const d = ART.sq, q = ART.sqWant && d ? d.items.find(x => x.id === ART.sqWant) : null; if (q && q.status === 'running') ART.sqOld = false;
  if (!q || ART.sqLost || !['ok', 'failed'].includes(q.status) || (q.status === 'failed' && ART.sqOld && Date.now() < ART.sqWantTo)) return false;
  ART.sqWant = ''; if (q.status !== 'ok' || (ART.comp && (document.activeElement || {}).id === 'aq-ask') || (ART.draft.qask || '').trim()) return false;
  ART.sqShow = q.id; return true;
}
// 停在「AI 看画」才重画：人去了别的页面（比如正在写月度自评），重画会把写了一半的字冲掉；等回到这一页自然是最新的。
//   正在打字的话光标留在原来的地方；正在用输入法选字，等选完再画
function sArtDraw(top){
  if (S.tab !== 'g') return;
  const a = document.activeElement, at = a && a.id === 'aq-ask' ? [a.selectionStart, a.selectionEnd] : null;
  if (at && ART.comp) { ART.late = true; return; }
  render(); const el = at ? document.getElementById('aq-ask') : null;
  if (el) { el.focus({preventScroll: true}); try { el.setSelectionRange(at[0], at[1]); } catch(e) {} } else if (top) window.scrollTo(0, 0);
}
document.addEventListener('compositionstart', e => { if (e.target && e.target.id === 'aq-ask') ART.comp = true; });
document.addEventListener('compositionend', e => { if (e.target && e.target.id === 'aq-ask') { ART.comp = false; if (ART.late) { ART.late = false; ART.draft.qask = e.target.value; sArtDraw(); } } });
function sArt(s){
  if (!ART.sq){ if (!ART.sqp) sArtLoad().then(() => sArtDraw(sArtGot())); return '<h2 class="art-h">AI 看画</h2><div class="empty">正在读取…</div>'; }
  if (!ART.sqBusy && !ART.sqp && !ART.sq.err && Date.now() - (ART.sqAt || 0) > 60000) { const was = sArtSig(); sArtLoad().then(() => { if (!ART.sqBusy && sArtSig() !== was) sArtDraw(sArtGot()); }); }   // 隔了一会儿再进来：先显示手上的，后台读一次新的（教务可能重新开放了、改了张数）
  const d = ART.sq, full = sArtFull(), dr = ART.draft, tod = d.items.filter(q => q.status === 'ok' && new Date(q.created_at).toDateString() === new Date().toDateString()).length, lost = ART.sqLost ? '<p class="art-warn small">网络断了一下。连上以后，结果会自己显示出来。</p>' : '';
  const head = `<h2 class="art-h">AI 看画</h2><p class="muted small">传一张自己的画，看看哪里画得好、下一步怎么练。目前是测试版，AI 的点评只作参考，具体以老师的评价为准。</p>${lost}`;
  if (d.err) return head + `<div class="empty">${esc(d.err)}<br><button class="btn sm" data-act="aq-reload">再读一次</button></div>`;
  if (!d.on) return head + '<div class="empty">AI 看画暂时没有开放。有问题请联系教务老师。</div>' + d.items.map(q => artQuickItem(q)).join('');   // 以前看过的还在
  if (!d.agreed) return head + `<section class="card art-sec"><h3>用之前请先看一下</h3>
      <ul class="art-ul"><li>你传的画会发送给 AI 服务来看，看完的结果存在这里。</li><li>教务老师和教你的老师也看得到你传的画和 AI 的点评。</li>
        <li>请只传自己的画；画上不要有不想给别人看的个人信息。</li></ul>
      <button class="btn pri" data-act="aq-agree" ${PEEK ? 'disabled' : ''}>知道了，同意</button></section>` + d.items.map(q => artQuickItem(q)).join('');
  // 2026-12-13（用户挑的小样 1）：刚看完的那一张排在最前面，传画的框收成一行「再传一张」
  const sh = !ART.sqBusy && ART.sqShow ? d.items.find(q => q.id === ART.sqShow && q.status === 'ok') : null;
  if (sh) { const rest = d.items.filter(q => q !== sh);
    return `<div class="art-bar"><h2>AI 看画</h2><span class="muted small">${d.limit ? `今天看了 ${d.used} / ${d.limit} 张` : tod ? `今天看了 ${tod} 张` : ''}</span>${full ? '<span class="r muted small">明天再来</span>' : '<button type="button" class="v2-link r" data-act="aq-more">再传一张 ›</button>'}</div>${lost}`
      + artQuickItem(sh, false, true) + '<p class="muted small art-tip">目前是测试版，AI 的点评只作参考，具体以老师的评价为准。</p>'
      + (rest.length ? `<h3 class="art-old">以前传的</h3>${rest.map(q => artQuickItem(q)).join('')}` : ''); }
  return head + `<section class="card art-sec" data-drop-for="aq-file"><h3>传一张画</h3>
      <div class="art-kinds" role="group" aria-label="画的种类">${ARTQ_KINDS.map(k => `<button type="button" class="${(dr.qkind || '素描') === k ? 'on' : ''}" data-act="aq-kind" data-v="${k}" ${PEEK ? 'disabled' : ''}>${k}</button>`).join('')}</div>
      <label class="art-lab" for="aq-ask">有特别想问的吗？（可以不写）</label><input type="text" id="aq-ask" maxlength="500" value="${esc(dr.qask || '')}" placeholder="例：手的比例对不对？暗部是不是太黑了？" ${PEEK ? 'disabled' : ''}>
      <div class="row art-row art-pick"><label class="btn pri ${full || ART.sqBusy || PEEK ? 'off' : ''}" for="aq-file">${ART.sqBusy ? esc(ART.sqBusy) : '选一张画'}</label><input type="file" id="aq-file" accept="image/*" hidden ${full || ART.sqBusy || PEEK ? 'disabled' : ''}>
        <span class="muted small">${d.limit ? `今天已经看了 ${d.used} / ${d.limit} 张${full ? '，明天再来' : ''}` : '拍照或者选相册里的图都可以（JPG、PNG）'}</span></div></section>`
    + (d.items.length ? d.items.map(q => artQuickItem(q)).join('') : '<div class="empty">还没有传过画。</div>');
}
async function sArtRun(qid, w, h){
  const find = d => d.items.find(x => x.id === qid), q0 = ART.sq && find(ART.sq);
  ART.sqWant = qid; ART.sqOld = !!q0 && q0.status === 'failed'; ART.sqShow = ''; ART.sqBusy = 'AI 正在看…大约半分钟'; sArtDraw(); let bad = '', over = false;
  const ac = new AbortController(), stop = setTimeout(() => ac.abort(), 140000);
  // 一边等回话，一边隔几秒去看一眼：手机切出去再回来，有时候连接断了也不报错，会一直等下去
  (async () => { while (!over) { await new Promise(r => setTimeout(r, 8000)); if (over) return;
    try { const d = await rpc('quick_list', {sid: null}), q = find(d); if (q && q.status === 'running') ART.sqOld = false; if (!over && q && (q.status === 'ok' || (q.status === 'failed' && !ART.sqOld))) { ac.abort(); return; } } catch(e) {} } })();
  try { const t = await artFn({kind: 'quick', qid, w, h}, ac.signal); if (t && t.status === 'failed') bad = t.error || 'AI 这次没有看成，请过一会儿再试'; } catch(e) { bad = e.message; }
  over = true; clearTimeout(stop);
  const cut = /^网络/.test(bad); if (!cut) ART.sqOld = false; ART.sqWantTo = Date.now() + (cut ? 30000 : 0);   // cut：没等到回话，不知道交到了没有，先确认一会儿
  await sArtFresh(); ART.sqBusy = ''; const q = find(ART.sq), st = q ? q.status : '', got = sArtGot();
  if (!cut && !got && st !== 'running' && !ART.sqLost) ART.sqWant = '';
  sArtDraw(got); sArtWatch();
  if (ART.sqLost) toast('网络断了一下。连上以后，结果会自己显示出来', true, 7000);
  else if (st === 'running' || (cut && ART.sqWant)) toast('连接断了一下，正在确认 AI 看好了没有，好了会自己显示出来', true, 7000);
  else if (bad && st !== 'ok') toast(bad, true, 6000);   // 没有等到回话、其实已经看好了的：不报错
}
async function sArtSend(file){
  if (ART.sqBusy) return;
  // 这一张的种类和问题在选好画的这一刻定下来，输入框马上空出来：等的时候写的是下一张的
  const kind = ART.draft.qkind || '素描', ask = ART.sqAsk = (ART.draft.qask || '').trim(); ART.draft.qask = ''; ART.sqShow = '';
  ART.sqBusy = '正在上传…'; sArtDraw();
  try {
    const img = await artImage(file);
    const t = await rpc('quick_new', {kind, ask, ext: 'jpg'});
    await artPut(t.path, img.blob);
    await sArtRun(t.id, img.w, img.h);
  } catch(e) { if (!(ART.draft.qask || '').trim()) ART.draft.qask = ask; ART.sqBusy = ''; toast(e.message, true, 6000); await sArtFresh(); sArtDraw(); }   // 没传上去：写的问题放回来
}
// 学生首页上的入口
function sArtEntry(){ return ME().role === 'student' ? `<button class="art-entry" data-act="tab" data-v="g">画完想听听意见？让 AI 帮你看看 ›</button>` : ''; }

/* ───────── 点击、输入 ───────── */
document.addEventListener('input', e => {
  const t = e.target; if (!t || !t.id) return;
  if (t.id === 'art-crit' && ART.cur) { artDraft(ART.cur.id).criteria = t.value; S.dirtyMain = true; }
  else if (t.id === 'art-cm' && ART.cur) { const d = artDraft(ART.cur.id); d.comment = t.value; S.dirtyMain = true; artCmStore(ART.cur.id, d); const g = document.getElementById('art-outgo'); if (g && !ART.busy) g.innerHTML = artOutGo(ART.cur); }   // 只有点评的时候，写了字「写一版」才点得了
  else if (t.id === 'art-as' && ART.cur) { const d = artDraft(ART.cur.id); d.as_name = t.value; artCmStore(ART.cur.id, d); }
  else if (t.id === 'art-oaskt' && ART.cur) { const r = ART.cur; artAskKeep(r, t.value); S.dirtyMain = true; const g = document.getElementById('art-outgo'); if (g && !ART.busy) g.innerHTML = artOutGo(r); }
  else if (t.id === 'art-out-ed' && ART.cur) { const d = artDraft(ART.cur.id); if (d.outEd) d.outEd.text = t.value; S.dirtyMain = true; }
  else if (t.id === 'art-rub') { (ART.draft.rubs = ART.draft.rubs || {})[ART.setKey] = t.value; S.dirtyMain = true; }
  else if (t.id === 'aq-ask') ART.draft.qask = t.value;
  else if (t.id === 'gl-cap' || t.id === 'gl-rub' || t.id === 'gl-prov') (ART.draft.gl = ART.draft.gl || {})[{'gl-cap': 'cap', 'gl-rub': 'rubric', 'gl-prov': 'provider'}[t.id]] = t.value;
});
document.addEventListener('change', async e => {
  const t = e.target; if (!t) return;
  if (t.id === 'art-file' && t.files.length) { const fs = [...t.files]; t.value = ''; await artUpload(fs); }
  else if (t.id === 'aq-file' && t.files.length) { const f = t.files[0]; t.value = ''; await sArtSend(f); }
  else if (t.id === 'art-gid' && ART.cur) { const r = ART.cur, gid = t.value || null; t.disabled = true;
    try { await rpc('art_assign', {rid: r.id, gid, ...artBk()}); if (ART.cur && ART.cur.id === r.id) ART.cur.grader_id = gid; toast(gid ? `交给 ${t.options[t.selectedIndex].text} 了，TA 打开自己的链接就看得到` : '收回了，TA 看不到这一份了'); await artLoad(); if (ART.cur && ART.cur.id === r.id && !/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName || '')) render(); } catch(err) { t.value = r.grader_id || ''; toast(err.message, true, 6000); } t.disabled = false; }
  else if (t.id === 'af-sid') { document.getElementById('af-who-l').hidden = !!t.value; }
  else if (t.id === 'af-field') { document.getElementById('af-other-l').hidden = t.value !== '其他（自己写）'; }
  else if (t.id === 'art-tpl' && t.value && ART.cur) { const tp = ((ART.data && ART.data.tpls) || []).find(x => x.id === t.value); if (tp) { const el = document.getElementById('art-crit'), old = el.value.trim(), body = String(tp.body || '').trim();
      // 上面已经写了字就接在后面（方向的要求＋某所学校的要求可以叠着用）；这一整段已经在里面了就不再加；放不下就不加，不悄悄截断
      const has = old === body || old.startsWith(body + '\n\n') || old.endsWith('\n\n' + body) || old.includes('\n\n' + body + '\n\n');
      const nv = !old ? body : has ? old : old + '\n\n' + body;
      if (nv.length > 4000) toast('加上这个模板就超过 4000 字了，没有加进去。请先把上面写的删短一些。', true);
      else if (!old || !has) { el.value = nv; artDraft(ART.cur.id).criteria = nv; S.dirtyMain = true; } } }   // 下拉留在选中的那一个：「删掉选中的模板」要靠它
  else if (t.id === 'art-qsid') { const sid = t.value, sq = artSeq(); ART.qsid = sid; ART.qdata = null; render();
    if (sid) { let d = null, er = ''; try { d = await rpc('quick_list', {sid}); } catch(err) { er = err.message; }
      if (ART.qsid !== sid || sq !== artSeq()) return;   // 这期间又换了学生 / 切了账本：这一份不要了
      if (d) ART.qdata = d; else { toast(er, true); ART.qsid = ''; } render(); } }
  else if (t.id === 'art-rk') { artSetRead(); let v = t.value;
    if (v === '__new') { const n = (prompt('专业名（要和评估里填的「专业方向」写得一模一样，评的时候才用得上）：') || '').trim();
      if (n.length > 40 || /[\r\n\t]/.test(n)) toast('专业名最多 40 个字，不能换行', true);
      v = n && n.length <= 40 && !/[\r\n\t]/.test(n) ? '大学院/' + n : ART.setKey; }   // 取消、没写：还停在原来那一套
    ART.setKey = v; render(); }   // 写到一半的不丢：每一套各留各的草稿
  else if (t.dataset && t.dataset.artP !== undefined && t.dataset.f === 'on') { artSetRead(); render(); }
});
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act, v = a.dataset.v;
  if (!/^(art-|af-|aq-)/.test(k)) return;
  const r = ART.cur, reload = async () => { await artLoad(); if (r) await artOpen(r.id, true); render(); };
  const run = async (fn, okMsg) => { if (ART.busy) return; ART.busy = true; artTouch(); document.body.classList.add('busy'); try { const z = await fn(); if (okMsg && z !== false) toast(okMsg); } catch(err) { toast(err.message, true, 7000); } finally { ART.busy = false; document.body.classList.remove('busy'); } };
  switch (k){
    case 'art-tab': ART.tab = v; render(); break;
    case 'art-retry': ART.err = ''; if (ART.data) await artLoad(); render(); break;
    case 'aq-reload': ART.sq = null; render(); break;
    case 'art-new': artForm(null); break;
    case 'art-graders': graderModal(); break;
    case 'art-gr-new': { const nm = document.getElementById('gr-name').value.trim(); if (!nm) { toast('请写老师的名字', true); document.getElementById('gr-name').focus(); break; }
      const nk = await act('admin_link_create', {d: {name: nm, role: 'grader', ...artBk()}}).catch(() => null); if (nk) { graderModal(); copyText(linkOf(nk), `${nm} 的链接已经生成并复制，可以直接发给 TA`); } break; }
    case 'art-gr-on': { const p = DB.people.find(x => x.id === v); if (!p || (p.active && !confirm(`停用 ${p.name} 的链接吗？TA 马上就打不开了，以后可以恢复。`))) break;
      const on = !p.active; await act('admin_link_update', {pid: v, d: {active: on ? 'true' : 'false'}}, on ? `${p.name} 的链接恢复了` : `${p.name} 的链接停用了`).then(graderModal, () => {}); break; }
    case 'art-edit': if (r) artForm(r); break;
    case 'art-set': ART.view = 'set'; ART.set = null; delete ART.draft.rubs; render(); window.scrollTo(0, 0); break;
    case 'art-back': clearTimeout(ART.timer); ART.view = 'list'; ART.cur = null; ART.set = null; render(); artLoad().then(() => { if (ART.view === 'list') render(); }); break;
    case 'art-open': await run(async () => { await artOpen(v); render(); window.scrollTo(0, 0); }); break;
    case 'af-level': { document.getElementById('af-level').value = v; a.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === a));
      document.getElementById('af-field').innerHTML = (v === '学部' ? ART_FIELDS : [...artGradSubs(), '其他（自己写）']).map(x => `<option>${esc(x)}</option>`).join(''); document.getElementById('af-other-l').hidden = true; break; }
    case 'af-save': await run(async () => {
      const g = id => document.getElementById(id).value.trim(), lv = g('af-level'), f0 = g('af-field'), field = f0 === '其他（自己写）' ? g('af-other') : f0, sid = g('af-sid') || null;
      const cur = v ? r : null;
      const id = await rpc('art_save', {...artBk(), rid: v || null, sid, who: sid ? '' : g('af-who'), level: lv, field, target: g('af-target'), note: g('af-note'), criteria: cur ? (artDraft(cur.id).criteria !== undefined ? artDraft(cur.id).criteria : cur.criteria) : ''});
      closeModal(); await artLoad(); await artOpen(id, true); render(); }, v ? '改好了' : '建好了，现在上传作品'); break;
    case 'art-del': if (r && confirm(`确定删除「${artWho(r)}」这份评估吗？作品页、AI 的评估、老师点评都会一起删掉，恢复不了。`)) await run(async () => { await rpc('art_del', {rid: r.id}); clearTimeout(ART.timer); ART.cur = null; ART.view = 'list'; await artLoad(); render(); }, '已删除'); break;
    case 'art-page': artLight(v); break;
    case 'art-page-del': if (r && confirm('删掉这一页吗？后面的页码会往前补。')) await run(async () => { await rpc('art_page_del', {rid: r.id, ids: [v]}); await artOpen(r.id, true); render(); }); break;
    case 'art-clear': if (r && confirm(`把这 ${r.pages.length} 页作品全部清空吗？`)) await run(async () => { await rpc('art_page_del', {rid: r.id, ids: null}); await artOpen(r.id, true); render(); }, '已清空'); break;
    case 'art-move': if (r) await run(async () => { const [id, d] = v.split('|'), ids = r.pages.map(g => g.id), i = ids.indexOf(id), j = i + (+d); if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]]; await rpc('art_page_order', {rid: r.id, ids}); await artOpen(r.id, true); render(); artLight(ART.cur.pages[j].no); }); break;
    case 'art-crit-save': if (r) await run(async () => { await rpc('art_save', {...artBk(), rid: r.id, sid: r.student_id, who: r.who, level: r.level, field: r.field, target: r.target, note: r.note, criteria: document.getElementById('art-crit').value});
      delete artDraft(r.id).criteria; await artOpen(r.id, true); render(); }, '评估标准保存好了'); break;
    case 'art-tpl-save': { const body = document.getElementById('art-crit').value.trim(); if (!body) { toast('上面还没有写内容', true); break; }
      const title = prompt('给这个模板起个名字（比如：动漫·重点看人体）'); if (!title || !title.trim()) break;
      await run(async () => { await rpc('art_tpl_save', {...artBk(), tid: null, title: title.trim(), body}); await artLoad(); render(); }, '存成模板了'); break; }
    case 'art-tpl-del': { const id = (document.getElementById('art-tpl') || {}).value; if (!id) { toast('先在左边选一个模板', true); break; }
      if (confirm('删掉这个模板吗？')) await run(async () => { await rpc('art_tpl_del', {tid: id}); await artLoad(); render(); }, '模板删掉了'); break; }
    case 'art-cm-save': if (r) await run(async () => { const dr = artDraft(r.id), body = document.getElementById('art-cm').value, as = (document.getElementById('art-as') || {}).value || '';
      await rpc('art_comment_save', {rid: r.id, cid: dr.cid || null, body, as_name: as}); artCmStore(r.id); delete dr.kept; delete dr.comment; delete dr.cid; delete dr.as_name; await artOpen(r.id, true); render(); }, '点评保存好了'); break;
    case 'art-cm-edit': if (r) { const c = r.comments.find(x => x.id === v); if (c) { Object.assign(artDraft(r.id), {cid: c.id, comment: c.body, as_name: c.as_name || ''}); render(); const el = document.getElementById('art-cm'); if (el) el.focus(); } } break;
    case 'art-cm-cancel': if (r) { const dr = artDraft(r.id); artCmStore(r.id); delete dr.kept; delete dr.cid; delete dr.comment; delete dr.as_name; render(); } break;
    case 'art-cm-del': if (r && confirm('删掉这条点评吗？')) await run(async () => { await rpc('art_comment_del', {cid: v}); await artOpen(r.id, true); render(); }); break;
    case 'art-rtab': ART.curTab = v; artPatch(); break;
    case 'art-run': case 'art-run-one': if (r) await run(async () => {
      const stage = k === 'art-run' ? v : 'first', dr = artDraft(r.id); artTouch();
      if (stage === 'final' && !(r.runs || []).some(x => x.stage === 'first' && x.status === 'ok') && !(r.comments || []).length && !String(dr.comment || '').trim()) throw new Error('先让 AI 初评，或者先写一条老师点评，再出最终评估');
      if (dr.criteria !== undefined && dr.criteria !== r.criteria) await rpc('art_save', {...artBk(), rid: r.id, sid: r.student_id, who: r.who, level: r.level, field: r.field, target: r.target, note: r.note, criteria: dr.criteria});   // 没点保存的评估标准也带上
      const saved = stage === 'final' && await artKeepComment(r);   // 写好没点保存的点评：先存上再出，不然最终评估里会漏掉（存不上就停在这里）
      let res; try { res = await artFn({kind: 'start', rid: r.id, stage, one: k === 'art-run-one' ? v : null}); }
      catch(e) { if (saved) { await artOpen(r.id, true); render(); } throw e; }   // AI 没交上去，但点评已经存上了：画面换成存好的样子，免得再点一次存成两条
      delete dr.criteria; ART.curTab = '';
      await artOpen(r.id, true); render();
      const bad = (res.runs || []).filter(x => !x.ok);
      if (bad.length) toast(bad.map(x => x.error).join('；'), true, 9000); else toast(`${saved ? '你刚写的点评也存上了。' : ''}已经交给 AI 了，评好以后这一页会自己更新`);
    }); break;
    // 给别人看的文字
    case 'art-aud': if (r) { artDraft(r.id).aud = v; artOutDraw(); } break;
    case 'art-ask-back': if (r) { artAskKeep(r, artAskBase(artAud(r))); artOutDraw(); } break;
    case 'art-ask-set': if (r) { const aud = artAud(r), t = artAsk(r, aud).trim(); if (t) await run(async () => { await rpc('art_ask_set', {aud, body: t}); if (ART.data) ART.data.asks = {...(ART.data.asks || {}), [aud]: t}; artOutDraw(); }, '记住了，以后新的评估里框里先放这段'); } break;
    case 'art-ask-reset': if (r) await run(async () => { const aud = artAud(r); await rpc('art_ask_set', {aud, body: ''}); if (ART.data) { ART.data.asks = {...(ART.data.asks || {})}; delete ART.data.asks[aud]; } artAskKeep(r, artAskBase(aud)); artOutDraw(); }, '好了，以后用回系统自带的'); break;
    case 'art-out-base': if (r) { const d = artDraft(r.id), u = v && artOuts(r).find(x => x.id === v); delete d.baseAsk; if (u) { d.base = v; d.baseAud = u.aud; } else delete d.base; artOutDraw(); if (v) { document.getElementById('art-s-out')?.scrollIntoView({behavior: 'smooth', block: 'start'}); document.getElementById('art-oaskt')?.focus({preventScroll: true}); } } break;
    case 'art-out-again': { const u = r && artOuts(r).find(x => x.id === v); if (!u) break; const d = artDraft(r.id), b = u.base && artOuts(r).find(x => x.id === u.base && x.status === 'ok'); delete d.base; delete d.baseAsk;   // 没写成的、停掉的：当时的要求放回框里（当时是在哪一版上改的，也放回去）
      if (b) { d.base = b.id; d.baseAud = b.aud; d.baseAsk = u.ask; } else { d.aud = u.aud; (d.asks = d.asks || {})[u.aud] = u.ask; } artOutDraw(); document.getElementById('art-s-out')?.scrollIntoView({behavior: 'smooth', block: 'start'}); document.getElementById('art-oaskt')?.focus({preventScroll: true}); break; }
    case 'art-out-go': if (r) await run(async () => { const dr = artDraft(r.id), bs = artBase(r), aud = bs ? bs.aud : artAud(r), ask = artAsk(r, aud).trim();
      if (!ask) { document.getElementById('art-oaskt')?.focus(); throw new Error(bs ? '请先写想怎么改（比如：再短一点）' : '请先在框里写要求（想让对方知道什么、写多长）'); }
      if (bs && dr.outEd && dr.outEd.id === bs.id) throw new Error('这一版你自己正在改，还没保存。先保存或者点「不改了」，再让 AI 改');
      const saved = await artKeepComment(r);   // 写好没点保存的点评也算进去
      let res; try { res = await artFn({kind: 'start', rid: r.id, stage: 'out', aud, ask, base: bs ? bs.id : null, was: bs ? artOutText(bs) : null}); } catch(e) { await artOpen(r.id, true, true); if (saved) render(); else artPatch(); throw e; }   // 没交上去、或者其实交上去了只是没收到回话：重新读一次，是什么样就显示什么样
      const bad = (res.runs || []).filter(x => !x.ok); if (bs && !bad.length) { delete dr.base; delete dr.baseAsk; }   // 写的要求留在框里
      if (!bad.length && ART.cur && ART.cur.id === r.id) ART.cur.runs = [...(ART.cur.runs || []), {id: 'new', stage: 'out', status: 'queued', aud, ask: '', started_at: new Date().toISOString()}];   // 已经交出去了：接下来这一次读取要是断网，也显示「正在写」，不会让人再点一次
      await artOpen(r.id, true); render();
      if (bad.length) toast(bad.map(x => x.error).join('；'), true, 9000); else toast(`${saved ? '你刚写的点评也存上了。' : ''}已经交给 AI 了，一般一两分钟，写好会出现在下面`); }); break;
    case 'art-out-stop': { const u = r && (r.runs || []).find(x => x.id === v); if (u && confirm(`不写这一版给${artAudCn(u.aud)}看的了，让 AI 停下来吗？`)) await run(async () => { try { await artFn({kind: 'cancel', rid: r.id, stage: 'out', run: v}); } finally { await artOpen(r.id, true, true); render(); } }, '已停止'); break; }
    case 'art-out-copy': { const u = r && (r.runs || []).find(x => x.id === v); if (!u) break; const t = artOutText(u); await artCopy(t);   // 先把眼前看到的复制出去，再回头核对一次：别的窗口刚改过、删掉了就说一声
      try { const n = await rpc('art_get', {rid: r.id}), m = n && (n.runs || []).find(x => x.id === v); if (ART.cur && ART.cur.id === r.id && artBookOk(n.priv) && (!m || artOutText(m) !== t) && !ART.busy) { ART.cur = n; artPatch(); toast(m ? '刚复制的是旧的：这一版在别的地方改过。页面已经换成新的，请再复制一次' : '这一版在别的地方删掉了，刚复制的那份先别用', true, 8000); } } catch(e) {}
      break; }
    case 'art-out-edit': { const u = r && (r.runs || []).find(x => x.id === v), d = r && artDraft(r.id); if (!u || (d.outEd && d.outEd.id !== v && d.outEd.text !== d.outEd.was && !confirm('另外一版改到一半还没保存，不要了吗？'))) break; d.outEd = {id: v, text: artOutText(u), was: artOutText(u)}; artOutDraw(); document.getElementById('art-out-ed')?.focus(); break; }
    case 'art-out-cancel': if (r) { const d = artDraft(r.id); if (d.outEd && d.outEd.text !== d.outEd.was && !confirm('刚才改的不要了吗？')) break; delete d.outEd; artOutDraw(); } break;
    case 'art-out-save': if (r && artDraft(r.id).outEd) await run(async () => { const d = artDraft(r.id), o = d.outEd, body = o.text.trim(); if (!body) throw new Error('文字是空的。不要这一版的话，点「不改了」再点「删」');
      if (body === o.was.trim()) { delete d.outEd; artOutDraw(); return false; }   // 一个字没动
      try { await rpc('art_out_save', {run: o.id, body, was: o.was}); }
      catch(e) { if (/^网络/.test(e.message)) { throw new Error('网络断了，不知道存上没有。你写的还在框里，网好了再点一次「保存」'); } if (!/刚被别人改过/.test(e.message)) throw e;   // 别的窗口刚改过：先不盖，把对方改的放出来让人看
        await artOpen(r.id, true, true); const n = ((ART.cur && ART.cur.runs) || []).find(x => x.id === o.id); if (n) o.was = o.other = artOutText(n); artOutDraw(); throw new Error('这一版刚才在别的地方也改过，改成的样子放在框上面了。你写的还在框里，再点一次「保存」就用你的'); }
      const u = ((ART.cur && ART.cur.runs) || []).find(x => x.id === o.id); if (u) u.edited = body;   // 存上了：先把眼前的换掉，接着那次读取断网也不会复制到旧的
      if (o.text.trim() !== body) { o.was = body; toast('存上了。后来又打的字还没保存', true); await artOpen(r.id, true); artPatch(); return false; }   // 等的时候又接着打了字
      delete d.outEd; await artOpen(r.id, true); render(); }, '改好了'); break;
    case 'art-out-del': if (r && confirm('删掉这一版吗？删了就找不回来了。')) await run(async () => { const d = artDraft(r.id), u0 = (r.runs || []).find(x => x.id === v); try { await rpc('art_out_del', {run: v, was: u0 && u0.status === 'ok' ? artOutText(u0) : null}); } catch(e) { await artOpen(r.id, true, true); artPatch(); throw e; }   // 没删成、或者没收到回话：重新读一次，是什么样就显示什么样
      if (d.outEd && d.outEd.id === v) delete d.outEd; if (ART.cur && ART.cur.id === r.id) ART.cur.runs = ART.cur.runs.filter(x => x.id !== v); await artOpen(r.id, true); render(); }, '删掉了'); break;
    case 'art-stop': if (r && confirm(v === 'final' ? '让 AI 停下来吗？' : '让 AI 停下来吗？已经评好的那几家不受影响。')) await run(async () => { await artFn({kind: 'cancel', rid: r.id, stage: v}); await artOpen(r.id, true); render(); }, '已停止'); break;
    case 'art-copy': { const u = r && r.runs.find(x => x.id === v); if (!u) break; if (u.stage === 'final' && !(await artFinalFresh(u.id))) break; await artCopy(artAsText(u)); break; }
    case 'art-copy-ext': { const u = r && artFinOk(r), o = u && artNorm(u.out); if (!o) break; if (!(await artFinalFresh(u.id))) break; await artCopy(o.external); break; }
    // 外部链接
    case 'art-gl-reload': ART.glErr = ''; await artLinksLoad(); if (ART.glOpen) await artLinkItems(ART.glOpen); render(); break;
    case 'art-gl-new': artLinkForm(null); break;
    case 'art-gl-set': ART.glSet = !ART.glSet; delete ART.draft.gl; render(); break;
    case 'art-gl-setsave': { const cap = artWhole('gl-cap'); if (cap === null) { toast('每天的上限要填整数（0 是不限）', true); break; }
      if (cap === 0 && +ART.gl.cfg.cap !== 0 && !confirm('每天的上限填 0 就是不限次数，确定吗？（每个链接自己的张数照样有效）')) break;
      await run(async () => { const g = id => document.getElementById(id).value;
      await rpc('guest_cfg_set', {provider: g('gl-prov'), cap, rubric: g('gl-rub')}); delete ART.draft.gl; ART.glSet = false; await artLinksLoad(); render(); }, '设置保存好了'); break; }
    case 'art-gl-rub0': if (confirm('恢复成自带的标准吗？你改过的内容会丢掉。')) await run(async () => { const c = ART.gl.cfg; await rpc('guest_cfg_set', {provider: c.provider, cap: c.cap, rubric: ''}); delete ART.draft.gl; await artLinksLoad(); render(); }, '已恢复自带的标准'); break;
    case 'art-gl-edit': { const l = artLinkOf(v); if (l) artLinkForm(l); break; }
    case 'art-gl-open': if (ART.glOpen === v) { ART.glOpen = ''; ART.glItems = null; render(); } else { ART.glOpen = v; ART.glItems = null; render(); await artLinkItems(v); render(); } break;
    case 'art-gl-copy': { const l = artLinkOf(v); if (l) { const [st, c] = artLinkState(l); copyText(artGuestUrl(l.token), c === 'ok' ? '链接复制好了' : l.lib && l.active && !l.expired ? `链接复制好了。院校库能查，AI 看画现在是「${st}」` : `链接复制好了，不过它现在是「${st}」`); } break; }
    case 'art-gl-save': if (artWhole('gl-max') === null) { toast('张数要填整数（1～500）', true); break; }
      await run(async () => { const g = id => document.getElementById(id).value.trim();
      const t = await rpc('guest_link_save', {lid: v || null, nm: g('gl-name'), max_n: artWhole('gl-max'), until: g('gl-until'), lib: artLibVal(), book: artBook() || (ME().owner ? null : 'all')});   // 带上这个窗口现在停在哪个账本（总管理的认不出来就不发，不默认归到一边）
      closeModal(); await artLinksLoad(); render(); if (v) toast('改好了'); else copyText(artGuestUrl(t.token), '链接发好了，已经复制，直接粘贴给对方就行'); }); break;
    case 'art-gl-on': { const l = artLinkOf(v); if (!l || (l.active && !confirm(`停掉「${l.name}」的链接吗？对方马上就打不开了，之后还能重新打开。`))) break;
      await run(async () => { await rpc('guest_link_on', {lid: v, turn_on: !l.active}); await artLinksLoad(); render(); }, l.active ? '停掉了' : '重新打开了'); break; }
    case 'art-gl-del': { const l = artLinkOf(v); if (!l || !confirm(`确定删除「${l.name}」的链接吗？对方传的画和 AI 的点评会一起删掉，恢复不了。只是不想让对方再用的话，点「停掉」就行。`)) break;
      await run(async () => { await rpc('guest_link_del', {lid: v}); artGuestClean(); closeModal(); if (ART.glOpen === v) { ART.glOpen = ''; ART.glItems = null; } await artLinksLoad(); render(); }, '已删除'); break; }
    case 'art-gl-item-del': if (confirm('删掉这张画和它的点评吗？对方那边也看不到了，已经用掉的张数不退。')) await run(async () => { await rpc('guest_del', {qid: v}); artGuestClean(); await artLinkItems(ART.glOpen); render(); }); break;
    // AI 设置
    case 'art-p-add': { artSetRead(); const c = ART.set, base = v === 'compat' ? 'ai' : v === 'openai' ? 'gpt' : v === 'anthropic' ? 'claude' : 'gemini'; let id = base, n = 2; while (c.providers.some(p => p.id === id)) id = base + (n++);
      if (c.providers.length >= 8) { toast('最多放 8 家', true); break; }
      c.providers.push({id, name: ART_KIND_CN[v].replace(/（.*/, ''), kind: v, model: {gemini: 'gemini-4-neon', openai: 'gpt-6.3-astra', anthropic: 'claude-opus-5-5', compat: ''}[v], effort: 'high', on: false, first: true, focus: 'both', final: false, quick: false, ...(v === 'compat' ? {base_url: '', key_env: ''} : {})}); render(); break; }
    case 'art-p-del': artSetRead(); if (confirm(`把「${ART.set.providers[+v].name}」从名单里删掉吗？（只是不想用的话，关掉开关就行）`)) { ART.set.providers.splice(+v, 1); render(); } break;
    case 'art-p-up': { artSetRead(); const p = ART.set.providers, i = +v; if (i > 0) { [p[i - 1], p[i]] = [p[i], p[i - 1]]; render(); } break; }
    case 'art-set-save': artSetRead(); await run(async () => { await rpc('art_cfg_set', {cfg: ART.set}); ART.set = null; ART.gl = null; await artLoad(); render(); }, '设置保存好了'); break;
    case 'art-test': { const box = document.getElementById('art-test-' + v); if (box) box.textContent = '正在测试…（要先点「保存设置」，测的是已经保存的那一份）';
      try { const t = await artFn({kind: 'test', id: v}); if (box) box.textContent = t.ok ? `通了（${(t.ms / 1000).toFixed(1)} 秒），它回：${t.reply || ''}` : `没通：${t.error || ''}`; } catch(err) { if (box) box.textContent = '没通：' + err.message; } break; }
    case 'art-rub-save': await run(async () => { await rpc('art_rubric_set', {rkey: ART.setKey, body: document.getElementById('art-rub').value}); delete (ART.draft.rubs || {})[ART.setKey]; artSetRead(); await artLoad(); render(); }, '这一套标准保存好了'); break;
    case 'art-rub-reset': if (confirm(artRubSub(ART.setKey) ? '清空这个专业单独写的标准吗？清空以后这个专业只用「大学院 · 通用」。' : '恢复成系统自带的标准吗？你改过的内容会丢掉。')) await run(async () => { await rpc('art_rubric_set', {rkey: ART.setKey, body: ''}); delete (ART.draft.rubs || {})[ART.setKey]; artSetRead(); await artLoad(); render(); }, artRubSub(ART.setKey) ? '这个专业单独写的标准清空了' : '已恢复自带的标准'); break;
    // 学生
    case 'aq-agree': await run(async () => { await rpc('quick_agree'); await sArtFresh(); render(); }); break;
    case 'aq-kind': ART.draft.qkind = v; a.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === a)); break;
    case 'aq-more': ART.sqShow = ''; render(); window.scrollTo(0, 0); break;
    case 'aq-retry': if (!ART.sqBusy) await sArtRun(v, 0, 0); break;
    case 'aq-del': if (ME().role === 'student' && ART.sqBusy) toast('AI 正在看画，看完再删', true); else if (confirm('删掉这张画和它的点评吗？')) await run(async () => { await rpc('quick_del', {qid: v}); if (ME().role === 'student') await sArtFresh(); else if (ART.qsid) { const sid = ART.qsid, d = await rpc('quick_list', {sid}); if (ART.qsid === sid) ART.qdata = d; } render(); }); break;
  }
});
