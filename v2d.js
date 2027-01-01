/* ══════════════════════════════════════════════════════════════
   新版面：链接与备份、改动记录（2026-11-23）
   · 用户：以后 100 个学生，要找某个学生的家长得翻很久——链接要「好找人」，不用三列
     → 最上面一个搜索框（输入名字马上筛，不管在哪个分类）；学生和家长放同一行（一个学生一行，左学生、右家长）；
       老师、教务一人一行；每条链接只露「复制链接」和最近打开，其余收进「更多 ▾」
   · 用户：改动记录结构不要改，还是一条一条按时间排（新的在上、按天分），只换样子；上面加搜索栏，能搜某个老师、学生相关的
   · 数据备份、AI 写法要求：放在新版框里，里面还是原来的
   · 按钮、保存、权限全部沿用原来的（app.js、log.js、extras.js、owner.js）
   ══════════════════════════════════════════════════════════════ */

/* ═════════════ 链接与备份 ═════════════ */
function v2Sys(){
  const t = ['backup', 'ai'].includes(S.sysTab) ? S.sysTab : 'links';
  const seg = `<div class="seg" role="group" aria-label="分页">${[['links', '链接与权限'], ['backup', '数据备份'], ['ai', 'AI 写法要求']].map(([k, n]) => `<button class="${t === k ? 'on' : ''}" data-act="sys-tab" data-v="${k}">${n}</button>`).join('')}</div>`;
  if (t === 'backup') return v2Head('链接与备份', '', seg) + v2Legacy(pgBackup().replace(/^\s*<div class="ph"><h2>[^<]*<\/h2><\/div>/, ''), true);
  if (t === 'ai') return v2Head('链接与备份', '', seg) + v2Legacy(subPage(pgAiRules()));
  return v2Head('链接与备份', '', seg) + v2Links();
}
const v2RoleName = p => p.role === 'admin' ? (p.level === 'top' ? '教务 · 管理' : '教务 · 普通') : ({teacher: '任课老师', grader: '评估老师', student: '学生', parent: '家长'}[p.role] || '');
// 最近打开：一行小字；很久没开、可能被转发的标出来
function v2Seen(p){
  if (!p.last_seen) return '<span class="muted">还没打开过</span>';
  const t = bjAt(p.last_seen), n = dBetween(t.slice(0, 10), TODAY);
  const w = n <= 0 ? `今天 ${t.slice(11)}` : n === 1 ? `昨天 ${t.slice(11)}` : n < 30 ? `${n} 天前` : md(t.slice(0, 10));
  const many = ['student', 'parent'].includes(p.role) && (p.devices || []).length >= 3;
  return `<span class="muted">${w} 打开过</span>${n >= 14 ? ' <span class="tag warn">很久没打开</span>' : ''}${many ? ' <span class="tag warn">设备较多，可能被转发</span>' : ''}`;
}
// 一条链接：名字、复制、最近打开、「更多 ▾」（打开看看、换新链接、停用 / 恢复、删除、清除登录记录）
function v2LinkCell(p, label){
  if (!p) return '<span class="muted xs">没有链接</span>';
  const me = p.id === ME().id;
  const more = [p.active && !me ? `<button class="btn sm" data-act="peek" data-v="${p.id}" title="用这个人的身份看他的页面：只能看，不留登录记录">打开看看</button>` : '',
    `<button class="btn sm" data-act="link-regen" data-v="${p.id}">换一条新链接</button>`, ownerLinkToggle(p),
    me ? '' : `<button class="btn sm ${p.active ? 'danger' : ''}" data-act="link-toggle" data-v="${p.id}">${p.active ? '停用' : '恢复'}</button>`,
    p.last_seen || (p.devices || []).length ? `<button class="btn sm" data-act="seen-clear" data-v="${p.id}">清除登录记录</button>` : '',
    me ? '' : `<button class="btn sm danger" data-act="link-del" data-v="${p.id}">删除</button>`].filter(Boolean).join('');
  const dev = (p.devices || []).length ? `<div class="muted xs">${p.devices.map(esc).join('、')}</div>` : '';
  return `<div class="v2-lk ${p.active ? '' : 'off'}"><div class="v2-lkh">${label ? `<b>${esc(label)}</b>` : ''}${p.active ? '' : '<span class="tag seal">已停用</span>'}${ownerLinkTag(p)}</div>${sgnRow(p)}
    <div class="v2-lkb"><button class="btn ${p.active && !(['student', 'parent'].includes(p.role) && (SIGN[p.key] || {}).login) ? 'pri' : ''} sm" data-act="copy-link" data-v="${p.key}" ${p.active ? '' : 'disabled'}>复制链接</button>
      <details class="v2-more"><summary class="btn sm">更多 ▾</summary><div class="v2-pop">${more}${dev}</div></details></div>
    <div class="xs">${v2Seen(p)}</div></div>`;
}
function v2Links(){
  const P = (DB.people || []).filter(p => !ownerShadow(p));
  let tab = ['sp', 'teacher', 'admin', 'off'].includes(S.v2lnTab) ? S.v2lnTab : 'sp';
  const scopeTxt = p => p.level === 'top' ? '全部学生' : (p.scope || []).map(id => stu(id).name).join('、') || '（还没分配学生）';
  // 学生和家长：一个学生一行（停用的链接不在这里，在「已停用」里）
  const stuRows = DB.students.slice().sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')) || pyCmp(a.name, b.name)).map(s => {
    const ps = P.filter(p => p.student_id === s.id && p.active), st = ps.filter(p => p.role === 'student'), pa = ps.filter(p => p.role === 'parent');
    if (!st.length && !pa.length) return '';
    const q = [s.name, s.code, s.direction || s.track, ...pa.map(p => p.name), ...ps.map(p => (SIGN[p.key] || {}).login), '家长'].filter(Boolean).join(' ');
    return `<div class="v2-lr" data-grp="sp" data-q="${esc(q)}"><div class="v2-lrn">${v2Ava(s.name)}<span><b>${esc(s.name)}</b><small>${esc([s.code, s.direction || s.track].filter(Boolean).join(' · '))}${s.active === false ? ' · 停课' : ''}</small></span></div>
      <div class="v2-lrc">${st.length ? st.map(p => v2LinkCell(p, '学生')).join('') : v2LinkCell(null)}</div>
      <div class="v2-lrc">${pa.length ? pa.map((p, i) => v2LinkCell(p, pa.length > 1 ? `家长 ${i + 1}` : '家长')).join('') : '<div class="v2-lk"><div class="v2-lkh"><b>家长</b></div><span class="muted xs">没有家长链接</span></div>'}</div></div>`; }).join('');
  const one = (p, sub, grp) => `<div class="v2-lr" data-grp="${grp}" data-q="${esc([p.name, v2RoleName(p), sub.replace(/<[^>]+>/g, '')].join(' '))}"><div class="v2-lrn">${v2Ava(p.name)}<span><b>${esc(p.name)}${p.id === ME().id ? ' <span class="tag gold">我</span>' : ''}</b><small>${esc(v2RoleName(p))}</small></span></div>
    <div class="v2-lrc">${v2LinkCell(p, '')}</div><div class="v2-lrc v2-lrs"><span class="muted xs">能看到</span><div class="small">${sub}</div></div></div>`;
  const isTea = p => ['teacher', 'grader'].includes(p.role);   // 评估老师也排在「老师」里，任课老师后面
  const teaRows = P.filter(p => isTea(p) && p.active).sort((a, b) => (a.role === 'grader') - (b.role === 'grader') || pyCmp(a.name, b.name))
    .map(p => one(p, p.role === 'grader' ? '只有「作品评估」一页：自己新建的，和教务交给 TA 的' : esc([...new Set(DB.courses.filter(c => c.teacher_id === p.teacher_id).map(c => stu(c.student_id).name))].join('、') || '还没有学生'), 'teacher')).join('');
  const admRows = P.filter(p => p.role === 'admin' && p.active).sort((a, b) => (b.level === 'top') - (a.level === 'top') || pyCmp(a.name, b.name))
    .map(p => one(p, `${esc(scopeTxt(p))}${p.level !== 'top' ? ` <button class="btn sm" data-act="scope-edit" data-v="${p.id}">改负责的学生</button>` : ''}`, 'admin')).join('');
  const offRows = P.filter(p => !p.active).sort((a, b) => pyCmp(a.name, b.name))
    .map(p => one(p, esc(p.role === 'parent' || p.role === 'student' ? `${stu(p.student_id).name}${p.role === 'parent' ? ' 的家长' : ''}` : v2RoleName(p)), 'off')).join('');
  const n = {sp: DB.students.filter(s => P.some(p => p.student_id === s.id && p.active)).length, teacher: P.filter(p => isTea(p) && p.active).length, admin: P.filter(p => p.role === 'admin' && p.active).length, off: P.filter(p => !p.active).length};
  if (tab === 'off' && !n.off) tab = S.v2lnTab = 'sp';   // 2026-11-25：恢复了最后一条停用的链接，「已停用」这一类没有了——回到第一类，不然整页是空的
  const tabs = [['sp', '学生和家长'], ['teacher', '老师'], ['admin', '教务'], ...(n.off ? [['off', '已停用']] : [])];
  const help = `<details class="v2-help"><summary>怎么用 ›</summary><div class="small">
    <p>学生和家长点「复制」，网址和登录名会一起复制好，发到对方微信就行；对方打开网址，输入登录名就能进。老师的登录名由老师自己设。</p>
    <p>每个人还有一条专属链接，点开就进，不用输登录名，点「复制链接」发过去。<b>链接被转发、老师离职、学生毕业</b>时，在「更多 ▾」里点「换一条新链接」或「停用」，旧链接和旧登录名马上失效。新增老师、学生时会自动生成链接。</p>
    <p>想看学生、老师、家长那边是什么样子，在「更多 ▾」里点「打开看看」：新开一页、只能看，<b>不留登录记录</b>。直接点开别人的链接还是会记成「最近打开」，看完可以点「清除登录记录」。</p></div></details>`;
  return `<div class="v2-lsearch"><label class="v2-search big">${v2Ic('search')}<input type="search" data-v2ln placeholder="输入名字找人：学生、家长（输学生名字）、老师、教务" value="${esc(S.v2lnQ || '')}" aria-label="找人"></label>
      <span class="v2-acts"><button class="btn sm" data-act="seen-clear-all">清除全部登录记录</button><button class="btn pri sm" data-act="link-new">${v2Ic('plus')}新建链接</button></span></div>
    <div class="v2-chips v2-lntabs">${tabs.map(([k, t]) => `<button type="button" class="v2-chip ${tab === k ? 'on' : ''}" data-act="v2-lntab" data-v="${k}">${t} <b>${n[k]}</b></button>`).join('')}<span class="v2-lncount muted xs"></span></div>
    ${help}
    <div class="v2-lbox" data-tab="${tab}">
      <section class="v2-lsec" data-grp="sp"><div class="v2-lsh"><b>学生和家长</b><span class="muted xs">一个学生一行：左边学生，右边家长。点「复制」会把网址和登录名一起复制好</span></div>${stuRows || '<div class="v2-empty">还没有学生链接</div>'}</section>
      <section class="v2-lsec" data-grp="teacher"><div class="v2-lsh"><b>老师</b></div>${teaRows || '<div class="v2-empty">还没有老师链接</div>'}</section>
      <section class="v2-lsec" data-grp="admin"><div class="v2-lsh"><b>教务</b></div>${admRows}</section>
      ${n.off ? `<section class="v2-lsec" data-grp="off"><div class="v2-lsh"><b>已停用</b><span class="muted xs">在「更多 ▾」里点「恢复」就能再用</span></div>${offRows}</section>` : ''}
      <div class="v2-empty v2-lnone" hidden>没有找到。学生的家长请输学生的名字。</div></div>`;
}
// 找人：没输字时只看当前分类；输了字就在全部分类里找（找某个学生的家长，输学生名字就行）
function v2LnFilter(){
  const box = document.querySelector('.v2-lbox'); if (!box) return;
  const q = (S.v2lnQ || '').trim().toLowerCase(), tab = box.dataset.tab;
  let n = 0;
  box.querySelectorAll('.v2-lsec').forEach(sec => { let k = 0;
    sec.querySelectorAll('.v2-lr').forEach(r => { const hit = q ? (r.dataset.q || '').toLowerCase().includes(q) && (sec.dataset.grp !== 'off' || tab === 'off' || true) : sec.dataset.grp === tab; r.hidden = !hit; if (hit) k++; });
    sec.hidden = q ? !k : sec.dataset.grp !== tab; n += k; });
  box.querySelector('.v2-lnone').hidden = !(q && !n);
  const c = document.querySelector('.v2-lncount'); if (c) c.textContent = q ? `找到 ${n} 行` : '';
  document.querySelectorAll('.v2-lntabs .v2-chip').forEach(b => b.classList.toggle('dim', !!q));
}

/* ═════════════ 改动记录：和原来一样一条一条按时间排，只换样子；上面加搜索栏 ═════════════ */
function v2Log(){
  if (LOGX.sid && !DB.students.some(s => s.id === LOGX.sid)) { LOGX.sid = ''; LOGX.rows = []; LOGX.more = false; LOGX.at = 0; setTimeout(() => logFetch(false)); }
  else if (!LOGX.busy && !LOGX.at) setTimeout(() => logFetch(false));
  const cat = LOG_CATS.find(c => c[0] === LOGX.cat) || LOG_CATS[0];
  const inView = logInView;   // 2026-11-28：新旧两版共用一个判断（log.js）
  const seen = LOGX.rows.filter(inView);
  const whoKey = r => r.who + (r.who_id && r.who_id === ME().id ? '（我）' : '');
  const whos = [...new Set(seen.map(whoKey))]; if (LOGX.who && !whos.includes(LOGX.who)) whos.push(LOGX.who);
  const rows = seen.filter(r => (!LOGX.who || whoKey(r) === LOGX.who) && (!cat[2] || cat[2].includes(r.tbl)));
  const days = [];
  for (const r of rows) {
    const d = logBJ(r.at).slice(0, 10);
    let day = days[days.length - 1]; if (!day || day.d !== d) { day = {d, groups: new Map()}; days.push(day); }
    if (!day.groups.has(r.tx)) day.groups.set(r.tx, []); day.groups.get(r.tx).push(r);
  }
  const dayName = d => { const n = dBetween(d, TODAY); return n === 0 ? '今天' : n === 1 ? '昨天' : `${logD(d)} 周${WD[pd(d).getDay()]}`; };
  const stus = DB.students.slice().sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')) || a.name.localeCompare(b.name));
  const qText = g => { const h = logGroup(g); return h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') + ' ' + g.map(r => r.who + ' ' + (r.ctx || '')).join(' '); };
  const body = LOGX.err ? `<div class="v2-empty big">没读到改动记录：${esc(LOGX.err)}</div>`
    : !LOGX.at || (LOGX.busy && !LOGX.rows.length) ? '<div class="v2-empty big">正在读取…</div>'
    : !rows.length ? `<div class="v2-empty big">${LOGX.more ? `已经读出来的 ${LOGX.rows.length} 条里没有符合的，点下面「再往前看」接着找` : seen.length ? '这样筛没有记录，换个条件看看' : '还没有改动记录'}</div>`
    : days.map(day => `<div class="v2-lgday" data-day="${day.d}"><div class="lg-day">${dayName(day.d)}</div>${[...day.groups.values()].map(g => `<div class="v2-lgw" data-q="${esc(qText(g))}">${logGroup(g)}</div>`).join('')}</div>`).join('');
  const bar = `<div class="v2-lgbar"><label class="v2-search big">${v2Ic('search')}<input type="search" data-v2lg placeholder="搜老师、学生、改了什么，例：林知夏、苏晚晴、请假" value="${esc(S.v2lgQ || '')}" aria-label="搜改动记录"></label>
    <div class="v2-lgsel"><select id="lg-who" aria-label="谁改的"><option value="">所有人改的</option>${whos.map(w => `<option value="${esc(w)}" ${w === LOGX.who ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select>
      <select id="lg-sid" aria-label="学生"><option value="">所有学生</option>${stus.map(s => `<option value="${s.id}" ${s.id === LOGX.sid ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <button class="btn sm" data-act="lg-reload" ${LOGX.busy ? 'disabled' : ''}>刷新</button></div>
    <div class="v2-chips">${LOG_CATS.map(([k, t]) => `<button type="button" class="v2-chip ${LOGX.cat === k ? 'on' : ''}" data-act="lg-cat" data-v="${k}" aria-pressed="${LOGX.cat === k}">${t}</button>`).join('')}<span class="v2-lgcount muted xs"></span></div></div>`;
  return v2Head('改动记录', '谁在什么时候新增、修改、删除了什么')
    + `<details class="v2-help"><summary>记了什么 ›</summary><div class="small"><p>谁（用哪条链接）在什么时候<b>新增、修改、删除</b>了什么，都会自动记在这里，同一次保存的放在一起。打开页面、切换视图、学生记单词不算改动。从 2026 年 11 月 19 日开始记，保留一年。搜索只在已经读出来的记录里找，找不到可以点最下面「再往前看」。</p></div></details>`
    + bar + `<div class="v2-lglist">${body}<div class="v2-empty big v2-lgnone" hidden>已经读出来的记录里没有找到。可以点下面「再往前看」，或者在上面选学生。</div></div>`
    + (LOGX.more ? `<div class="row" style="justify-content:center;margin-top:8px"><button class="btn" data-act="lg-more" ${LOGX.busy ? 'disabled' : ''}>${LOGX.busy ? '正在读取…' : '再往前看'}</button></div>` : '');
}
function v2LgFilter(){
  const list = document.querySelector('.v2-lglist'); if (!list) return;
  const q = (S.v2lgQ || '').trim().toLowerCase(); let n = 0;
  list.querySelectorAll('.v2-lgday').forEach(d => { let k = 0; d.querySelectorAll('.v2-lgw').forEach(g => { const hit = !q || (g.dataset.q || '').toLowerCase().includes(q); g.hidden = !hit; if (hit) k++; }); d.hidden = !k; n += k; });
  const none = list.querySelector('.v2-lgnone'); if (none) none.hidden = !(q && !n && list.querySelector('.v2-lgday')) || !!v2LgAuto.run;
  const c = document.querySelector('.v2-lgcount'); if (c) c.textContent = q ? `找到 ${n} 次保存${v2LgAuto.run ? '，正在往前找…' : ''}` : '';
  return n;
}
// 搜的时候自动往前读：已经读出来的不够（比如刚加了很多学生，老师的记录在更早），就接着往前读，找到 30 次保存或者读满 12 批（约 3600 条）为止
async function v2LgAuto(){
  if (v2LgAuto.run) return; v2LgAuto.run = true;
  try { for (let i = 0; i < 12 && (S.v2lgQ || '').trim() && LOGX.more && S.page === 'log'; i++) { if ((v2LgFilter() || 0) >= 30) break; await logFetch(true); } }
  catch(e) {}
  finally { v2LgAuto.run = false; v2LgFilter(); }
}

/* ═════════════ 院校库（2026-11-23）：结构不变——上面搜索＋四个筛选，下面一个专业一张卡片、点开看各轮日期和全部资料；只换样子 ═════════════ */
function v2Schools(){
  PROG_OLD = false; PF.field = '';   // 新版没有「方向」下拉了（2026-12-07，和文理艺 → 细分方向重复）：从旧版切过来时不留看不见的条件
  const acts = `<a class="btn sm" href="院校库导入模板.xlsx" download>下载 Excel 模板</a><label class="btn sm" for="prog-file">导入 Excel</label><input type="file" id="prog-file" accept=".xlsx,.csv" data-change="prog-import" hidden>${typeof resImportBtn === 'function' ? resImportBtn() : ''}${typeof prfImportBtn === 'function' ? prfImportBtn() : ''}<button class="btn pri sm" data-act="prog-new">${v2Ic('plus')}添加专业</button>`;
  const help = `<details class="v2-help"><summary>怎么用 ›</summary><div class="small"><p>一个专业一张卡片，点开看全部资料和各轮入试日期。学生的「大学与出愿」可以直接从这里带入。导入 Excel 时，同年度、同学校、同学部学科的会更新，其他的新增。</p>
    <p><b>学生情况</b>：选「有留学签证」「没签证、能来日本考」「没签证、不来日本」，只显示这个学生有能考的轮次的专业；卡片里考不了的轮次变淡。每一轮都标了没有留学签证能不能考；合格发表离入学不到 3 个月的标「办签证时间紧」，不到 2 个月的标「很可能来不及」（没签证的学生考上后办 COE＋签证通常要 2〜3 个月）。</p></div></details>`;
  if (typeof prfStat === 'function') prfStat();   // 教授库有多少位（读过的 10 分钟内不重读）
  const gate = progGate(true);   // 还没读进来：正在读 / 搜索首页（2026-12-01）
  const stLine = typeof prfStatLine === 'function' ? prfStatLine() : '';
  if (gate) return v2Head('院校库', PROG ? `${v2Uniq(progSide())} 个专业` : '', acts) + help + stLine + gate;
  const sel = (k, label) => `<select id="pf-${k}" aria-label="${label}"><option value="">${label}：全部</option>${pfOpts(k).map(x => `<option ${x === PF[k] ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  return v2Head('院校库', `${v2Uniq(progSide())} 个专业`, acts) + help + stLine + progResBar() + progSideBar()
    + `<div class="v2-scbar"><label class="v2-search big">${v2Ic('search')}<input type="search" id="pf-q" placeholder="${progPh()}" value="${esc(PF.q)}" aria-label="搜院校库"></label>
      <div class="v2-sctrk" role="group" aria-label="文理艺">${V2_TRK.map(t => `<button class="v2-chip ${(PF.track || '') === t ? 'on' : ''}" data-act="v2-sc-trk" data-v="${t}">${t || '全部'}<span class="n">${v2Uniq(t ? progSide().filter(p => trkHit(p, t)) : progSide())}</span></button>`).join('')}</div>
      ${PF.track === '艺术' ? `<div class="v2-sctrk v2-scart" role="group" aria-label="艺术再分">${[['', '艺术全部'], ...ART_ALL].map(([k, l]) => { const n = v2Uniq(progSide().filter(p => isArt(p) && (!k || artCats(p).includes(k)))); return n || !k ? `<button class="v2-chip ${(PF.art || '') === k ? 'on' : ''}" data-act="v2-sc-art" data-v="${k}">${l}<span class="n">${n}</span></button>` : ''; }).join('')}</div>` : ''}
      ${wlTrk(PF.track) ? v2ScWlRow() : ''}
      ${v2ScSubRow()}
      <div class="v2-scsel"><select id="pf-sort" aria-label="排序">${V2_SC_SORT.map(([v, l]) => `<option value="${v}" ${v === (PF.sort || '') ? 'selected' : ''}>排序：${l}</option>`).join('')}</select>${sel('year', '年度')}${sel('level', '类别')}${sel('school_type', '学校类型')}${sel('language', '授课语言')}${visaSel()}</div></div>
    <div id="pg-list" class="v2-schools">${progList()}</div>`;
}

/* ───────── 院校库：排序＋按学校分块（2026-11-23） ─────────
   学校名（默认）：拼音 A→Z，有中文校名用中文校名排；地区：北→南（都道府县顺序）；国公立私立：国立→公立→私立；
   这三种都是一所学校一个块，块里放这所学校的专业。出愿截止近的：不分块，按下一轮出愿截止日从近到远平铺。 */
// 艺术选了某一大类：下面再一排细分方向（写真、电影……），数字是院校库里标了它的专业数；只有一个能选的就不出这一排（2026-12-05）
// 文科、理科也一样（2026-12-06）：选了文科 / 理科，下面一排 8 大类（人文、社会科学、工学……，只出这一边有专业的）；选了大类再一排细分方向
function v2ScWlRow(){
  if (!PROG) return '';
  const base = progSide().filter(p => trkHit(p, PF.track));
  const ch = [['', PF.track + '全部', v2Uniq(base)], ...WL_CATS.map(([k, l]) => [k, l, v2Uniq(base.filter(p => wlCats(p).includes(k)))]).filter(c => c[2] || c[0] === PF.art)];
  return `<div class="v2-sctrk v2-scart" role="group" aria-label="${PF.track}再分">${ch.map(([k, l, n]) => `<button class="v2-chip ${(PF.art || '') === k ? 'on' : ''}" data-act="v2-sc-art" data-v="${k}">${esc(l)}<span class="n">${n}</span></button>`).join('')}</div>`;
}
function v2ScSubRow(){
  if (!PROG) return '';
  let ch;
  if (wlTrk(PF.track)) {
    const k = isWlKey(PF.art) ? PF.art : PF.sub ? wlCatsOfWord(PF.sub)[0] || '' : ''; if (!k) return '';
    const base = progSide().filter(p => trkHit(p, PF.track)), n = s => v2Uniq(base.filter(p => pfVals(p, 'field').includes(s)));   // 细分方向的个数：这一边（文科 / 理科）标了它的专业都算
    ch = [['', wlLabel(k) + '全部', v2Uniq(base.filter(p => wlCats(p).includes(k)))], ...WL_CATS.find(c => c[0] === k)[2].map(s => [s, s, n(s)]).filter(c => c[2] || c[0] === PF.sub)];
    if (PF.sub && !ch.some(c => c[0] === PF.sub)) ch.push([PF.sub, PF.sub, n(PF.sub)]);
  } else {
    const k = PF.art || (PF.sub ? artSubCats(PF.sub)[0] || 'other' : '');
    if (PF.track !== '艺术' || !k) return '';
    const n = s => v2Uniq(progSide().filter(p => isArt(p) && pfVals(p, 'field').includes(s)));   // 细分方向的个数：标了它的艺术专业都算（和筛选一样，不再卡大类）
    ch = [['', artLabel(k) + '全部', v2Uniq(progSide().filter(p => isArt(p) && artCats(p).includes(k)))], ...artSubsOf(k).map(s => [s, s, n(s)]).filter(c => c[2] || c[0] === PF.sub)];
    if (PF.sub && !ch.some(c => c[0] === PF.sub)) ch.push([PF.sub, PF.sub, n(PF.sub)]);   // 选着的一定要看得到、点得掉
  }
  return ch.length > 2 || PF.sub ? `<div class="v2-sctrk v2-scart v2-scsub" role="group" aria-label="细分方向">${ch.map(([v, l, n]) => `<button class="v2-chip ${(PF.sub || '') === v ? 'on' : ''}" data-act="v2-sc-sub" data-v="${esc(v)}">${esc(l)}<span class="n">${n}</span></button>`).join('')}</div>` : '';
}
const V2_TRK = ['', '文科', '理科', '艺术'];   // 文理艺：大块按考试方式分（「文理皆可」在文科、理科里都算）
const V2_SC_SORT = [['', '学校名'], ['region', '地区'], ['type', '国公立私立'], ['due', '出愿截止近的']];
const V2_PREF = ['北海道','青森','岩手','宮城|宫城','秋田','山形','福島|福岛','茨城','栃木','群馬|群马','埼玉','千葉|千叶','東京|东京','神奈川','新潟','富山','石川','福井','山梨','長野|长野','岐阜','静岡|静冈','愛知|爱知','三重','滋賀|滋贺','京都','大阪','兵庫|兵库','奈良','和歌山','鳥取|鸟取','島根|岛根','岡山|冈山','広島|广岛','山口','徳島|德岛','香川','愛媛|爱媛','高知','福岡|福冈','佐賀|佐贺','長崎|长崎','熊本','大分','宮崎|宫崎','鹿児島|鹿儿岛','沖縄|冲绳'];
const v2PrefNo = r => { const s = String(r || ''); return V2_PREF.findIndex(x => x.split('|').some(n => s.includes(n))); };   // 「东京都」先碰上「东京」，不会被当成京都
const v2PrefLabel = i => i < 0 ? '' : V2_PREF[i].split('|').pop();
const V2_TYPE = ['国立', '公立', '私立'];
// 下一次出愿截止：所有轮次里今天以后最早的截止日；没公布日期的排在有日期的后面（9998），各轮都过了排最后（9999）
function v2ScDue(p){
  const rs = progRs(p), ds = rs.map(r => r.apply_end).filter(d => d && d >= TODAY).sort();   // 选了「学生情况」：只看这种学生能考的那几轮（progRs 在 schools.js）
  if (ds.length) return ds[0];
  return !rs.length || rs.some(r => !r.apply_end && !roundOver(r)) ? '9998' : '9999';   // 2026-11-25：截止日没填的，只知道「出愿已经开始」不算截止（roundOver 在 schools.js）
}
const v2ScDueLabel = d => d === '9998' ? '日期还没公布' : d === '9999' ? '本年度各轮已截止' : (d.slice(0, 4) === TODAY.slice(0, 4) ? '' : d.slice(0, 4) + ' 年 ') + (+d.slice(5, 7)) + ' 月截止';
// 一所学校的国公私、地区：用整个院校库里这所学校最常见的写法（筛选掉几个专业，学校也不会换位置）
function v2ScInfo(school){
  const c = PROG._sc || (PROG._sc = {});
  if (c[school]) return c[school];
  const top = k => { const n = {}; PROG.forEach(p => { if (p.school === school && pv(p, k)) n[pv(p, k)] = (n[pv(p, k)] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ''; };
  const one = PROG.find(p => p.school === school) || {};
  return (c[school] = {type: top('school_type'), region: top('region'), alias: [pv(one, 'school_cn'), pv(one, 'school_en')].filter(x => x && x !== school)});
}
const v2Uniq = ps => new Set(ps.map(p => [p.school, p.level, p.faculty, p.dept].join('|'))).size;   // 同一个专业的不同年度只算一个
function v2ProgList(){
  if (S.v2scAll != null && S.v2scAllSig !== v2ScSig()) S.v2scAll = undefined;   // 搜索词变了：「全部展开 / 收起」不再算数（放在最前面：按截止日平铺、没有结果这些提前返回的情况也要清掉）
  progCap(0);   // 先对一下条件、排序变没变（变了，平铺的列表就回到先画 400 张；progCap 在 schools.js）
  if (!PROG.length) return `<div class="v2-empty big">院校库还是空的。点右上角「下载 Excel 模板」，填好后「导入 Excel」；也可以「添加专业」一个个录。</div>`;
  const list = progFiltered();
  const profs = progProfs();   // 大学院：对得上的教授放在最上面
  if (!list.length) return profs + `<div class="v2-empty big">${progNone()}</div>`;
  const mode = PF.sort || '';
  if (mode === 'due'){   // 不分学校，按截止日平铺；按月份分小标题
    const xs = list.slice().sort((a, b) => v2ScDue(a).localeCompare(v2ScDue(b)) || progCmpAll(a, b));
    let last = null, out = profs + `<div class="muted xs">${progCountTxt(list)} · 按下一次出愿截止日，从近到远${progDeepMore()}</div>`;
    const cap = progCap(xs.length);   // 一次先画 400 张（progCap、progMore 在 schools.js）
    xs.slice(0, cap).forEach(p => { const l = v2ScDueLabel(v2ScDue(p)); if (l !== last){ out += `<div class="v2-scsec">${esc(l)}</div>`; last = l; } out += progCard(p); });
    return out + progMore(cap, xs.length);
  }
  // 一所学校一个块
  const by = new Map(); list.slice().sort(progCmpAll).forEach(p => { if (!by.has(p.school)) by.set(p.school, []); by.get(p.school).push(p); });
  v2ProgList.by = by;
  const blocks = [...by.entries()].map(([school, ps]) => ({school, ps, ...v2ScInfo(school)}));
  const sec = b => mode === 'region' ? v2PrefNo(b.region) : mode === 'type' ? V2_TYPE.indexOf(b.type) : 0;
  if (mode) blocks.sort((a, b) => { const x = sec(a), y = sec(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });   // 稳定排序：同一地区 / 类型里还是学校名顺序
  const secName = b => mode === 'region' ? (v2PrefLabel(v2PrefNo(b.region)) || (b.region ? '其他地区' : '没填地区')) : mode === 'type' ? (V2_TYPE.includes(b.type) ? b.type : '没填学校类型') : '';
  const q = (PF.q || '').trim(), open = S.v2scOpen || {}, qOpen = q && list.length <= 300;   // 2026-11-25：搜到的太多（300 个专业以上）就不自动全展开，免得卡
  const isOpen = b => qOpen ? true : (open[b.school] ?? S.v2scAll ?? blocks.length <= 3);   // 搜索时全部展开；学校不多时也展开
  let last = null, out = profs + `<div class="row v2-sccount"><span class="muted xs">共 ${v2Uniq(list)} 个专业 · ${blocks.length} 所学校${q && !qOpen ? ' · 搜到的比较多，先收着，点学校名展开' : ''}${progDeepMore()}</span>${qOpen || blocks.length < 2 ? '' : `<span class="row" style="margin-left:auto"><button class="btn xs" data-act="v2-sc-all" data-v="1">全部展开</button><button class="btn xs" data-act="v2-sc-all" data-v="0">全部收起</button></span>`}</div>`;
  blocks.forEach(b => {
    const s = secName(b);
    if (mode && s !== last){ out += `<div class="v2-scsec">${esc(s)} <span class="muted xs">${blocks.filter(x => secName(x) === s).length} 所</span></div>`; last = s; }
    const due = b.ps.map(v2ScDue).filter(d => d < '9998').sort()[0], u = v2Uniq(b.ps);
    const inner = isOpen(b) ? v2ScInner(b.ps) : '';   // 2026-12-01：收着的学校先只画校名那一行，展开的时候才画里面的专业（「全部列出来」近四千个专业也不卡）
    out += `<details class="v2-scblk" data-s="${esc(b.school)}" ${isOpen(b) ? 'open' : ''}><summary class="v2-schd"><span class="v2-scarr">›</span><b class="pg-school">${esc(b.school)}</b>${b.alias.length ? `<span class="muted small">${esc(b.alias.join(' / '))}</span>` : ''}
      ${b.type ? `<span class="tag mute">${esc(b.type)}</span>` : ''}${b.region ? `<span class="tag mute">${esc(b.region)}</span>` : ''}
      <span class="muted xs v2-scn">${u} 个专业${b.ps.length > u ? `（${b.ps.length} 条，含不同年度）` : ''}${due ? ` · 最近截止 ${dS(due)}` : ''}</span></summary>
      <div class="v2-scin">${inner}</div></details>`;
  });
  return out;
}
// 一所学校块里面：按类别、校内分类分小组，一个专业一张卡片
function v2ScInner(ps){
  const multiLv = new Set(ps.map(p => p.level)).size > 1, lvGrp = lv => ps.some(p => p.level === lv && pv(p, 'school_group'));
  const label = p => [multiLv ? p.level : '', pv(p, 'school_group') || (lvGrp(p.level) ? '未分类' : '')].filter(Boolean).join(' · ');
  const big = ps.length > V2_FAC_MIN;   // 这所学校列出来的专业多：每一小组里再按学部收起来
  let inner = '', gl = null, buf = [];
  const flush = () => { inner += big ? v2ScFacs(buf) : buf.map(p => progCard(p, {inSchool: true})).join(''); buf = []; };
  ps.forEach(p => { const l = label(p); if (l && l !== gl){ flush(); inner += `<div class="v2-scgrp">${esc(l)} <span class="muted xs">${v2Uniq(ps.filter(x => label(x) === l))}</span></div>`; } gl = l; buf.push(p); });
  flush();
  return inner;
}
/* 专业多的学校（2026-12-02）：一所学校搜出来几十个专业排成一大排，看着吃力。超过 12 个的时候按学部收成一行一行（学部名＋几个专业＋里面有哪些学科），
   点开再看里面的专业；只有一个学部的（比如艺术大学）按学科收。只有一个专业的学部不收，直接放卡片。自己点开的记着，筛选、换排序以后还开着。 */
const V2_FAC_MIN = 12;
function v2ScFacs(ps){
  if (!ps.length) return '';
  const school = ps[0].school, byFac = new Set(ps.map(p => p.faculty || '')).size > 1;
  const key = p => byFac ? (p.faculty || '（没填学部）') : (String(p.dept || '').split(/[\s　]/)[0] || p.faculty || '（没填学科）');
  const m = new Map(); ps.forEach(p => { const k = key(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
  if (m.size < 2) return ps.map(p => progCard(p, {inSchool: true})).join('');
  const open = S.v2facOpen || {};
  return [...m.entries()].map(([k, xs]) => {
    if (xs.length < 2) return progCard(xs[0], {inSchool: true});
    const id = school + '|' + k, names = [...new Set(xs.map(p => byFac ? (p.dept || '') : String(p.dept || '').slice(k.length).trim()).filter(Boolean))];
    const due = xs.map(v2ScDue).filter(d => d < '9998').sort()[0];
    return `<details class="v2-scfac" data-k="${esc(id)}" ${open[id] ? 'open' : ''}><summary><span class="v2-scarr">›</span><b>${esc(k)}</b><span class="n">${v2Uniq(xs)} 个专业</span><span class="muted xs v2-scfp">${esc(names.join('、'))}</span>${due ? `<span class="muted xs v2-scfd">最近截止 ${dS(due)}</span>` : ''}</summary>
      <div class="v2-scfin">${xs.map(p => progCard(p, {inSchool: true, noFac: byFac})).join('')}</div></details>`;
  }).join('');
}
// 学校块展开的时候才画里面（点校名那一下先画好；程序直接打开的，toggle 时补上）
function v2ScFill(d){
  const box = d && d.querySelector(':scope > .v2-scin'); if (!box || box.firstElementChild) return;
  box.innerHTML = v2ScInner((v2ProgList.by && v2ProgList.by.get(d.dataset.s)) || []);
}
document.addEventListener('click', e => { const sm = e.target.closest?.('.v2-scblk > summary'); if (sm && !sm.parentElement.open) v2ScFill(sm.parentElement); }, true);
document.addEventListener('toggle', e => { if (e.target.matches?.('.v2-scblk') && e.target.open) v2ScFill(e.target); }, true);
const v2ScRedraw = () => { const box = document.getElementById('pg-list'); if (box) { box.innerHTML = progList(); labelTables(); } };
// 2026-12-11：点过「全部展开 / 全部收起」以后，搜索词一变就不再算数（以前一直记着：全部展开以后每敲一个字都把几千张卡片重画一遍）。
//   换下拉筛选、换排序时照旧保持（那是点一下画一次，不是每敲一个字画一次；而且全部展开着换「学生情况」逐个对比是常用的看法）
const v2ScSig = () => [PF.q, PROG_SIDE, typeof PROG_DEEP !== 'undefined' && PROG_DEEP ? 'deep' : ''].map(x => x || '').join('|');   // 「连要求、备注一起搜」也算搜索变了
document.addEventListener('change', e => { if (e.target.id === 'pf-sort'){ PF.sort = e.target.value; v2ScRedraw(); } });
// 学校块：自己点开 / 收起的记住（筛选、换排序以后还是那样）；「全部展开 / 全部收起」
document.addEventListener('click', e => {
  const s = e.target.closest('.v2-scblk > summary'); if (s){ (S.v2scOpen ||= {})[s.parentElement.dataset.s] = !s.parentElement.open; return; }
  const a = e.target.closest('[data-act="v2-sc-all"]'); if (a){ S.v2scAll = a.dataset.v === '1'; S.v2scAllSig = v2ScSig(); S.v2scOpen = {}; v2ScRedraw(); }
  const t = e.target.closest('[data-act="v2-sc-trk"]'); if (t){ PF.track = t.dataset.v; PF.art = ''; PF.sub = ''; render(); return; }   // 整页重画：选了「艺术」下面要多出一排细分
  const ar = e.target.closest('[data-act="v2-sc-art"]'); if (ar){ PF.art = ar.dataset.v; PF.sub = ''; document.querySelectorAll('[data-act="v2-sc-art"]').forEach(b => b.classList.toggle('on', b === ar));
    const old = document.querySelector('.v2-scsub'), row = v2ScSubRow(); if (old) old.outerHTML = row; else if (row) ar.closest('.v2-scart').insertAdjacentHTML('afterend', row);   // 细分方向那一排换成这一类的（不整页重画，滚动位置、搜索框都不动）
    v2ScRedraw(); return; }
  const su = e.target.closest('[data-act="v2-sc-sub"]'); if (su){ PF.sub = su.dataset.v; document.querySelectorAll('[data-act="v2-sc-sub"]').forEach(b => b.classList.toggle('on', b === su)); v2ScRedraw(); return; }
  const fs = e.target.closest('.v2-scfac > summary'); if (fs){ (S.v2facOpen ||= {})[fs.parentElement.dataset.k] = !fs.parentElement.open; }
});

/* ───────── 待处理：搜索（只隐藏、不重画，按钮里填了一半的不会丢）＋ 从总览「去处理」跳过来时定位那一件 ───────── */
function v2TdFilter(){
  const box = document.querySelector('.v2-td'); if (!box) return;
  const q = (S.v2q.todo || '').trim(); let shown = 0;
  box.querySelectorAll('.v2-tdi').forEach(el => { const hit = fzHit(q, el.dataset.q || ''); el.hidden = !hit; if (hit) shown++; });
  box.querySelectorAll('.v2-tds[data-g]').forEach(sec => { const its = [...sec.querySelectorAll('.v2-tdi')]; if (!its.length) return; const k = its.filter(x => !x.hidden).length; sec.hidden = !k; const c = sec.querySelector('.v2-tdn'); if (c) c.textContent = k; });
  box.querySelectorAll('.v2-bulk').forEach(b => b.hidden = !!q);   // 搜索时不显示「全部…」，免得以为只处理搜出来的
  const none = box.querySelector('.v2-tdnone'); if (none){ none.hidden = !q || shown > 0 || !box.querySelector('.v2-tdi'); const sp = none.querySelector('span'); if (sp) sp.textContent = q; }
}
/* 2026-11-25 全面检查：待处理摊开以后一页上有很多输入框（改期的新日期时间、不同意的原因、改措辞……）。
   处理其中一条会整页重画，别的卡片里写了一半的就没了。现在：重画前把「改过、还没提交」的记下来，画完放回去（那张卡片还在的话）。 */
function v2TdDraft(){
  return [...document.querySelectorAll('.v2-td input[id], .v2-td textarea[id], .v2-td select[id]')].filter(el => !['search', 'checkbox', 'file', 'hidden'].includes(el.type) && el.id !== 'fu-stu'   // 「跟进记录」上面选学生那个框：只是选人，不算写了东西
    && (el.tagName === 'SELECT' ? selTouched(el) : el.value !== el.defaultValue)).map(el => ({id: el.id, v: el.value, ver: v2TdVer(el)}));
}
// 「先修改措辞」的输入框：这条反馈当时是哪一版（保存按钮上记着）。老师中途又改了的话，旧草稿不能盖回去（Codex 复查第 3 条）
const v2TdVer = el => el.id.startsWith('ed-') ? (el.closest('.card')?.querySelector('[data-act="save-edit"]')?.dataset.ver || '') : '';
function v2TdRestore(){
  const keep = S.v2tdKeep || []; S.v2tdKeep = null;
  if (S.page !== 'todo') return;
  let put = 0, stale = 0;
  keep.forEach(x => { const el = document.getElementById(x.id); if (!el || !el.closest('.v2-td')) return;
    if (x.ver && v2TdVer(el) !== x.ver && !(S.tdMine && x.id.endsWith(S.tdMine))) { stale++; return; }   // tdMine：版本变了是因为自己刚删了这条的图（extras.js）
    if (el.value !== x.v) el.value = x.v; put++;
    if (x.id.startsWith('rq-r-')) { RQ_NO.set(x.id.slice(5), x.v); el.closest('.rq-do')?.classList.add('no'); }   // 写了一半的原因：框一定是打开的
    const fd = x.id.startsWith('rq-r-') ? null : el.closest('.rq-fold'); if (fd) { fd.classList.remove('rq-fold'); fd.querySelector('.v2-rqx')?.remove(); } });   // 2026-12-13：改过日期时间的改期卡片不收起来（换到「全部」时是先收、后放回写过的，不打开就看不见自己选的日期）
  if (put) S.dirtyMain = true;
  if (put && typeof rqFreeAll === 'function') rqFreeAll();   // 2026-11-28：改期卡片里「有没有空」那一栏按放回来的日期时间重算
  if (stale) toast('老师刚刚又改了这条反馈。你改到一半的措辞没有放回去，请照现在的内容重新改', true, 8000);
}
function v2TdFocus(){
  const k = S.page === 'todo' && S.v2sel.todo; if (!k) return;
  S.v2sel.todo = null;
  const el = document.getElementById('td-' + k); if (!el) return;
  el.scrollIntoView({block: 'center'}); el.classList.add('v2-tdfocus'); setTimeout(() => el.classList.remove('v2-tdfocus'), 2400);
}

/* ───────── 搜索框、按钮 ───────── */
document.addEventListener('input', e => {
  const td = e.target.closest?.('[data-v2td]'); if (td) { S.v2q.todo = td.value; v2TdFilter(); S.dirtyMain = v2TdDraft().length > 0; return; }   // 2026-11-25：搜索框打字不算「填了一半」，但卡片里有没提交的还是算
  const a = e.target.closest?.('[data-v2ln]'); if (a) { S.v2lnQ = a.value; v2LnFilter(); S.dirtyMain = false; return; }
  const b = e.target.closest?.('[data-v2lg]'); if (b) { S.v2lgQ = b.value; v2LgFilter(); S.dirtyMain = false; if (b.value.trim() && !e.isComposing) setTimeout(v2LgAuto, 400); }
});
document.addEventListener('compositionend', e => { if (e.target.closest?.('[data-v2lg]')) setTimeout(v2LgAuto, 400); });
// 往前读完会重画页面：搜索框原来有光标的话，放回去，接着打字
document.addEventListener('focusin', e => { if (e.target.closest?.('[data-v2lg]')) S.v2lgFocus = true; });
document.addEventListener('focusout', e => { if (e.target.closest?.('[data-v2lg]')) setTimeout(() => { if (!document.activeElement?.closest?.('[data-v2lg]')) S.v2lgFocus = false; }, 0); });
// 画完页面以后按搜索框里的字筛一遍
const v2AfterD = v2After;
v2After = function(){ v2AfterD(); v2LnFilter(); v2LgFilter(); v2TdRestore(); v2TdFilter(); v2TdFocus();
  const i = document.querySelector('[data-v2lg]'); if (i && S.v2lgFocus){ i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a || V2.ver !== 'new' || !document.body.classList.contains('v2')) return;
  if (a.dataset.act === 'v2-lntab'){ S.v2lnTab = a.dataset.v; S.v2lnQ = ''; render(); }
  // 「更多 ▾」：点了里面的按钮或点到外面就收起来
  document.querySelectorAll('.v2-more[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.v2-pop .btn')) d.open = false; });
});
document.addEventListener('click', e => { if (!e.target.closest('[data-act]')) document.querySelectorAll('.v2-more[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }); });
// 「换一条新链接」：先问一句（旧链接马上不能用）
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act="link-regen"]'); if (!a || V2.ver !== 'new' || !document.body.classList.contains('v2')) return;
  const p = (DB.people || []).find(x => x.id === a.dataset.v); if (!p) return;
  if (!confirm(`给「${p.name}」换一条新链接？\n旧链接和登录名马上打不开，要把新的重新发给${p.id === ME().id ? '自己（这台设备会自动换成新链接）' : '他'}。`)) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);

/* ═════════════ 学生速览（2026-11-28）═════════════
   教务在「待处理」「课时与工资」里点学生名字：右边滑出一栏，看这位学生的近况（下节课、这个月、在上的课、最近的反馈、出愿），
   后面那一页原样不动（筛选、滚动位置、填了一半的内容都在）。按 Esc、点外面、点 ✕ 收起；要细看点「打开完整档案」。
   只是多一个看的地方：里面的数字和学生档案页是同一套算法，不存任何东西 */
const v2PeekOn = () => typeof DB !== 'undefined' && !!DB && typeof isAdmin === 'function' && isAdmin() && V2.ver === 'new' && document.body.classList.contains('v2');
let v2PeekFrom = null;
function v2PeekHtml(sid){
  const s = DB.students.find(x => x.id === sid); if (!s) return '';
  const ym = TODAY.slice(0, 7), st = monthStats(s.id, ym), up0 = v2Next(lsOfS(s.id)).filter(l => !isDone(l)), nx = up0.find(l => !lesStarted(l)), live = up0.find(l => l.status === 'scheduled' && lesStarted(l)), un = hwUnsub(s.id).length;   // 下节课＝还没开始的第一节；正在上的单独一行
  const lv = lsOfS(s.id).filter(l => l.date.startsWith(ym) && l.status === 'leave' && l.date <= TODAY).length;   // 请假：到今天为止（今天请的也算），和家长首页的月报一个数
  const cs = DB.courses.filter(c => c.student_id === s.id && c.active !== false), fs = fbOfS(s.id).filter(f => L(f.lesson_id)).slice(-3).reverse();
  // 出愿：这位学生所有志望校、所有还没到的日子放在一起，取最近两个（以前每所学校只取一个，同一所学校更近的第二个日子会被漏掉）。资料状态是「已放弃」的学校不列（学生档案、出愿看板里照旧看得到）
  const tg = (typeof targetsOf === 'function' ? targetsOf(s.id) : []).flatMap(t => tgKeys(t).filter(([k]) => t[k] && t[k] >= TODAY).map(([k, l]) => ({t, e: {date: t[k], label: l, days: dBetween(TODAY, t[k])}})))
    .sort((a, b) => a.e.date.localeCompare(b.e.date)).slice(0, 2);
  const rq = isTop() ? DB.requests.filter(q => q.status === 'pending' && L(q.lesson_id) && course(L(q.lesson_id).course_id)?.student_id === s.id).length : 0;
  const pe = lsOfS(s.id).filter(isPend).length;
  const row = (a, b, c = '') => `<div class="v2-pkr">${a ? `<b>${a}</b>` : ''}<div class="g">${b}</div>${c}</div>`;
  const meta = [s.code, s.direction || s.track, s.loc, s.staff ? `负责教务 ${s.staff}` : ''].filter(Boolean).map(esc).join(' · ');
  const notes = [rq ? `<span class="tag warn">${rq} 个改期 / 请假申请等处理</span>` : '', pe ? `<span class="tag warn">${pe} 节过了下课时间、老师还没写反馈</span>` : ''].filter(Boolean).join(' ');
  return `<div class="v2-pkdim" data-act="v2-peek-x"></div><aside class="v2-pk" role="dialog" aria-label="${esc(s.name)} 的近况">
    <div class="v2-pkh">${v2Ava(s.name, true)}<div><h2>${esc(s.name)}${isMine(s) && ownerUI() ? ' <span class="tag gold">Panda</span>' : ''}${s.active === false ? ' <span class="tag mute">停课</span>' : ''}</h2><p>${meta || '&nbsp;'}</p></div><button type="button" class="x" data-act="v2-peek-x" aria-label="收起">✕</button></div>
    <div class="row"><button class="btn pri sm" data-act="student" data-v="${s.id}">打开完整档案 ›</button>${v2AddBtn(s)}<button class="btn sm" data-act="rv-open" data-v="${s.id}|${ym}">写${+ym.slice(5)}月家长反馈</button></div>
    <div class="v2-pkb">
    ${v2Box('下节课', (live ? row('正在上', `${esc(course(live.course_id).subject)} · ${esc(tea(course(live.course_id).teacher_id).name)}<small>${live.start}–${live.end}</small>`) : '') + (nx ? row(`${v2Day(nx.date)} ${nx.start}`, `${esc(course(nx.course_id).subject)} · ${esc(tea(course(nx.course_id).teacher_id).name)}`, v2FlagTag(nx)) : '<div class="v2-empty">还没有排接下来的课</div>'))}
    ${v2Box(`${+ym.slice(5)} 月`, `<div class="v2-nums"><div><b>${st.actual}</b><small>节已上</small></div><div class="${lv ? 'warn' : ''}"><b>${lv}</b><small>次请假</small></div><div class="${un ? 'warn' : ''}"><b>${un}</b><small>份作业没交</small></div></div>${notes ? `<div class="v2-pkn">${notes}</div>` : ''}`)}
    ${v2Box('在上的课', cs.length ? cs.map(c => row('', `${subjTag(c.subject)} ${esc(tea(c.teacher_id).name)}`)).join('') : '<div class="v2-empty">还没有课程</div>')}
    ${v2Box('最近的老师反馈', fs.length ? fs.map(f => { const l = L(f.lesson_id), t = String(f.content || ''); return row(md(l.date), `${esc(t.slice(0, 28))}${t.length > 28 ? '…' : ''}<small>${esc(tea(cOfF(f).teacher_id).name)}${isTop() && f.status === 'pending' ? (f.back_at ? ' · 已退回，等老师改' : ' · 待审批') : ''}${f.confirm === '不满意' ? ' · 学生说不满意' : ''}</small>`); }).join('') : '<div class="v2-empty">还没有反馈</div>')}
    ${tg.length ? v2Box('出愿', tg.map(x => row('', `${esc(x.t.school)}<small>${esc(x.e.label)} · ${md(x.e.date)}</small>`, `<span class="tag ${x.e.days <= 14 ? 'seal' : 'mute'}">${x.e.days === 0 ? '今天' : x.e.days + ' 天'}</span>`)).join('')) : ''}
    </div>
    <div class="v2-pkf">按 Esc 或点外面收起 · 后面那一页原样不动</div></aside>`;
}
// 画出来 / 收起来。页面重画（刚处理完一条、后台刷新）以后也会被叫一次，数字跟着更新；学生不在了（比如切了账本）就收起
function v2PeekDraw(){
  let root = document.getElementById('v2-peek');
  if (S.v2peek && S.v2peekAt != null && S.v2peekAt !== (S.page || '')) S.v2peek = null;   // 2026-11-29：换了页（不管是从哪个按钮跳过去的）速览就收起，不盖在新的一页上
  const html = S.v2peek && v2PeekOn() ? v2PeekHtml(S.v2peek) : '';
  if (!html){ S.v2peek = null; if (root) root.remove(); return; }
  if (!root){ root = document.createElement('div'); root.id = 'v2-peek'; document.body.appendChild(root); }
  const sc = root.querySelector('.v2-pkb'), top = sc ? sc.scrollTop : 0, had = root.contains(document.activeElement);
  root.innerHTML = html;
  const sc2 = root.querySelector('.v2-pkb'); if (sc2) sc2.scrollTop = top;
  if (had) root.querySelector('.x')?.focus({preventScroll: true});
}
function v2PeekOpen(sid, from){ S.v2peek = sid; S.v2peekAt = S.page || ''; v2PeekFrom = from || null; v2PeekDraw(); document.querySelector('#v2-peek .x')?.focus({preventScroll: true}); }
function v2PeekClose(back){ if (!S.v2peek) return; S.v2peek = null; v2PeekDraw(); if (back && v2PeekFrom && document.contains(v2PeekFrom)) v2PeekFrom.focus({preventScroll: true}); v2PeekFrom = null; }
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act;
  if (k === 'v2-peek'){ if (v2PeekOn()) { e.preventDefault(); e.stopPropagation(); v2PeekOpen(a.dataset.v, a); } return; }
  if (k === 'v2-peek-x'){ v2PeekClose(true); return; }
});
// 「打开完整档案」：去学生档案页，速览收起（排课、写家长反馈是弹窗，开在速览上面，关掉弹窗速览还在）。
//   要赶在跳转之前记下「收起」——跳转时页面会重画、速览也跟着重画，等跳完再找被点的那个按钮就找不到了。
//   前面如果因为「有没保存的内容」被拦下（v2.js 的那个监听先跑、会掐掉这次点击），这里不会执行，速览留着
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#v2-peek [data-act="student"]')) { S.v2peek = null; v2PeekFrom = null; setTimeout(v2PeekDraw, 0); } }, true);
// Esc 一次只关一层：上面开着弹窗时这次只关弹窗（app.js 那个监听去关），速览留着；没有弹窗才收速览。
//   放在捕获阶段——比 app.js 的监听先跑，这时弹窗还在，看得出「上面有没有弹窗」；要是等它关完再看，一次 Esc 就把两样都关了
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing && S.v2peek && !(document.getElementById('modal-root') || {}).innerHTML) { e.preventDefault(); v2PeekClose(true); } }, true);
