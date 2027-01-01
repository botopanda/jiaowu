/* ══════════════════════════════════════════════════════════════
   大学院的教授（2027-01-01，数据库第 93 步）
   一、教授名单：某个专攻的、按名字或研究内容搜到的。教务的院校库、老师学生家长的院校库、外部链接（ai.html）用的是这同一份
   二、意向教授：挂在学生的志望校下面。教务加、教务改；老师看得到；学生家长看得到是谁、联系到哪一步，看不到备注
   三、导入教授库（只有教务 · 管理）：把「一行一个专攻」的表按人合起来再送进数据库
   外部链接只加载第一段用得到的东西：app.js 里的 openModal、act 这些，只在点教务的按钮时才会用到
   ══════════════════════════════════════════════════════════════ */
const PRF = {m: new Map(), n: 0, stat: null, statAt: 0, pend: null};
const PRF_KEEP = 3 * 60e3, PRF_FIRST = {dept: 6, search: 3};   // 读过的名单最多用 3 分钟；一开始先列几位
const prfGuest = typeof TOK !== 'undefined';   // 外部链接那一页
const prfStaff = () => !prfGuest && typeof ME === 'function' && typeof isAdmin === 'function' && isAdmin() && !PEEK;
const prfRpc = q => prfGuest ? rpc('guest_prof_find', {tok: TOK, q}) : rpc('prof_find', {q});
// 样式和「查院校库」放在同一个文件里：外部链接那一页由 guest.js 加载，教务系统里在这里加载（带着同一个版本号）
if (!prfGuest) { const l = document.createElement('link'); l.id = 'lib-css'; l.rel = 'stylesheet'; l.href = 'guest_lib.css?' + (((document.currentScript || {}).src || '').split('?')[1] || 'v=x'); document.head.appendChild(l); }
const isGradLv = lv => lv === '大学院' || lv === '研究生';

/* ───────── 一、教授名单 ───────── */
// 2027 年度招不招：官网写明了的照写，没写的说「要问学校」，不猜
const prfAdm = a => { const y = a.y ? a.y + ' 年度' : ''; return a.adm === '招' ? [y + '招生', 'ok'] : a.adm === '不招' ? [y + '不招生', 'bad'] : a.adm === '未定' ? [y + '招不招还没定', 'mid'] : ['招不招要问学校', '']; };
const prfYm = s => { const m = /^(\d{4})-(\d{2})/.exec(s || ''); return m ? `${m[1]} 年 ${+m[2]} 月` : String(s || ''); };
function prfTags(a, own){
  const g = {'不在指导名单': ['不在指导教员名单里', 'bad'], '补助或只上课': ['只辅助指导或上课', 'bad'], '须共同指导': ['要和别的教授共同指导', 'mid']}[a.g];
  const same = own && own.length > 1 && new Set(own.map(x => x.adm)).size > 1 ? own : [a], adm = same.map(x => { const [t, c] = prfAdm(x); return [(same.length > 1 || /博士|研究生/.test(x.c || '')) && x.c ? x.c + '：' + t : t, c]; });   // 修士和博士招得不一样：分开写
  return [...adm, a.re && [prfYm(a.re) + '退职', 'mid'], g, a.un && ['方向要再确认', '']].filter(Boolean).map(([t, c]) => `<span class="art-chip ${c}">${esc(t)}</span>`).join('');
}
// 这位教授在眼前这个专攻的那几条：写明了这个专攻的只看这些，没有才看「只写到研究科」的（数据库算人数也是这样）；搜出来的名单不限专攻。招生的排前面
const PRF_RANK = {'招': 1, '未定': 2, '不招': 4};
const prfMine = (p, s) => { const q = s.q, x = s.o.mode !== 'dept' ? p.at : p.at.filter(a => a.f === q.faculty && (!q.dept || a.d === q.dept || !a.d)), e = s.o.mode === 'dept' && q.dept ? x.filter(a => a.d === q.dept) : [];
  return (e.length ? e : [...x]).sort((a, b) => (PRF_RANK[a.adm] || 3) - (PRF_RANK[b.adm] || 3)); };
const prfWhere = a => [a.f, a.d].filter(Boolean).join(' ') || a.raw || '';
const prfUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
/* 详细资料（2027-01-02，数据库第 94 步）：栏目名 → 教授库表里的栏目。前面的给所有人看；核对说明（note）数据库只给教务和老师 */
const PRF_INFO = [['field', '专门领域'], ['theme', '研究主题'], ['work', '代表作品'], ['paper', '著作・论文'], ['show', '展览・活动'], ['award', '受赏'], ['edu', '学历'], ['career', '经历'], ['class', '担当科目'],
  ['want', '想收的学生・事前联系'], ['msg', '给学生的话'], ['lab', '研究室'], ['site', '个人网站']];
const prfLines = t => String(t || '').split(/(https?:\/\/[^\s<>"；;、，（）「」]+)/).map((x, n) => n % 2 ? `<a href="${esc(x)}" target="_blank" rel="noopener noreferrer">${esc(x.length > 60 ? x.slice(0, 57) + '…' : x)}</a>` : esc(x)).join('').replace(/\n/g, '<br>');   // 先认网址再转义：带 & 的网址不会断
const prfLink = (u, t) => prfUrl(u) ? `<a href="${esc(prfUrl(u))}" target="_blank" rel="noopener noreferrer">${t}</a>` : '';
const prfG = {'在指导名单': '在指导教员名单里', '在教员名单': '在大学院教员名单里，能不能当指导教员没写', '不在指导名单': '不在指导教员名单里', '补助或只上课': '只辅助指导或上课', '须共同指导': '要和别的教授共同指导'};
function prfMore(p, s){   // 展开以后看到的：本人的资料 → 每个专攻能不能报 → 这所学校大学院的资料 → 核对说明
  const i = p.info || {}, z = (s.sch || {})[p.school] || {}, row = (l, h) => h ? `<div><dt>${l}</dt><dd>${h}</dd></div>` : '';
  const own = PRF_INFO.filter(([k]) => k !== 'theme' && !(k === 'field' && (p.area || '').includes(i.field))).map(([k, l]) => row(l, i[k] && prfLines(i[k]))).join('') + row('身份', i.kind && esc(i.kind)) + row('要留意', i.tip && prfLines(i.tip)) + row('别的写法', p.alias && esc(p.alias));
  const seen = new Set(), at = p.at.map(a => `${[a.c, prfWhere(a)].filter(Boolean).map(esc).join(' · ')}<br><span class="muted">${[prfG[a.g], prfAdm(a)[0], a.re && prfYm(a.re) + '退职'].filter(Boolean).map(esc).join('，')}</span>`).filter(h => !seen.has(h) && seen.add(h));
  const src = String(i.src || '').split(/[\s；;]+/).map(prfUrl).filter(Boolean), links = [prfLink(i.list, '教员一览'), ...src.slice(0, 4).map((u, n) => prfLink(u, src.length > 1 ? `招生名单的依据 ${n + 1}` : '招生名单的依据'))].filter(Boolean);
  const sch = row('研究生制度', z.res && (esc({'有': '有，外国人可以申请', '无': '没有，或者不收外国人', '/': '官网没查到'}[z.res] || z.res) + (z.res_note ? '<br>' + prfLines(z.res_note) : ''))) + row('官方页面', [prfLink(z.exam, '大学院入试'), prfLink(z.res_url, '研究生'), prfLink(z.expo, '毕业展・修了展')].filter(Boolean).join('　'));
  return own + row('能不能报', at.join('<br>')) + row('官方资料', links.join('　')) + (sch ? `<div class="prf-dh">${esc(p.school)}的大学院</div>${sch}` : '') + (p.note || z.note ? `<div class="prf-dh">核对说明<span class="muted">（教务和老师看得到）</span></div>${row('这位教授', p.note && prfLines(p.note))}${row('这所学校', z.note && prfLines(z.note))}` : '');
}
function prfItem(p, s){
  const a = prfMine(p, s)[0] || p.at[0] || {}, dept = s.o.mode === 'dept', mine = p.at.filter(x => prfWhere(x) === prfWhere(a)), rest = [...new Set(p.at.map(prfWhere))].filter(w => w !== prfWhere(a)), u = prfUrl(p.url), i = p.info || {}, dirs = [...new Set(p.at.flatMap(x => x.dirs || []))].filter(x => x && !/不明/.test(x));
  const admOf = w => { const xs = p.at.filter(x => prfWhere(x) === w), mix = new Set(xs.map(x => x.adm)).size > 1; return [...new Set(xs.map(x => ((mix || /博士|研究生/.test(x.c || '')) && x.c ? x.c + '：' : '') + prfAdm(x)[0]))].join('，'); };   // 修士和博士不一样：写明是哪个
  const also = rest.length ? `<p class="prf-w">${dept ? '同时在' : '也在'} ${rest.map(w => `${esc(w)}（${esc(admOf(w))}）`).join('、')}</p>` : '';
  return `<li class="prf-i"><div class="prf-h"><b>${esc(p.name)}</b>${p.title ? `<span class="muted small">${esc(p.title)}</span>` : ''}${prfTags(a, mine)}</div>
    ${dept ? (!s.q.dept && a.d ? `<p class="prf-w">${esc(a.d)}</p>` : '') : `<p class="prf-w"><b>${esc(p.school)}</b> ${esc(prfWhere(a))}</p>`}
    ${dirs.length ? `<p class="prf-w">方向：${dirs.map(esc).join('、')}</p>` : ''}${p.area ? `<p class="prf-a">${esc(p.area)}</p>` : ''}${i.theme ? `<p class="prf-a"><span class="muted">研究主题</span> ${prfLines(i.theme)}</p>` : ''}${also}
    ${p.info ? `<details class="prf-d" data-prfd="${esc(p.id)}" ${s.open && s.open.has(p.id) ? 'open' : ''}><summary>详细资料</summary><dl>${prfMore(p, s)}</dl></details>` : ''}
    <div class="prf-b">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">官网上的介绍</a>` : ''}${p.checked ? `<span class="muted xs">${esc(p.checked)} 核对</span>` : ''}${prfStaff() && s.o.pick ? `<button type="button" class="btn sm" data-prf="pick" data-v="${esc(p.id)}" data-s="${s.id}">选这位</button>` : prfStaff() ? `<button type="button" class="btn sm" data-prf="add" data-v="${esc(p.id)}" data-s="${s.id}">加到学生</button>` : ''}</div></li>`;
}
function prfHtml(s){
  const dept = s.o.mode === 'dept', h = t => `<h4 class="prf-t">${t}</h4>`;
  if (s.err) return `${h('教授')}<p class="muted small">教授名单没读出来（${esc(s.err)}）。<button type="button" class="prf-l" data-prf="retry" data-s="${s.id}">再读一次</button></p>`;
  if (!s.rows) return `${h('教授')}<p class="muted small">正在读教授名单…</p>`;
  if (!s.n) return dept ? `${h('教授')}<p class="muted small">这个专攻的教授还没有录。没录不等于没有，请看官方页面。</p>` : s.o.quiet ? '' : `${h('教授')}<p class="muted small">${s.o.pick ? '没有对得上的教授。换个字试试，或者在下面手写。' : '没有对得上的教授。'}</p>`;
  const rows = s.only ? s.rows.filter(p => prfMine(p, s).some(a => a.adm === '招')) : s.rows, show = rows.slice(0, s.show), total = s.only ? s.yes : s.n, left = total - show.length;
  const own = dept && s.q.dept ? show.filter(p => p.at.some(a => a.f === s.q.faculty && a.d === s.q.dept)) : show, oth = dept && s.q.dept ? show.filter(p => !own.includes(p)) : [];
  return `${h(`${dept ? '教授' : s.o.pick ? '教授库里的' : '对得上的教授'} <b>${s.n}</b> 位${s.yes ? `<span class="muted small">，写明招生的 ${s.yes} 位</span>` : ''}${s.yes && s.yes < s.n ? `<button type="button" class="prf-l" data-prf="only" data-s="${s.id}">${s.only ? '全部都看' : '只看招生的'}</button>` : ''}`)}
    ${own.length ? `<ul class="prf-list">${own.map(p => prfItem(p, s)).join('')}</ul>` : ''}
    ${oth.length ? `<p class="prf-g">同一个研究科的教授，官网没有写是哪个专攻</p><ul class="prf-list">${oth.map(p => prfItem(p, s)).join('')}</ul>` : ''}
    ${left > 0 ? `<button type="button" class="btn sm prf-m" data-prf="more" data-s="${s.id}" ${s.busy ? 'disabled' : ''}>${s.busy ? '正在读…' : `再看后面的（还有 ${left} 位）`}</button>` : ''}`;
}
// 在页面上留一块放教授名单：q 是找什么（学校＋研究科＋专攻，或者搜索词），o.mode＝dept / search。同样的 q 只读一次
function prfSlot(q, o = {}){
  const sig = JSON.stringify([q, o.mode, o.pick || '']); let s = PRF.m.get(sig);
  if (!s) { if (PRF.m.size > 200) PRF.m.clear(); s = {id: 'p' + (++PRF.n), q, o, rows: null, n: 0, yes: 0, err: '', busy: false, at: 0, show: PRF_FIRST[o.mode] || 6, only: false}; PRF.m.set(sig, s); }
  s.o = o; if (s.rows && !s.busy && Date.now() - s.at > PRF_KEEP) s.rows = null;
  if (!s.rows && !s.busy && !s.err) prfLoad(s);
  return `<div class="prf" data-prfslot="${s.id}" data-pid="${esc(o.pid || '')}">${prfHtml(s)}</div>`;
}
const prfById = id => [...PRF.m.values()].find(s => s.id === id);
const prfPaint = s => document.querySelectorAll(`[data-prfslot="${s.id}"]`).forEach(el => { el.innerHTML = prfHtml(s); });
async function prfLoad(s, more){
  s.busy = true; const seq = s.seq = (s.seq || 0) + 1;
  if (s.o.wait && !more) { await new Promise(r => setTimeout(r, s.o.wait)); if (s.seq !== seq) return; if (!document.querySelector(`[data-prfslot="${s.id}"]`)) { s.busy = false; return; } }   // 一边打字一边搜的：停下来、还在页面上的才去读
  let r = null, er = ''; try { r = await prfRpc({...s.q, ...(s.only && s.o.mode !== 'dept' ? {adm: '招'} : {}), off: more ? s.rows.length : 0}); } catch(e) { er = (e && e.message) || '读不出来'; }
  if (s.seq !== seq) return; s.busy = false;
  if (er) { if (prfGuest && typeof libShut === 'function' && libShut(er)) return; if (more) toast(er, true); else s.err = er; }
  else { s.sch = {...(more ? s.sch : {}), ...(r.sch || {})}; const have = new Set(more ? s.rows.map(x => x.id) : []), add = r.rows.filter(x => !have.has(x.id)); s.rows = more ? s.rows.concat(add) : r.rows; if (!s.only || s.o.mode === 'dept') { s.n = r.n; s.yes = r.yes; } if (!more) s.at = Date.now(); if (more && !add.length) { if (s.only) s.yes = s.rows.length; else s.n = s.rows.length; } }
  prfPaint(s);
}
document.addEventListener('toggle', e => { const d = e.target; if (!d.dataset || !d.dataset.prfd) return; const el = d.closest('[data-prfslot]'), s = el && prfById(el.dataset.prfslot); if (!s) return; s.open = s.open || new Set(); s.open[d.open ? 'add' : 'delete'](d.dataset.prfd); }, true);
const prfForget = () => PRF.m.clear();
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-prf]'); if (!b) return; const k = b.dataset.prf, s = prfById(b.dataset.s);
  if (k === 'add' || k === 'pick') { const p = s && (s.rows || []).find(x => x.id === b.dataset.v); if (!p) return; if (k === 'add') tpFrom(p, s, (b.closest('[data-prfslot]') || b).dataset.pid || ''); else tpPick(p).catch(() => {}); return; }   // 没加成的原因 act 已经提示了
  if (!s) return;
  if (k === 'retry') { s.err = ''; prfLoad(s); prfPaint(s); }
  else if (k === 'only') { s.only = !s.only; s.show = PRF_FIRST[s.o.mode] || 6; if (s.o.mode !== 'dept') { s.rows = null; prfLoad(s); } prfPaint(s); }
  else if (k === 'more') { s.show += 30; const have = s.only ? s.rows.filter(p => prfMine(p, s).some(a => a.adm === '招')).length : s.rows.length; if (s.show > have && s.rows.length < (s.only && s.o.mode !== 'dept' ? s.yes : s.n)) prfLoad(s, true); prfPaint(s); }
});

/* ───────── 二、意向教授 ───────── */
const TP_ST = ['还没联系', '已发邮件', '有回信', '同意出愿', '不收'], TP_CLS = {'还没联系': 'mute', '已发邮件': 'blue', '有回信': 'gold', '同意出愿': 'ok', '不收': 'seal'};
const tpChk = x => x.gone ? '已不在任' : x.moved ? (x.raw ? '可能不在这个专攻了' : '不在这个专攻') : x.raw ? '在不在这个专攻还没核对' : '';   // 教务和老师才有这几项
const tpOf = tid => (DB.target_profs || []).filter(x => x.target_id === tid).sort((a, b) => (a.seq || 0) - (b.seq || 0));
const tpGradTarget = t => tpOf(t.id).length > 0 || (stu(t.student_id) || {}).grad === true || /研究科|大学院|専攻|学府|修士/.test(t.school || '');
function tpBlock(t, edit){   // 志望校卡片里的一块（track.js targetCard）
  const xs = tpOf(t.id); if (!xs.length && !(edit && DB.target_profs && tpGradTarget(t))) return '';
  return `<div class="tp">${xs.length ? `<div class="muted small">意向教授</div>${xs.map(x => `<div class="tp-i"><div class="row"><b>${esc(x.name)}</b>${x.title ? `<span class="muted small">${esc(x.title)}</span>` : ''}<span class="tag ${TP_CLS[x.status] || 'mute'}">${esc(x.status)}</span>${tpChk(x) ? `<span class="tag ${x.gone ? 'seal' : x.moved ? 'gold' : 'mute'}">${tpChk(x)}</span>` : ''}${edit ? `<button class="btn sm tp-e" data-act="tp-edit" data-v="${esc(x.id)}">改</button>` : ''}</div>
      ${x.area ? `<div class="small muted">${esc(x.area)}</div>` : ''}${x.note ? `<div class="small" style="white-space:pre-wrap"><span class="muted">备注</span> ${esc(x.note)}</div>` : ''}</div>`).join('')}` : ''}
    ${edit ? `<div><button class="btn sm" data-act="tp-new" data-v="${esc(t.id)}">＋ 加意向教授</button></div>` : ''}</div>`;
}
const tpTarget = id => (DB.targets || []).find(t => t.id === id);
const tpSchool = t => String(t.school || '').split(/[／/]/)[0].trim();
// 从志望校卡片加：先列这所学校的教授，可以搜；教授库里没有的手写
const TP = {t: null, q: '', all: false, from: null};
function tpNew(tid){ const t = tpTarget(tid); if (!t) return; Object.assign(TP, {t, q: '', all: false});
  openModal(`${mHead('加意向教授')}<p class="muted small">${esc((stu(t.student_id) || {}).name || '')} · ${esc(t.school)}</p>
    <div class="row"><input type="search" id="tp-q" placeholder="教授的名字、研究内容，例：田中 / 映像" style="flex:1;min-width:180px" aria-label="搜教授"><label class="small"><input type="checkbox" id="tp-all"> 别的学校也找</label></div>
    <div id="tp-list">${tpList()}</div>
    <div class="fields"><label class="field"><span>教授库里没有的，手写名字</span><input type="text" id="tp-name" maxlength="80"></label><label class="field"><span>职位（可以不写）</span><input type="text" id="tp-title" maxlength="40"></label></div>
    <div class="row"><button class="btn" data-act="tp-hand">手写加上</button></div>`, true); }
function tpList(){ const w = typeof libWords === 'function' ? libWords(TP.q) : []; const q = {...(TP.all ? {} : {school: tpSchool(TP.t)}), ...(w.length ? {w} : {})};
  return TP.all && !w.length ? '<p class="muted small">写上名字或者研究内容再找。</p>' : prfSlot(q, {mode: 'search', pick: TP.t.id, wait: w.length ? 400 : 0}); }
// 在院校库页上加：不重画整页（不然点开的专攻会收起来），只把数据换成新的
async function tpKeep(fn, args, msg){
  if (S.page !== 'schools') return act(fn, args, msg, () => closeModal());
  if (act.busy) { toast('上一个操作还在进行，请稍等一下', true); return; }
  act.busy = true; document.body.classList.add('busy');
  try {
    try { await rpc(fn, args); } catch(e) { toast(e.message, true); return; }
    closeModal(); try { await load(); toast(msg); } catch(e) { toast('已经保存好了，但页面没刷新出来。请刷新一下页面再看，不用再点保存', true, 6000); }
  } finally { act.busy = false; document.body.classList.remove('busy'); }
}
const tpProgOf = t => (t.program_id && typeof PROG !== 'undefined' && PROG || []).find(g => g.id === t.program_id);
const tpOther = (p, t) => { const g = tpProgOf(t); return g ? g.school !== p.school : !fz(t.school).startsWith(fz(p.school)); };   // 教授是别的学校的（校名要从头对上：「南九州大学」里也有「九州大学」）
const tpHandOf = (tid, p) => tpOf(tid).find(x => !x.prof_id && [p.name, p.alias].filter(Boolean).some(n => fz(x.name) === fz(n)));
const tpOkMsg = (tid, p, t) => tid && !tpOther(p, t) && tpHandOf(tid, p) ? `以前手写的「${p.name}」已经连上教授库，联系情况和备注都留着` : '';
async function tpPick(p){ const t = TP.t; if (!t) return;
  if (tpOther(p, t) && !confirm(`${p.name}是${p.school}的教授，这所志望校写的是「${t.school}」。确定加到这里吗？`)) return;
  await act('target_prof_save', {d: {target_id: t.id, prof_id: p.id}}, tpOkMsg(t.id, p, t) || `加好了：${p.name}。联系到哪一步，在志望校卡片上点「改」`, () => closeModal());
  const x = tpOf(t.id).find(y => y.prof_id === p.id); if (x && x.moved) toast(`加好了。不过教授库里，${p.name}不在这所志望校对应的专攻，请确认一下`, true, 8000);
}
function tpEdit(id){ const x = (DB.target_profs || []).find(y => y.id === id); if (!x) return; const t = tpTarget(x.target_id) || {};
  openModal(`${mHead('意向教授')}<p class="muted small">${esc((stu(x.student_id) || {}).name || '')} · ${esc(t.school || '')}</p>
    ${x.prof_id ? `<p><b>${esc(x.name)}</b> ${esc(x.title || '')}${x.area ? `<br><span class="muted small">${esc(x.area)}</span>` : ''}</p>${x.gone ? '<div class="note warn">最新的教授库里，这位已经不在任。请到官网确认，换一位或者删掉。</div>' : x.moved ? '<div class="note warn">最新的教授库里，这位不在这所志望校对应的专攻（可能换了专攻，或者志望校改过）。' + (x.raw ? '另有一条所属还没核对。' : '') + '请到官网确认。</div>' : x.raw ? '<div class="muted small">教授库里还没核对这位在哪个专攻。</div>' : ''}`
      : `<div class="fields"><label class="field"><span>名字</span><input type="text" id="tp-name" maxlength="80" value="${esc(x.name)}"></label><label class="field"><span>职位</span><input type="text" id="tp-title" maxlength="40" value="${esc(x.title || '')}"></label></div>`}
    <label class="field"><span>联系到哪一步（学生和家长看得到）</span><select id="tp-st">${TP_ST.map(s => `<option ${s === x.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="field"><span>备注（教务和老师看得到，学生和家长看不到）</span><textarea id="tp-note" maxlength="1000" style="min-height:72px">${esc(x.note || '')}</textarea></label>
    <div class="row"><button class="btn pri" data-act="tp-save" data-v="${esc(x.id)}" data-ver="${esc(x.updated_at || '')}">保存</button><button class="btn danger" data-act="tp-del" data-v="${esc(x.id)}" data-ver="${esc(x.updated_at || '')}" style="margin-left:auto">删除</button></div>`, true); }
// 从院校库的教授加：选学生 → 加进已有的志望校，或者同时新建一所
function tpFrom(p, s, pid){   // pid＝点的那张卡片是哪个专业（大学院和研究生、不同年度共用一份教授名单，编号不能从名单上取）
  const ss = DB.students.filter(x => x.active !== false).sort((a, b) => (b.grad === true) - (a.grad === true) || pyCmp(a.name, b.name));
  if (!ss.length) { toast('还没有学生', true); return; }
  const ats = p.at.filter(a => a.f), here = s.o.mode === 'dept' ? [{f: s.q.faculty, d: s.q.dept || '', pid}] : ats.map(a => ({f: a.f, d: a.d, pid: ''}));
  TP.from = {p, ats: here.filter((a, i) => here.findIndex(b => b.f === a.f && b.d === a.d) === i)};
  const g = (l, xs) => xs.length ? `<optgroup label="${l}">${xs.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup>` : '';
  openModal(`${mHead('加到学生')}<p><b>${esc(p.name)}</b> ${esc(p.title || '')}<br><span class="muted small">${esc(p.school)} ${esc(prfWhere(here[0] ? {f: here[0].f, d: here[0].d} : p.at[0] || {}))}</span></p>
    <label class="field"><span>学生</span><select id="tp-stu"><option value="">请选学生</option>${g('大学院', ss.filter(x => x.grad === true))}${g('学部', ss.filter(x => x.grad !== true))}</select></label>
    <div id="tp-tg"></div><div class="row"><button class="btn pri" data-act="tp-from-go">加上</button></div>`, true);
}
const tpProg = a => (typeof PROG !== 'undefined' && PROG || []).filter(g => isGradLv(g.level) && g.school === TP.from.p.school && g.faculty === a.f && (g.dept || '') === (a.d || '')).sort((x, y) => (x.level === '大学院' ? 0 : 1) - (y.level === '大学院' ? 0 : 1) || y.year - x.year)[0];
function tpTargets(sid){   // 选了学生以后：这位学生已经有的、同一所学校的志望校；下面是新建一所
  if (!sid) return ''; const F = TP.from, ts = targetsOf(sid).filter(t => !tpOther(F.p, t));
  const ats = F.ats.length ? F.ats : [{f: '', d: '', pid: ''}], w = a => [a.f, a.d].filter(Boolean).join(' ');
  // 对得上这个专攻的：连着院校库专业的看那个专业，手写的要整个名字一样（「甲専攻」不能算「甲乙専攻」）
  const nm = s => fz(s).replace(/[／\/\s]/g, ''), same = t => { const g = tpProgOf(t); return F.ats.some(a => g ? g.faculty === a.f && (!a.d || !g.dept || g.dept === a.d) : w(a) && nm(t.school) === nm(F.p.school + w(a))); };
  const fit = t => F.ats.some(a => a.pid && t.program_id) ? F.ats.some(a => a.pid === t.program_id) : same(t), bare = t => !t.program_id && nm(t.school) === nm(F.p.school);   // bare＝只写了学校、没写专攻的
  const hits = F.ats.length ? ts.filter(fit) : ts.filter(t => (tpProgOf(t) || {}).level !== '学部'), bares = F.ats.length ? ts.filter(bare) : [];
  const dim = F.ats.length ? ts.filter(t => !tpProgOf(t) && !fit(t) && !bare(t)) : [], sure = t => F.ats.some(a => (a.pid && a.pid === t.program_id) || (a.d && (g => g ? g.faculty === a.f && g.dept === a.d : nm(t.school) === nm(F.p.school + w(a)))(tpProgOf(t))));   // dim＝手写的、看不准是哪个专攻的
  const best = hits.length === 1 && (sure(hits[0]) || (!dim.length && !bares.length)) ? hits[0] : !hits.length && bares.length === 1 && !dim.length && !ts.some(same) ? bares[0] : null;   // 只有一个说得准的才先选好；另外还有可能是的，让教务自己选
  const defNew = !hits.length && !bares.length && ats.length === 1 && ts.every(t => tpProgOf(t) && !same(t));   // 有手写的、看不准是不是这个专攻的，或者同一个专攻别的年度、研究生已经有了的：不先选「新建」，免得建出第二所
  return `<div class="field"><span>加到哪一所志望校</span>${ts.map(t => `<label class="tp-r"><input type="radio" name="tp-t" value="${esc(t.id)}" ${t === best ? 'checked' : ''}> <span>${esc(t.school)}<span class="muted xs"> ${esc(t.tier)}${same(t) && !fit(t) && tpProgOf(t) ? ` · ${tpProgOf(t).year} 年度${tpProgOf(t).level}` : ''}${!F.ats.length || same(t) || bare(t) ? '' : tpProgOf(t) ? ' · 不是这个专攻' : ' · 手写的，请看是不是这个专攻'}${tpOf(t.id).length ? ` · 已有 ${tpOf(t.id).length} 位教授` : ''}</span></span></label>`).join('')}
      ${ats.map((a, i) => `<label class="tp-r"><input type="radio" name="tp-t" value="new:${i}" ${defNew ? 'checked' : ''}> <span>新建志望校：${esc([F.p.school, [a.f, a.d].filter(Boolean).join(' ')].filter(Boolean).join('／'))}</span></label>`).join('')}</div>
    <label class="field"><span>新建的放在哪一档</span><select id="tp-tier">${OPT.tier.map(x => `<option ${x === '目标' ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
}
document.addEventListener('click', async e => {
  const a = e.target.closest && e.target.closest('[data-act^="tp-"]'); if (!a) return; const k = a.dataset.act, v = a.dataset.v;
  try {
    if (k === 'tp-new') tpNew(v);
    else if (k === 'tp-edit') tpEdit(v);
    else if (k === 'tp-hand') { const n = val('tp-name').trim(); if (!n) { toast('请写教授的名字', true); return; } await act('target_prof_save', {d: {target_id: TP.t.id, name: n, title: val('tp-title').trim()}}, '加好了', () => closeModal()); }
    else if (k === 'tp-save') { const d = {id: v, ver: a.dataset.ver, status: val('tp-st'), note: val('tp-note').trim()}; if (document.getElementById('tp-name')) { d.name = val('tp-name').trim(); d.title = val('tp-title').trim(); if (!d.name) { toast('请写教授的名字', true); return; } } await act('target_prof_save', {d}, '已保存', () => closeModal()); }
    else if (k === 'tp-del') { const x = (DB.target_profs || []).find(y => y.id === v); if (!x || !confirm(`从这所志望校里删掉「${x.name}」？联系情况和备注也一起删掉。`)) return; await act('target_prof_delete', {xid: v, ver: a.dataset.ver || null}, '已删除', () => closeModal()); }
    else if (k === 'tp-from-go') {
      const sid = val('tp-stu'), r = (document.querySelector('input[name="tp-t"]:checked') || {}).value, F = TP.from; if (!sid) { toast('请先选学生', true); return; } if (!r) { toast('请选加到哪一所志望校', true); return; }
      const d = {prof_id: F.p.id};
      if (r.startsWith('new:')) { const at = F.ats[+r.slice(4)] || {f: '', d: '', pid: ''}, g = at.pid ? (PROG || []).find(x => x.id === at.pid) : tpProg(at), tier = val('tp-tier');
        d.new_target = {student_id: sid, tier, seq: String(targetsOf(sid).filter(x => x.tier === tier).length + 1), school: [F.p.school, [at.f, at.d].filter(Boolean).join(' ')].filter(Boolean).join('／'), program_id: g ? g.id : ''}; }
      else d.target_id = r;
      await tpKeep('target_prof_save', {d}, (d.target_id && tpOkMsg(d.target_id, F.p, tpTarget(d.target_id) || {})) || `加好了：${stu(sid).name} · ${F.p.name}。在学生档案的志望校里看得到`);
    }
    else if (k === 'tp-import-go') await prfImportGo();
  } catch(err) { if (String((err && err.message) || '') !== 'busy') { /* act 已经提示过了 */ } }
});
document.addEventListener('input', e => { if (e.target.id === 'tp-q' && !e.isComposing) { TP.q = e.target.value; const b = document.getElementById('tp-list'); if (b) b.innerHTML = tpList(); } });
document.addEventListener('compositionend', e => { if (e.target.id === 'tp-q') { TP.q = e.target.value; const b = document.getElementById('tp-list'); if (b) b.innerHTML = tpList(); } });
document.addEventListener('change', e => {
  if (e.target.id === 'tp-all') { TP.all = e.target.checked; const b = document.getElementById('tp-list'); if (b) b.innerHTML = tpList(); }
  else if (e.target.id === 'tp-stu') { const b = document.getElementById('tp-tg'); if (b) b.innerHTML = tpTargets(e.target.value); }
  else if (e.target.id === 'prof-file' && e.target.files && e.target.files.length) { const f = e.target.files[0]; e.target.value = ''; prfImportFile(f); }
});

/* ───────── 三、导入教授库 ───────── */
// 选文件的窗口开着的时候，后面的页面可能刚好重画（院校库读完了、后台刷新），原来的选文件框就被换掉，选完没有反应。院校库页上的三个导入按钮：点开时记住那一个框，被换掉了也照样收
document.addEventListener('click', e => {
  const inp = e.target; if (!inp || !['prog-file', 'res-file', 'prof-file'].includes(inp.id)) return;
  inp.addEventListener('change', () => { if (inp.isConnected || !inp.files.length || S.page !== 'schools') return; inp.hidden = true; document.body.appendChild(inp); inp.dispatchEvent(new Event('change', {bubbles: true})); inp.remove(); }, {once: true});
}, true);
const PRF_COLS = {code: '编号', un: '把握', dir: '方向', f1: '院校库大类', f2: '院校库细分方向', school: '学校', course: '课程', raw: '研究科・专攻・领域', name: '教授', alias: '别名・另一种写法', title: '职位', area: '细分・研究领域', st: '复查结果', tip: '提醒', g: '指导资格',
  adm: '2027年度招生', re: '退职预定', url0: '教授介绍页（原表）', url1: '复查依据', checked: '复查日期', of: '官方研究科', od: '官方专攻', kind: '身份', tip2: '其他提醒', memo: '复查说明', list: '教员一览页（原表）'};
const PRF_TIP = {'理论研究型': '偏理论研究，不是创作', '方向不太对口': '专门领域和这里标的方向不完全一样'}, PRF_TIP_OK = /^(理论研究型|方向不太对口|专门职课程|只收女生|有指导期限|\d{4}年\d+月入学的(募集|出愿)已(结束|截止)(（\d{4}年\d+月考试那一轮，之后的轮次只招别的课程）)?|能不能当主指导要先问学校|报考前要先和(大学院入試グループ|入試課|学校|教授|导师)商量(（※印）)?)$/;   // 认得的才给所有人看，别的说法一律只写进核对说明
const prfTips = s => String(s || '').split(/[、；;\n](?![^（]*）)/).map(x => x.trim()).filter(Boolean), PRF_DEL = '清除';   // 空着＝不动，写「清除」＝删掉（数据库那边照这个办）
const prfSplit = s => String(s || '').split(/[｜|]/).map(x => x.trim()).filter(Boolean);
// 表里一行＝一位教授在一个专攻；同一所学校、同名的合成一位。不在任、查不到的不导入——但以前导入过的要送一次「不在」，才会从名单上消失
function rowsToProfs(rows){
  const txt = v => v && typeof v === 'object' && 'num' in v ? v.num : String(v ?? '').trim();
  const hi = rows.findIndex(r => r && r.some(c => txt(c) === '教授') && r.some(c => txt(c) === '学校')); if (hi < 0) throw new Error('这张表里没有「学校」「教授」这两栏，不像是大学院教授库');
  const head = rows[hi].map(txt), ix = {}; Object.entries(PRF_COLS).forEach(([k, l]) => { ix[k] = head.findIndex(h => h === l || (k === 'adm' && /^\d{4}年度招生$/.test(h)) || ((k === 'of' || k === 'od') && h.startsWith(l) && /^(・コース・領域)?(（.*）|\(.*\))?$/.test(h.slice(l.length)))); });
  const miss = ['code', 'school', 'name', 'title', 'course', 'raw', 'area', 'st', 'adm', 'g', 'of', 'od'].filter(k => ix[k] < 0); if (miss.length) throw new Error('这张表缺少：' + miss.map(k => PRF_COLS[k]).join('、') + '。缺了栏目导进去，教授原来的资料会被清掉，所以先不导。请用整理好的「导入用」那一份');
  PRF_INFO.forEach(([k, l]) => { ix['i_' + k] = head.indexOf(l); }); const hasI = k => ix[k] >= 0, plus = (o, k, v, sep = '\n') => { v = String(v || '').trim(); if (v && !(o[k] || '').includes(v)) o[k] = [o[k], v].filter(Boolean).join(sep); };
  const g = (r, k) => ix[k] < 0 ? '' : txt(r[ix[k]]), day = v => { if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); const n = +v; return n > 30000 && n < 80000 ? new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10) : ''; };
  const by = new Map(), bad = [], mix = [], unk = []; let n = 0, off = 0, noat = 0; const G = ['在指导名单', '须共同指导', '补助或只上课', '不在指导名单'], gBest = (a, b) => { const i = G.indexOf(a), j = G.indexOf(b); return i < 0 ? b : j < 0 || i <= j ? a : b; };
  const admCol = head.find(h => /^\d{4}年度招生$/.test(h)), y = admCol ? admCol.slice(0, 4) : '2027';
  rows.slice(hi + 1).forEach((r, ri) => {
    const school = r && g(r, 'school'), name = r && g(r, 'name'); if (!school || !name) return; n++;
    const key = school + '|' + fz(name), on = ['在任', '有变化'].includes(g(r, 'st')); if (!on) off++;
    if (!on && !['不在', '查不到'].includes(g(r, 'st'))) unk.push(`第 ${hi + ri + 2} 行 ${school} ${name}：复查结果「${g(r, 'st')}」`); else if (on && !['招', '不招', '未定', '不明', ''].includes(g(r, 'adm'))) unk.push(`第 ${hi + ri + 2} 行 ${school} ${name}：招生「${g(r, 'adm')}」`);
    let p = by.get(key); if (!p) by.set(key, p = {codes: [], school, name, alias: '', title: '', area: '', url: '', checked: '', fields: [], at: [], info: {}});
    if (on) { const f = p.info; PRF_INFO.forEach(([k]) => { const v = g(r, 'i_' + k); if (v === PRF_DEL) f[k] = f[k] || PRF_DEL; else if (v) { if (f[k] === PRF_DEL) f[k] = ''; plus(f, k, v); } });
      if (hasI('kind')) { f.kind = f.kind || ''; if (!['', '不明', '专任'].includes(g(r, 'kind'))) plus(f, 'kind', g(r, 'kind'), '、'); } if (hasI('list')) { f.list = f.list || prfUrl(g(r, 'list').split(/[\s；;]+/)[0]); } if (hasI('url1')) { f.src = f.src || ''; g(r, 'url1').split(/[\s；;]+/).map(prfUrl).forEach(u => plus(f, 'src', u)); }
      const T = prfTips(g(r, 'tip2')), del = k => g(r, k) === PRF_DEL; if (hasI('tip2')) { f.tip = f.tip || (del('tip2') ? PRF_DEL : ''); T.forEach(t => { if (PRF_TIP_OK.test(t)) { if (f.tip === PRF_DEL) f.tip = ''; plus(f, 'tip', PRF_TIP[t] || t); } }); }
      if (hasI('memo')) { p.note = p.note || (del('memo') ? PRF_DEL : ''); const m = [g(r, 'memo'), ...T.filter(t => !PRF_TIP_OK.test(t))].filter(t => t && t !== PRF_DEL).join('；'); if (m && p.note === PRF_DEL) p.note = ''; if (m && !p.note.includes(m)) p.note += `${p.note ? '\n' : ''}【${[g(r, 'dir'), g(r, 'course')].filter(Boolean).join(' · ')}】${m}`; } }
    if (g(r, 'code')) p.codes.push(g(r, 'code')); else unk.push(`第 ${hi + ri + 2} 行 ${school} ${name}：没填编号`);
    if (on || !p.title) p.title = g(r, 'title') || p.title; if (!p.alias) p.alias = g(r, 'alias');
    const ar = g(r, 'area').replace(/^官网未写研究主题[；;]?\s*/, ''); if (ar && !p.area.includes(ar)) p.area = [p.area, ar].filter(Boolean).join('；').slice(0, 400);
    const u = [g(r, 'url0'), ...g(r, 'url1').split(/[\s；;]+/)].find(x => /^https?:\/\//i.test(x)); if (u && !p.url) p.url = u;
    const ck = day(g(r, 'checked')); if (ck > p.checked) p.checked = ck;
    [g(r, 'f1'), g(r, 'f2'), g(r, 'dir')].filter(Boolean).forEach(x => x.split(/[、,，]/).forEach(z => { if (z.trim() && !p.fields.includes(z.trim())) p.fields.push(z.trim()); }));
    const base = {c: g(r, 'course'), raw: g(r, 'raw'), adm: g(r, 'adm') === '不明' ? '' : g(r, 'adm'), y, g: g(r, 'g'), st: on ? g(r, 'st') : '不在', un: g(r, 'un') === '拿不准' || /方向不太对口/.test(g(r, 'tip')), re: g(r, 're'), dirs: g(r, 'dir') ? [g(r, 'dir')] : []};
    let fs = prfSplit(g(r, 'of')), ds = prfSplit(g(r, 'od')); if (!fs.length && on) noat++;
    if (fs.length > 1 && ds.length && fs.length !== ds.length) { if (on) bad.push(`第 ${hi + ri + 2} 行 ${school} ${name}`); fs = []; ds = []; }   // 写了几个研究科、几个专攻，个数对不上：不猜，这一行先不挂
    // 研究科一个、专攻几个：每个专攻一条；研究科也写了几个：按顺序一一对应
    const pairs = !fs.length ? [['', '']] : !ds.length ? fs.map(f => [f, '']) : fs.length > 1 ? fs.map((f, i) => [f, ds[i]]) : ds.map(d => [fs[0], d]);
    pairs.forEach(([f, d]) => { const o = p.at.find(x => x.f === f && x.d === d && x.c === base.c && (f || x.raw === base.raw)); if (!o) { p.at.push({...base, f, d, as: new Set(on && base.adm ? [base.adm] : [])}); return; }
      o.dirs = [...new Set([...o.dirs, ...base.dirs])]; if (!on) return;
      if (o.st === '不在') { Object.assign(o, {...base, dirs: o.dirs}); } else { o.g = gBest(o.g, base.g); o.re = [o.re, base.re].filter(Boolean).sort()[0] || ''; o.un = o.un && base.un; if (base.st === '有变化') o.st = base.st; }
      if (base.adm) o.as.add(base.adm); });
  });
  // 同一个专攻有几行、招不招写得不一样：不按先后挑一个，标「要问学校」，导入前说一声
  const list = [...by.values()].map(p => ({...p, fields: p.fields.join('、'), at: p.at.map(({as, ...a}) => { if (as.size > 1) mix.push(`${p.school} ${p.name} ${[a.f, a.d].filter(Boolean).join(' ') || a.raw}`); return {...a, adm: as.size === 1 ? [...as][0] : ''}; })})); return {list, n, off, noat, bad, mix, unk, on: list.filter(p => p.at.some(a => a.st !== '不在')).length};
}
// 导入前先走一遍：认人的办法、先后和数据库一样（先按学校＋名字，再按编号）。lost＝会从专攻下面消失的；ren＝认成改了名的；mv＝编号换到了另一位教授名下的；clash＝认不清是谁的，不让导
// 一个编号一直只归同一位教授。新出现的名字用了别人的编号、导完以后一个编号归两个人、一位的编号分给了两位、两位的编号合到一位（名字填错了行就会这样），都算认不清
function prfDiff(old, src){
  const S = new Map(), at = (k, d) => { if (!S.has(k)) S.set(k, d); return S.get(k); }; old.forEach(o => at(o.school, []).push({o, n: fz(o.name), codes: o.codes, at: null}));
  const had = new Set(old.map(o => o.school + '|' + fz(o.name))), key = p => p.school + '|' + fz(p.name);
  const was = new Map(), busy = new Set(); old.forEach(o => o.codes.forEach(c => was.set(o.school + '|' + c, o)));
  src.forEach(p => p.codes.forEach(c => { const o = was.get(p.school + '|' + c); if (o && key(o) !== key(p)) { busy.add(key(o)); busy.add(key(p)); } }));
  // 名字对得上的先认：不然改了一半名字的，会被另一行先占走。编号有进出的排最前面，同一批存进去：中途断了也不会留下一个编号两个人
  const named = src.filter(p => had.has(key(p))), list = [...named.filter(p => busy.has(key(p))), ...named.filter(p => !busy.has(key(p))), ...src.filter(p => !had.has(key(p)))], ren = [], mv = [], clash = [];
  list.forEach(p => { const g = at(p.school, []), n = fz(p.name); let x = g.find(y => y.n === n);
    if (!x) { x = g.find(y => y.codes.some(c => p.codes.includes(c))); if (x && x.at) clash.push(`${p.school} ${x.name}、${p.name}：编号都是 ${p.codes.find(c => x.codes.includes(c))}`); else if (x) ren.push(`${p.school} ${x.o.name} → ${p.name}`); }
    if (!x) { x = {o: null}; g.push(x); const c = p.codes.find(c => was.has(p.school + '|' + c)); if (c) clash.push(`${p.school} ${p.name}：编号 ${c} 以前是「${was.get(p.school + '|' + c).name}」的`); }
    if (x.o) p.codes.forEach(c => { const o = was.get(p.school + '|' + c); if (o && o !== x.o) mv.push(`${p.school} ${c}：${o.name} → ${p.name}`); }); p.was = x.o ? x.o.name : ''; Object.assign(x, {n, codes: p.codes, at: p.at, name: p.name}); });
  S.forEach((g, school) => { const own = new Map(); g.forEach(x => new Set(x.codes).forEach(c => { const q = own.get(c); if (q) clash.push(`${school} ${q.name || q.o.name}、${x.name || x.o.name}：编号都是 ${c}`); else own.set(c, x); }));
    const nm = x => x.name || x.o.name, uq = xs => [...new Set(xs.filter(Boolean))], say = xs => xs.map(n => `「${n}」`).join('、');
    g.filter(x => x.o).forEach(x => { const to = uq(x.o.codes.map(c => own.get(c))).filter(y => y.o), from = uq(x.codes.map(c => was.get(school + '|' + c)));
      if (to.length > 1) clash.push(`${school} ${x.o.name}：名下的编号这次分给了${say(to.map(nm))}`); if (from.length > 1) clash.push(`${school} ${nm(x)}：名下的编号以前是${say(from.map(o => o.name))}的`); }); });
  const lost = [...S.values()].flat().flatMap(x => { if (!x.o || !x.at || x.at.every(a => a.st === '不在')) return [];   // 整个人不在任了的不算；表里没有的人不会动
    const k = a => [a.f, a.d, a.c].join('|'), is = new Set(x.at.map(k));   // 表里写明这个专攻已经不在的，也不算
    return x.o.at.filter(y => !is.has(y.join('|'))).map(([f, d, c]) => `${x.o.school} ${x.o.name}：${[f, d].filter(Boolean).join(' ')}${c ? `（${c}）` : ''}`); });
  return {list, lost, ren, mv: [...new Set(mv)], clash: [...new Set(clash)]};
}
// 教授库同一个文件里的「学校一览」：研究生制度、大学院入试页、修了展页。没有这一页就不导
const PRS_COLS = {res: '研究生制度', res_note: '研究生制度说明', res_url: '研究生制度依据', exam: '大学院入试页', expo: '毕业・修了展页'};
function rowsToSchools(rows){
  const txt = v => v && typeof v === 'object' && 'num' in v ? v.num : String(v ?? '').trim(), hi = rows.findIndex(r => r && r.some(c => txt(c) === '学校') && r.some(c => txt(c) === '研究生制度') && !r.some(c => txt(c) === '教授')); if (hi < 0) return [];
  const head = rows[hi].map(txt), g = (r, l) => head.indexOf(l) < 0 ? '' : txt(r[head.indexOf(l)]);   // 表里没有的栏目、空着的、「未查」：不送，原来的留着
  return rows.slice(hi + 1).filter(r => r && g(r, '学校')).map(r => { const o = {school: g(r, '学校'), info: {}}, m = g(r, '备注');
    Object.entries(PRS_COLS).forEach(([k, l]) => { const v = g(r, l); if (!v || v === '未查') return; if (v === PRF_DEL) { o.info[k] = v; return; } const x = /^(res_url|exam|expo)$/.test(k) ? prfUrl(v.split(/[\s；;]+/)[0]) : v; if (x) o.info[k] = x; });
    if (m && m !== '未查') o.note = m; return o; });
}
async function prfImportFile(file){
  try {
    if (file.size > 20 * 1024 * 1024) { toast('这个文件太大，最多 20MB', true); return; }
    const csv = /\.csv$/i.test(file.name); await importBusy(file); let x, sch = [];
    try { const buf = csv ? null : await file.arrayBuffer(); x = rowsToProfs(csv ? readCsv(await file.text()) : await readXlsx(buf, /^教授库$/)); if (buf) sch = rowsToSchools(await readXlsx(buf, /^学校一览$/, true)); } finally { importIdle(); }
    if (!x.list.length) { toast('表里没有教授', true); return; }
    try { await rpc('prof_schools_import', {rows: []}); } catch(e) { toast(`数据库还没有放详细资料的地方（第 94 步），先不导入：导了也存不下来（${e.message}）`, true, 10000); return; }
    // 现在挂在某个专攻、这次的表里没有的：逐位比出来，先列给人看（多半是对照表没给全，导入以后会从那个专攻下面消失）。没读到现在的名单就不让导
    let old; try { old = await rpc('profs_links', {}); } catch(e) { toast(`没读到系统里现在的教授名单，没法比对，先不导入。请再试一次（${e.message}）`, true, 8000); return; }
    const df = prfDiff(old, x.list), less = df.lost, stop = [...x.unk, ...df.clash], few = (xs, n = 5) => esc(xs.slice(0, n).join('、')) + (xs.length > n ? ` 等 ${xs.length} 处` : '');
    PRF.pend = stop.length ? null : df.list; PRF.pendSch = sch; PRF.seen = JSON.stringify(old); const tick = (id, t) => stop.length ? '' : `<label class="small"><input type="checkbox" class="tp-ok" id="${id}"> ${t}</label>`; const all = xs => xs.length > 5 ? `<details><summary>全部列出来</summary>${xs.map(esc).join('<br>')}</details>` : ''; const sc = new Set(x.list.map(p => p.school)).size, rich = x.list.filter(p => p.at.some(a => a.st !== '不在') && PRF_INFO.some(([k]) => (p.info || {})[k])).length;
    openModal(`${mHead('导入教授库')}<div class="stats"><div class="stat"><small>在任的教授</small><b>${x.on}</b></div><div class="stat"><small>学校</small><b>${sc}</b></div><div class="stat"><small>表里的行数</small><b>${x.n}</b></div></div>
      <div class="note">表里一行是一位教授在一个专攻，同一所学校的同一位教授合成一位。已经导入过的会更新，学生志望校里加过的意向教授不会断。表里没有的教授不动。${rich ? `<br>带详细资料（作品、经历、受赏这些）的有 ${rich} 位。` : ''}${sch.length ? `<br>「学校一览」里 ${sch.length} 所学校的大学院资料一起导入。` : ''}</div>
      ${stop.length ? `<div class="note warn"><b>这份表里有 ${stop.length} 处要先改好，现在不能导入</b>：${few(stop)}${df.clash.length ? '。同一个编号要一直是同一位教授：只是改了名字的，这位的几行一起改；其实是两个人的，给新的那位换一个没用过的编号' : ''}${all(stop)}</div>` : ''}${less.length ? `<div class="note warn"><b>导入以后，有 ${less.length} 处教授会从专攻下面消失</b>：${few(less)}。如果不是真的换了专攻，多半是「专攻写法对照」没给全，请先不要导入。${all(less)}${tick('tp-less-ok', '看过了，这些教授真的不在这些专攻了')}</div>` : ''}${df.ren.length ? `<div class="note warn">编号一样、名字不一样，会当成<b>同一位教授改了名</b>（学生加过的也跟着改）：${few(df.ren)}。如果其实是两个人，请先不要导入：作品、经历这些也会跟着换到新名字下面。${all(df.ren)}${tick('tp-ren-ok', '看过了，都是同一个人改了名')}</div>` : ''}${df.mv.length ? `<div class="note warn"><b>有 ${df.mv.length} 个编号换到了另一位教授名下</b>：${few(df.mv)}。多半是名字填错了行，请先看一下表；确实重新编过号的才导入。${all(df.mv)}${tick('tp-mv-ok', '看过了，确实重新编过号')}</div>` : ''}${x.bad.length ? `<div class="note warn">研究科和专攻的个数对不上，先不挂在专攻下面：${few(x.bad)}${all(x.bad)}</div>` : ''}${x.mix.length ? `<div class="note warn">同一个专攻招不招写得不一样，先标「要问学校」：${few(x.mix)}${all(x.mix)}</div>` : ''}
      ${x.noat ? `<div class="note warn">有 ${x.noat} 行还没填「官方研究科」。这些教授搜名字找得到，但不会出现在院校库的专攻下面。</div>` : ''}${x.off ? `<div class="muted small">写着「不在」「查不到」的 ${x.off} 行不列给人看。</div>` : ''}
      <div class="row">${stop.length ? '' : '<button class="btn pri" data-act="tp-import-go">确认导入</button>'}<button class="btn" data-act="close">${stop.length ? '关掉' : '取消'}</button></div>`, true);
  } catch(e) { toast(e.message, true, 8000); }
}
async function prfImportGo(){
  const list = PRF.pend; if (!list || PRF.run) return; if ([...document.querySelectorAll('.tp-ok')].some(c => !c.checked)) { toast('上面黄色的提醒还没看完：看过没问题的，先在那一条下面打勾，再导入', true); return; } PRF.run = true; document.body.classList.add('busy'); let n = 0, u = 0, i = 0;
  try { if (JSON.stringify(await rpc('profs_links', {})) !== PRF.seen) { PRF.pend = null; closeModal(); toast('打开这个窗口以后，教授名单又变过了。这次没有导入，请重新选一次文件', true, 10000); return; }
    for (; i < list.length; i += 150) { const r = await rpc('profs_import', {rows: list.slice(i, i + 150)}); n += r.new; u += r.updated; }
    if ((PRF.pendSch || []).length) await rpc('prof_schools_import', {rows: PRF.pendSch}).catch(e => toast(`教授导好了，学校的大学院资料没导进去：${e.message}`, true, 10000)); }
  catch(err) { toast(`导入到第 ${i + 1} 位（${list[i].school} ${list[i].name}）附近时出错了：${err.message}。前面 ${i} 位已经导入。改好以后把整份再导一次就行，不会重复`, true, 15000); return; }
  finally { PRF.run = false; document.body.classList.remove('busy'); prfForget(); PRF.statAt = 0; }
  PRF.pend = null; closeModal(); await prfStat(true); await load().catch(() => {}); if (S.page === 'schools') render(); toast(`导入完成：新增 ${n} 位，更新 ${u} 位`, false, 8000);
}
// 教务的院校库：一共多少位、有哪些专攻在院校库里找不到
async function prfStat(force){ if (!prfStaff() || PRF.statBusy || (!force && Date.now() - PRF.statAt < 10 * 60e3)) return PRF.stat; PRF.statBusy = true; const was = PRF.stat && PRF.stat.profs;
  try { PRF.stat = await rpc('profs_stat', {}); } catch(e) {} PRF.statAt = Date.now(); PRF.statBusy = false;
  if (!force && PRF.stat && PRF.stat.profs !== was && S.page === 'schools' && !document.querySelector('.modal, .pg-card[open]') && !/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) render(); return PRF.stat; }
function prfStatLine(){ const s = PRF.stat, gone = prfStaff() ? (DB.target_profs || []).filter(x => x.gone || x.moved) : [], full = PROG_SIDE === '院' && s && s.profs, k = (s && s.miss) || []; if (!full && !gone.length) return '';
  return `<div class="muted small prf-st">${!full ? '' : `教授库：${s.profs} 位、${s.schools} 所学校，能在专攻下面看到的 ${s.on} 位${s.at ? `，${esc(String(s.at).slice(0, 10))} 导入` : ''}。${s.raw ? `还有 ${s.raw} 位没对上官方的研究科，搜名字找得到。` : ''}${k.length ? `<details><summary>院校库里没有这些专攻（${k.length}${k.length >= 60 ? ' 个以上' : ' 个'}）</summary>${k.map(x => `${esc(x.school)} ${esc([x.f, x.d].filter(Boolean).join(' '))}（${x.n} 位）`).join('<br>')}</details>` : ''}`}${gone.length ? `<details ${gone.length < 4 ? 'open' : ''}><summary>学生的意向教授里，有 ${gone.length} 位要确认</summary>${gone.map(x => `${esc((stu(x.student_id) || {}).name || '')} · ${esc((tpTarget(x.target_id) || {}).school || '')} · ${esc(x.name)}（${tpChk(x)}）`).join('<br>')}</details>` : ''}</div>`; }
const prfImportBtn = () => prfStaff() && isTop() ? `<label class="btn sm" for="prof-file" title="大学院教授库的 Excel 或 CSV">导入教授库</label><input type="file" id="prof-file" accept=".xlsx,.csv" hidden>` : '';
