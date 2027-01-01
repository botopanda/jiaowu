/* ══════════════════════════════════════════════════════════════
   新版面（2026-11-22 第一批）：「课程册」＋「白底 · 一点蓝」＋ 三列逐级
   · 叠在原来的系统上：读数据、保存、弹窗、权限检查全部沿用原来的（app.js 等），这里只换「样子」
   · 默认看新版；顶上一条「这是新版 · 不习惯？切回旧版」，点「知道了」就不再出现
   · 每个人的选择跟着自己的链接存（数据库第 64 步）；数据库还没加第 64 步时只记在这台设备上
   · 第一批做好的页：
       教务 —— 学生档案、老师档案、待处理（三列）、课表与排课（老师 × 一周）
       老师 —— 我的学生、反馈批改（三列）、课表（一周）
       学生 —— 首页（按科目翻）、课表、作业（要交 / 等批改 / 批改好了）
       家长 —— 首页、课表
   · 还没重做的页：放在新版的框里，里面暂时还是原来的样子（下一批再换）
   · 手机上三列变两步：先名单，点进去看详情，「返回」回到原位置
   ══════════════════════════════════════════════════════════════ */

/* ───────── 新版 / 旧版 ───────── */
const V2 = {ver: null, seen: false, asked: false};
const V2_DEFAULT = 'new';
(function(){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'v2.css?v=' + encodeURIComponent(APP_VER || 'x'); document.head.appendChild(l); })();
const v2Key = () => { const m = ME(); return 'jw_ui:' + (m.id || `${m.role}:${m.student_id || m.teacher_id || m.name || ''}`); };
const V2_FORCE = (p => p === 'old' || p === 'new' ? p : '')(new URLSearchParams(location.search).get('ui'));   // 地址后面加 &ui=old / &ui=new：这一次按指定的版本打开（不存，测试、截图用）
function v2Init(){
  if (V2.ver) return;
  if (V2_FORCE){ V2.ver = V2_FORCE; V2.seen = true; V2.asked = true; return; }
  let c = null; try { c = JSON.parse(localStorage.getItem(v2Key()) || 'null'); } catch(e) {}
  V2.local = c && (c.ver === 'old' || c.ver === 'new') ? c : null;   // 这台设备上记的（数据库还没记时，拿它补上去）
  V2.ver = V2.local ? V2.local.ver : V2_DEFAULT; V2.seen = !!(c && c.seen);
}
function v2Save(){ if (PEEK) return; try { localStorage.setItem(v2Key(), JSON.stringify({ver: V2.ver, seen: V2.seen})); } catch(e) {} }   // 「打开看看」时不动本机记的
// 打开后在后台读数据库里记的选择（换了设备也一样）；和本机记的不一样就按数据库的重画
// Codex 复查第 9 条：读回来之前用户已经点过切换 → 以用户刚点的为准；数据库里还没记、这台设备记过 → 把这台的补进数据库
async function v2Pref(){
  if (PEEK) return;
  try {
    const r = await rpc('ui_pref_load'); if (!r) return;
    v2ThemeSync(r);
    if (V2.touched) return;
    let ver = r.ver === 'old' || r.ver === 'new' ? r.ver : null;
    if (!ver && V2.local){ ver = V2.local.ver; rpc('ui_pref_set', {ver, why: null}).then(() => V2.seen && !r.seen && rpc('ui_pref_set', {ver: 'seen'})).catch(() => {}); }
    ver = ver || V2_DEFAULT;
    const seen = !!r.seen || V2.seen;
    if (ver !== V2.ver || seen !== V2.seen){
      V2.ver = ver; V2.seen = seen; v2Save();
      const busy = document.querySelector('.modal') || S.dirtyMain || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if (!busy) render();
    }
  } catch(e) {}   // 数据库还没加第 64 步：只用本机记的
}
// 第 66 步：配色跟着链接走。数据库里记的和这台设备不一样 → 用数据库的；数据库还没记、这台选过 → 补进数据库；读回来之前刚点过 → 以刚点的为准
function v2ThemeSync(r){
  if (V2.themeTouched || !('theme' in r)) return;   // 数据库还没加第 66 步（读回来没有这一项）：只用这台设备记的
  const db = V2_THEMES.some(x => x[0] === r.theme) ? r.theme : null, cur = v2Theme();
  if (db && db !== cur){
    V2.theme = db; try { localStorage.setItem(v2ThemeKey(), db); } catch(e) {}
    if (document.body.classList.contains('v2')) document.body.dataset.theme = db;
    document.querySelectorAll('.v2-sw').forEach(b => { const on = b.dataset.v === db; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  } else if (!db && cur !== 'notion') rpc('ui_theme_set', {theme: cur}).catch(() => {});
}
function v2Set(ver, why){
  V2.ver = ver; V2.seen = true; V2.touched = true; v2Save();
  if (!PEEK) rpc('ui_pref_set', {ver, why: why || null}).catch(() => toast('网络不稳，这次只在这台设备上换了；换别的手机、电脑打开可能还是原来的', true, 6000));
  closeModal(); render(); window.scrollTo(0, 0);
  toast(ver === 'old' ? '已切回旧版。想回来，点最上面的「回到新版」' : '已换成新版');
}
function v2OldAsk(){
  openModal(`${mHead('切回旧版')}
  <div class="small">切回以后，下次打开也是旧版；想回来，点页面最上面的「回到新版」就行。</div>
  <label class="field"><span>新版哪里不好用？（可以不写；写了我们会照着改）</span><textarea id="v2-why" maxlength="500" placeholder="例：找不到某个按钮、字太小、手机上不好点"></textarea></label>
  <div class="row" style="justify-content:flex-end"><button class="btn" data-act="close">再用用新版</button><button class="btn pri" data-act="v2-ui-old">切回旧版</button></div>`);
}
const v2OldBar = () => `<div class="v2-oldbar" role="status"><span>现在是旧版页面</span><button type="button" class="btn sm" data-act="v2-ui-new">回到新版</button></div>`;
const v2Banner = () => V2.seen || PEEK ? '' : `<div class="v2-banner" role="status"><span><b>这是新版页面</b><span class="muted"> · 不习惯的话可以切回旧版</span></span><span class="v2-banner-acts"><button type="button" class="v2-link" data-act="v2-ui-old-ask">切回旧版</button><button type="button" class="btn sm" data-act="v2-ui-seen">知道了</button></span></div>`;
const v2UiRow = () => PEEK ? '' : `<section class="card v2-uirow"><div><b>页面样子</b><div class="muted xs">现在用的是新版。不习惯可以切回旧版，以后随时能换回来。</div></div><button class="btn sm" data-act="v2-ui-old-ask">切回旧版</button></section>`;

/* ───────── 外观：四套配色（2026-11-22 提前做；先记在这台设备上，满意了再跟着链接存） ───────── */
const V2_THEMES = [['notion', '白底 · 一点蓝', '默认', '#ffffff', '#f7f7f5', '#2383e2', '#37352f'], ['seaglass', '海玻璃', '清透的海水绿', '#f3f7f7', '#e8eeee', '#006f76', '#d5eeeb'],
  ['sakura', '桜', '很浅的樱花粉', '#fdf7f8', '#f6edef', '#d45d7e', '#fbe3e8'], ['latte', '奶咖', '咖啡店的暖色', '#f6f1ea', '#ede6dd', '#b97a44', '#3b2f2a'],
  ['night', '夜间', '深色，晚上看不刺眼', '#191919', '#262626', '#5aa9f0', '#e6e6e3']];
const v2ThemeKey = () => 'jw_theme:' + (ME().id || ME().role);
function v2Theme(){
  if (V2.theme == null){ let t = ''; if (!PEEK) { try { t = localStorage.getItem(v2ThemeKey()) || ''; } catch(e) {} } V2.theme = V2_THEMES.some(x => x[0] === t) ? t : 'notion'; }
  return V2.theme;
}
const v2Look = () => `<section class="card v2-look"><div><b>外观</b><div class="muted xs">选一套自己喜欢的颜色，只改你自己看到的样子。科目颜色、完成 / 等待 / 要跟进这些颜色不变。</div></div>
  <div class="v2-sws" role="radiogroup" aria-label="配色">${V2_THEMES.map(([k, t, d, b, c, a, p]) => `<button type="button" role="radio" aria-checked="${v2Theme() === k}" class="v2-sw ${v2Theme() === k ? 'on' : ''}" data-act="v2-theme" data-v="${k}" style="--b:${b};--c:${c};--a:${a};--p:${p}"><span class="pv"><i></i><span><em></em></span></span><span>${t}</span><small>${d}</small></button>`).join('')}</div></section>`;
const v2LookModal = () => openModal(`${mHead('外观')}${v2Look()}<div class="row" style="justify-content:flex-end"><button class="btn pri" data-act="close">好了</button></div>`);

/* ───────── 接管画页面 ───────── */
const renderOld = render;
render = function(){
  if (!DB || !DB.me || ME().role === 'grader') return renderOld();   // 评估老师：只有一页，不分新旧版
  v2Init();
  if (!V2.asked){ V2.asked = true; setTimeout(v2Pref, 0); }
  if (V2.ver === 'old'){
    document.body.classList.remove('v2'); renderOld();
    if (typeof v2PeekDraw === 'function') v2PeekDraw();   // 开着的学生速览收掉（旧版界面没有这一栏）
    if (!PEEK) app.insertAdjacentHTML('afterbegin', v2OldBar());
    return;
  }
  document.body.classList.add('v2'); document.body.dataset.theme = v2Theme();
  S.dirtyMain = false;
  if (!S.v2init){ S.v2init = true; if (ME().role === 'teacher' && S.tab === 'a') S.tab = 'b'; }   // 老师打开先看「我的学生」
  setTimeout(labelTables);
  app.innerHTML = v2Shell();
  v2After();
};
const v2Phone = () => matchMedia('(max-width:760px)').matches;
let v2WasPhone = v2Phone();
addEventListener('resize', () => {   // 电脑窗口拉窄 / 手机横竖屏：跨过手机宽度时重画
  const p = v2Phone(); if (p === v2WasPhone) return; v2WasPhone = p;
  if (DB && V2.ver === 'new' && !document.querySelector('.modal') && !S.dirtyMain && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) render();
});

/* ───────── 小工具 ───────── */
const md = d => sMD(d);   // 2026-12-13：和全站一个写法，不是今年的会带上年份（app.js）
// 下拉框有没有被人动过：页面没写默认选哪一项时，浏览器自己停在第一项，那不算动过（以前一打开「留言 · 跟进」什么都没写，离开也问「有写了一半的内容」）
const selTouched = s => { if (!s.options.length) return false; const d = [...s.options].filter(o => o.defaultSelected).pop(); return s.selectedIndex !== (d ? d.index : 0); };
const v2Day = d => { const n = dBetween(TODAY, d); return n === 0 ? '今天' : n === 1 ? '明天' : `${md(d)} 周${WD[pd(d).getDay()]}`; };
const v2Ava = (name, big) => `<span class="v2-ava ${big ? 'big' : ''}" style="--hc:${hue(String(name || '?'))}" aria-hidden="true">${esc(String(name || '?').slice(0, 1))}</span>`;
const v2Ic = k => `<svg class="v2-ic" viewBox="0 0 24 24" aria-hidden="true">${{search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M15 5l-7 7 7 7"/>', more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>', go: '<path d="M9 5l7 7-7 7"/>'}[k] || ''}</svg>`;
const v2Head = (title, sub = '', acts = '') => `<div class="v2-head"><h1>${title}</h1>${sub ? `<span class="v2-sub">${sub}</span>` : ''}${acts ? `<div class="v2-acts">${acts}</div>` : ''}</div>`;
const v2Box = (title, inner, link = '', cls = '') => `<section class="v2-box ${cls}"><div class="v2-bh"><h3>${title}</h3>${link}</div>${inner}</section>`;
const v2Legacy = (html, narrow) => `<div class="v2-legacy ${narrow ? 'narrow' : ''}">${html}</div>`;
// 一节课旁边的「等批准」：学生申请了改期 / 请假，或者老师申请了调课，都还没批
function v2Flag(l){
  const q = reqOf(l); if (q && q.status === 'pending') return `${q.type}待确认`;
  const x = typeof chPendOf === 'function' && ['admin', 'teacher'].includes(ME().role) ? chPendOf(l.id) : null;
  return x ? `${chLabel(x)}待批准` : '';
}
const v2FlagTag = l => { const f = v2Flag(l); return f ? ` <span class="tag warn">${f}</span>` : ''; };
const nowBJ = () => bjHM();
const v2Next = ls => { const n = nowBJ(); return ls.filter(l => l.status === 'scheduled' && (l.date > TODAY || (l.date === TODAY && l.end > n))); };
const v2Given = n => { n = String(n || '').trim(); return /^[一-鿿]{3}$/.test(n) ? n.slice(1) : n; };   // 「林知夏」→「知夏」；2026-11-25：只有正好 3 个汉字的才去掉姓（「Amber」「欧阳娜娜」「佐藤健太」都用全名）
const v2WkMon = d => { const wd = (pd(d).getDay() + 6) % 7; return addDay(d, -wd); };
const v2Range = days => `${md(days[0])}–${days[6].slice(5, 7) === days[0].slice(5, 7) ? +days[6].slice(8) : md(days[6])}`;

/* ───────── 三列：左菜单（外框）→ 中间名单（搜索＋筛选）→ 右边详情 ─────────
   items：[{k, name, line(已转义的 HTML), flag:[字, 颜色], q(搜索用的字)}]；手机上先名单，点进去整页详情 */
S.v2sel = S.v2sel || {}; S.v2idx = S.v2idx || {}; S.v2q = S.v2q || {}; S.v2chip = S.v2chip || {}; S.v2scroll = S.v2scroll || {};
const v2QOf = s => [s.name, s.code, s.direction, s.track, s.staff, ...DB.courses.filter(c => c.student_id === s.id).map(c => tea(c.teacher_id).name + c.subject)].filter(Boolean).join(' ');
const v2Hit = (id, x) => { const q = (S.v2q[id] || '').trim().toLowerCase(); return !q || String(x.q || x.name).toLowerCase().includes(q); };
function v2Pick(id, items){
  // 选中的不在了（比如刚批完）：停在原来那个位置的下一条；搜索框里有字时，只在搜到的里面选（Codex 复查第 2 条）
  const ok = items.map(x => v2Hit(id, x));
  let i = items.findIndex((x, j) => x.k === S.v2sel[id] && ok[j]);
  if (i < 0){ const from = Math.min(S.v2idx[id] || 0, Math.max(items.length - 1, 0)); i = items.findIndex((x, j) => j >= from && ok[j]); if (i < 0) i = ok.indexOf(true); }
  if (i < 0){ if (S.v2open === id) S.v2open = null; S.v2sel[id] = null; return null; }
  if (v2Phone() && S.v2open === id && items[i].k !== S.v2sel[id]) S.v2open = null;   // 手机上正看的那条已经处理掉了：回到名单
  S.v2sel[id] = items[i].k; S.v2idx[id] = i;
  return items[i];
}
function v2Tri(o){
  const open = S.v2open === o.id && v2Phone();
  const rows = o.items.length ? o.items.map(x => `${x.sep ? `<div class="v2-sep">${x.sep}</div>` : ''}<button type="button" class="v2-row ${x.k === o.sel ? 'on' : ''}" data-act="v2-sel" data-v="${o.id}|${esc(x.k)}" data-q="${esc(x.q || x.name)}">${x.ava === false ? '' : v2Ava(x.ava || x.name)}<span class="tx"><b>${esc(x.name)}</b>${x.line ? `<span>${x.line}</span>` : ''}</span>${x.flag ? `<span class="v2-flag ${x.flag[1] || ''}">${esc(x.flag[0])}</span>` : ''}</button>`).join('')
    : `<div class="v2-empty">${o.empty || '没有'}</div>`;
  return `<div class="v2-tri ${open ? 'open' : ''}" data-tri="${o.id}">
    <aside class="v2-list" aria-label="${esc(o.label || '名单')}">${o.top || ''}
      ${o.search ? `<label class="v2-search">${v2Ic('search')}<input type="search" placeholder="${esc(o.search)}" data-v2q="${o.id}" value="${esc(S.v2q[o.id] || '')}" aria-label="搜索"></label>` : ''}
      ${o.chips && o.chips.length > 1 ? `<div class="v2-chips">${o.chips.map(([k, t, n]) => `<button type="button" class="v2-chip ${o.chip === k ? 'on' : ''}" data-act="v2-chip" data-v="${o.id}|${k}">${t}${n != null ? ` <b>${n}</b>` : ''}</button>`).join('')}</div>` : ''}
      ${o.count ? `<div class="v2-count">${o.count}</div>` : ''}${o.bulk || ''}
      <div class="v2-rows">${rows}</div></aside>
    <section class="v2-det">${open ? `<button type="button" class="v2-back" data-act="v2-back" data-v="${o.id}">${v2Ic('back')}返回</button>` : ''}${o.detail || `<div class="v2-empty big">${o.emptyDet || '在左边选一个'}</div>`}</section></div>`;
}

/* ───────── 外框：左菜单 / 手机底栏 ───────── */
function v2Nav(){
  const me = ME();
  if (me.role === 'admin'){
    const todoN = v2TodoTotal();
    const stuGrp = ['学生', [['students', '学生档案'], ['reviews', '月度家长反馈'], ['apply', '升学与出愿'], ['schools', '院校库'], ['checks', '通关点检'], ...(typeof pgArt === 'function' ? [['art', '作品评估']] : [])]];
    const groups = isTop()
      ? [['日常', [['overview', '总览'], ['calendar', '课表与排课'], ['todo', '待处理', todoN]]], stuGrp, ['管理', [['teachers', '老师档案'], ['payroll', '课时与工资'], ['sys', '链接与备份'], ['log', '改动记录']]]]
      : [['日常', [['overview', '总览'], ['calendar', '课表与排课'], ['todo', '待处理', todoN]]], stuGrp];
    const bar = [['overview', '总览', '总览'], ['todo', '待处理', '待处理', todoN], ['calendar', '课表', '课表与排课'], ['students', '档案', '学生档案'], ['more', '更多', '']];
    return {act: 'page', cur: S.page === 'student' ? 'students' : S.page, groups, bar};
  }
  if (me.role === 'teacher'){
    const n = v2TDue().length + DB.feedbacks.filter(f => f.hw_sub && !f.hw_fb).length + fbBacked().length;   // 2026-11-30：正在上的课不催，下了课才算进数字
    return {act: 'tab', cur: S.tab, groups: [['', [['b', '我的学生'], ['a', '课表'], ['c', '反馈批改', n, '反馈·批改'], ['f', '通关点检'], ...(typeof pgArt === 'function' ? [['g', '作品评估']] : []), ...(typeof libTab === 'function' ? [['h', '院校库']] : []), ['d', '我的']]]],
      bar: [['b', '学生', '我的学生'], ['a', '课表', '课表'], ['c', '批改', '反馈·批改', n], ['d', '我的', '我的']]};
  }
  const s = stu(me.student_id), tabs = sTabs(s), nOf = k => (tabs.find(t => t[0] === k) || [])[2];
  return {act: 'tab', cur: S.tab, groups: [['', tabs.map(([k, t, n]) => [k, t, n])]],
    bar: [['a', '首页', '首页'], ['b', '课表', '课表'], ['c', '作业', '作业', nOf('c')], ['d', '记录', '上课记录', nOf('d')], ['e', PRO() ? '档案' : '我的', PRO() ? '档案' : '我的', nOf('e')]]};
}
function v2Shell(){
  const me = ME(), nv = v2Nav();
  const label = me.role === 'admin' ? (me.owner ? '' : me.level === 'top' ? '教务 · 管理' : '教务') : {teacher: '任课老师', student: '学生', parent: '家长'}[me.role];
  const nm = me.role === 'student' ? `${me.name}同学` : me.role === 'parent' ? `${stu(me.student_id).name}的家长` : me.name;
  const side = nv.groups.map(([g, list]) => (g ? `<div class="v2-grp">${g}</div>` : '') + list.map(([k, t, n, ic]) =>
    `<button type="button" class="v2-nav ${nv.cur === k ? 'on' : ''}" data-act="${nv.act}" data-v="${k}" title="${esc(t)}">${navIcon(ic || t)}<span class="v2-nl">${t}</span>${n ? `<span class="cnt">${n}</span>` : ''}</button>`).join('')).join('');
  const sd = ['student', 'parent'].includes(me.role) ? sSide(stu(me.student_id)) : null;
  const foot = `<div class="v2-foot">${sd ? `<div class="v2-tea">${sd.bottom}</div>` : ''}
    <div class="v2-me">${v2Ava(me.role === 'parent' ? stu(me.student_id).name : me.name)}<span class="v2-nl"><b>${esc(nm)}</b><small>${esc(label || '')}</small></span></div>
    ${me.role === 'admin' ? `<button type="button" class="v2-link v2-nl" data-act="v2-look">外观</button>${sgnLink('v2-link v2-nl')}` : ''}
    ${PEEK ? '' : `<button type="button" class="v2-link v2-nl" data-act="v2-ui-old-ask">切回旧版</button>`}
    ${['student', 'parent'].includes(me.role) ? '' : `<button type="button" class="v2-link v2-nl" data-act="logout" title="让这台设备忘掉你的链接">退出</button>`}</div>`;
  const curT = (nv.groups.flatMap(g => g[1]).find(x => x[0] === nv.cur) || [])[1] || (nv.cur === 'more' ? '更多' : '');
  const bar = `<nav class="v2-tabbar" style="grid-template-columns:repeat(${nv.bar.length},1fr)" aria-label="菜单">${nv.bar.map(([k, t, ic, n]) =>
    `<button type="button" class="${nv.cur === k || (k === 'more' && v2MoreKeys().includes(nv.cur)) ? 'on' : ''}" data-act="${nv.act}" data-v="${k}">${k === 'more' ? `<svg class="nav-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>` : navIcon(ic)}<span>${t}</span>${n ? `<span class="dot">${n}</span>` : ''}</button>`).join('')}</nav>`;
  const peek = PEEK ? `<div class="peek-bar" role="status"><span>正在用「打开看看」查看 <b>${esc(me.name)}</b> 的页面：只能看、不能改，不留登录记录。</span><button class="btn sm" data-act="peek-close">关掉这一页</button></div>` : '';
  return `${peek}<div class="v2-app v2-${me.role}">
    <aside class="v2-side" aria-label="菜单"><div class="v2-brand"><span class="v2-logo" aria-hidden="true">教</span><span class="v2-nl">${me.role === 'admin' ? '学生教务' : esc(nm)}</span></div>${side}${foot}</aside>
    <main class="v2-main"><div class="v2-top"><b>${esc(curT)}</b><span class="v2-top-me">${v2Ava(me.role === 'parent' ? stu(me.student_id).name : me.name)}</span></div>
      ${me.owner ? `<div class="v2-booksw">${bookSwitch()}</div>` : ''}${v2Banner()}${v2Page()}</main></div>${bar}`;
}
// 2026-11-25：手机、平板上左边菜单收起来了，教务和老师找不到「退出」——在「更多」「我的」最下面也放一个
const V2_LOGOUT = '<div class="row" style="justify-content:center;margin:20px 0 4px"><button class="btn sm" data-act="logout">退出这台设备</button></div><div class="muted xs" style="text-align:center;margin-bottom:12px">在别人的手机、电脑上打开过的话，用完点这里退出</div>';
const v2MoreKeys = () =>['more', 'teachers', 'reviews', 'apply', 'schools', 'checks', 'art', 'payroll', 'sys', 'log'];
function v2Page(){
  const me = ME();
  if (me.role === 'admin'){
    const ok = isTop() || ['overview', 'calendar', 'todo', 'students', 'student', 'checks', 'apply', 'schools', 'reviews', 'art', 'more'].includes(S.page);
    const pg = ok ? S.page : 'overview';
    const NEW = {overview: typeof v2Overview2 === 'function' ? v2Overview2 : v2Overview, calendar: v2Calendar, todo: v2Todo, students: v2Students, student: v2Students, teachers: v2Teachers, more: v2More,
      ...(typeof v2Payroll === 'function' ? {payroll: v2Payroll} : {}), ...(typeof v2Reviews === 'function' ? {reviews: v2Reviews} : {}),
      ...(typeof v2Sys === 'function' ? {sys: v2Sys, log: v2Log} : {}), ...(typeof v2Schools === 'function' ? {schools: v2Schools} : {}),
      ...(typeof pgArt === 'function' ? {art: () => v2Legacy(pgArt())} : {}),   // 2026-12-11：作品评估
      ...(typeof v2Apply === 'function' ? {apply: v2Apply, checks: () => v2Checks(DB.students.filter(s => s.active !== false), '点学生看他完整的点检表；学生和家长在自己的链接里也能看到（只能看）')} : {})};
    if (NEW[pg]) return NEW[pg]();
    const OLD = {sys: pgSys, log: typeof pgLog === 'function' ? pgLog : pgOverview, checks: pgChecks, apply: pgApply2, reviews: pgReviews, payroll: pgPayroll, schools: pgSchools};
    return v2Legacy((OLD[pg] || pgOverview)());
  }
  if (me.role === 'teacher'){
    const t = tea(me.teacher_id);
    if (S.tab === 'g' && typeof pgArt === 'function') return v2Legacy(pgArt());
    if (S.tab === 'h' && typeof libTab === 'function') return libTab();   // 2027-01-01：院校库
    if (S.tab === 'd') return v2Legacy(`<div class="v2-entry"><button type="button" class="v2-go" data-act="tab" data-v="f">${navIcon('通关点检')}<span>通关点检</span>${v2Ic('go')}</button>${typeof pgArt === 'function' ? `<button type="button" class="v2-go" data-act="tab" data-v="g">${navIcon('作品评估')}<span>作品评估</span>${v2Ic('go')}</button>` : ''}${typeof libTab === 'function' ? `<button type="button" class="v2-go" data-act="tab" data-v="h">${navIcon('院校库')}<span>院校库</span>${v2Ic('go')}</button>` : ''}</div>` + tMe(t) + v2Look() + v2UiRow() + V2_LOGOUT, true);
    if (S.tab === 'f') return typeof v2Checks === 'function' ? v2Checks(DB.students.filter(s => DB.courses.some(c => c.student_id === s.id && c.teacher_id === t.id)), '上完课在这里给学生打档') : v2Legacy(tChecks(t));
    return ({a: v2TSched, b: v2TStudents, c: v2TWrite}[S.tab] || v2TStudents)(t);
  }
  const s = stu(me.student_id);
  if (S.tab === 'e') return v2Legacy(sMine(s) + v2Look() + v2UiRow() + ('<div class="row" style="justify-content:center;margin:20px 0 4px"><button class="btn sm" data-act="logout">退出这台设备</button></div><div class="muted xs" style="text-align:center;margin-bottom:12px">在别人的手机、电脑上打开过的话，看完点这里退出</div>'), true);
  if (S.tab === 'h' && typeof libTab === 'function') return libTab();   // 2027-01-01：院校库
  if (S.tab === 'g' && typeof sArt === 'function' && me.role === 'student') return v2Legacy(sArt(s), true);   // 2026-12-11：AI 看画
  if (S.tab === 'd') return typeof v2Records === 'function' ? v2Records(s) : v2Legacy(v2Head('上课记录') + sFeedback2(s), true);
  if (S.tab === 'f') return typeof v2SCheck === 'function' ? v2SCheck(s) : v2Legacy(sCheck(s), true);
  if (S.tab === 'b') return v2Head('课表', '北京时间') + v2Legacy(sSched(s));
  if (S.tab === 'c') return v2SHw(s);
  return PRO() ? v2PHome(s) : v2SHome(s);
}
function v2More(){
  const nv = v2Nav(), list = nv.groups.flatMap(g => g[1]).filter(([k]) => !['overview', 'calendar', 'todo', 'students'].includes(k));
  return v2Head('更多') + `<div class="v2-entry">${list.map(([k, t]) => `<button type="button" class="v2-go" data-act="page" data-v="${k}">${navIcon(t)}<span>${t}</span>${v2Ic('go')}</button>`).join('')}</div>` + sgnCard() + v2Look() + v2UiRow() + V2_LOGOUT;
}

/* ═════════════ 教务 ═════════════ */
function v2Overview(){
  return (ownerUI() && !PEEK ? `<div class="v2-stat-line"><button type="button" class="btn sm" data-act="v2-stats">新版使用情况</button></div>` : '') + v2Legacy(pgOverview());
}
// 学生档案：名单每行写「为什么要点」（最多一个状态），要处理的排前面
function v2StuInfo(s){
  const my = l => course(l.course_id)?.student_id === s.id, n = nowBJ();
  const rq = isTop() ? DB.requests.filter(q => q.status === 'pending' && L(q.lesson_id) && my(L(q.lesson_id))) : [];
  const fp = isTop() ? DB.feedbacks.filter(f => fbWait(f) && cOfF(f)?.student_id === s.id).length : 0;
  const pe = lsOfS(s.id).filter(isPend).length;
  const bad = DB.feedbacks.filter(f => f.confirm === '不满意' && cOfF(f)?.student_id === s.id && L(f.lesson_id).date >= addDay(TODAY, -30));
  const chs = chPend().filter(x => course(x.course_id)?.student_id === s.id).length;
  const un = hwUnsub(s.id).length;
  const todayL = lsOfS(s.id).filter(l => l.date === TODAY && l.status === 'scheduled');
  const live = todayL.find(l => l.start <= n && l.end > n), next = v2Next(lsOfS(s.id))[0];
  let flag = null, line = '';
  if (s.active === false){ flag = ['停课', 'mute']; line = esc(s.direction || s.track || ''); }
  else if (rq.length){ const l = L(rq[0].lesson_id); flag = [rq[0].type, rq[0].type === '请假' ? 'bad' : 'warn']; line = `${rq[0].type}待处理 · ${md(l.date)} ${esc(course(l.course_id).subject)}`; }
  else if (bad.length){ flag = ['不满意', 'bad']; line = `对 ${md(L(bad[0].lesson_id).date)} 的课不满意`; }
  else if (live){ flag = ['上课中', 'blue']; line = `${live.start} ${esc(course(live.course_id).subject)}上课中`; }
  else if (pe){ flag = ['待写反馈', 'warn']; line = `${pe} 节课老师还没写反馈`; }
  else if (fp){ flag = ['待审批', 'warn']; line = `${fp} 条反馈等审批`; }
  else if (chs){ flag = ['排课', 'warn']; line = `老师有 ${chs} 条排课申请`; }
  if (!line) line = next ? `下节 ${v2Day(next.date)} ${next.start} ${esc(course(next.course_id).subject)}` : (esc(s.direction || s.track || '') || '还没有排课');
  if (un && s.active !== false && !rq.length && !bad.length) line += ` · ${un} 份作业没交`;
  return {flag, line, todo: rq.length + fp + pe + bad.length + chs, today: todayL.length > 0};
}
function v2Students(){
  const all = DB.students.map(s => ({s, i: v2StuInfo(s)}));
  const F = {all: () => true, todo: x => x.i.todo > 0, today: x => x.i.today, off: x => x.s.active === false};
  // Codex 复查第 5 条：从别处点名打开某个学生（待处理、老师档案……），名单的筛选、搜索挡住了他 → 先放开筛选，保证右边就是点的那个人
  if (S.page === 'student' && S.stuId){
    const tg = all.find(x => x.s.id === S.stuId);
    if (!tg){ if (S.v2jump) toast('这个学生已经不在你能看的名单里了', true); S.page = 'students'; S.stuId = null; }
    else if (S.v2jump === S.stuId && S.page === 'student'){
      if (!(F[S.v2chip.stu] || F.all)(tg)) S.v2chip.stu = 'all';
      const q = (S.v2q.stu || '').trim().toLowerCase();
      if (q && !v2QOf(tg.s).toLowerCase().includes(q)) S.v2q.stu = '';
    }
  }
  S.v2jump = null;
  const chip = S.v2chip.stu || 'all';
  const pick = F[chip] || F.all;
  const list = all.filter(pick).sort((a, b) => (a.s.active === false) - (b.s.active === false) || b.i.todo - a.i.todo || b.i.today - a.i.today || pyCmp(a.s.name, b.s.name));
  const items = list.map(({s, i}) => ({k: s.id, name: s.name, line: i.line, flag: i.flag, q: v2QOf(s)}));
  if (S.page === 'student' && S.stuId && items.some(x => x.k === S.stuId)) S.v2sel.stu = S.stuId;
  const cur = v2Pick('stu', items);
  if (cur){ S.stuId = cur.k; if (!S.stuTab) S.stuTab = 'home'; }
  const n = k => all.filter({todo: x => x.i.todo > 0, today: x => x.i.today, off: x => x.s.active === false}[k]).length;
  const chips = [['all', '全部', all.length], ['todo', '有待处理', n('todo')], ['today', '今天有课', n('today')], ...(n('off') ? [['off', '停课', n('off')]] : [])];
  return v2Head('学生档案', fmtMD(TODAY), isTop() ? `<button class="btn pri" data-act="student-form">${v2Ic('plus')}新增学生</button>` : '') + scopeNote()
    + v2Tri({id: 'stu', label: '学生名单', items, sel: cur && cur.k, search: '查学生、方向、老师…', chips, chip, count: `${items.length} 个学生 · 要处理的排前面`,
      empty: DB.students.length ? '没有符合的学生' : '还没有学生。点右上角「新增学生」开始。', detail: cur ? `<div class="v2-card v2-stu">${typeof v2StuDetail === 'function' ? v2StuDetail() : pgStudent()}</div>` : ''});
}
// 老师档案
function v2Teachers(){
  const ym = TODAY.slice(0, 7), mon = v2WkMon(TODAY), sun = addDay(mon, 6);
  const info = t => { const ms = lsOfT(t.id).filter(l => l.date.startsWith(ym)), pm = typeof payLs === 'function' ? payLs(t.id, ym) : ms, pn = ms.filter(isPend).length, names = [...new Set(DB.courses.filter(c => c.teacher_id === t.id && c.active !== false).map(c => stu(c.student_id).name))];
    return {pn, names, hDone: +pm.filter(l => paidH(l) > 0).reduce((a, l) => a + paidH(l), 0).toFixed(2), nDone: pm.filter(l => paidH(l) > 0).length,
      hPlan: +ms.filter(l => l.status === 'scheduled').reduce((a, l) => a + dur(l), 0).toFixed(2), nPlan: ms.filter(l => l.status === 'scheduled').length}; };
  const chip = S.v2chip.tea || 'all';
  const all = DB.teachers.filter(t => !t.staff).map(t => ({t, i: info(t)}));
  const list = all.filter({all: () => true, pend: x => x.i.pn > 0, art: x => tCat(x.t.id) === '艺术', sci: x => tCat(x.t.id) !== '艺术'}[chip] || (() => true))
    .sort((a, b) => b.i.pn - a.i.pn || pyCmp(a.t.name, b.t.name));
  const items = list.map(({t, i}) => ({k: t.id, name: t.name, line: `本月 ${i.hDone}h · ${i.names.length} 个学生`, flag: i.pn ? [`待确认 ${i.pn}`, 'warn'] : t.active === false ? ['停用', 'mute'] : null,
    q: [t.name, t.subject, t.loc, ...i.names].filter(Boolean).join(' ')}));
  const cur = v2Pick('tea', items);
  let detail = '';
  if (cur){
    const t = tea(cur.k), i = info(t), p = typeof teacherRealLink === 'function' ? teacherRealLink(t) : null;
    const wk = lsOfT(t.id).filter(l => l.date >= mon && l.date <= sun && l.status !== 'cancelled');
    const byS = {}; DB.courses.filter(c => c.teacher_id === t.id && c.active !== false).forEach(c => (byS[c.student_id] ??= []).push(c.subject));
    const sub = [tCat(t.id), t.subject, t.loc].filter(Boolean).map(esc).join(' · ');
    detail = `<div class="v2-card"><div class="v2-ph">${typeof cvPhoto === 'function' ? cvPhoto(t, 'sm') : v2Ava(t.name, true)}<div class="v2-pt"><h2>${esc(t.name)} ${typeof tBookTag === 'function' ? tBookTag(t) : ''}</h2><p>${sub}${typeof cvOf === 'function' && cvOf(t.id).tagline ? ` · ${esc(cvOf(t.id).tagline)}` : ''}</p></div>
      <div class="v2-acts"><button class="btn pri sm" data-act="cv-open" data-v="${t.id}">履历</button><button class="btn sm" data-act="teacher-form" data-v="${t.id}">编辑</button>${p ? `<button class="btn sm" data-act="copy-link" data-v="${p.key}">复制老师链接</button>` : ''}${typeof ownerFullLinkBtn === 'function' ? ownerFullLinkBtn(t) : ''}</div></div>
      <div class="v2-grid">
        ${v2Box(`${+ym.slice(5)} 月课时`, `<div class="v2-nums"><div><b>${i.hDone}</b><small>已上 · ${i.nDone} 节</small></div><div><b>${i.hPlan}</b><small>应上 · ${i.nPlan} 节</small></div><div class="${i.pn ? 'warn' : ''}"><b>${i.pn}</b><small>节待确认</small></div></div>`, i.pn && isTop() ? `<button class="btn sm" data-act="page" data-v="feedback-missing">去处理 ›</button>` : '')}
        ${v2Box('带的学生', Object.keys(byS).length ? `<div class="v2-lines">${Object.entries(byS).map(([sid, subs]) => `<button type="button" class="v2-line" data-act="student" data-v="${sid}"><b>${esc(stu(sid).name)}</b><span>${subs.map(x => subjTag(x)).join(' ')}</span></button>`).join('')}</div>` : '<div class="v2-empty">还没有学生</div>')}
        ${v2Box(`这一周的课 <span class="v2-sub2">${v2Range([mon, '', '', '', '', '', sun])}</span>`, wk.length ? `<div class="v2-lines">${wk.map(l => { const c = course(l.course_id); return `<button type="button" class="v2-line" data-act="lesson" data-v="${l.id}"><b>${v2Day(l.date)} ${l.start}</b><span>${esc(stu(c.student_id).name)} · ${subjTag(c.subject)}${l.status === 'leave' ? ' <span class="tag seal">请假</span>' : ''}${isPend(l) ? ' <span class="tag warn">待确认</span>' : ''}${v2FlagTag(l)}</span></button>`; }).join('')}</div>` : '<div class="v2-empty">这周没有课</div>')}
        ${typeof meetTeacherSummary === 'function' ? v2Box('上课链接', `<div class="small">${meetTeacherSummary(t)}</div>`) : ''}
        ${typeof cvBrief === 'function' ? v2Box('简历摘要', `<dl class="kv small">${cvBrief(t)}</dl>`, `<button class="btn sm" data-act="cv-open" data-v="${t.id}">看全部 ›</button>`) : ''}
      </div></div>`;
  }
  const n = f => all.filter(f).length, arts = n(x => tCat(x.t.id) === '艺术');
  const chips = [['all', '全部', all.length], ['pend', '有待确认', n(x => x.i.pn > 0)], ...(arts && arts < all.length ? [['sci', '学科', all.length - arts], ['art', '艺术', arts]] : [])];
  return v2Head('老师档案', '', `<button class="btn pri" data-act="teacher-form">${v2Ic('plus')}新增老师</button>`)
    + v2Tri({id: 'tea', label: '老师名单', items, sel: cur && cur.k, search: '查老师、科目、学生…', chips, chip, count: `${items.length} 位老师`, empty: '还没有老师。点右上角「新增老师」开始。', detail});
}
// 待处理：按事排，一件一行；先逾期，再按日期
function v2TodoItems(){
  const out = [];
  if (isTop()){
    DB.requests.filter(q => q.status === 'pending').forEach(q => { const l = L(q.lesson_id); if (!l) return; const c = course(l.course_id);
      out.push({k: 'q:' + q.id, g: 'req', d: l.date, sid: c.student_id, name: stu(c.student_id).name, line: `${q.type} · ${md(l.date)} ${esc(c.subject)}${q.wish ? ` → ${esc(q.wish)}` : ''}`, flag: [q.type, q.type === '请假' ? 'bad' : 'warn']}); });
  }
  // 2026-11-26：老师的排课申请、待确认的课，普通教务也能处理自己负责的学生的（数据库一直允许、旧版总览也一直列着），新版以前只给教务·管理看
  chPend().forEach(x => { const c = course(x.course_id) || {}, l = L(x.lesson_id), d = (x.d && (x.d.date || (x.d.dates || [])[0])) || (l && l.date) || TODAY;
      out.push({k: 'c:' + x.id, g: 'ch', d, sid: c.student_id, name: stu(c.student_id).name, line: `${esc(x.by_name)} · ${chLabel(x)} ${md(d)}${c.subject ? ' ' + esc(c.subject) : ''}`, flag: [chLabel(x), 'warn']}); });
  if (isTop()) DB.feedbacks.filter(fbWait).forEach(f => { const l = L(f.lesson_id), c = l && course(l.course_id); if (!c) return;
      out.push({k: 'f:' + f.id, g: 'fb', d: l.date, sid: c.student_id, name: stu(c.student_id).name, line: `${esc(tea(c.teacher_id).name)} · ${md(l.date)} ${esc(c.subject)}的反馈`, flag: ['审批', 'blue']}); });
  needFb().forEach(l => { const c = course(l.course_id);
      out.push({k: 'l:' + l.id, g: 'pend', d: l.date, sid: c.student_id, name: stu(c.student_id).name, line: `${esc(tea(c.teacher_id).name)} · ${md(l.date)} ${esc(c.subject)} · ${dBetween(l.date, TODAY) ? dBetween(l.date, TODAY) + ' 天没写反馈' : '今天刚下课，还没写反馈'}`, flag: ['待确认', 'warn']}); });
  out.sort((a, b) => (a.d < TODAY ? 0 : 1) - (b.d < TODAY ? 0 : 1) || a.d.localeCompare(b.d));
  const mu = typeof msgUnread === 'function' ? msgUnread() : 0, fuDue = (DB.followups || []).filter(f => f.next_date && f.confirm !== '已确认' && f.next_date <= TODAY).length;
  if (typeof pgMsgs === 'function') out.push({k: 'msg', g: 'other', n: mu, ava: '留', name: '留言', line: mu ? `${mu} 条还没看` : '没有新留言', flag: mu ? [`${mu}`, 'blue'] : null});
  out.push({k: 'fu', g: 'other', n: fuDue, ava: '跟', name: '跟进记录', line: fuDue ? `${fuDue} 条到期` : '没有到期的', flag: fuDue ? [`${fuDue}`, 'warn'] : null});
  return out;
}
// 要处理的一共几件：申请、审批、待确认的课各算一件，再加没看的留言、到期的跟进（左边菜单的数字也用这个）
const v2TodoTotal = (all = v2TodoItems()) => all.reduce((a, x) => a + (x.g === 'other' ? (x.n || 0) : 1), 0);
// 最近处理过的（Codex 复查第 8 条）：误批的反馈能在这里「撤回审批」；处理过的改期、请假、老师申请也能回头看
function v2TodoDone(){
  const out = [], who = l => { const c = l && course(l.course_id); return c ? {sid: c.student_id, name: stu(c.student_id).name, subj: c.subject} : {sid: null, name: '（课已删除）', subj: ''}; };
  DB.requests.filter(q => q.status !== 'pending').slice(-20).reverse().forEach(q => { const l = L(q.lesson_id); if (!l) return; const w = who(l);
    out.push({k: 'q:' + q.id, g: 'done', sid: w.sid, name: w.name, line: `${q.type} · ${md(l.date)} ${esc(w.subj)} · ${q.status === 'accepted' ? '已同意' : '未同意'}`, flag: [q.status === 'accepted' ? '已同意' : '未同意', q.status === 'accepted' ? 'ok' : 'mute']}); });
  (DB.changes || []).filter(x => x.status === 'approved' || x.status === 'rejected' || (x.status === 'withdrawn' && x.result)).slice(0, 10).forEach(x => { const c = course(x.course_id) || {};
    out.push({k: 'c:' + x.id, g: 'done', sid: c.student_id, name: c.student_id ? stu(c.student_id).name : '—', line: `${esc(x.by_name)} · ${chLabel(x)}`, flag: [x.status === 'approved' ? '已批准' : x.status === 'rejected' ? '未批准' : '已关掉', x.status === 'approved' ? 'ok' : 'mute']}); });
  fbApproved().slice(0, S.fbDoneN || 15).forEach(f => { const l = L(f.lesson_id), w = who(l); if (!l) return;
    out.push({k: 'f:' + f.id, g: 'done', sid: w.sid, name: w.name, line: `${esc(tea(course(l.course_id).teacher_id).name)} · ${md(l.date)} ${esc(w.subj)}的反馈 · 家长可见`, flag: ['已审批', 'ok']}); });
  return out;
}
// 待处理（2026-11-23 用户要求改回「全部摊开」）：今天要一起处理的事全部列出来，每一条直接带按钮处理，不用一条条点进去；
// 上面一个搜索框，输学生或老师名字就只看相关的（S.v2q.todo）；分类按钮照旧（全部 / 改期请假 / 老师申请 / 反馈审批 / 待确认的课 / 留言·跟进 / 最近处理过的）
function v2TdWho(t, id){   // 搜索用：学生、老师、科目、申请人
  let c = null, extra = '';
  if (t === 'q'){ const q = DB.requests.find(y => y.id === id), l = q && L(q.lesson_id); c = l && course(l.course_id); extra = q ? q.type : ''; }
  else if (t === 'c'){ const x = (DB.changes || []).find(y => y.id === id); c = x && course(x.course_id); extra = x ? `${x.by_name || ''} ${chLabel(x)}` : ''; }
  else if (t === 'f'){ const f = DB.feedbacks.find(y => y.id === id), l = f && L(f.lesson_id); c = l && course(l.course_id); extra = '反馈'; }
  else if (t === 'l'){ const l = L(id); c = l && course(l.course_id); extra = '待确认'; }
  return [c && stu(c.student_id).name, c && tea(c.teacher_id).name, c && c.subject, extra].filter(Boolean).join(' ');
}
function v2TdCard(x){   // 一件事：直接用原来那几种卡片（带按钮），外面包一层，搜索时按 data-q 显示 / 隐藏
  const [t, id] = x.k.split(':'); let h = '';
  if (t === 'q'){ const q = DB.requests.find(y => y.id === id); h = q ? reqCard(q) : ''; }
  else if (t === 'c'){ const c = (DB.changes || []).find(y => y.id === id); h = c ? `<div class="list">${chCard(c, true)}</div>` : ''; }
  else if (t === 'f'){ const f = DB.feedbacks.find(y => y.id === id); h = f ? fbCard(f, {actions: true}) : ''; }
  else if (t === 'l'){ const l = L(id); h = l ? `<div class="list">${pendRow(l)}</div>` : ''; }
  return h ? `<div class="v2-tdi" id="td-${esc(x.k)}" data-q="${esc(fz(v2TdWho(t, id)))}">${h}</div>` : '';
}
function v2Todo(){
  if (typeof v2TdDraft === 'function' && !S.v2tdKeep) S.v2tdKeep = v2TdDraft();   // 重画前：卡片里改过、还没提交的先记下，画完放回去（v2d.js）
  const all = v2TodoItems(), chip = S.v2chip.todo === 'done' && !isTop() ? 'all' : (S.v2chip.todo || 'all');
  const n = g => all.filter(x => x.g === g).length;
  const chips = [['all', '全部', v2TodoTotal(all)], ...(isTop() ? [['req', '改期请假', n('req')]] : []), ['ch', '老师申请', n('ch')], ...(isTop() ? [['fb', '反馈审批', n('fb')]] : []), ['pend', '待确认的课', n('pend')], ['other', '留言 · 跟进'], ...(isTop() ? [['done', '最近处理过的']] : [])];
  const cpOk = chPend().filter(x => !chStuck(x)).length;
  const GROUPS = [
    ['req', '改期 · 请假', '学生在自己的链接里申请；在这里处理，学生和任课老师同时看到结果，课表自动更新', ''],
    ['ch', '老师排课申请', '批准后才会改到课表上', cpOk > 1 ? `<button class="btn sm v2-bulk" data-act="ch-ok-all">全部批准（${cpOk} 条）</button>` : ''],
    ['fb', '反馈审批', '审批通过后家长才能看到；措辞不合适可以先改再通过', n('fb') > 1 ? `<button class="btn sm v2-bulk" data-act="v2-fb-all">全部审批通过（${n('fb')} 条）</button>` : ''],
    ['pend', '待确认的课', '上课时间过了、老师还没写反馈，暂时不计课时和工资。上了就点「已上课」，没上或时长不对点「改时长 / 取消」', n('pend') > 1 ? `<button class="btn sm v2-bulk" data-act="done-all">全部标为已上课（${n('pend')} 节）</button>` : ''],
  ];
  const sec = (g, title, note, bulk, cards) => cards ? `<section class="v2-tds" data-g="${g}"><div class="v2-tdh"><b>${title}</b><span class="v2-tdn">${(cards.match(/class="v2-tdi"/g) || []).length}</span>${bulk}</div>${note ? `<p class="v2-tdnote">${note}</p>` : ''}<div class="v2-tdl">${cards}</div></section>` : '';
  let body = '';
  if (chip === 'done'){
    const done = v2TodoDone();
    const left = fbApproved().length - (S.fbDoneN || 15);
    body = sec('done', '最近处理过的', '刚办的在上；误批的反馈可以在这里撤回审批（学生档案 › 上课记录，点开那一节也能撤回）', '', done.map(v2TdCard).join('')) + (left > 0 ? `<div class="row" style="justify-content:center"><button type="button" class="btn sm" data-act="fb-more">看更早批过的反馈（还有 ${left} 条）</button></div>` : '');
  } else if (chip === 'other'){
    body = (typeof pgMsgs === 'function' ? `<section class="v2-tds" id="td-msg"><div class="v2-tdh"><b>学生和家长留言</b></div>${v2Legacy(subPage(pgMsgs()))}</section>` : '')
      + `<section class="v2-tds" id="td-fu"><div class="v2-tdh"><b>跟进记录</b></div>${v2Legacy(subPage(pgFollowups()))}</section>`;
  } else {
    body = GROUPS.filter(([g]) => chip === 'all' || chip === g).map(([g, title, note, bulk]) => sec(g, title, note, bulk, all.filter(x => x.g === g).map(v2TdCard).join(''))).join('');
    // 已经退给老师、等老师改的：不算在件数里，放在最后
    if (isTop() && (chip === 'all' || chip === 'fb')) body += sec('back', '已经退给老师、等老师改的', '老师改好交上来，会重新排进「反馈审批」。不用改了点「收回」', '', fbBacked().map(f => v2TdCard({k: 'f:' + f.id})).join(''));
    if (chip === 'all'){   // 留言、跟进：有新的才提一句，点进去看
      const others = all.filter(x => x.g === 'other' && x.n);
      if (others.length) body += `<section class="v2-tds" data-g="other"><div class="v2-tdh"><b>留言 · 跟进</b></div><div class="v2-tdl">${others.map(x => `<div class="v2-tdi" id="td-${x.k}" data-q="${esc(fz(x.name))}"><div class="list"><div class="li"><span class="tag ${x.flag ? x.flag[1] : 'mute'}">${esc(x.name)}</span><div class="grow">${x.line}</div><button class="btn sm" data-act="v2-chip" data-v="todo|other">去看 ›</button></div></div></div>`).join('')}</div></section>`;
    }
  }
  // 2026-12-13：一类办完了，说清楚是这一类办完、其他还有几件（以前写「都处理完了」，旁边「全部」却还有 15）
  const allN = v2TodoTotal(all), gname = {req: '改期和请假', ch: '老师的申请', fb: '反馈审批', pend: '待确认的课'}[chip] || '';
  const emptyTxt = chip === 'done' ? '还没有处理过的' : gname && allN ? `${gname}已经办完了 · 其他还有 ${allN} 件 <button type="button" class="v2-link" data-act="v2-chip" data-v="todo|all">去看 ›</button>` : gname ? `${gname}已经办完了 👍` : '待办都办完了 👍';
  const total = chip === 'done' || chip === 'other' || (gname && !all.some(x => x.g === chip)) ? '' : `${v2TodoTotal(chip === 'all' ? all : all.filter(x => x.g === chip))} 件要处理`;
  return v2Head('待处理', '今天要处理的事都在这一页，直接在每一条上处理')
    + `<div class="v2-tdbar"><label class="v2-search">${v2Ic('search')}<input type="search" data-v2td placeholder="查学生、老师、科目…" value="${esc(S.v2q.todo || '')}" aria-label="查学生、老师"></label>
      <div class="v2-chips">${chips.map(([k, t, c]) => `<button type="button" class="v2-chip ${chip === k ? 'on' : ''}" data-act="v2-chip" data-v="todo|${k}">${t}${c != null ? ` <b>${c}</b>` : ''}</button>`).join('')}</div>
      ${total ? `<span class="muted xs">${total}</span>` : ''}</div>
    <div class="v2-td">${body || `<div class="v2-empty big">${emptyTxt}</div>`}<div class="v2-empty big v2-tdnone" hidden>没有找到和「<span></span>」有关的事</div></div>`;
}
// 课表与排课：老师 × 一周（点空格＝给这位老师这天排课）；也能切回原来的月历 / 时间轴
function v2Calendar(){
  const mode = S.v2cal || 'grid';
  const seg = `<div class="seg" role="group" aria-label="看法"><button class="${mode === 'grid' ? 'on' : ''}" data-act="v2-cal" data-v="grid">老师 × 一周</button><button class="${mode === 'old' ? 'on' : ''}" data-act="v2-cal" data-v="old">月历 · 时间轴</button></div>`;
  if (mode === 'old') return `<div class="v2-calseg">${seg}</div>` + v2Legacy(pgCalendar());
  const mon = S.v2wk || (S.v2wk = v2WkMon(TODAY)), days = Array.from({length: 7}, (_, i) => addDay(mon, i));
  const fS = S.calType === 's' && S.calId ? S.calId : '', fT = S.calType === 't' && S.calId ? S.calId : '';   // 只看某个学生 / 某位老师
  const mineL = l => { const c = course(l.course_id); return c && (!fS || c.student_id === fS) && (!fT || c.teacher_id === fT); };
  const ls = DB.lessons.filter(l => l.date >= days[0] && l.date <= days[6] && mineL(l));
  const tids = new Set(ls.map(l => course(l.course_id)?.teacher_id));
  const teachers = DB.teachers.filter(t => tids.has(t.id) || (t.active !== false && DB.courses.some(c => c.teacher_id === t.id && c.active !== false && (!fS || c.student_id === fS))))
    .filter(t => !fT || t.id === fT).sort((a, b) => !!a.staff - !!b.staff || pyCmp(a.name, b.name));
  const exs = examGroups(examsOf(calExSids())).filter(e => e.date >= days[0] && e.date <= days[6]);
  const only = fS || fT ? `<span class="v2-only">只看 <b>${esc(fS ? stu(fS).name : tea(fT).name)}</b><button type="button" class="v2-link" data-act="caltype" data-v="all">看全部 ✕</button></span>${fS && typeof sxBtn === 'function' ? `<button class="btn sm" data-act="v2-sx" data-v="${fS}|${addDay(mon, 3).slice(0, 7)}">导出${+addDay(mon, 3).slice(5, 7)}月课表图片</button>` : ''}` : '';
  const hours = ls.filter(l => l.status === 'scheduled').reduce((a, l) => a + dur(l), 0);
  const chipL = l => { const c = course(l.course_id), f = v2Flag(l);
    return `<button type="button" class="v2-lc ${l.status !== 'scheduled' ? 'off' : ''} ${isPend(l) ? 'pend' : ''} ${f ? 'flag' : ''}" style="--hc:${hue(c.subject)}" data-act="lesson" data-v="${l.id}" title="${esc(`${l.start}–${l.end} ${stu(c.student_id).name} ${c.subject}${l.kind ? '·' + l.kind : ''}${l.topic ? '\n本节：' + l.topic : ''}`)}"><b>${l.start}</b><span class="n">${esc(stu(c.student_id).name)}</span><span class="s">${esc(c.subject)}${l.status === 'leave' ? ' · 请假' : l.status === 'cancelled' ? ' · 取消' : ''}${l.makeup ? ' · 补' : ''}</span>${f ? `<span class="f">${f}</span>` : isPend(l) ? '<span class="f">待确认</span>' : ''}</button>`; };
  const nav = `<div class="v2-wknav"><button class="btn sm" data-act="v2-wk" data-v="-7" aria-label="上一周">‹</button><b>${v2Range(days)}</b><button class="btn sm" data-act="v2-wk" data-v="7" aria-label="下一周">›</button><button class="btn sm" data-act="v2-wk" data-v="0">本周</button>${only}<span class="muted xs">共 ${ls.filter(l => l.status === 'scheduled').length} 节 · ${+hours.toFixed(1)} 小时 · 北京时间${isAdmin() ? ' · <b>点空格给那位老师那天排课</b>' : ''}</span></div>`;
  const acts = isAdmin() ? `${exAddBtn()}<button class="btn pri" data-act="add-lesson" ${DB.courses.length ? '' : 'disabled title="先在学生档案里添加课程"'}>${v2Ic('plus')}排课</button>` : '';
  let body;
  if (v2Phone()){
    const d0 = S.v2day && S.v2day >= days[0] && S.v2day <= days[6] ? S.v2day : (TODAY >= days[0] && TODAY <= days[6] ? TODAY : days[0]);
    const dl = ls.filter(l => l.date === d0), byT = {}; dl.forEach(l => (byT[course(l.course_id).teacher_id] ??= []).push(l));
    body = `<div class="v2-days">${days.map(d => `<button type="button" class="${d === d0 ? 'on' : ''} ${d === TODAY ? 'today' : ''}" data-act="v2-day" data-v="${d}">周${WD[pd(d).getDay()]}<b>${+d.slice(8)}</b>${ls.some(l => l.date === d) ? '<i></i>' : ''}</button>`).join('')}</div>
      ${exs.filter(e => e.date === d0).map(e => exLine(e, true)).join('')}
      ${Object.keys(byT).length ? Object.entries(byT).map(([tid, xs]) => `<section class="v2-box"><div class="v2-bh"><h3>${esc(tea(tid).name)}</h3><button class="btn sm" data-act="v2-slot" data-v="${d0}|${tid}">＋ 排课</button></div><div class="v2-lcs">${xs.map(chipL).join('')}</div></section>`).join('') : `<div class="v2-empty big">这天没有课${isAdmin() ? `<div style="margin-top:8px"><button class="btn pri sm" data-act="v2-slot" data-v="${d0}|">＋ 这天排课</button></div>` : ''}</div>`}`;
  } else {
    const head = `<div class="v2-wk-h"></div>${days.map((d, i) => `<div class="v2-wk-h ${d === TODAY ? 'today' : ''} ${i >= 5 ? 'we' : ''}">周${WD[pd(d).getDay()]}<b>${+d.slice(8)}</b></div>`).join('')}`;
    const exRow = exs.length ? `<div class="v2-wk-t ex">考试</div>${days.map(d => `<div class="v2-wk-c ex">${exs.filter(e => e.date === d).map(e => `<button type="button" class="v2-lc ex" data-act="exam" data-v="${e.tid}|${e.date}" title="${esc(exTitle(e))}"><b>考</b><span class="n">${esc(stu(e.sid).name)}</span><span class="s">${esc(exShort(e.school))} · ${e.label}</span></button>`).join('')}</div>`).join('')}` : '';
    const rows = teachers.map(t => { const tl = ls.filter(l => course(l.course_id).teacher_id === t.id);
      return `<div class="v2-wk-t">${v2Ava(t.name)}<span><b>${esc(t.name)}</b><small>${tl.filter(l => l.status === 'scheduled').length} 节</small></span></div>` + days.map(d => `<div class="v2-wk-c ${d === TODAY ? 'today' : ''} ${isAdmin() ? 'can' : ''}" ${isAdmin() ? `data-act="v2-slot" data-v="${d}|${t.id}" title="点空白处给 ${esc(t.name)} 在 ${md(d)} 排课"` : ''}>${tl.filter(l => l.date === d).map(chipL).join('')}</div>`).join(''); }).join('');
    body = teachers.length || exs.length ? `<div class="v2-wk-wrap"><div class="v2-wk">${head}${exRow}${rows}</div></div>` : '<div class="v2-empty big">还没有老师和课程</div>';   // 2026-11-25：没有课、只有考试的那一周，考试也要显示
  }
  return v2Head('课表与排课', '', acts) + scopeNote() + `<div class="v2-calseg">${seg}</div>` + nav + body;
}

/* ═════════════ 老师 ═════════════ */
const v2TCanWrite = () => DB.lessons.filter(l => (l.date < TODAY || (l.date === TODAY && l.start <= bjHM())) && l.status === 'scheduled' && !fbOf(l));   // 老师能写反馈的课：上过（或正在上）、还没有反馈
// 2026-11-26：教务已经标了「已上课」的课不算「待写」（和旧版一样，不催老师）；放到「教务已确认」那一类里，想补写还能写
const v2TCand = () => v2TCanWrite().filter(l => !l.done_manual);   // 老师能写反馈、还没写的课（含正在上的那节）：「反馈批改 · 要做的」里列的就是这些
// 2026-12-02：凡是「数字」和「催」的地方（左边数字、「要做的」件数、课表顶上的提示、学生名单上的「待写反馈」）都只算下了课的；
//   正在上的那节照样列在「要做的」里（写着「上课中，可以先写」），但不算进数字。以前只有左边数字这样算，上课那两个小时里和页面上的件数差 1
const v2TDue = () => v2TCand().filter(lesEnded);
const v2TExtra = () => v2TCanWrite().filter(l => l.done_manual).reverse();   // 教务确认上过、老师没写的：可以补写，新的在上
const v2TLesson = l => { const c = course(l.course_id), f = fbOf(l), fl = v2Flag(l);
  return `<button type="button" class="v2-tl ${l.status !== 'scheduled' ? 'off' : ''}" style="--hc:${hue(c.subject)}" data-act="${f ? 't-fb' : 'lesson'}" data-v="${f ? f.id : l.id}"><b>${l.start}–${l.end}</b><span class="n">${esc(stu(c.student_id).name)} · ${esc(c.subject)}${l.kind ? ` · ${esc(l.kind)}` : ''}</span>
    <span class="tags">${l.makeup ? '<span class="tag blue">补课</span>' : ''}${l.status === 'leave' ? '<span class="tag seal">请假</span>' : ''}${l.status === 'cancelled' ? '<span class="tag mute">已取消</span>' : ''}${isPend(l) ? '<span class="tag warn">待写反馈</span>' : f ? '<span class="tag ok">已反馈</span>' : ''}${fl ? `<span class="tag warn">${fl}</span>` : ''}</span>${l.topic ? `<span class="tp">本节：${esc(l.topic)}</span>` : ''}${isPend(l) ? `<span class="btn pri sm v2-wfb" data-act="v2-go-wl" data-v="${l.id}">写反馈 ›</span>` : ''}</button>`; };   // 2026-11-28：待写反馈的课，卡片上直接带「写反馈」（点卡片别处还是打开这节课）
function v2TSched(t){
  const mode = S.v2tcal || 'week';
  const seg = `<div class="seg" role="group" aria-label="看法"><button class="${mode === 'week' ? 'on' : ''}" data-act="v2-tcal" data-v="week">这一周</button><button class="${mode === 'month' ? 'on' : ''}" data-act="v2-tcal" data-v="month">月历</button></div>`;
  const acts = `${seg}<button class="btn pri" data-act="add-lesson">${v2Ic('plus')}申请排课</button>`;
  if (mode === 'month') return v2Head('课表', '北京时间', seg) +v2Legacy(tSchedule(t).replace(/^\s*<h2[^>]*>.*?<\/h2>/, ''));
  const mon = S.v2twk || (S.v2twk = v2WkMon(TODAY)), days = Array.from({length: 7}, (_, i) => addDay(mon, i));
  const ls = lsOfT(t.id).filter(l => l.date >= days[0] && l.date <= days[6]);
  const exs = examGroups(examsOf(exStudentsOfTeacher(t.id))).filter(e => e.date >= days[0] && e.date <= days[6]);
  const miss = v2TDue();
  const nav = `<div class="v2-wknav"><button class="btn sm" data-act="v2-twk" data-v="-7" aria-label="上一周">‹</button><b>${v2Range(days)}</b><button class="btn sm" data-act="v2-twk" data-v="7" aria-label="下一周">›</button><button class="btn sm" data-act="v2-twk" data-v="0">本周</button><span class="muted xs">共 ${ls.filter(l => l.status === 'scheduled').length} 节 · 排课、调课提交后要教务批准</span></div>`;
  const shown = v2Phone() ? days.filter(d => d === TODAY || ls.some(l => l.date === d) || exs.some(e => e.date === d)) : days;
  const cols = shown.map(d => `<div class="v2-day ${d === TODAY ? 'today' : ''}"><div class="v2-dayh">${d === TODAY ? '今天 · ' : ''}周${WD[pd(d).getDay()]} <b>${md(d)}</b></div>
    ${exs.filter(e => e.date === d).map(e => exLine(e, true)).join('')}${ls.filter(l => l.date === d).map(v2TLesson).join('')}
    <button type="button" class="v2-add" data-act="v2-tslot" data-v="${d}" title="申请这天排课">${v2Ic('plus')}<span>排课</span></button></div>`).join('');
  return v2Head('课表', '北京时间', acts)
    + (miss.length ? `<div class="v2-strip warn"><span>有 ${miss.length} 节课还没写反馈</span><button class="v2-link" data-act="tab" data-v="c" data-todo="1">去写 ›</button></div>` : '')
    + (typeof meetTodoNote === 'function' ? meetTodoNote(t) : '') + tChBox() + nav
    + (shown.length ? `<div class="v2-week">${cols}</div>` : '<div class="v2-empty big">这周没有课</div>');
}
// 2026-11-28：老师一进来最上面先看「今天的课」。每节课右边的按钮跟着状态走：
//   下课了没写反馈 →「写反馈」；有上课链接 →「进入课堂」；还没填链接 →「＋ 填链接」；写过了 →「看反馈」。
//   下面接着列以前没写完的反馈（最多 3 节）和等批改的作业。老师写反馈多半在手机上、刚下课的时候——以前要先从学生名单绕过去
function v2TToday(t){
  const n = nowBJ(), mine = lsOfT(t.id), cand = v2TCand(), gN = DB.feedbacks.filter(f => f.hw_sub && !f.hw_fb).length;
  const tl = mine.filter(l => l.date === TODAY && l.status !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start));
  const wBtn = (l, t2, pri) => `<button type="button" class="btn ${pri ? 'pri ' : ''}sm" data-act="v2-go-wl" data-v="${l.id}">${t2}</button>`;
  const row = l => { const c = course(l.course_id), f = fbOf(l), today = l.date === TODAY, started = !today || l.start <= n, ended = lesEnded(l), link = typeof meetOk === 'function' && meetOk(l);
    const note = link && l.meet_note ? ` · ${esc(l.meet_note)}` : '', go = link ? meetBtn(l, {label: '进入课堂', withNote: false}) : '';
    let sub, btn = '', cls = '';
    if (l.status === 'leave') sub = '<small>学生请假了</small>';
    else if (f || l.has_fb){ sub = '<small class="ok">已经写了反馈</small>'; btn = f ? `<button type="button" class="btn sm" data-act="t-fb" data-v="${f.id}">看反馈</button>` : ''; }
    else if (ended && l.done_manual){ sub = '<small>已下课 · 教务已经确认上过，不写也可以</small>'; btn = wBtn(l, '补写反馈'); }
    else if (ended){ const d = dBetween(l.date, TODAY); sub = `<small class="warn">${today ? '已下课' : `下课 ${d} 天`} · 还没写反馈</small>`; btn = wBtn(l, '写反馈', true); }
    else if (started){ cls = 'now'; sub = `<small>上课中 · 到 ${l.end}${note}</small>`; btn = go || wBtn(l, '先写反馈'); }
    else { const m = mins(l.start) - mins(n), when = m <= 60 ? `${m} 分钟后开始` : `${l.start} 开始`; if (m <= 30) cls = 'now';
      if (link){ sub = `<small>${when}${note}</small>`; btn = go; }
      else { sub = `<small class="warn">${when} · 还没填上课链接</small>`; btn = `<button type="button" class="btn sm" data-act="mt-open" data-from="today" data-v="${l.id}">＋ 填链接</button>`; } }
    return `<div class="v2-tdr ${cls}" style="--hc:${hue(c.subject)}"><button type="button" class="tx" data-act="${f ? 't-fb' : 'lesson'}" data-v="${f ? f.id : l.id}"><b>${today ? `${l.start}–${l.end}` : `${md(l.date)} 周${WD[pd(l.date).getDay()]}`}</b><span>${esc(stu(c.student_id).name)} · ${esc(c.subject)}${l.kind ? ` · ${esc(l.kind)}` : ''}</span>${sub}</button>${btn}</div>`; };
  const old = cand.filter(l => l.date < TODAY).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));   // 以前没写完的：新的在上
  const nx = tl.length ? null : v2Next(mine)[0];
  const body = tl.length ? tl.map(row).join('') : `<div class="v2-empty">今天没有课${nx ? ` · 下一节：${v2Day(nx.date)} ${nx.start} ${esc(stu(course(nx.course_id).student_id).name)} · ${esc(course(nx.course_id).subject)}` : ''}</div>`;
  return `<section class="v2-box v2-tdy v2-today" data-n="${cand.filter(lesEnded).length}" data-g="${gN}"><div class="v2-bh"><h3>今天的课 <span class="v2-sub2">${md(TODAY)} 周${WD[pd(TODAY).getDay()]}${tl.length ? ` · ${tl.length} 节` : ''}</span></h3></div>
    <div class="v2-tyl">${body}</div>
    ${old.length ? `<div class="v2-sep">之前还没写反馈的 · ${old.length} 节</div><div class="v2-tyl">${old.slice(0, 3).map(row).join('')}</div>${old.length > 3 ? `<button type="button" class="v2-tdm" data-act="tab" data-v="c" data-todo="1">还有 ${old.length - 3} 节没写反馈<span>全部 ›</span></button>` : ''}` : ''}
    ${fbBacked().length ? `<button type="button" class="v2-tdm hot" data-act="v2-go-back">${fbBacked().length} 条反馈教务请你改一下<span>去改 ›</span></button>` : ''}
    ${gN ? `<button type="button" class="v2-tdm" data-act="v2-go-grade">${gN} 份作业等批改<span>去批改 ›</span></button>` : ''}</section>`;
}
// 留言那一行点开 / 收起：记下来，页面重画以后保持原样（点的那一下就记，不等浏览器的展开事件）
document.addEventListener('click', e => { const s = e.target.closest && e.target.closest('.v2-fold > summary'); if (s) S.v2fold = !s.parentElement.open; }, true);
// 老师把首页一直开着：到点了按钮要跟着换（没上 → 上课中 → 下课了写反馈）。每 20 秒看一眼，北京时间的「分钟」变了才只重画这张卡片，
//   别的（搜索框、留言开合、正在看的学生）都不动；开着弹窗、正在打字时不动
let v2TdyAt = '';
setInterval(() => {
  if (typeof DB === 'undefined' || !DB || !DB.me || DB.me.role !== 'teacher' || typeof V2 === 'undefined' || V2.ver !== 'new') return;
  const now = bjHM(); if (now === v2TdyAt) return;
  const card = document.querySelector('.v2-tdy'); if (!card || document.hidden || document.querySelector('.modal')) return;
  if (card.querySelector(':active')) return;   // 手指正按着卡片里的按钮：这一轮先不换，20 秒后再看
  v2TdyAt = now;   // 真的能换的时候才记下这一分钟（页面在后台、开着弹窗时不记，回来以后马上补上）
  const t = DB.teachers.find(x => x.id === DB.me.teacher_id); if (!t) return;
  const html = v2TToday(t), box = document.createElement('div'); box.innerHTML = html;
  const neu = box.firstElementChild; if (!neu || neu.innerHTML === card.innerHTML) return;
  const fa = card.contains(document.activeElement) ? document.activeElement : null, key = fa && fa.dataset ? [fa.dataset.act || '', fa.dataset.v || ''] : null;   // 键盘焦点正停在卡片里的某个按钮上：换完放回同一个按钮
  card.replaceWith(neu);
  if (key) { const again = [...neu.querySelectorAll('[data-act]')].find(b => (b.dataset.act || '') === key[0] && (b.dataset.v || '') === key[1]); if (again) again.focus({preventScroll: true}); }
}, 20000);
function v2TStudents(t){
  const cand = v2TCand();
  // 2026-11-28：课程标了「停了」、但还有课没写反馈或作业没批改的，学生照样列出来（不然顶上催着「有 1 节课待写反馈」，名单里却找不到这个学生）
  const owe = new Set([...cand.map(l => l.course_id), ...fbBacked().map(f => L(f.lesson_id).course_id), ...DB.feedbacks.filter(f => f.hw_sub && !f.hw_fb && L(f.lesson_id)).map(f => L(f.lesson_id).course_id)]);
  const cs = DB.courses.filter(c => c.teacher_id === t.id && (c.active || owe.has(c.id))), sids = [...new Set(cs.map(c => c.student_id))];
  const mine = lsOfT(t.id);
  const info = sid => { const pl = cand.filter(l => lesEnded(l) && course(l.course_id).student_id === sid).length,   // 只算下了课的：正在上课的学生不挂「待写反馈」
      g = DB.feedbacks.filter(f => f.hw_sub && !f.hw_fb && cOfF(f)?.student_id === sid).length,
      b = fbBacked().filter(f => cOfF(f)?.student_id === sid).length,
      nx = v2Next(mine.filter(l => course(l.course_id).student_id === sid))[0];
    return {pl, g, b, nx}; };
  const chip = S.v2chip.ts || 'all';
  const all = sids.map(sid => ({sid, i: info(sid)}));
  const dueN = i => i.pl + i.g + i.b;
  const list = all.filter(x => chip === 'all' || dueN(x.i) > 0).sort((a, b) => dueN(b.i) - dueN(a.i) || pyCmp(stu(a.sid).name, stu(b.sid).name));
  const items = list.map(({sid, i}) => ({k: sid, name: stu(sid).name, flag: i.b ? ['要改反馈', 'bad'] : i.pl ? ['待写反馈', 'warn'] : i.g ? ['待批改', 'blue'] : null,
    line: i.nx ? `下节 ${v2Day(i.nx.date)} ${i.nx.start} ${esc(course(i.nx.course_id).subject)}${v2Flag(i.nx) ? ' · ' + v2Flag(i.nx) : ''}` : '还没有排课',
    q: [stu(sid).name, stu(sid).track, ...cs.filter(c => c.student_id === sid).map(c => c.subject)].filter(Boolean).join(' ')}));
  const cur = v2Pick('ts', items);
  let detail = '';
  if (cur){
    const s = stu(cur.k), my = cs.filter(c => c.student_id === s.id), i = info(s.id), up = v2Next(mine.filter(l => course(l.course_id).student_id === s.id)).slice(0, 5);
    const fs = DB.feedbacks.filter(f => cOfF(f)?.student_id === s.id).slice(-3).reverse();
    detail = `<div class="v2-card"><div class="v2-ph">${v2Ava(s.name, true)}<div class="v2-pt"><h2>${esc(s.name)}</h2><p>${[s.direction || s.track, s.target_ym ? `目标 ${tgtLabel(s.target_ym)}` : ''].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</p></div>
      <div class="v2-acts">${dueN(i) ? `<button class="btn pri sm" data-act="v2-go-write" data-v="${s.id}|${i.b ? 'b' : i.pl ? 'w' : 'g'}">${i.b ? '改反馈' : i.pl ? '写反馈' : '批改作业'} ›</button>` : ''}</div></div>
      <div class="v2-grid">
        ${my.map(c => { const fsC = DB.feedbacks.filter(f => L(f.lesson_id)?.course_id === c.id), lastF = fsC[fsC.length - 1], nx = v2Next(mine.filter(l => l.course_id === c.id))[0];
          return v2Box(`${subjTag(c.subject)}`, `<dl class="kv small"><dt>下节课</dt><dd>${nx ? `${v2Day(nx.date)} ${nx.start}–${nx.end}${v2FlagTag(nx)}` : '—'}</dd>
            <dt>${+TODAY.slice(5, 7)} 月计划</dt><dd>${esc(planText(c.id, TODAY.slice(0, 7)) || '还没写')}</dd>
            <dt>上次作业</dt><dd>${lastF && hasHw(lastF) ? `${esc(lastF.hw)} ${lastF.hw_fb ? `<span class="tag ok">已批改</span> <button type="button" class="v2-link" data-act="v2-regrade" data-v="${lastF.id}" data-ver="${lastF.hw_ver ?? ''}">改批语</button>` : lastF.hw_sub ? '<span class="tag blue">已交 · 待批改</span>' : '<span class="tag warn">未交</span>'}` : '—'}</dd></dl>`,
            `<button class="btn sm" data-act="t-stu" data-v="${c.id}">档案 · 月计划 · 私下备注</button>`); }).join('')}
        ${v2Box('接下来的课', up.length ? `<div class="v2-lines">${up.map(l => `<button type="button" class="v2-line" data-act="lesson" data-v="${l.id}"><b>${v2Day(l.date)} ${l.start}</b><span>${subjTag(course(l.course_id).subject)}${v2FlagTag(l)}</span></button>`).join('')}</div>` : '<div class="v2-empty">还没有排课</div>')}
        ${v2Box('最近的反馈', fs.length ? `<div class="v2-lines">${fs.map(f => { const l = L(f.lesson_id); return `<button type="button" class="v2-line" data-act="t-fb" data-v="${f.id}"><b>${md(l.date)}</b><span>${esc(String(f.content || '').slice(0, 30))}${String(f.content || '').length > 30 ? '…' : ''}</span></button>`; }).join('')}</div>` : '<div class="v2-empty">还没有写过</div>')}
      </div></div>`;
  }
  // 2026-11-28：最上面先是「今天的课」（v2TToday，原来那条黄色的「今天要处理的」并进去了）；学生留言收成一行，点开再看
  const msgN = typeof msgShown === 'function' ? msgShown().length : 0;
  const msgs = msgN && typeof msgTeacherBox === 'function' ? `<details class="v2-msgs v2-fold" ${S.v2fold ? 'open' : ''}><summary><b>学生想和老师说的话 · ${msgN} 条${typeof msgTUnread === 'function' && msgTUnread() ? ` · <span class="msg-nw">${msgTUnread()} 条还没看</span>` : ''}</b><span class="v2-link"></span></summary>${msgTeacherBox()}</details>` : '';
  return v2Head('我的学生', fmtMD(TODAY)) + v2TToday(t) + msgs
    + v2Tri({id: 'ts', label: '我的学生', items, sel: cur && cur.k, search: '查学生…', chips: [['all', '全部', all.length], ['todo', '有要处理的', all.filter(x => dueN(x.i) > 0).length]], chip,
      count: `${items.length} 个学生`, empty: sids.length ? '没有要处理的学生' : '还没有分配学生', detail});
}
function v2TWrite(t){
  const cand = v2TCand();
  const toGrade = DB.feedbacks.filter(f => f.hw_sub && !f.hw_fb), backs = fbBacked();
  const liveN = cand.filter(l => !lesEnded(l)).length, todoN = cand.length - liveN + toGrade.length + backs.length;   // 件数和左边数字同一个算法：正在上的那节列出来、不算进件数
  const dOf = f => L(f.lesson_id).date, allW = DB.feedbacks.filter(f => L(f.lesson_id) && course(L(f.lesson_id).course_id)).sort((a, b) => dOf(b).localeCompare(dOf(a)));
  const wMonths = [...new Set(allW.map(f => dOf(f).slice(0, 7)))], wm = S.v2twM === 'all' || wMonths.includes(S.v2twM) ? S.v2twM : (wMonths[0] || 'all');
  const written = allW.filter(f => wm === 'all' || dOf(f).startsWith(wm));   // Codex 复查第三批第 4 条：按月份看全部，和原来一样
  const extra = v2TExtra();
  if (S.v2chip.tw === 'extra' && !extra.length){ S.v2chip.tw = 'todo'; wTags.clear(); }   // 这一类空了就回「要做的」，并且记住（不然以后教务再确认一节，页面会自己跳回这一类）；给上一节课点的学生状态不带到别的课（Codex 复查）
  const chip = S.v2chip.tw || 'todo';
  const sName = l => stu(course(l.course_id).student_id).name;
  const items = chip === 'extra'
    ? extra.map(l => ({k: 'w:' + l.id, name: sName(l), line: `${md(l.date)} ${l.start} ${esc(course(l.course_id).subject)} · 教务已确认上过`, flag: ['可补写', 'mute'], q: sName(l) + course(l.course_id).subject}))
    : chip === 'done'
    ? written.map(f => { const l = L(f.lesson_id), c = course(l.course_id); return {k: 'd:' + f.id, name: sName(l), line: `${md(l.date)} ${esc(c.subject)} · ${esc(String(f.content || '').slice(0, 16))}`, flag: f.status === 'approved' ? ['家长可见', 'ok'] : f.back_at ? ['要改', 'bad'] : ['待审核', 'mute'], q: sName(l) + c.subject + (f.content || '')}; })
    : [...backs.map(f => { const l = L(f.lesson_id), c = course(l.course_id); return {k: 'b:' + f.id, name: sName(l), line: `${md(l.date)} ${esc(c.subject)} · 教务请你改一下`, flag: ['要改', 'bad'], q: sName(l) + c.subject}; }),
       ...cand.map(l => { const on = !lesEnded(l); return {k: 'w:' + l.id, name: sName(l), line: `${md(l.date)} ${l.start} ${esc(course(l.course_id).subject)} · ${on ? '上课中，可以先写' : l.date === TODAY ? '今天下的课' : `下课 ${dBetween(l.date, TODAY)} 天`}`, flag: on ? ['上课中', 'blue'] : ['待写', 'warn'], q: sName(l) + course(l.course_id).subject}; }),
       ...toGrade.map(f => { const l = L(f.lesson_id); return {k: 'g:' + f.id, name: sName(l), line: `${md(l.date)} 布置 · ${esc(String(f.hw || '').slice(0, 14))}`, flag: ['待批改', 'blue'], q: sName(l) + (f.hw || '')}; })];
  const cur = v2Pick('tw', items);
  let detail = '';
  if (cur){
    const [k, id] = cur.k.split(':');
    if (k === 'w'){ const l = L(id), c = course(l.course_id);
      detail = `<div class="v2-card"><div class="v2-dh">${v2Ava(cur.name, true)}<div class="v2-pt"><h2>${esc(cur.name)}</h2><p>${fmtMD(l.date)} ${l.start}–${l.end} · ${subjTag(c.subject)}${l.kind ? ` · ${esc(l.kind)}` : ''}</p></div></div>
      ${l.done_manual ? '<div class="note">这节课教务已经确认上过了，<b>不写也可以</b>。想补一条反馈，照常填就行。</div>' : ''}
      ${W_NOTE}
      <input type="hidden" id="w-lesson" value="${l.id}">
      <label class="field"><span>一、本节授课内容</span><textarea id="w-content" placeholder="例：听解练习，要求学生用日语复述听力内容">${esc(l.topic || '')}</textarea></label>
      <label class="field"><span>二、学生课堂表现</span><textarea id="w-perf" placeholder="例：课堂状态良好，能积极参与练习"></textarea></label>
      <div class="field"><span>学生状态（点选，可多选）</span><div class="chips w-tags">${[...TAGS_GOOD, ...TAGS_WARN].map(x => `<button type="button" class="chip ${wTags.has(x) ? 'on' : ''}" data-act="w-tag" data-v="${x}">${x}</button>`).join('')}</div></div>
      <label class="field"><span>三、课后作业安排</span><textarea id="w-hw" placeholder="例：1. 复习本节生词  2. 完成长文 1–10"></textarea></label>${W_NOHW}
      <label class="field"><span>作业图片 / PDF（可以不选；学生在「作业」里能看到，最多 9 个）</span><input type="file" id="w-hwfiles" accept="image/*,.pdf,application/pdf" multiple></label>
      <div class="fields"><label class="field"><span>实际上课时长</span><select id="w-hrs">${wHrsOpts(l)}</select></label><label class="field"><span>时长不一样的原因</span><input type="text" id="w-why" placeholder="例：学生临时有事，提前半小时结束"></label></div>
      <label class="field"><span>上次作业完成情况</span><select id="w-last"><option>已完成</option><option>部分完成</option><option>未完成</option><option>没有布置</option></select></label>
      <div class="row"><button class="btn pri" data-act="submit-fb">提交反馈</button><span class="muted xs">提前结束或者上超了，在上面改时长；工资按实际时长算。</span></div></div>`; }
    else if (k === 'b'){ const f = DB.feedbacks.find(x => x.id === id), l = L(f.lesson_id), c = course(l.course_id);
      detail = `<div class="v2-card"><div class="v2-dh">${v2Ava(cur.name, true)}<div class="v2-pt"><h2>${esc(cur.name)}</h2><p>${fmtMD(l.date)} ${l.start}–${l.end} · ${subjTag(c.subject)}</p></div></div>${redoForm(f)}</div>`; }
    else if (k === 'g'){ const f = DB.feedbacks.find(x => x.id === id), l = L(f.lesson_id), c = course(l.course_id);
      detail = `<div class="v2-card"><div class="v2-dh">${v2Ava(cur.name, true)}<div class="v2-pt"><h2>${esc(cur.name)}</h2><p>${md(l.date)} 布置 · ${subjTag(c.subject)} · 学生已交</p></div></div>
      <div class="v2-box"><div class="v2-bh"><h3>布置的作业</h3></div><div>${esc(f.hw)}</div>${fileList(f.id, 'hwref', '作业图片')}</div>
      ${f.hw_note ? `<div class="note">学生说：${esc(f.hw_note)}</div>` : ''}${fileList(f.id, 'hw', '学生交的作业')}${fileList(f.id, 'grade', '我的批改文件')}
      <label class="field"><span>批改意见（学生能看到）</span><textarea id="gr-${f.id}" placeholder="例：比例准了很多，手部再多练几张">${esc(grLeft(f.id))}</textarea></label>
      <div class="row"><button class="btn pri" data-act="grade" data-v="${f.id}" data-ver="${f.hw_ver ?? ''}">批改完成</button>${uploadBtn('grade', f.id, '上传批改文件')}<button class="btn sm" style="margin-left:auto" data-act="grade-seen" data-v="${f.id}" data-ver="${f.hw_ver ?? ''}">看过了，不用批改</button></div></div>`; }
    else { const f = DB.feedbacks.find(x => x.id === id), l = L(f.lesson_id), c = course(l.course_id);
      detail = `<div class="v2-card"><div class="v2-dh">${v2Ava(cur.name, true)}<div class="v2-pt"><h2>${esc(cur.name)}</h2><p>${fmtMD(l.date)} · ${subjTag(c.subject)} · <span class="tag ${f.status === 'approved' ? 'ok' : 'warn'}">${f.status === 'approved' ? '已审核 · 家长可见' : f.back_at ? '教务请你改一下（在「要做的」里改）' : '待教务审核'}</span>${hrsTag(l)}</p></div></div>
      <div class="fb"><div class="sec"><b>一、本节授课内容</b><p>${esc(f.content || '—')}</p></div>${tFbRest(f)}${fileList(f.id, 'hwref', '作业图片')}${fileList(f.id, 'note', '上课笔记')}</div>
      <div class="row">${uploadBtn('hwref', f.id, '补传作业图片')}${uploadBtn('note', f.id, '上传上课笔记')}</div><div class="muted xs">反馈内容要改，请联系教务老师。</div></div>`; }
  }
  const top = chip === 'done' && wMonths.length ? `<select class="v2-msel" data-change="v2-twm" aria-label="月份">${wMonths.map(m => `<option value="${m}" ${m === wm ? 'selected' : ''}>${ymLabel(m)}</option>`).join('')}<option value="all" ${wm === 'all' ? 'selected' : ''}>全部月份</option></select>` : '';
  return v2Head('反馈批改') + v2Tri({id: 'tw', label: '反馈批改', items, sel: cur && cur.k, search: '查学生…', chips: [['todo', '要做的', todoN], ...(extra.length ? [['extra', '教务已确认', extra.length]] : []), ['done', '我写过的', allW.length]], chip, top,
    count: chip === 'extra' ? `${items.length} 节 · 不写也可以 · 新的在上` : chip === 'done' ? `${wm === 'all' ? '全部月份' : ymLabel(wm)} · ${items.length} 条 · 新的在上` : liveN && !todoN ? `有 ${liveN} 节课正在上，可以先写` : `${todoN} 件 · 早的在上${liveN ? ` · 另有 ${liveN} 节正在上，可以先写` : ''}`, empty: chip === 'done' ? '还没有写过反馈' : '上完的课都写好反馈了，作业也批完了 👍', detail, emptyDet: '都处理完了 👍'});
}

/* ═════════════ 学生、家长 ═════════════ */
// 刚下课 30 分钟以内的课（有上课链接的）：首页多留一会儿「回到课堂」——老师拖堂时掉线了还回得去
function v2JustEnded(s){
  if (typeof meetOk !== 'function') return null;
  const n = mins(nowBJ()), yest = addDay(TODAY, -1);
  return lsOfS(s.id).filter(l => l.status === 'scheduled' && meetOk(l) && ((l.date === TODAY && mins(l.end) <= n && n - mins(l.end) < 30) || (l.date === yest && mins(l.end) + 30 > 1440 && n < mins(l.end) + 30 - 1440)))
    .sort((a, b) => (b.date + b.end).localeCompare(a.date + a.end))[0] || null;
}
function v2EndedRow(s){
  const l = PRO() ? null : v2JustEnded(s); if (!l) return '';
  const c = course(l.course_id);
  return `<div class="v2-ended"><span><b>刚下课</b> · ${l.start}–${l.end} ${esc(c.subject)}<small>拖堂或者掉线了，${wrap(mins(l.end) + 30)} 前还能从这里回去</small></span>${meetBtn(l, {label: '回到课堂'})}</div>`;
}
// 2026-11-28：学生首页重排——从上到下就是马上要做的事：下一节课（大按钮进课堂、会议号能复制）、要交的作业（当场上传、当场点「我完成了」）、
//   要确认的课；其余的（老师最近说、这个月、学习计划）收在下面一栏里。以前是一本按科目翻的「课程册」，交作业要再点进「作业」页
function v2SNext(l){
  if (!l) return `<div class="v2-nx none"><div class="v2-empty">近期没有排课，老师排好以后会出现在这里</div></div>`;
  const c = course(l.course_id), q = reqOf(l), fl = v2Flag(l), link = typeof meetOk === 'function' && meetOk(l), n = nowBJ();
  const live = l.date === TODAY && n >= tstr(Math.max(0, mins(l.start) - 30)) && n < l.end;   // 开课前 30 分钟到下课
  const note = link && l.meet_note ? `${esc(l.meet_note)} <button type="button" class="v2-link" data-act="v2-copy" data-v="${esc(l.meet_note)}">复制</button>` : '';
  return `<div class="v2-nx ${live ? 'live' : ''}" style="--hc:${hue(c.subject)}"><div class="t"><b class="num">${l.start}</b><span>${v2Day(l.date)} · ${esc(c.subject)}${l.kind ? ` · ${esc(l.kind)}` : ''} · ${esc(tName(c.teacher_id))}</span></div>
    <div class="s">到 ${l.end} · 北京时间${l.topic ? ` · 本节：${esc(l.topic)}` : ''}</div>
    ${fl ? `<div><span class="tag warn">${fl}</span></div>` : ''}${q && q.status !== 'pending' ? reqLine(q) : ''}
    ${link ? `${meetBtn(l, {big: true, label: '进入课堂', withNote: false})}<div class="s v2-nxn">${note}${live ? '' : `${note ? ' · ' : ''}还没到上课时间，可以先进去调设备`}</div>` : '<div class="s">老师还没填上课链接，上课前再来看看</div>'}
    <div class="row">${!(q && q.status === 'pending') ? `<button class="btn sm" data-act="req-open" data-v="${l.id}">改期 / 请假</button>` : ''}<button class="btn sm" data-act="tab" data-v="b">课表 ›</button></div></div>`;
}
function v2SHome(s){
  const h = +nowBJ().slice(0, 2), greet = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  const up = v2Next(lsOfS(s.id)), upN = up.filter(l => !isDone(l)), G = hwGroups(s.id), un = [...G.now, ...G.late], nc = sUnConfirm(s);
  // 2026-11-29：传第一张照片时数据库就把这份作业算「已交」了——刚在首页传过的留在这里，接着传别的页，传完点「交好了」（以前卡片马上消失）
  const kept = G.wait.filter(f => S.hwKeep && S.hwKeep.has(f.id));
  const self = sSelfDue(s) ? `<button type="button" class="v2-strip" data-act="v2-self"><span>${+TODAY.slice(5, 7)} 月的自我评价还没写：这个月学得怎么样？</span><span class="v2-link">去写 ›</span></button>` : '';
  const hwCard = f => { const l = L(f.lesson_id), c = course(l.course_id);
    return `<div class="v2-hwc" style="--hc:${hue(c.subject)}"><div class="m">${subjTag(c.subject)}<span>${esc(tName(c.teacher_id))} · ${md(l.date)} 布置${G.late.includes(f) ? ' · 以前没交的' : ''}</span></div>
      <div class="h">${esc(f.hw)}</div>${fileList(f.id, 'hwref', '老师给的作业图片')}${f.hw_sub ? fileList(f.id, 'hw', '我交的作业') + `<div class="m"><span>已经交了 ${filesOf(f.id, 'hw').length} 个文件，老师能看到了。还有别的页就接着传</span></div>` : ''}
      <input type="text" id="hw-${f.id}" class="hw-note" data-q="${f.hw_q ?? ''}" value="${esc(hwNoteOf(f))}" placeholder="给老师带句话（选填）" maxlength="200">
      <div class="r">${uploadBtn('hw', f.id, f.hw_sub ? '继续补传' : '上传作业照片', undefined, f.hw_sub ? '' : 'pri')}<button class="btn ${f.hw_sub ? 'pri ' : ''}sm" data-act="hw-done" data-v="${f.id}" data-q="${f.hw_q ?? ''}">${f.hw_sub ? '传完了' : '做完了，不用传'}</button></div></div>`; };
  const hwBox = un.length || kept.length ? `<div class="v2-lab">${un.length ? `要交的作业 · ${un.length} 份` : '刚交的作业'}</div>${kept.map(hwCard).join('')}${un.slice(0, 3).map(hwCard).join('')}${un.length > 3 ? `<button type="button" class="v2-rowb" data-act="tab" data-v="c">还有 ${un.length - 3} 份没交<span>全部 ›</span></button>` : ''}` : '';
  const cfBox = nc.length ? `<div class="v2-lab">要你确认 · ${nc.length} 节</div>${nc.slice(-2).reverse().map(f => { const l = L(f.lesson_id), c = course(l.course_id);
      return `<div class="v2-hwc" style="--hc:${hue(c.subject)}"><div class="h">${md(l.date)} 周${WD[pd(l.date).getDay()]}的${esc(c.subject)}课，上得怎么样？</div><div class="m"><span>点一下就算确认上过了；满意不满意只给教务看</span></div>
        <div class="r"><button class="btn pri sm" data-act="confirm" data-v="${f.id}|满意">满意</button><button class="btn sm" data-act="confirm" data-v="${f.id}|不满意">不满意</button></div></div>`; }).join('')}${nc.length > 2 ? `<button type="button" class="v2-rowb" data-act="tab" data-v="d">还有 ${nc.length - 2} 节没确认<span>全部 ›</span></button>` : ''}` : '';
  const clear = !un.length && !nc.length && !kept.length ? '<div class="v2-allok">作业都交了，课也都确认了 👍</div>' : '';
  const fs = fbOfS(s.id), lastF = fs[fs.length - 1], ym = TODAY.slice(0, 7), mLs = lsOfS(s.id).filter(l => l.date.startsWith(ym));
  const doneN = mLs.filter(isDone).length, leftN = mLs.filter(l => l.status === 'scheduled' && !isDone(l) && !isPend(l)).length;
  const more = `<details class="v2-fold v2-shm" ${(S.v2fold ?? !v2Phone()) ? 'open' : ''}><summary><b>老师最近说 · 这个月 · 学习计划</b><span class="v2-link"></span></summary><div class="v2-shb">
      ${v2Box('老师最近说', lastF ? `<div class="v2-say">${v2Ava(tea(cOfF(lastF).teacher_id).name)}<div><p>${esc(String(lastF.content || '').slice(0, 90))}${String(lastF.content || '').length > 90 ? '…' : ''}</p><small>${md(L(lastF.lesson_id).date)} · ${esc(cOfF(lastF).subject)} · ${esc(tName(cOfF(lastF).teacher_id))}</small></div></div>${fileList(lastF.id, 'note', '上课笔记')}` : '<div class="v2-empty">上完第一节课后，老师写的反馈会出现在这里</div>', `<button class="btn sm" data-act="tab" data-v="d">全部 ›</button>`)}
      ${v2Box('这个月', `<div class="v2-nums"><div><b>${doneN}</b><small>已上</small></div><div><b>${leftN}</b><small>还有</small></div><div><b>${un.length}</b><small>作业没交</small></div></div><div class="v2-plan"><b class="xs muted">${+ym.slice(5)} 月学习计划</b>${mpView(s.id, ym)}</div>`)}</div></details>`;
  const soon = v2Box('接下来', up.length ? `<div class="v2-dots">${up.slice(0, 4).map(l => { const c = course(l.course_id); return `<div style="--hc:${hue(c.subject)}"><i></i><b>${v2Day(l.date)} ${l.start}</b><span>${esc(c.subject)} · ${esc(tName(c.teacher_id))}${v2Flag(l) ? ` · <em>${v2Flag(l)}</em>` : ''}</span></div>`; }).join('')}</div>` : '<div class="v2-empty">还没有排课</div>');
  return v2Head(`${esc(v2Given(s.name))}，${greet}`, `${fmtMD(TODAY)} · 北京时间`) + self
    + `<div class="v2-home"><div class="v2-hmain v2-sh">${v2EndedRow(s)}<div class="v2-lab">下一节课</div>${v2SNext(upN[0])}${hwBox}${cfBox}${clear}${more}</div>
      <div class="v2-hside">${soon}${sCountdown(s)}${sCkCard(s)}${typeof sWordCard === 'function' ? sWordCard(s) : ''}${typeof sArtEntry === 'function' ? sArtEntry() : ''}${typeof sLibEntry === 'function' ? sLibEntry() : ''}${typeof sMsgEntry === 'function' ? sMsgEntry() : ''}</div></div>`;
}
const v2HwGroups = s => hwGroups(s.id);   // 2026-11-28：搬到 app.js，首页的数字也用它（以前首页只数「这次的」，和作业页对不上）
// 2026-11-28：家长首页做成一张「这个月到今天」的月报：上课、作业、请假各一个圆环（一开始是三条长条，用户说不直观，当晚改成圆环），下面是教务写的月度总评和最近一节课老师说的话。
//   以前是几个数字格子。数字和原来是同一套算法（monthStats / hwGroups），只是换了摆法
// 月度总评那一块：最近一期「已完成」的月度家长反馈，先看一句，点「看全文」当场展开
function v2PReview(s){
  const r = reviewsOf(s.id).filter(x => x.status === '已完成' && rvHas(x)).sort((a, b) => a.ym.localeCompare(b.ym)).pop(); if (!r) return '';
  const txt = String(r.teacher_eval || r.conclusion || r.talk || r.content || '').trim(), sn = txt.slice(0, 90);
  return `<div class="v2-prv"><div class="v2-lab">${r.ym.slice(0, 4) !== TODAY.slice(0, 4) ? `${r.ym.slice(0, 4)} 年 ` : ''}${+r.ym.slice(5)} 月老师的总评</div><details><summary><span class="v2-prv-s">${esc(sn)}${txt.length > 90 ? '…' : ''}</span><span class="v2-link">看全文 ›</span></summary>${reviewCard({...r, student_id: s.id})}</details></div>`;
}
function v2PHome(s){
  const ym = TODAY.slice(0, 7), st = monthStats(s.id, ym), G = v2HwGroups(s);
  const nTodo = G.now.length + G.late.length, nWait = G.wait.length, nOk = G.done.length;
  const up = v2Next(lsOfS(s.id)), nx = up.find(l => !lesStarted(l));   // 下节课＝还没开始的第一节（正在上的那节不算「下节」）
  // 这个月的课分开数：上完的、下了课老师还没写反馈的、还没上的、请假的（今天请的假也算；以后的假另外说一句）
  const mls = lsOfS(s.id).filter(l => l.date.startsWith(ym) && l.status !== 'cancelled'), total = mls.length;
  const doneN = mls.filter(isDone).length, pendN = mls.filter(isPend).length, notYet = mls.filter(l => l.status === 'scheduled' && !isDone(l) && !isPend(l));
  const liveN = notYet.filter(lesStarted).length, comeN = notYet.length - liveN;   // 已经开始、还没下课的那节单独说「正在上」
  const lvN = mls.filter(l => l.status === 'leave' && l.date <= TODAY).length, lvLater = mls.filter(l => l.status === 'leave' && l.date > TODAY).length;
  // 过了下课时间、老师还没写反馈也没人确认的课：只知道时间过了，不知道上没上，所以不说「上完了」，有这种课时也不说「全勤」
  const lesTail = [pendN ? `${pendN} 节过了下课时间、等老师确认` : '', liveN ? `${liveN} 节正在上` : '', comeN ? `还有 ${comeN} 节没上` : ''].filter(Boolean).join('，') || (doneN && doneN === total - lvN - lvLater ? (lvN + lvLater ? '其余的都上完了' : '都上完了') : '');
  const full = !lvN && !lvLater && !pendN && doneN > 0;   // 到今天全勤
  const fsM = fbOfS(s.id).filter(f => L(f.lesson_id).date.startsWith(ym) && hasHw(f) && hwDue(f)), hwOkN = fsM.filter(f => f.hw_sub).length;   // 和「作业完成 %」同一批作业
  // 2026-11-28 晚：三条长条改成三个并排的圆环（用户说长条不直观）。圆环中间是数字，下面是名字和一句说明
  const ring = (label, big, unit, note, pct, cls = '') => { const C = 263.9, p = Math.max(0, Math.min(100, Math.round(pct)));
    return `<div class="v2-ring" data-p="${p}"><div class="g"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="tk" cx="50" cy="50" r="42"/>${p ? `<circle class="ar ${cls}" cx="50" cy="50" r="42" stroke-dasharray="${(p / 100 * C).toFixed(1)} ${C}" transform="rotate(-90 50 50)"/>` : ''}</svg><div class="c"><b>${big}</b>${unit ? `<small>${unit}</small>` : ''}</div></div><div class="n">${label}</div>${note ? `<div class="s">${note}</div>` : ''}</div>`; };
  const fs = fbOfS(s.id), lastF = fs[fs.length - 1];
  const mrYm = +TODAY.slice(8) <= 7 ? ymShift(ym, -1) : ym;   // 「月报图片」默认打开哪个月（每月 1–7 号是上个月，和 export.js 一样），按钮上写明白
  const rep = `<section class="v2-rep"><h3>${+ym.slice(5)} 月到今天<small>每天自动更新</small></h3>
    <div class="v2-rings">
    ${total ? ring('已上课', doneN, `/ ${total} 节`, lesTail, doneN / total * 100) : ring('已上课', '—', '', lsOfS(s.id).some(l => l.date.startsWith(ym)) ? '这个月排的课都取消了' : '这个月还没有排课', 0)}
    ${ring('本月作业', fsM.length ? hwOkN : '—', fsM.length ? `/ ${fsM.length} 份` : '', fsM.length ? `已交 ${st.hwOk}%` : '这个月还没有到期的作业', fsM.length ? st.hwOk : 0, st.hwOk >= 80 ? 'ok' : 'warn')}
    <div class="v2-ring badge ${lvN ? 'warn' : 'ok'}" data-p="${!total ? 0 : lvN ? Math.round(lvN / total * 100) : (full ? 100 : 0)}"><div class="g"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bd" cx="50" cy="50" r="46"/></svg><div class="c"><b>${lvN}</b><small>次</small></div></div><div class="n">请假</div>${(n => n ? `<div class="s">${n}</div>` : '')(lvLater ? `后面还请了 ${lvLater} 次` : full ? '到今天全勤' : '')}</div>
    </div>
    <button type="button" class="v2-rps" data-act="tab" data-v="c"><span>全部作业：待交 <b class="${nTodo ? 'warn' : ''}">${nTodo}</b> · 等批改 <b>${nWait}</b> · 已批改 <b>${nOk}</b></span><span class="v2-link">看作业 ›</span></button>
    ${v2PReview(s)}
    ${lastF ? `<div><div class="v2-lab">最近一节课老师说</div><button type="button" class="v2-say2" data-act="tab" data-v="d">${esc(String(lastF.content || '').slice(0, 90))}${String(lastF.content || '').length > 90 ? '…' : ''}<small>${md(L(lastF.lesson_id).date)} · ${esc(cOfF(lastF).subject)} · ${esc(tName(cOfF(lastF).teacher_id))} · <span class="v2-link">看全部 ›</span></small></button></div>`
            : '<div class="v2-empty">上完第一节课后，老师写的反馈会出现在这里</div>'}</section>`;
  return v2Head(`${esc(s.name)}同学的学习情况`, fmtMD(TODAY))
    + `<div class="v2-home"><div class="v2-hmain v2-sh">${rep}
      <button type="button" class="v2-rowb" data-act="tab" data-v="b">${nx ? `下节课：${v2Day(nx.date)} ${nx.start} ${esc(course(nx.course_id).subject)} · ${esc(tName(course(nx.course_id).teacher_id))}` : (up.some(l => !isDone(l)) ? '后面还没有排课' : '近期没有排课')}<span>课表 ›</span></button>
      ${v2Box(`${+ym.slice(5)} 月学习计划`, mpView(s.id, ym))}
      ${typeof mrBtn === 'function' ? `<button type="button" class="v2-rowb" data-act="mr" data-v="${s.id}">保存成图片，发到家庭群<span>${+mrYm.slice(5)} 月的月报图片 ›</span></button>` : ''}
      ${typeof sLibEntry === 'function' ? sLibEntry() : ''}
      <div class="muted xs v2-pnote">老师每节课后写的反馈，教务审核后发布在这里。</div></div>
      <div class="v2-hside">${v2Box('接下来', up.length ? `<div class="v2-dots">${up.slice(0, 5).map(l => { const c = course(l.course_id); return `<div style="--hc:${hue(c.subject)}"><i></i><b>${v2Day(l.date)} ${l.start}</b><span>${esc(c.subject)} · ${esc(tName(c.teacher_id))}${v2Flag(l) ? ` · <em>${v2Flag(l)}</em>` : ''}</span></div>`; }).join('')}</div>` : '<div class="v2-empty">还没有排课</div>')}${sCountdown(s)}${sCkCard(s)}${typeof sMsgEntry === 'function' ? sMsgEntry() : ''}</div></div>`;
}
// 作业：要交 / 等批改 / 批改好了 三组（2026-12-12：不再排成三列——批改好的越攒越多、另外两列是空的，很不协调；
//   改成上面「要交」一块（卡片，学生在上面传照片、点完成），下面「等批改」「批改好了」一份一行的清单，点开看详情）
function v2SHw(s){
  const ro = PRO(), who = ro ? '孩子' : '我';
  const G = v2HwGroups(s), wait = G.wait, done = G.done;
  const item = f => { const l = L(f.lesson_id), c = course(l.course_id);
    return `<div class="v2-hw" style="--hc:${hue(c.subject)}"><div class="v2-hwm">${subjTag(c.subject)}<span class="muted xs">${esc(tName(c.teacher_id))} · ${md(l.date)} 布置</span></div>
      <div class="v2-hwt">${esc(f.hw)}</div>${fileList(f.id, 'hwref', '老师给的作业图片')}
      ${!ro && !f.hw_sub ? `<input type="text" id="hw-${f.id}" class="hw-note" data-q="${f.hw_q ?? ''}" value="${esc(hwNoteOf(f))}" placeholder="给老师带句话（选填）" maxlength="200"><div class="row">${uploadBtn('hw', f.id, '上传作业照片 / PDF', undefined, 'pri')}<button class="btn sm" data-act="hw-done" data-v="${f.id}" data-q="${f.hw_q ?? ''}">做完了，不用传</button></div>` : ''}
      ${!ro && f.hw_sub && !f.hw_fb && cOfF(f)?.active !== false ? `${hwNoteLeft(f)}<div class="row">${uploadBtn('hw', f.id, '继续补传')}<button class="btn sm" style="margin-left:auto" data-act="hw-undo" data-v="${f.id}" data-q="${f.hw_q ?? ''}" title="交错了、还没做完？老师批改前可以撤回">还没做完，撤回</button></div>` : ''}
      ${fileList(f.id, 'hw', `${who}交的作业`)}${fileList(f.id, 'grade', '老师的批改')}${fileList(f.id, 'hwold', '以前那一稿的')}
      ${f.hw_note ? `<div class="muted xs">${who}说：${esc(f.hw_note)}</div>` : ''}${f.hw_fb ? `<div class="note"><b>老师批改：</b>${esc(f.hw_fb)}</div>` : ''}</div>`; };
  // 2026-11-28：「要交」的数字把以前没交的也算上；有以前没交的时候，不再写「这次的都交了」
  const col = (t, cls, xs, empty, extra = '', n = xs.length) => `<section class="v2-col"><div class="v2-colh ${cls}"><b>${t}</b><span>${n}</span></div>${xs.length ? xs.map(item).join('') : extra ? '' : `<div class="v2-empty">${empty}</div>`}${extra}</section>`;
  const late = G.late.length ? `<div class="v2-sep">以前没交的 · ${G.late.length} 份${ro ? '' : '，可以补交'}</div>${G.late.map(item).join('')}` : '';
  // 等批改：学生点开以后能「再传几张」「撤回」（课停了的不能）
  const waitActs = f => !ro && f.hw_sub && !f.hw_fb && cOfF(f)?.active !== false ? `${hwNoteLeft(f)}<div class="row">${uploadBtn('hw', f.id, '继续补传')}<button class="btn sm" style="margin-left:auto" data-act="hw-undo" data-v="${f.id}" data-q="${f.hw_q ?? ''}" title="交错了、还没做完？老师批改前可以撤回">还没做完，撤回</button></div>` : '';
  return v2Head('作业', ro ? '只能看' : '照片传上去就算交了；不用传照片的，点「做完了」')
    + `<div class="v2-hwpage">${col('要交', 'warn', G.now, '这次的都交了 👍', late, G.now.length + G.late.length)}${v2HwList(done, who, 'done')}${v2HwList(wait, who, 'wait', waitActs)}</div>`;   // 2026-12-13：批改好的排在等批改前面（以前压在十来份等批改下面，学生不知道结果已经来了）
}

/* ───────── 画完以后：搜索框按原来的字筛一遍 ───────── */
function v2Filter(id){
  const q = (S.v2q[id] || '').trim().toLowerCase(), box = document.querySelector(`[data-tri="${id}"]`); if (!box) return;
  let n = 0; box.querySelectorAll('.v2-row').forEach(r => { const hit = !q || (r.dataset.q || '').toLowerCase().includes(q); r.hidden = !hit; if (hit) n++; });
  let em = box.querySelector('.v2-nohit'); if (q && !n){ if (!em) box.querySelector('.v2-rows').insertAdjacentHTML('beforeend', '<div class="v2-empty v2-nohit">没有找到</div>'); } else if (em) em.remove();
  // Codex 复查第 2 条：右边正在看的那个被搜索挡住了 → 右边先不显示（免得对着看不见的人操作）；件数跟着搜索变；搜索时不给「全部……」这类一次批好几条的按钮
  const on = box.querySelector('.v2-row.on'); box.classList.toggle('nosel', !!q && (!on || on.hidden));
  const ct = box.querySelector('.v2-count'); if (ct){ ct.dataset.orig ??= ct.textContent; ct.textContent = q ? `搜到 ${n} 个` : ct.dataset.orig; }
  box.querySelectorAll('.v2-bulk').forEach(b => b.hidden = !!q);
}
function v2After(){ document.querySelectorAll('[data-v2q]').forEach(i => v2Filter(i.dataset.v2q)); if (typeof v2PeekDraw === 'function') v2PeekDraw(); v2TdFold(); }   // 2026-11-28：开着学生速览时，页面重画以后速览也跟着更新
const v2Dirty = () => !!document.querySelector('.v2-det[data-dirty]');
document.addEventListener('input', e => {
  const i = e.target.closest?.('[data-v2q]');
  if (!i){ const d = e.target.closest?.('.v2-det'); if (d) d.dataset.dirty = '1'; return; }   // 右边填了东西：记下来，换人、换页前先问
  S.v2q[i.dataset.v2q] = i.value; v2Filter(i.dataset.v2q);
  S.dirtyMain = v2Dirty();   // 只是在搜索框打字不算「填了一半」；右边有填了一半的就还算（Codex 复查第 6 条）
});
// 先于原来的按钮处理（捕获阶段）：右边有填了一半没保存的内容，换人、换页、筛选、返回前先问一句；从别处点名打开学生，记下来
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a || V2.ver !== 'new' || !document.body.classList.contains('v2')) return;
  const k = a.dataset.act, v = a.dataset.v || '';
  if (a.closest('#modal-root') && !['student', 'student-tab', 'go'].includes(k)) return;   // 2026-11-29：弹窗里也有会跳页的按钮（去学生档案、去添加），这几个照样先问
  const LEAVE = ['go', 'page', 'tab', 'v2-sel', 'v2-chip', 'v2-back', 'v2-subj', 'v2-go-write', 'v2-go-wl', 'v2-go-grade', 'v2-go-back', 'student', 'v2-cal', 'v2-tcal', 'v2-wk', 'v2-twk', 'book', 'stu-tab', 'student-tab', 'v2-ssub', 'v2-ov', 'v2-go-todo', 'v2-ap', 'v2-apym', 'v2-ap-open', 'v2-go-ts'];
  // 2026-11-28：「待处理」摊开以后，卡片里写了一半的（不同意原因、改期时间、改措辞）也算——以前只在换分类时问，点左边菜单、切账本直接就丢了
  const td = typeof v2TdDraft === 'function' && S.page === 'todo' && !(k === 'v2-chip' && v.startsWith('todo|')) && v2TdDraft().length > 0;   // 换分类那里自己会问
  if (LEAVE.includes(k) && (td || (v2Dirty() && !(k === 'v2-sel' && a.classList.contains('on') && !v2Phone())))
      && !confirm(td ? '这一页有写了一半还没提交的内容，离开会丢掉。\n\n确定离开吗？' : '右边填的内容还没保存，离开会丢掉。\n\n确定离开吗？')){ e.stopImmediatePropagation(); e.preventDefault(); return; }
  if (S.page === 'todo' && ['go', 'page', 'student', 'student-tab'].includes(k) && v !== 'todo') RQ_NO.clear();   // 离开「待处理」：打开着的「不同意」框不留到下次
  if (k === 'student') S.v2jump = v;
  if (k === 'student-tab' || k === 'stu-tab') S.v2jump = v.split('|')[0];
}, true);

/* ───────── 新版的按钮 ───────── */
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act, v = a.dataset.v || '';
  if (V2.ver !== 'new' || !document.body.classList.contains('v2')) { if (k === 'v2-ui-new') v2Set('new'); return; }
  // 原来的按钮（app.js 先处理完）：换页时手机上回到名单；「去处理」「去审批」这类跳到待处理的对应一类；从别处点学生名字，手机上直接打开详情
  if (k === 'page' || k === 'tab'){
    S.v2open = null;
    // Codex 复查第 14 条：「学生留言」「跟进记录」直接选中那一项，手机上直接打开
    const TODO = {todo: ['all'], requests: ['req'], 'requests-ch': ['ch'], feedback: ['fb'], 'feedback-missing': ['pend'], msgs: ['other', 'msg'], followups: ['other', 'fu']};
    if (k === 'page' && TODO[v]){ S.v2chip.todo = TODO[v][0]; S.v2idx.todo = 0; S.v2sel.todo = TODO[v][1] || null; S.v2q.todo = ''; if (TODO[v][1] && v2Phone()) S.v2open = 'todo'; }
    // 2026-11-26（Codex 复查）：老师点「有 N 节课还没写反馈 · 去写」「今天要处理的 · 去处理」：一定打开「要做的」，不留上次看的分类和搜索的名字
    if (k === 'tab' && a.dataset.todo){ if ((S.v2chip.tw || 'todo') !== 'todo') wTags.clear(); S.v2chip.tw = 'todo'; S.v2q.tw = ''; S.v2idx.tw = 0; }
    render(); return;
  }
  if ((k === 'student' || k === 'student-tab') && v2Phone()){ S.v2open = 'stu'; S.v2sel.stu = v.split('|')[0]; render(); window.scrollTo(0, 0); return; }
  if (!k.startsWith('v2-')) return;
  try {
  switch (k){
    case 'v2-ui-old-ask': v2OldAsk(); break;
    case 'v2-look': v2LookModal(); break;
    case 'v2-theme': {   // 换配色：马上生效；「打开看看」时只换这一页，不记
      V2.theme = V2_THEMES.some(x => x[0] === v) ? v : 'notion'; document.body.dataset.theme = V2.theme;
      if (!PEEK) { V2.themeTouched = true; try { localStorage.setItem(v2ThemeKey(), V2.theme); } catch(e) {}
        rpc('ui_theme_set', {theme: V2.theme}).catch(() => toast('网络不稳，这次只在这台设备上换了；换别的手机、电脑打开可能还是原来的颜色', true, 6000)); }
      document.querySelectorAll('.v2-sw').forEach(b => { const on = b.dataset.v === V2.theme; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      break; }
    case 'v2-ui-old': v2Set('old', val('v2-why').trim()); break;
    case 'v2-ui-new': v2Set('new'); break;
    case 'v2-ui-seen': V2.seen = true; v2Save(); if (!PEEK) rpc('ui_pref_set', {ver: 'seen'}).catch(() => {}); document.querySelector('.v2-banner')?.remove(); break;
    case 'v2-sel': {
      const i = v.indexOf('|'), id = v.slice(0, i), key = v.slice(i + 1);
      if (S.v2sel[id] === key && !v2Phone()) break;
      if (S.v2sel[id] !== key && id === 'tw') wTags.clear();
      S.v2sel[id] = key;
      if (id === 'stu'){ S.stuId = key; S.page = 'student'; }
      const ph = v2Phone(); if (ph){ S.v2scroll[id] = window.scrollY; S.v2open = id; }
      render();
      if (ph) window.scrollTo(0, 0);
      else { const d = document.querySelector(`[data-tri="${id}"]`); if (d && d.getBoundingClientRect().top < 0) d.scrollIntoView({block: 'start'}); }
      break; }
    case 'v2-back': S.v2open = null; render(); window.scrollTo(0, S.v2scroll[v] || 0); break;
    case 'v2-chip': { const [id, c] = v.split('|');
      // 2026-11-25：待处理摊开以后，卡片里写了一半的（不同意原因、改措辞、改期时间）换分类会丢——先问一句
      if (id === 'todo' && v2TdDraft().length && !confirm('这一页有写了一半还没提交的内容，换过去会丢掉。\n\n确定换过去吗？')) break;
      if (id === 'tw') wTags.clear();   // 老师换「要做的 / 我写过的」：给上一节课点的学生状态不带到别的课
      if (id === 'ck') S.v2sel.ck = null;   // 通关点检：手动换分类时不带着上一类选中的学生（不然点「还没建表」会被弹回「有点检表」）
      S.v2chip[id] = c; S.v2idx[id] = 0; if (S.v2open === id) S.v2open = null; render(); break; }
    case 'v2-cal': S.v2cal = v; render(); break;
    case 'v2-sx': { const [sid, ym] = v.split('|'); if (typeof sxOpen === 'function') sxOpen(sid, ym); break; }
    case 'v2-wk': S.v2wk = v === '0' ? v2WkMon(TODAY) : addDay(S.v2wk || v2WkMon(TODAY), Number(v)); render(); break;
    case 'v2-day': S.v2day = v; render(); break;
    case 'v2-slot': {   // 「老师 × 一周」点空格：那位老师、那天，时间先填 18:00–20:00
      if (!isAdmin()) break;
      if (e.target.closest('.v2-lc') && e.target.closest('.v2-lc') !== a) break;
      const [d, tid] = v.split('|'); S.alPre = {d, s: '18:00', e: '20:00', tid: tid || '', one: true}; addLessonModal(); break; }
    case 'v2-tcal': S.v2tcal = v; render(); break;
    case 'v2-twk': S.v2twk = v === '0' ? v2WkMon(TODAY) : addDay(S.v2twk || v2WkMon(TODAY), Number(v)); render(); break;
    case 'v2-tslot': S.alPre = {d: v, s: '18:00', e: '20:00', one: true}; addLessonModal(); break;
    case 'v2-go-write': {   // 老师「我的学生」→ 反馈批改，直接选中这个学生的第一件
      S.tab = 'c'; S.v2chip.tw = 'todo'; S.v2q.tw = '';   // 2026-11-25：反馈页搜索框里留着别的学生名字时，会选到别人的课——跳过去先清搜索
      // 2026-12-02（Codex 复查）：按钮上写什么就打开什么——「写反馈」＝这个学生下了课没写的课；没有的话「批改作业」＝等批改的作业。
      //   以前这里把正在上的那节也算「待写」，学生只有一节正在上的课、另有作业要批时，点「批改作业」打开的却是那节课的反馈表
      // 2026-12-04（Codex 最后复查）：按钮上记着画的时候写的是「写反馈」(w) 还是「批改作业」(g)。以前点的时候重新判断——老师停在这页、中途下了课，
      //   按钮还写「批改作业」，点了却打开刚下课那节的反馈表。现在按按钮上写的打开；那一种已经没了（刚批完、刚写完），才换另一种
      const [sid, want] = String(v).split('|'), mine = x => course(x.course_id).student_id === sid;
      const bk = want === 'b' && fbBacked().find(x => cOfF(x)?.student_id === sid);
      if (bk) { S.v2sel.tw = 'b:' + bk.id; wTags.clear(); if (v2Phone()) S.v2open = 'tw'; render(); window.scrollTo(0, 0); break; }
      const g = DB.feedbacks.find(x => x.hw_sub && !x.hw_fb && cOfF(x)?.student_id === sid);
      const w = v2TDue().find(mine) || v2TCand().find(mine);   // 最后一个是保险：页面开久了、按钮还在，只剩正在上的那节——就打开它（可以先写）
      const pick = want === 'g' ? (g ? 'g' : w ? 'w' : '') : want === 'w' ? (w ? 'w' : g ? 'g' : '') : (v2TDue().some(mine) ? 'w' : g ? 'g' : w ? 'w' : '');
      S.v2sel.tw = pick === 'w' ? 'w:' + w.id : pick === 'g' ? 'g:' + g.id : null; wTags.clear();
      if (v2Phone() && S.v2sel.tw) S.v2open = 'tw';
      render(); window.scrollTo(0, 0); break; }
    case 'v2-go-wl': {   // 「今天的课」、课表卡片上的「写反馈」：直接打开这一节的反馈表
      // 先确认这节课现在真的还等着写（页面开久了，可能刚写过、请假了、删掉了）——不在名单里就不打开表，免得写到别的课上
      const l = L(v), inTodo = v2TCand().some(x => x.id === v), inExtra = v2TExtra().some(x => x.id === v);
      if (!inTodo && !inExtra){ const f = l && fbOf(l); render();
        if (f) { toast('这节课已经写过反馈了'); tFbModal(f.id); } else toast(l ? '这节课的状态刚刚变了（请假、取消或者已经处理过），请看一下最新的' : '这节课已经不在了', true);
        break; }
      S.tab = 'c'; S.v2q.tw = ''; S.v2idx.tw = 0; wTags.clear();
      S.v2chip.tw = inTodo ? 'todo' : 'extra'; S.v2sel.tw = 'w:' + v;
      if (v2Phone()) S.v2open = 'tw';
      render(); window.scrollTo(0, 0); break; }
    case 'v2-go-back': {   // 「N 条反馈教务请你改一下」
      const f = fbBacked()[0]; if (!f){ render(); toast('现在没有要改的反馈了'); break; }
      S.tab = 'c'; S.v2q.tw = ''; S.v2idx.tw = 0; wTags.clear(); S.v2chip.tw = 'todo'; S.v2sel.tw = 'b:' + f.id; if (v2Phone()) S.v2open = 'tw';
      render(); window.scrollTo(0, 0); break; }
    case 'v2-go-grade': {   // 「N 份作业等批改 · 去批改」：直接打开第一份等批改的作业（以前只切到名单，排在最前面的是待写反馈的课）
      const f = DB.feedbacks.find(x => x.hw_sub && !x.hw_fb && L(x.lesson_id));
      if (!f){ render(); toast('现在没有等批改的作业了'); break; }
      S.tab = 'c'; S.v2q.tw = ''; S.v2idx.tw = 0; wTags.clear(); S.v2chip.tw = 'todo'; S.v2sel.tw = 'g:' + f.id;
      if (v2Phone()) S.v2open = 'tw';
      render(); window.scrollTo(0, 0); break; }
    case 'v2-copy': copyText(v, '已复制，可以粘贴到腾讯会议里'); break;
    case 'v2-subj': S.v2subj = v; render(); break;
    case 'v2-fb-all': {
      // 2026-11-25 全面检查：只批屏幕上现在看得到的那几条，版本号也用屏幕上的。
      //   以前是从后台刚读进来的数据里取：页面没重画时（正在别处打字），老师新交的、刚改过的，教务没看过也会一起批掉、放给家长
      const bs = [...document.querySelectorAll('.v2-td .v2-tdi:not([hidden]) [data-act="approve"][data-v]')].filter(b => b.dataset.ver && !b.closest('[data-g="back"]'));   // 已经退给老师的不一起批
      const ids = bs.map(b => b.dataset.v), vers = Object.fromEntries(bs.map(b => [b.dataset.v, b.dataset.ver])); if (!ids.length) break;
      const editing = document.querySelector('.v2-td [data-act="save-edit"]') ? '\n（正在「先修改措辞」的那一条不在里面，改完保存后再单独批）' : '';
      if (!confirm(`把页面上这 ${ids.length} 条待审批的反馈全部审批通过？\n通过后家长就能看到。${v2FoldNote()}${editing}`)) break;
      await act('admin_feedback_approve', {ids, vers}, r => r === ids.length ? `已审批 ${r} 条` : `已审批 ${r} 条；另外 ${ids.length - r} 条老师刚改过，请重新看一遍再批`); break; }
    case 'v2-stats': v2Stats(); break;
  }
  } catch(err) { if (err && err.message !== 'busy') toast(err.message || '操作没成功，请稍后再试', true); }
});

/* ───────── 总管理：新版使用情况（只有总管理，Project K 视图里不显示） ───────── */
async function v2Stats(){
  if (!ownerUI()) return;
  let r; try { r = await rpc('admin_ui_stats'); } catch(e){ toast(/没有权限|function|找不到|schema/i.test(e.message) ? '数据库第 64 步还没运行，暂时看不到' : e.message, true); return; }
  const P = (r.people || []).filter(p => p.role !== 'grader'), E = r.events || [];   // 评估老师只有一页，不分新旧版
  const RN = {admin_top: '教务 · 管理', admin_normal: '教务', teacher: '老师', student: '学生', parent: '家长'};
  const since = addDay(TODAY, -30), recent = P.filter(x => x.last_seen && x.last_seen.slice(0, 10) >= since);
  const rows = Object.keys(RN).map(k => { const xs = recent.filter(x => x.role === k); return xs.length ? `<tr><td>${RN[k]}</td><td class="num">${xs.filter(x => x.ver !== 'old').length}</td><td class="num">${xs.filter(x => x.ver === 'old').length}</td></tr>` : ''; }).join('');
  const why = E.filter(x => x.ver === 'old' && x.why);
  const themes = V2_THEMES.map(([k, t]) => [t, recent.filter(x => (x.theme || 'notion') === k && x.ver !== 'old').length]);
  openModal(`${mHead('新版使用情况')}
  <div class="muted xs">最近 30 天打开过的人里，现在用新版、旧版的各有几位（没选过的算新版）。只有总管理看得到。</div>
  ${rows ? `<div class="tw"><table class="rt"><thead><tr><th>身份</th><th>用新版</th><th>用旧版</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="empty">最近 30 天还没有人打开过</div>'}
  ${rows ? `<div class="small"><b>用新版的人选的配色：</b>${themes.map(([t, n]) => `${t} ${n} 人`).join(' · ')}</div>` : ''}
  <b class="small">切回旧版时写的原因（${why.length} 条）</b>
  ${why.length ? `<div class="list">${why.slice(0, 50).map(x => `<div class="li small"><span class="muted num">${esc(bjAt(x.at).slice(5, 16))}</span><span class="grow"><b>${esc(x.name)}</b>（${RN[x.role] || ''}）：${esc(x.why)}</span></div>`).join('')}</div>` : '<div class="muted small">还没有人写</div>'}
  <div class="row" style="justify-content:flex-end"><button class="btn pri" data-act="close">知道了</button></div>`, true);
}

// 2026-11-29：学生首页——刚在这里传过照片的作业记下来（留在首页接着传别的页）；点了「交好了 / 我完成了」或撤回，就不用再留
document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.change === 'file-up' && t.dataset.purpose === 'hw' && t.closest && t.closest('.v2-sh')) (S.hwKeep ??= new Set()).add(t.dataset.ref); }, true);
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-act="hw-done"], [data-act="hw-undo"]'); if (a && S.hwKeep) S.hwKeep.delete(a.dataset.v); }, true);

// 2026-11-30：「待处理 → 全部」先看摘要——反馈只显示两行，点「展开全文」再看三段；改期卡片点「选新时间，同意改期」才展开改时间的表单和老师那一周的课。
//   点开过的记在 S.v2tdOpen 里，重画以后还开着；卡片里已经写了东西的不收（免得看不到自己写的）。单看某一类（点上面的分类）时照旧全部展开
function v2TdFold(){
  if (typeof S === 'undefined' || S.page !== 'todo' || window.V2_TD_NOFOLD || ((S.v2chip || {}).todo || 'all') !== 'all') return;
  const open = S.v2tdOpen || (S.v2tdOpen = new Set());
  const touched = c => [...c.querySelectorAll('input, select, textarea')].some(i => i.type !== 'hidden' && i.type !== 'file' && (i.tagName === 'SELECT' ? selTouched(i) : i.value !== i.defaultValue));
  document.querySelectorAll('.v2-td article.card.fb').forEach(c => { if (c.dataset.fold) return; const w = c.closest('.v2-tdi'), b = c.querySelector('[data-act="approve"][data-v], [data-act="edit"][data-v]'), id = 'f:' + ((w && /^td-f:/.test(w.id) ? w.id.slice(5) : '') || (b ? b.dataset.v.split('|')[0] : '')); c.dataset.fold = id;   // 认的是这条反馈的编号（不是学生的）
    const secs = [...c.querySelectorAll(':scope > .sec')]; if (!secs.length) return;
    const isOpen = open.has(id) || touched(c), sum = document.createElement('div'); sum.className = 'v2-fbsum';
    sum.innerHTML = `<div class="t">${esc(secs.map(x => (x.querySelector('p') || x).textContent.trim()).filter(Boolean).join(' ／ '))}</div><button type="button" class="v2-link" data-act="v2-tdx" data-v="${esc(id)}" aria-expanded="${isOpen}">${isOpen ? '收起 ‹' : '展开全文 ›'}</button>`;
    secs[0].before(sum); c.classList.toggle('fold', !isOpen); });
  document.querySelectorAll('.v2-td .v2-tdi > section.card').forEach(c => { if (c.dataset.fold || !c.querySelector(':scope > .fields')) return; const b = c.querySelector('[data-act="req-ok"]'), id = 'q:' + (b ? b.dataset.v : ''); c.dataset.fold = id;
    if (open.has(id) || touched(c)) return; c.classList.add('rq-fold');
    // 2026-12-13：收着的时候，右下角是「不同意…」「选新时间，同意改期」；点后一个才出来选时间的表单和「同意，改到这个时间」
    const d = document.createElement('span'); d.className = 'v2-rqx'; d.innerHTML = `<button type="button" class="btn pri sm" data-act="v2-tdx" data-v="${esc(id)}" title="点开再选新时间、看老师那一周的空档">选新时间，同意改期 ›</button>`; c.querySelector('.rq-yes .acts-g')?.appendChild(d); });
}
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-act="v2-tdx"]'); if (!a) return;
  const open = S.v2tdOpen || (S.v2tdOpen = new Set()), id = a.dataset.v, c = a.closest('[data-fold]'); open.has(id) ? open.delete(id) : open.add(id); if (!c) return;
  if (id[0] === 'f') { c.classList.toggle('fold', !open.has(id)); a.textContent = open.has(id) ? '收起 ‹' : '展开全文 ›'; a.setAttribute('aria-expanded', open.has(id)); }
  else { c.classList.remove('rq-fold'); const x = a.closest('.v2-rqx'); if (x) x.remove(); const f = c.querySelector('input[type="date"]'); if (f) f.focus({ preventScroll: true }); } });

// 2026-11-30：老师改批语——批改完（或者点错了「看过了，不用批改」）以后，在学生页「上次作业」旁边点「改批语」
document.addEventListener('click', async e => { const a = e.target.closest && e.target.closest('[data-act="v2-regrade"]'); if (!a) return;
  const f = DB.feedbacks.find(x => x.id === a.dataset.v); if (!f) return;
  const t = prompt('改一下批改意见（学生能看到）。\n点错了「看过了，不用批改」的，也在这里补写：', ['已阅', '老师已看过'].includes(f.hw_fb) ? '' : (f.hw_fb || '')); if (t == null) return;
  if (!t.trim()) { toast('批改意见不能是空的', true); return; }
  try { await act('teacher_grade', { fid: f.id, fb: t.trim(), ...(a.dataset.ver ? { ver: Number(a.dataset.ver) } : {}) }, '批改意见已改，学生看到的是新的'); if (document.querySelector('.modal') && typeof reopenModal === 'function') reopenModal(); } catch (err) { if (/又改了这份作业|还没交/.test(String((err && err.message) || ''))) { try { await load(); render(); } catch (_) {} toast('学生这份作业刚刚重新交了（或者换了题），批语没有改。请看一下现在的内容', true, 8000); } } });

// 2026-11-30：批量审批的确认框里说一声——有几条反馈现在只显示了摘要（「待处理 → 全部」默认收着），放给家长之前可以先展开看
const v2FoldNote = () => { const n = document.querySelectorAll('.v2-td [data-g="fb"] article.card.fb.fold').length; return n ? `\n其中 ${n} 条现在只显示了摘要，还没展开看全文。` : ''; };
