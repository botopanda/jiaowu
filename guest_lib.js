/* ══════════════════════════════════════════════════════════════
   「查院校库」这一页。两个地方用：
   · 外部链接（ai.html）：教务发链接时勾了「也能查院校库」才有。数据库第 89、90 步
   · 教务系统里老师、学生、家长的「院校库」（2027-01-01，第 93 步）：看得到的内容和外部链接一样；多了大学院和教授（profs.js）
   · 由 guest.js 用到时才加载；搜索词的统一写法用 search.js，栏目名用 school_fields.js（和教务系统里是同一份）
   · 筛选在数据库里做，一次给 30 个；点开某个专业才取它的公开资料。查了什么不记录
   ══════════════════════════════════════════════════════════════ */
const LB = {side: '部', menu: null, err: '', busy: false, q: '', more: false, f: {year: '', level: '', trk: '', sub: '', region: '', stype: '', visa: '', due: ''}, res: null, rows: [], ferr: '', open: '', full: {}, at: {}, oerr: {}, seq: 0, did: false};
const LB_TRK = ['艺术', '文科', '理科'], LB_VISA = [['', '学生情况：不限'], ['has', '有留学签证（在日本）'], ['come', '没签证、能来日本考'], ['remote', '没签证、不来日本']];
const LB_DUE = [['', '出愿时间：不限'], ['open', '现在可以出愿的'], ['live', '还没截止的'], ['d30', '30 天内截止的']];
const LB_VTAG = {'能，不用来日本': ['没签证也能考 · 不用来日本', 'ok'], '能，要来日本考': ['没签证也能考 · 要来日本考', 'mid'], '不能，报名时要有留学签证': ['报名时要有留学签证', 'bad'],
  '只收海外考生': ['只收海外考生', ''], '只收海外考生，要来日本考': ['只收海外考生 · 要来日本考', '']};
// 说的是一整类的词：按大类找，不只对名字（「美术生」＝美术、设计、动漫、影像都找，只学音乐、表演的不算；「艺术生」＝整个艺术）
const LB_VISUAL = ['fine', 'design', 'anime', 'film'], LB_CAT = {美术: ['fine'], 设计: ['design'], 设计工艺: ['design'], 动漫: ['anime'], 动漫游戏: ['anime'], 影像电影: ['film'], 音乐: ['music'], 表演: ['stage'], 表演舞台: ['stage'],
  艺术: [...LB_VISUAL, 'music', 'stage', 'other'], 艺考: [...LB_VISUAL, 'music', 'stage', 'other']};
function libWords(text){
  return String(text || '').trim().split(/[\s　,，、;；]+/).filter(Boolean).slice(0, 8).map(raw => {
    const w = fz(raw); if (!w) return null;
    const a = [...new Set([w, ...fzWord(w)])].filter(Boolean).slice(0, 12), s = FZ_ALIAS_N.filter(g => g.all.some(x => a.some(k => x.includes(k)))).map(g => g.key).slice(0, 40);
    const who = /^(学)?(美术|艺术|艺考)(生|类|考生|类考生|的|方向|专业)?$/.exec(w);   // 说的是学生是哪一类考生（w 已经统一过简体繁体）
    const c = who && (who[1] || who[3]) ? (who[2] === '美术' ? LB_VISUAL : LB_CAT.艺术) : [...new Set(Object.entries(LB_CAT).filter(([k]) => a.includes(fz(k))).flatMap(([, v]) => v))];   // 一整类的词：中文、日文、英文哪种写法都一样（デザイン、design ＝ 设计）
    return {a, s, c};
  }).filter(Boolean);
}

/* ───────── 在哪里用：外部链接 / 教务系统里 ───────── */
const lbGuest = typeof TOK !== 'undefined';
const lbRpc = (fn, a) => lbGuest ? rpc('guest_lib_' + fn, {tok: TOK, ...a}) : rpc('lib_' + fn, a || {});
function lbDraw(){   // 教务系统里只换这一块，光标留在原处
  if (lbGuest) { draw(); return; }
  const el = document.getElementById('lb-root'); if (!el) return;
  const a = document.activeElement, id = a && el.contains(a) ? a.id : '', at = id === 'lb-q' ? [a.selectionStart, a.selectionEnd] : null;
  el.innerHTML = libView(); const b = id && document.getElementById(id);
  if (b) { b.focus({preventScroll: true}); if (at) b.setSelectionRange(at[0], at[1]); }
}
const lbHead = t => lbGuest ? `<h1>${t}</h1>` : `<h2 class="lb-ttl">${t}</h2>`;
const libTab = () => `<div id="lb-root" class="lb-app">${libView()}</div>`;   // 教务系统里的那一页（菜单在 app.js、student.js、v2.js）
const sLibEntry = () => '<button class="art-entry" data-act="tab" data-v="h">想了解学校？到院校库查学部、大学院和教授 ›</button>';   // 学生、家长手机上底下的菜单放不下，首页留一个入口
// 学部 / 大学院：院校库里有大学院、或者导入过教授，才有这个切换
const lbGrad = () => !!(LB.menu && (LB.menu.grad || LB.menu.profs)), lbIsG = () => lbGrad() && LB.side === '院';
const lbSides = () => lbGrad() ? `<div class="lb-side" role="group" aria-label="学部还是大学院">${[['部', '学部'], ['院', '大学院']].map(([k, l]) => `<button type="button" class="${LB.side === k ? 'on' : ''}" aria-pressed="${LB.side === k}" data-lb="side" data-v="${k}">${l}</button>`).join('')}</div>` : '';
const lbLevels = () => lbGrad() ? LB.menu.levels.filter(l => isGradLv(l) === (LB.side === '院')) : LB.menu.levels;
function lbProfs(){   // 大学院：搜了字、或者选了方向，就把对得上的教授也列出来
  const f = LB.last; if (!lbIsG() || !LB.menu.profs || !f) return '';
  const w = [...(f.w || [])]; if (f.sub) w.push(...libWords(f.sub)); else if (f.cat) w.push({a: [], s: [], c: [f.cat]});
  if (!w.length) return '';
  return prfSlot({w: w.slice(0, 8)}, {mode: 'search'}) + (['year', 'level', 'region', 'stype', 'visa', 'due'].some(k => LB.f[k]) ? '<p class="muted xs prf-x">教授只按文字和方向找，不看年度、地区、出愿时间这些条件。</p>' : '');
}

/* ───────── 画面 ───────── */
const lbD = d => { if (!d) return ''; const [y, m, x] = String(d).slice(0, 10).split('-').map(Number), now = +String((LB.menu && LB.menu.today) || '').slice(0, 4); return `${y === now ? '' : y + '/'}${m}/${x}`; };
const lbDays = d => Math.round((Date.parse(d) - Date.parse(LB.menu.today)) / 864e5);
const lbName = p => [p.faculty, p.dept].filter(Boolean).join(' ') || '（没写学部学科名）';
const lbSel = (id, label, opts, v) => `<select id="${id}" data-lb="f" aria-label="${esc(label)}">${opts.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const lbTag = (t, c) => `<span class="art-chip ${c || ''}">${esc(t)}</span>`;
function lbNext(p){   // 眼下该看哪一轮：正在出愿的（截止最近的）→ 还没开始的（最早开始的）→ 都截止了
  const rs = p.rounds.filter(r => r.ok), live = rs.filter(r => r.st ? r.st === 'live' : !r.over), t = LB.menu.today;
  if (!p.rounds.length) return lbTag('入试日期还没录');
  if (!live.length) return rs.some(r => r.st === 'unk') ? lbTag('日期还没录全') : lbTag('各轮都截止了');
  const on = live.filter(r => r.s && r.s <= t).sort((a, b) => (a.e || '9').localeCompare(b.e || '9'))[0];
  if (on) return on.e ? lbTag(`${on.name ? on.name + ' ' : ''}出愿中 · ${lbD(on.e)} 截止（还有 ${lbDays(on.e)} 天）`, lbDays(on.e) <= 7 ? 'bad' : 'ok') : lbTag(`${on.name ? on.name + ' ' : ''}出愿中 · 截止日没填`, 'ok');
  const n = live.sort((a, b) => (a.s || a.e || '9').localeCompare(b.s || b.e || '9'))[0];
  return lbTag(`${n.name ? n.name + ' ' : ''}${n.s ? lbD(n.s) + ' 开始出愿' : ''}${n.e ? `${n.s ? ' · ' : ''}${lbD(n.e)} 截止` : ''}` || '日期没填', 'mid');
}
function libView(){
  if (LB.err) return `${lbHead('查院校库')}<section class="card g-card"><p class="g-note">${esc(LB.err)}</p><p><button type="button" class="btn" data-lb="again">再试一次</button></p></section>`;
  const m = LB.menu; if (!m) { libOpen(); return lbHead('查院校库') + '<p class="g-sub">正在打开…</p>'; }
  const f = LB.f, cats = m.cats.filter(c => c.trk === f.trk);
  const sub = f.trk ? `<select id="lb-sub" data-lb="f" aria-label="细分方向"><option value="">细分方向：全部</option>${cats.map(c => `<optgroup label="${esc(c.l)}"><option value="@${esc(c.k)}" ${f.sub === '@' + c.k ? 'selected' : ''}>${esc(c.l)}（全部）</option>${c.subs.map(s => `<option ${f.sub === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</optgroup>`).join('')}</select>` : '';
  const some = LB.q.trim() || Object.values(f).some(Boolean);
  const G = lbIsG(), num = x => Number(x || 0).toLocaleString('en-US');
  const has = !lbGrad() ? `日本 ${m.schools} 所学校、${num(m.n)} 个专业的入试资料` : !G ? `日本 ${m.underschools} 所学校、${num(m.under)} 个专业的入试资料`
    : [m.grad ? `日本 ${m.gradschools} 所大学院、${num(m.grad)} 个专业的入试资料` : '', m.profs ? `${num(m.profs)} 位教授` : ''].filter(Boolean).join('，');
  return `${lbHead('查院校库')}<p class="g-sub">${has}，整理自各校官网和募集要项。${G && !m.grad ? '大学院的入试日程还在整理，现在先能查教授。' : ''}报名前请以学校最新公布的为准。</p>${lbSides()}
    <div class="lb-q"><input type="text" id="lb-q" maxlength="80" autocomplete="off" enterkeyhint="search" value="${esc(LB.q)}" placeholder="${G ? '学校、研究科、教授名字、研究内容' : '学校、学部、专业，例：武藏野美术 / 动画'}" aria-label="${G ? '搜学校、研究科、教授' : '搜学校、学部、专业'}"><button type="button" class="btn pri" data-lb="go">搜索</button></div>
    <div class="lb-f">${lbSel('lb-trk', '文理艺', [['', '文理艺：全部'], ...LB_TRK], f.trk)}${sub}${m.years.length > 1 ? lbSel('lb-year', '年度', [['', '年度：全部'], ...m.years.map(y => [String(y), y + ' 年度'])], f.year) : ''}${lbSel('lb-level', '类别', [['', '类别：全部'], ...lbLevels()], f.level)}${lbSel('lb-due', '出愿时间', LB_DUE, f.due)}${lbSel('lb-visa', '学生情况', LB_VISA, f.visa)}${lbSel('lb-region', '地区', [['', '地区：全部'], ...m.regions], f.region)}${lbSel('lb-stype', '学校类型', [['', '学校类型：全部'], ...m.types], f.stype)}</div>
    ${some ? '<p class="lb-clr"><button type="button" class="v2-link" data-lb="clear">清掉条件</button></p>' : ''}
    <div aria-live="polite">${lbProfs()}${libList()}</div>`;
}
function libList(){
  if (LB.ferr) return `<section class="card g-card"><p class="g-note">${esc(LB.ferr)}</p><p><button type="button" class="btn" data-lb="refind">再试一次</button></p></section>`;
  const r = LB.res;
  const bare = lbIsG() && !LB.menu.grad;   // 大学院的专业还没录，只查得到教授
  if (!r) return LB.busy ? '<p class="lb-n">正在查…</p>' : bare ? '<p class="lb-n">写上教授的名字、学校或者研究内容再点「搜索」，也可以在上面选「艺术」再选细分方向。</p>' : `<p class="lb-n">写上学校或专业的名字再点「搜索」，也可以直接选上面的条件。</p><div class="lb-quick"><button type="button" data-lb="quick" data-v="open">现在可以出愿的 ›</button><button type="button" data-lb="quick" data-v="d30">30 天内截止的 ›</button></div>`;
  if (!r.n && bare) return lbProfs() ? '' : '<p class="lb-n">请再选一个细分方向，或者写上教授的名字、学校、研究内容再点「搜索」。</p>';
  if (!r.n) return '<p class="lb-n">没有符合条件的专业。换个说法，或者少选一个条件再试试。查不到不等于学校没有招生，也可能是还没有录进来。</p>';
  const left = r.n - LB.rows.length;
  return `<p class="lb-n ${LB.busy ? 'dim' : ''}">符合条件的有 <b>${r.n}</b> 个专业、${r.schools} 所学校，${[r.live ? `其中 ${r.live} 个还没截止` : r.unk ? '' : '这一年度各轮都已经截止', r.unk ? `${r.live ? '' : '其中 '}${r.unk} 个入试日期还没录全，要看官方页面` : ''].filter(Boolean).join('，')}。${r.live ? '截止近的排在前面。' : ''}</p>
    <div class="lb-list ${LB.busy && !LB.more ? 'dim' : ''}">${LB.rows.map(libItem).join('')}</div>
    ${left > 0 ? `<button type="button" class="btn g-big ${LB.busy ? 'off' : ''}" data-lb="more">${LB.busy && LB.more ? '正在读…' : `再看后面的 ${Math.min(30, left)} 个（还有 ${left} 个）`}</button>` : ''}`;
}
function libItem(p){
  const on = LB.open === p.id;
  return `<article class="card lb-i ${on ? 'on' : ''}"><button type="button" class="lb-h" data-lb="open" data-v="${esc(p.id)}" aria-expanded="${on}">
      <span class="lb-s"><b>${esc(p.school)}</b>${p.cn && p.cn !== p.school ? `<span class="muted small">${esc(p.cn)}</span>` : ''}</span>
      <span class="lb-p">${esc(lbName(p))}</span>
      <span class="lb-t">${lbNext(p)}<span class="muted xs">${[p.year + ' 年度', p.level, p.stype, p.region].filter(Boolean).map(esc).join(' · ')}</span></span></button>
    ${on ? `<div class="lb-b">${LB.full[p.id] ? libFull(LB.full[p.id]) : LB.oerr[p.id] ? `<p class="g-note">${esc(LB.oerr[p.id])}　<button type="button" class="v2-link" data-lb="reopen" data-v="${esc(p.id)}">再试一次</button></p>` : '<p class="muted small">正在读取…</p>'}</div>` : ''}</article>`;
}
// 一栏的文字：分轮次写的，开头的【Ⅰ期】加粗
const lbTxt = t => esc(t).replace(/(^|\n)(【[^】\n]{1,80}】)/g, '$1<b>$2</b>').replace(/\n/g, '<br>');
const lbUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
function libFull(p){
  const i = p.info || {}, day = [['出愿', r => [lbD(r.apply_start), lbD(r.apply_end)].some(Boolean) ? `${lbD(r.apply_start)}〜${lbD(r.apply_end)}` : ''], ['材料必着', r => lbD(r.docs_due)], ['一次发表', r => lbD(r.first_result)], ['笔试', r => lbD(r.written_date)], ['面试', r => lbD(r.interview_date)], ['合格发表', r => lbD(r.result_date)], ['手续截止', r => lbD(r.procedure_due)]];
  const rounds = p.rounds.map(r => { const x = r.info || {}, v = LB_VTAG[x.r_visa], u = lbUrl(x.r_url), u2 = lbUrl(x.r_url2);
    return `<div class="lb-r ${r.over ? 'over' : ''}"><div class="lb-rh"><b>${esc(r.name || '入试')}</b>${x.r_intake ? lbTag(x.r_intake + '入学') : ''}${r.over ? lbTag('已截止') : ''}${v ? lbTag(...v) : ''}</div>
      <dl class="lb-d">${day.map(([l, g]) => { const t = g(r); return t ? `<div><dt>${l}</dt><dd>${esc(t)}</dd></div>` : ''; }).join('')}</dl>
      ${[[x.r_mode, x.r_place].filter(Boolean).join(' · '), x.content, x.r_note].filter(Boolean).map(t => `<p>${lbTxt(t)}</p>`).join('')}
      ${u || u2 ? `<p>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">这一轮的官方页面</a>` : ''}${u && u2 ? '　' : ''}${u2 ? `<a href="${esc(u2)}" target="_blank" rel="noopener noreferrer">这一轮的要项 PDF</a>` : ''}</p>` : ''}</div>`; }).join('');
  const SKIP = ['school_cn', 'school_en', 'school_type', 'track', 'url', 'url2', 'verified_on'], gs = [...new Set(SF_P.map(f => f.g))];
  const groups = gs.map(g => { const fs = SF_P.filter(f => f.g === g && !f.core && !SKIP.includes(f.k) && i[f.k]); return fs.length ? `<h4>${g === '来源' ? '其他' : esc(g)}</h4><dl class="lb-kv">${fs.map(f => `<dt>${esc(f.l)}</dt><dd>${lbTxt(i[f.k])}</dd>`).join('')}</dl>` : ''; }).join('');
  const u = lbUrl(i.url), u2 = lbUrl(i.url2);
  return `<h4>入试日程</h4>${rounds || '<p class="muted small">入试日期还没录。</p>'}${isGradLv(p.level) ? prfSlot({school: p.school, faculty: p.faculty || '', dept: p.dept || ''}, {mode: 'dept', pid: p.id}) : ''}${groups}
    <div class="row lb-a">${u ? `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer">官方入试页面</a>` : ''}${u2 ? `<a class="btn sm" href="${esc(u2)}" target="_blank" rel="noopener noreferrer">募集要项 PDF</a>` : ''}${i.verified_on ? `<span class="muted xs">资料整理到 ${esc(i.verified_on)}</span>` : ''}</div>`;
}

/* ───────── 读 ───────── */
const LB_KEEP = 3 * 60e3;   // 读过的专业资料最多用 3 分钟，再点开就重新读（教务可能刚改了截止日，或者刚把这一页关掉）
const libForget = () => { LB.full = {}; LB.at = {}; LB.oerr = {}; LB.gen = (LB.gen || 0) + 1; };
// 链接停掉、过期、这一页被关掉：手上的名单和资料都收起来，只留一句话
function libShut(m){ if (!/打不开了|已经过期|没有开放查院校库/.test(m)) return false; libForget(); Object.assign(LB, {err: m, res: null, rows: [], open: '', busy: false}); LB.seq++; lbDraw(); return true; }
async function libOpen(){
  if (LB.opening) return; LB.opening = true;
  try { LB.menu = await lbRpc('menu'); LB.err = ''; } catch(e) { LB.err = e.message; }
  LB.opening = false; lbDraw();
}
const libF = () => { const f = LB.f, o = {w: libWords(LB.q)}; ['year', 'level', 'region', 'stype', 'visa', 'due', 'trk'].forEach(k => { if (f[k]) o[k] = f[k]; }); if (!f.level && lbGrad()) o.level = LB.side; if (f.trk && f.sub) { if (f.sub[0] === '@') o.cat = f.sub.slice(1); else o.sub = f.sub; } return o; };
async function libFind(more){
  const n = ++LB.seq, f = more ? LB.last : libF(), off = more ? LB.rows.length : 0;
  LB.last = f; LB.busy = true; LB.more = !!more; LB.ferr = ''; lbDraw();
  let r = null, er = ''; try { r = await lbRpc('find', {f, off}); } catch(e) { er = e.message; }
  if (n !== LB.seq) return;   // 等的时候又换了条件：这一次的不要了
  LB.busy = false;
  if (er) { if (libShut(er)) return; if (more) toast(er, true); else { LB.ferr = er; LB.res = null; LB.rows = []; } }
  else { if (!more) libForget(); const have = new Set(more ? LB.rows.map(x => x.id) : []); LB.res = r; LB.menu.today = r.today; const add = r.rows.filter(x => !have.has(x.id)); LB.rows = more ? LB.rows.concat(add) : r.rows; if (more && !add.length) LB.res.n = LB.rows.length; if (!more) LB.open = ''; }
  lbDraw();
}
async function libGet(id){
  if (LB.full[id] && Date.now() - LB.at[id] < LB_KEEP) return; delete LB.full[id]; delete LB.oerr[id]; const g = LB.gen; lbDraw();
  let x = null, er = ''; try { x = await lbRpc('get', {id}); } catch(e) { er = e.message; }
  if (g !== LB.gen) return;   // 等的时候又重新查过了：这一份不要，点开时再读新的
  if (x) { LB.full[id] = x; LB.at[id] = Date.now(); } else if (libShut(er)) return; else LB.oerr[id] = er;
  if (LB.open === id) lbDraw();
}

/* ───────── 点、选、回车 ───────── */
const libGo = () => { const el = document.getElementById('lb-q'); if (el) LB.q = el.value; const some = LB.q.trim() || Object.values(LB.f).some(Boolean); if (!some) { LB.seq++; LB.busy = false; LB.res = null; LB.rows = []; LB.ferr = ''; LB.last = null; lbDraw(); return; } libFind(); };
document.addEventListener('input', e => { if (e.target.id === 'lb-q') { LB.q = e.target.value; if (!lbGuest) S.dirtyMain = false; } });   // 搜索框里的字不算「没保存的内容」
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.id === 'lb-q') { e.preventDefault(); e.target.blur(); libGo(); } });
document.addEventListener('change', e => { const t = e.target; if (!t.dataset || t.dataset.lb !== 'f') return; const k = t.id.slice(3); LB.f[k] = t.value; if (k === 'trk') LB.f.sub = ''; libGo(); });
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-lb]'); if (!a || a.dataset.lb === 'f') return; const k = a.dataset.lb, v = a.dataset.v;
  if (k === 'go' || k === 'refind') libGo();
  else if (k === 'again') { LB.err = ''; LB.menu = null; lbDraw(); }
  else if (k === 'side') { if (LB.side !== v) { LB.side = v; LB.f.level = ''; LB.open = ''; LB.res = null; LB.rows = []; libGo(); } }
  else if (k === 'quick') { LB.f.due = v; libGo(); }
  else if (k === 'clear') { LB.q = ''; const el = document.getElementById('lb-q'); if (el) el.value = ''; Object.keys(LB.f).forEach(x => { LB.f[x] = ''; }); libGo(); }
  else if (k === 'more') { if (!LB.busy) libFind(true); }
  else if (k === 'open') { LB.open = LB.open === v ? '' : v; lbDraw(); if (LB.open) libGet(v); }
  else if (k === 'reopen') { delete LB.oerr[v]; lbDraw(); libGet(v); }
});
