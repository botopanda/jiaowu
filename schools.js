/* ══════════════════════════════════════════════════════════════
   院校库（出愿数据库）：专业 ＋ 各轮入试
   · 字段清单在 school_fields.js（由 教务系统/院校库字段清单.py 生成），这里按清单自动排版
   · 教务都能看、改、导入 Excel（模板：院校库导入模板.xlsx）
   · 学生「大学与出愿」可以从这里一键带入
   读 Excel 不用外部插件：.xlsx 本身是个压缩包，用浏览器自带的解压读里面的表格
   ══════════════════════════════════════════════════════════════ */
let PROG = null;                       // 院校库数据：整个院校库的「目录」（每个专业一行短资料，列表、搜索、筛选都用它），用到时才读
// 2026-12-01：院校库大了（近四千个专业、全读 6MB 多）——
//   ① 打开先是搜索页；② 列表只读「目录」（学校、学部、专业名、文理艺、每一轮的名字和日期……），搜索、筛选、数数都在目录里做，所以都是整个院校库的；
//   ③ 点开某个专业的卡片、编辑、带入出愿目标的时候，才取它的完整资料（PFULL 按编号记着取过的）。
//   数据库第 75 步没运行（没有「目录」入口）时退回原来的全读：这时 PROG 里就是完整资料（PROG_DEEP）
const PFULL = new Map();
const PFULL_AT = new Map();
let PROG_DEEP = false, PROG_NOIDX = false, PROG_STAMP = '', PROG_CHK = '', PROG_CHK_AT = 0, PROG_DRAWN = 0, PROG_ERR = '', PROG_P = null, PS_ON = false, PROG_AT = 0, PROG_GEN = 0;
const PROG_TTL = 10 * 60e3;   // 手里的院校库超过 10 分钟：再用到的时候在后台重读一遍（别的教务可能刚改过日期）
const PROG_START_MIN = 300;   // 专业多于 300 个才先给搜索页（少的时候直接列出来）
const PF = {q:'', field:'', level:'', year:'', school_type:'', language:'', track:'', art:'', sub:'', visa:'', quick:''};
const P_CORE = SF_P.filter(f => f.core).map(f => f.k), R_CORE = SF_R.filter(f => f.core).map(f => f.k);
const R_DATES = SF_R.filter(f => f.t === 'date').map(f => f.k);
const P_GROUPS = [...new Set(SF_P.map(f => f.g))];
// 专业 / 轮次的某一项（固定栏直接读，其他从 info 里读）
const pv = (p, k) => P_CORE.includes(k) ? (p[k] ?? '') : ((p.info || {})[k] ?? '');
// 院校库的网址只认 http / https 开头的（导入的表里如果混进别的协议，就不显示按钮；体检 C-13）
const webUrl = (p, k) => { const u = String(pv(p, k) || '').trim(); return /^https?:\/\//i.test(u) ? u : ''; };
const rv = (r, k) => R_CORE.includes(k) ? (r[k] ?? '') : ((r.info || {})[k] ?? '');
// 这一轮自己的官方页面 / 要项 PDF（c 版，2026-12-09：和专业上放的不是同一个时才有；只认 http / https 开头的）——画成这一轮名称下面的小链接
function rLinks(r){
  const u = k => { const x = String(rv(r, k) || '').trim(); return /^https?:\/\//i.test(x) ? x : ''; }, a = u('r_url'), b = u('r_url2');
  return a || b ? `<div class="xs r-links">${a ? `<a href="${esc(a)}" target="_blank" rel="noopener" style="white-space:nowrap">本轮官方页面</a>` : ''}${a && b ? ' · ' : ''}${b ? `<a href="${esc(b)}" target="_blank" rel="noopener" style="white-space:nowrap">本轮要项 PDF</a>` : ''}</div>` : '';
}

/* 没有留学签证能不能考（2026-11-25）：每一轮一个答案。另外按合格发表日自动算：没签证的学生考上后办 COE＋签证（通常 2〜3 个月）来不来得及 */
const VISA_TAG = {'能，不用来日本': ['没签证也能考 · 不用来日本', 'vz-ok'], '能，要来日本考': ['没签证也能考 · 要来日本考', 'vz-come'],
  '不能，报名时要有留学签证': ['报名时要有留学签证', 'vz-no'], '只收海外考生': ['只收海外考生', 'vz-abroad'],
  '只收海外考生，要来日本考': ['只收海外考生 · 要来日本考', 'vz-abroad']};   // 2026-11-25：只收住在海外的人，但考试要到日本现场考（Codex 第三次复查第 4 条）
const VISA_SIT = [['', '学生情况：全部'], ['has', '有留学签证（在日本）'], ['come', '没签证、能来日本考'], ['remote', '没签证、不来日本']];
// 入学时期（2026-11-25 全面检查）：同一个专业可能既有 4 月入学、又有 9 月入学的轮次，这一轮自己写了「本轮入学时期」就用它，没写用专业的
const roundIntake = (p, r) => (r && rv(r, 'r_intake')) || pv(p, 'intake') || '';
const progIntakes = p => [...new Set((p.rounds || []).map(r => roundIntake(p, r)).concat((p.rounds || []).length ? [] : [pv(p, 'intake')]).filter(Boolean))].sort((a, b) => intakeNo(a) - intakeNo(b));
function intakeNo(it){ const m = /^\s*(\d{1,2})\s*月\s*$/.exec(it); return m && +m[1] >= 1 && +m[1] <= 12 ? +m[1] : 99; }   // 月份从小到大，「其他」和认不出来的排最后
function progEntry(p, r){   // 入学日：年度＋入学时期，没写按 4 月；写「其他」的不知道是哪天，返回空
  const it = roundIntake(p, r);
  const m = /^\s*(\d{1,2})\s*月\s*$/.exec(it);   // 整格只写了一个月份才算（「4月或9月」这种不算）   // 写了几月就按几月算（表里也可能写「7月」）；写了别的认不出来的，不算时间；空着按 4 月
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${p.year}-${String(+m[1]).padStart(2, '0')}-01`;
  return it ? '' : `${p.year}-04-01`;
}
function visaLate(p, r){   // 0 来得及 / 1 时间紧（合格发表到入学不到 3 个月）/ 2 很可能来不及（不到 2 个月）
  const v = rv(r, 'r_visa'), ent = progEntry(p, r); if (!r.result_date || !v || v.startsWith('不能') || !ent) return 0;
  const d = dBetween(r.result_date, ent);
  return d < 60 ? 2 : d < 90 ? 1 : 0;
}
function visaOk(r, sit){   // 这一轮，这种情况的学生能不能考（没填的：有签证的算能考，没签证的不算）
  const v = rv(r, 'r_visa');
  if (!sit) return true;
  if (sit === 'has') return !v.startsWith('只收海外考生');
  return (sit === 'come' ? ['能，不用来日本', '能，要来日本考', '只收海外考生', '只收海外考生，要来日本考'] : ['能，不用来日本', '只收海外考生']).includes(v);
}
const visaHit = (p, sit) => !sit || (p.rounds || []).some(r => visaOk(r, sit));
function visaTags(p, r){
  const t = VISA_TAG[rv(r, 'r_visa')], late = visaLate(p, r);
  return (t ? `<span class="tag vz ${t[1]}">${t[0]}</span>` : '')
    + (late ? `<span class="tag ${late > 1 ? 'vz-late' : 'warn'}" title="没有留学签证的学生考上以后要办 COE 和签证，通常要 2〜3 个月">${late > 1 ? '没签证的话：办签证很可能来不及' : '没签证的话：办签证时间紧'}</span>` : '');
}
const visaSel = () => `<select id="pf-visa" aria-label="学生情况">${VISA_SIT.map(([v, l]) => `<option value="${v}" ${v === (PF.visa || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

// 读院校库遇到超时自动再读一次
async function progRpc(fn, args){ try { return await rpc(fn, args); } catch (e) { if (!/statement timeout/i.test(String((e && e.message) || ''))) throw e; return await rpc(fn, args); } }
// 数据库里还没有「目录」入口（第 75 步没运行）：只有这种情况才退回全读；网络闪一下之类的不算，下次照常读目录
const progNoFn = e => /Could not find the function|programs_index[^）]*does not exist|PGRST202/i.test(String((e && e.message) || ''));
// 目录是按位置排的一列一列（不带栏目名：小一半、数据库里快一倍），p、r 两行写着每一列是什么——还原成和完整资料一样的样子（固定栏在外面，其他的在 info 里）
function progUnpack(x){
  if (!x || Array.isArray(x)) return x || [];
  const pc = x.p || [], rc = x.r || [];
  const round = b => { const r = {info: {}}; rc.forEach((k, j) => { const v = b[j]; if (v == null) return; if (k === 'id' || R_CORE.includes(k)) r[k] = v; else r.info[k] = v; }); return r; };
  return (x.rows || []).map(a => { const p = {info: {}, rounds: []};
    pc.forEach((k, i) => { const v = a[i]; if (k === 'rounds') p.rounds = (v || []).map(round); else if (k === 'id' || P_CORE.includes(k)) p[k] = v; else if (v != null) p.info[k] = v; });
    return p; });
}
/* ───────── 浏览器本机记一份目录（2026-12-02，配合数据库第 76 步）─────────
   每次打开院校库都从数据库现读约 2MB 的目录，要等两三秒。现在：读到的目录连同它的「版本记号」记在这台电脑的浏览器里（IndexedDB），
   下次打开直接用这一份，同时只问数据库一句「记号变了没有」（很小）；变了才在后台重新读，读完把页面上的换成新的。
   记的只有目录（学校、专业名、日期这些短资料），没有要求、备注；不是教务的身份打开这个网页、链接失效时会把它清掉。 */
const PROG_IDB = 'jw_prog_cache';
// 本机预览（127.0.0.1）默认不开，免得各项检查互相看到上一次记下的；检查脚本里用 window.PROG_CACHE_TEST = true 打开
const progCacheOn = () => { try { return !!window.indexedDB && (window.PROG_CACHE_TEST ?? !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)); } catch (e) { return false; } };
function progIdb(){ return new Promise((res, rej) => { try { const r = indexedDB.open(PROG_IDB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); res(db); }; r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); } catch (e) { rej(e); } }); }
// 存的那一包长得对不对（每一行的列数、每一轮的列数都要对得上）；不对的不用
const progCacheOk = c => { try { const x = c && c.x, ri = x && Array.isArray(x.p) ? x.p.indexOf('rounds') : -1;
  if (!(c && c.v === 1 && typeof c.s === 'string' && c.s && x.s === c.s && Array.isArray(x.r) && Array.isArray(x.rows) && ri >= 0 && x.p.includes('id') && x.p.includes('school'))) return false;
  let rounds = 0;   // 版本记号是「专业数｜…｜轮次数」：存着的行数、轮次数要和它对得上（缺了行、是空的都不算数）
  if (!x.rows.every(a => Array.isArray(a) && a.length === x.p.length && Array.isArray(a[ri]) && a[ri].every(b => Array.isArray(b) && b.length === x.r.length) && (rounds += a[ri].length) >= 0)) return false;
  const part = c.s.split('|'); return part.length === 3 && +part[0] === x.rows.length && +part[2] === rounds; } catch (e) { return false; } };
async function progCacheGet(){
  if (!progCacheOn()) return null;
  const read = (async () => { const db = await progIdb(), c = await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get('idx'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); db.close(); return c; })();
  try { const c = await Promise.race([read, new Promise(res => setTimeout(() => res(null), 1500))]);   // 浏览器不让记（无痕窗口之类）、被别的标签页占着、一秒半还没读出来：都当作没有，照常现读
    if (c && !progCacheOk(c)) { progCacheDrop(); return null; }
    return c; } catch (e) { return null; }
}
async function progCachePut(x){
  if (!progCacheOn() || !progCacheOk({v: 1, s: x && x.s, x})) return;   // 没有版本记号（第 76 步没运行）、样子不对的不记
  try { const db = await progIdb(), t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put({v: 1, s: x.s, x, at: Date.now()}, 'idx'); t.oncomplete = t.onerror = t.onabort = () => db.close(); } catch (e) {}
}
function progCacheDrop(){ try { if (window.indexedDB) indexedDB.deleteDatabase(PROG_IDB); } catch (e) {} }
// 等某件事，最多等这么久；过了时限当作没成（那件事后来就算成了也不再理会）
const progTimed = (pr, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('等了很久没有回音，网络可能不通')), ms); pr.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); });
async function progFetch(deep, fresh){   // 读一遍院校库，不动页面上现有的：平时读目录；deep＝连完整资料一起读；fresh＝不用本机记着的那份，一定现读
  if (!deep && !PROG_NOIDX) {
    if (!fresh) { const c = await progCacheGet(); if (c) { try { return {list: progUnpack(c.x), deep: false, stamp: c.s, cached: true}; } catch (e) { progCacheDrop(); } } }   // 本机那份还原不出来：丢掉，下面现读
    try { const x = await progRpc('programs_index'); progCachePut(x); return {list: progUnpack(x), deep: false, stamp: (x && x.s) || ''}; }
    catch (e) { if (!progNoFn(e)) throw e; PROG_NOIDX = true; }
  }
  return {list: await progRpc('programs_load') || [], deep: true};
}
function progLoad(force, deep){   // 把院校库读进来（读过就不再读；force＝保存、删除、导入以后重读；deep＝连完整资料一起读）。几处同时要，也只读一次
  if (PROG && !force) return Promise.resolve(PROG);
  if (PROG_P) return force ? PROG_P.catch(() => {}).then(() => progLoad(true, deep)) : PROG_P;
  const me = PROG_P = (async () => {
    try {
      const r = await progTimed(progFetch(!!deep, !!force), deep ? 90e3 : 45e3);   // 第一次读可以用本机记着的那份；保存、删除、导入以后的重读一定现读
      if (PROG && !r.deep && !PROG_DEEP && r.stamp && r.stamp === PROG_STAMP) {   // 现读回来的和手里的是同一版：手里的接着用（页面不用换，取过的卡片资料也留着）
        PROG_ERR = ''; PROG_AT = Date.now(); PROG_CHK = ''; setTimeout(progChkPaint, 0); return PROG; }
      PFULL.clear(); PFULL_AT.clear(); if (r.deep) r.list.forEach(p => PFULL.set(p.id, p));
      PROG = r.list; PROG_DEEP = r.deep; PROG_STAMP = r.stamp || ''; PROG_ERR = ''; PROG_AT = Date.now(); PROG_GEN++;   // 新的拿到手才换掉旧的：读不出来的话，页面上原来的还在
      PROG_CHK = r.cached ? 'chk' : ''; PROG_CHK_AT = Date.now(); setTimeout(progChkPaint, 0);
      if (r.cached) { setTimeout(progVerify, 0); setTimeout(progChkPaint, 900); }   // 用的是本机记着的那份：马上问一句变了没有；核对超过一秒还没回来就在页面上写一句
      try { localStorage.setItem('jw_prog_n', String(PROG.length)); } catch (e) {}   // 只记个数：下次打开好知道要不要先给搜索页
      return PROG;
    } finally { if (PROG_P === me) PROG_P = null; }
  })();
  return me;
}
async function progNeed(ids, fresh){   // 取这几个专业的完整资料（取过的不再取；fresh＝不管取没取过都取一份最新的）
  const want = [...new Set(ids)].filter(Boolean);
  for (let n = 0; n < 3; n++) {
    const g = PROG_GEN, miss = want.filter(id => fresh || !PFULL.has(id)), got = [];
    for (let i = 0; i < miss.length; i += 200) got.push(...(await progRpc('programs_by_ids', {ids: miss.slice(i, i + 200)}) || []));
    if (g !== PROG_GEN) { if (n < 2) continue; throw new Error('院校库刚刚有改动，请再点一次'); }   // 等的时候院校库重读过了（有人刚保存）：这一批可能是改之前的，不要，再取一次；连着三次都这样就不记、请人再点
    if (fresh) miss.forEach(id => { PFULL.delete(id); PFULL_AT.delete(id); });   // 取不到的＝已经被删掉了
    got.forEach(p => { PFULL.set(p.id, p); PFULL_AT.set(p.id, Date.now()); }); return;
  }
}
const progOld = id => !PROG_NOIDX && Date.now() - (PFULL_AT.get(id) || PROG_AT) > PROG_TTL;   // 这个专业的完整资料是 10 分钟以前取的了
// 现在是不是正按关键词「连要求、备注一起搜」着：是的话重读也要连完整资料一起读，搜到的才不会一下子变少
const progDeepNow = () => PROG_DEEP && !PROG_NOIDX && PS_ON && !!(PF.q || '').trim();
async function progRefresh(quiet, lite){   // 保存、删除、导入以后：把院校库重新读一遍再画；读不出来也说清楚（改动已经存好了）。返回读没读出来。lite＝只读目录就行
  let ok = true; document.body.classList.add('busy');
  try { await progLoad(true, !lite && progDeepNow()); } catch (e) { ok = false; if (!quiet) toast('已经存好了，但院校库没能重新读出来（' + e.message + '）。请刷新一下页面再看，不用再点保存', true, 8000); }
  finally { document.body.classList.remove('busy'); }
  if (S.page === 'schools') render();
  return ok;
}
// 页面上的一行小字：现在看到的目录是不是核对过的
function progChkNote(){
  if (PROG_CHK === 'chk' && Date.now() - PROG_CHK_AT > 800) return '这是这台电脑上次记下的院校库，正在核对是不是最新的…';
  if (PROG_CHK === 'old') return '没能核对院校库是不是最新的（网络不通？），现在看到的是上次读到的。<button type="button" class="ps-link" data-act="ps-recheck">再核对一次</button>';
  if (document.getElementById('pg-list') && PROG_DRAWN && PROG_DRAWN !== PROG_GEN) return '院校库刚刚有更新。<button type="button" class="ps-link" data-act="ps-apply">换成最新的 ›</button>（点开的卡片会收起来）';   // 屏幕上的列表是按上一版画的
  return '';
}
function progChkPaint(){ const h = progChkNote(); document.querySelectorAll('.ps-chkbox').forEach(el => { if (el.innerHTML !== h) el.innerHTML = h; }); }
function progChkSet(v){ PROG_CHK = v; PROG_CHK_AT = v === 'chk' ? Date.now() : 0; progChkPaint(); }
// 手里这份目录是不是最新的：问数据库一句版本记号（很小）。没变就接着用；变了、问不到、手里的没有记号，就在后台现读一遍
function progVerify(){
  if (!PROG || PROG_P || progVerify.on) return;
  if (!PROG_STAMP || PROG_DEEP) { progRenew(); return; }
  const g = PROG_GEN; progVerify.on = true;
  progTimed(progRpc('programs_stamp'), 8000).then(s => { progVerify.on = false; if (g !== PROG_GEN) return; if (s === PROG_STAMP) { PROG_AT = Date.now(); progChkSet(''); } else progRenew(); },
    () => { progVerify.on = false; if (g === PROG_GEN) progRenew(); });   // 8 秒没回音也算问不到
}
// 在后台把院校库现读一遍，读完把页面上的换成新的；读不出来就在页面上写明「现在看到的是上次读到的」
function progRenew(){
  if (!PROG || PROG_P) return;
  progLoad(true, progDeepNow()).then(() => {   // 正在「连要求、备注一起搜」：照样连完整资料一起重读；别的时候只重读目录
    const pk = document.getElementById('pk-list'); if (pk) pk.innerHTML = pkList((document.getElementById('pk-q') || {}).value || '');   // 挑志望校的窗口开着：列表也换成最新的
    if (S.page !== 'schools') return;
    // 不整页重画（不动搜索框、筛选、光标）：搜索首页只换数字和选项；列表只换下面那一块——学校块开着的还开着
    const box = document.getElementById('pg-list');
    if (box) { if (document.querySelector('.pg-card[open]')) progChkPaint(); else progListRedraw(); }   // 有专业卡片正开着：先不动，写一句「有更新，点这里换」（列表还是上一版画的，progChkNote 看得出来）
    else if (document.querySelector('.ps-wrap')) { psRead(); psFill(true); }   // 正点着的那个下拉框不会被换掉（psFill 里跳过）
  }, () => { PROG_AT = Date.now() - PROG_TTL + 60e3; progChkSet('old'); });   // 没读出来：过一分钟再试，不连着试
}
function progListRedraw(){ const box = document.getElementById('pg-list'); if (box) { box.innerHTML = progList(); if (typeof labelTables === 'function') labelTables(); } }
// 手里的院校库放久了（10 分钟以上）：再用到院校库页的时候核对一下，变了就在后台重读（点开的卡片照样会去取最新的）
function progStale(){
  if (!PROG || PROG_P || Date.now() - PROG_AT < PROG_TTL) return;
  progVerify();
}
// 切回这个网页时院校库页正开着：也看一下是不是放久了（这时候通用的后台刷新不一定会重画这一页）
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && typeof S !== 'undefined' && S && S.page === 'schools') progStale(); });
const PS = {q: '', year: '', level: '', field: '', school_type: '', language: '', track: '', art: '', sub: '', visa: ''};   // 搜索首页上填的条件（art＝艺术再往下分的哪一类，sub＝再往下的细分方向）
const PS_KEYS = Object.keys(PS);
const PS_QUICK = {open: '现在可以出愿的', due7: '7 天内截止的', due30: '30 天内截止的'};
// 「出愿中」：和卡片右边那个标签同一个算法——出愿开始日填了而且已经到了、这一轮还没过（开始日没填的不算：不敢说已经开始）
const roundOpen = r => !!r.apply_start && r.apply_start <= TODAY && !roundOver(r);
function progQuickHit(p, kind, sit){   // sit＝选了「学生情况」：只看这种学生能考的那几轮（不能把「这一轮能考」和「那一轮快截止」拼成一个结果）
  const rs = (p.rounds || []).filter(r => visaOk(r, sit));
  if (kind === 'open') return rs.some(roundOpen);
  const n = kind === 'due7' ? 7 : kind === 'due30' ? 30 : 0;
  return !n || rs.some(r => r.apply_end && r.apply_end >= TODAY && r.apply_end <= addDay(TODAY, n));
}
// 按条件筛（常用入口、年度、类别、方向、学校类型、文理艺、学生情况、关键词）——搜索首页数数和列表用的是同一个，都在整个院校库里筛
// art＝再往下分的大类：艺术的（fine、music……）或者文理的（hum、eng……，2026-12-06）；sub＝细分方向。选了艺术时细分方向只认艺术专业的
const progCatHit = (p, f) => !f.art || !!f.sub || (isWlKey(f.art) ? wlCats(p).includes(f.art) : isArt(p) && artCats(p).includes(f.art));
const progSubHit = (p, f) => !f.sub || ((f.track !== '艺术' || isArt(p)) && pfVals(p, 'field').includes(f.sub));
// 学部 / 大学院分开看（2027-01-01，第 93 步）：院校库里有了大学院的专业、或者导入过教授才分；选了「类别」里的哪一种，就按那一种
let PROG_SIDE = '部';
const isGrad = p => p.level === '大学院' || p.level === '研究生';
const progHasG = () => { if (!PROG) return false; if (PROG._hg === undefined) PROG._hg = PROG.some(isGrad); return PROG._hg; };
const progSides = () => progHasG() || !!(typeof PRF !== 'undefined' && PRF.stat && PRF.stat.profs);
const progSide = () => { if (!PROG || !progSides()) return PROG || []; const k = '_side' + PROG_SIDE; return PROG[k] || (PROG[k] = PROG.filter(p => isGrad(p) === (PROG_SIDE === '院'))); };
const progSideBar = () => progSides() ? `<div><div class="lb-side" role="group" aria-label="学部还是大学院">${[['部', '学部'], ['院', '大学院']].map(([k, l]) => `<button type="button" class="${PROG_SIDE === k ? 'on' : ''}" aria-pressed="${PROG_SIDE === k}" data-act="pg-side" data-v="${k}">${l}</button>`).join('')}</div></div>` : '';
const progPh = () => PROG_SIDE === '院' && progSides() ? '搜学校、研究科、专攻、教授的名字、研究内容' : '搜学校、学部、学科、关键词；中文、日文、英文都行，例：早稻田 / waseda';
const progSameKey = p => [p.year, p.school, p.faculty || '', p.dept || '', p.level === '研究生' ? 'k' : ''].join('|');   // 同一个专攻的大学院和研究生（非正规生）是两条，和数据库一样
// 大学院：搜了字就把对得上的教授也列出来
const progProfs = (q = PF.q, quiet = true) => { if (PROG_SIDE !== '院' || !progSides() || typeof prfSlot !== 'function') return ''; const w = libWords(q || ''); return w.length ? prfSlot({w}, {mode: 'search', quiet, wait: 500}) : ''; };
// 「AI 找学校」没写明学部还是大学院时，也按现在选的这一格找；大学院的专业还一个都没有的时候找全部
const progPool = () => typeof AIM !== 'undefined' && AIM.on && !progHasG() ? PROG || [] : progSide();
const progMatch = f => (f.level ? PROG || [] : progPool()).filter(p => (!f.quick || progQuickHit(p, f.quick, f.visa)) && ['year','level','field','school_type','language'].every(k => !f[k] || pfVals(p, k).includes(f[k])) && trkHit(p, f.track) && progCatHit(p, f) && progSubHit(p, f) && visaHit(p, f.visa) && fzHit(f.q || '', progHay(p)));
// 列表上选了「学生情况」的时候：卡片右边的「下一轮」、按截止日排序，都只看这种学生能考的那几轮
const progRs = p => PF.visa ? (p.rounds || []).filter(r => visaOk(r, PF.visa)) : (p.rounds || []);
const progCountTxt = list => { const u = progUniq(list); return `共 ${u} 个专业${list.length > u ? `（${list.length} 条，含不同年度）` : ''}`; };
const progUniq = ps => new Set(ps.map(p => [p.school, p.level, p.faculty, p.dept].join('|'))).size;   // 同一个专业的不同年度只算一个
// 关键词只在目录里找（学校、学部、学科、方向、地区这些短的）；要找写在要求、备注里的字，另外点一下把完整资料读进来再找
const progDeepTip = q => q && !PROG_DEEP ? `。要找的是写在要求、备注里的字（比如 N2、线上）？<button type="button" class="ps-link" data-act="ps-deep">连这些资料一起搜（要等几秒）›</button>` : '';
// 还带着别的条件（只列快截止的、选了方向……）搜不到：多半是条件挡住了，不是库里没有——先说放开条件有几个，不引人去全读。搜索首页和列表共用
function progLoose(f){
  const q = (f.q || '').trim(); if (!(f.quick || ['year', 'level', 'field', 'school_type', 'language', 'track', 'art', 'sub', 'visa'].some(k => f[k]))) return '';
  const n = progUniq(progMatch({q})); if (!n) return '';
  return `这几个条件一起，没有符合的专业。${q ? `只按「${esc(q)}」找有 ${n} 个` : `不限条件有 ${n} 个`} · <button type="button" class="ps-link" data-act="ps-only-q">${q ? '只按这个词找' : '看全部'} ›</button>`;
}
const progNone = () => progLoose(PF) || '没有符合条件的专业' + progCatHint(PF) + progDeepTip((PF.q || '').trim());
// 搜到了也可以再点：同一个词可能在这所学校的名字里、又在另一所学校的要求里
function progCatHint(f){   // 搜的是「电影」「音乐」这种词：名字里带这个词的只是一小部分，说一声这一大类一共有多少、点一下按大类找
  if (PROG_OLD) return '';   // 旧版没有「文理艺」：点了也兑现不了（任务60 高 2）
  const s = !f.sub && artSubOfWord(f.q), sc = s && (artSubCats(s)[0] || (artSubsOf('other').includes(s) ? 'other' : ''));   // 打的正好是一个细分方向（写真、绘画……）：按细分方向找，比按大类准（2026-12-05）
  if (sc) { const m = progUniq(progMatch({...f, q: '', track: '艺术', art: '', sub: s})); if (m) return ` · 方向标了「${esc(s)}」的一共 <b>${m}</b> 个 <button type="button" class="ps-link" data-act="ps-art-go" data-v="${sc}" data-s="${esc(s)}">按细分方向找 ›</button>`; }
  const k = !f.art && artCatOfWord(f.q); if (!k) return '';
  const n = progUniq(progMatch({...f, q: '', track: '艺术', art: k, sub: ''})); if (!n) return '';
  return ` · 方向属于「${artLabel(k)}」的一共 <b>${n}</b> 个 <button type="button" class="ps-link" data-act="ps-art-go" data-v="${k}">按这一类找 ›</button>`;
}
const progDeepMore = () => progCatHint(PF) + ((PF.q || '').trim() && !PROG_DEEP ? ` · <button type="button" class="ps-link" data-act="ps-deep">连要求、备注一起搜 ›</button>` : '');

/* ───────── 院校库还没读进来 / 搜索首页 ───────── */
// 院校库有多少个专业：读进来了就按实际的；没读进来看这台电脑上次记的个数；从来没记过就当成很多（先把搜索页画出来，不让人对着「正在读」等）
const progBigN = () => { if (PROG) return PROG.length; try { const v = localStorage.getItem('jw_prog_n'); return v == null ? Infinity : (+v || 0); } catch (e) { return Infinity; } };
const progBig = () => progBigN() > (window.PROG_START_MIN_TEST ?? PROG_START_MIN);
function progKick(){   // 院校库还没读：去读
  if (PROG || PROG_ERR || progKick.on) return; progKick.on = true;   // 别处（挑志望校、加考试）已经在读的话，接着等那一次
  progLoad().then(() => { progKick.on = false; progArrive(); }, e => { progKick.on = false; PROG_ERR = (e && e.message) || '读不出来'; progArrive(); });
}
function progArrive(){   // 读回来了：人正在搜索框里打字就只把数字、下拉的选项补上（不打断输入、不打断输入法），否则重画
  if (S.page !== 'schools') return;
  const w = document.querySelector('.ps-wrap');
  if (w && PROG && progBig() && w.contains(document.activeElement)) { psRead(); psFill(true); return; }   // 光标在搜索框里、或者正点着某个下拉框
  if (w) psRead();
  render();
}
function progGate(v2){   // 返回要先显示的东西；空＝可以画列表了
  if (typeof AIM !== 'undefined' && AIM.on && typeof aimView === 'function') return (progHasG() ? `<p class="muted small">没写明要学部还是大学院的，这次在「${PROG_SIDE === '院' ? '大学院' : '学部'}」里找。要找另一边，先返回，换一格再找。</p>` : '') + aimView();   // 正在看「按学生情况找」的结果（aimatch.js）
  progStale();
  if (PROG && (PS_ON || !progBig())) return '';
  if (!PROG) {
    if (PROG_ERR) return `<div class="${v2 ? 'v2-empty big' : 'card empty'}">院校库没读出来（${esc(PROG_ERR)}）。<button type="button" class="ps-link" data-act="ps-retry">再读一次</button></div>`;
    progKick();
    if (!progBig()) return `<div class="${v2 ? 'v2-empty big' : 'card empty'}">正在读取院校库…</div>`;   // 专业不多：读完直接列出来
  }
  return progStart(v2);   // 专业多：先给搜索页（目录还在读的时候也先画出来，可以先打字）
}
const psAny = () => PS_KEYS.some(k => PS[k]);
let PROG_OLD = false;   // 现在画的是旧版院校库页（没有「文理艺」，艺术、细分方向的提示不给）
function progStartN(base){
  if (!PROG || !psAny()) return '输入学校名或者选几个条件，再点「搜索」；也可以直接点下面常用的';
  const n = progUniq(base);
  // 有结果也说一声：关键词只找了名字；要找写在要求、备注里的字（N1、英语……）还得点一下
  return n ? `符合条件的有 <b>${n}</b> 个专业` + progCatHint(PS) + (PS.q && !PROG_DEEP ? ` · 关键词找的是学校、专业的名字；<button type="button" class="ps-link" data-act="ps-deep">连要求、备注一起搜 ›</button>` : '')
    : progLoose(PS) || (PS.q && PROG_SIDE === '院' && progSides() ? '学校和专业的名字里没有这个词；教授的名字和研究内容也会找，找到的列在下面' : '没有符合条件的专业，换个说法试试') + progCatHint(PS) + progDeepTip(PS.q);   // 2027-01-02：打教授的名字时，这里以前只说「没有」，教授要点了「搜索」才出来，会让人以为库里没有这个人
}
function psParts(v2, all){   // all＝连下拉的选项、最下面那行总数一起算（打字时只换数字，不用每次都算）
  if (!v2) { PS.track = ''; PS.art = ''; PS.sub = ''; }   // 旧版没有「文理艺」：不留看不见、清不掉的条件
  else PS.field = '';   // 新版没有「方向」下拉了（2026-12-07：和「文理艺 → 细分方向」重复，去掉）：同样不留看不见的条件
  const base = PROG ? progMatch(PS) : [];   // 上面的条件只筛一遍，三个常用入口在这一批里数
  const x = {n: progStartN(base), prof: PROG ? progProfs(PS.q, false) : '', lab: psAny() ? '在上面这些条件里，常用的直接点' : '常用的直接点',
    quick: Object.entries(PS_QUICK).map(([k, l]) => `<button type="button" data-act="ps-quick" data-v="${k}"><b>${PROG ? progUniq(base.filter(p => progQuickHit(p, k, PS.visa))) : '&nbsp;'}</b><span>${l}</span></button>`).join('')};
  if (!all) return x;
  // 目录还没读回来的时候，下拉框先放固定会有的那几项（类别、学校类型是定好的选项；年度先放眼下这一届），读回来再悄悄换成库里实际有的——打开就是一个能用的页面，没有「正在读」
  const pre = k => { const o = k === 'year' ? [String(+TODAY.slice(0, 4) + (TODAY.slice(5, 7) >= '04' ? 1 : 0))] : ((SF_P.find(f => f.k === k) || {}).o || []).slice(); if (PS[k] && !o.includes(PS[k])) o.unshift(PS[k]); return o; };
  const sel = (k, label) => `<select id="ps-${k}" aria-label="${label}"><option value="">${label}：全部</option>${(PROG ? pfOpts(k) : pre(k)).map(x => `<option ${String(x) === String(PS[k]) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  // 「文理艺」只分 文科 / 理科 / 艺术；选了哪一个，再给一个「细分方向」：按大类分组，每组第一项是「这一大类（全部）」（艺术 2026-12-05、文理 2026-12-06；
  //   以前艺术的大类放在「文理艺」里（艺术 · 音乐……），12-06 起和文理一样放进「细分方向」）
  const trk = v2 ? `<select id="ps-track" aria-label="文理艺"><option value="">文理艺：全部</option>${['文科', '理科', '艺术'].map(v => `<option ${v === PS.track ? 'selected' : ''}>${v}</option>`).join('')}</select>` : '';
  const sub = !v2 ? '' : PS.track === '艺术' ? psSubSel(ART_ALL.map(([k, l]) => [k, l, artSubsOf(k).filter(w => artSubHas(w) || w === PS.sub), artCatHas(k)]))
    : wlTrk(PS.track) ? psSubSel(WL_CATS.map(([k, l, ws]) => { const have = wlHave(PS.track); return [k, l, ws.filter(w => !have || have.has(w) || w === PS.sub)]; })) : '';
  const visa = `<select id="ps-visa" aria-label="学生情况">${VISA_SIT.map(([v, l]) => `<option value="${v}" ${v === (PS.visa || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  x.f = sel('year', '年度') + sel('level', '类别') + (v2 ? '' : sel('field', '方向')) + sel('school_type', '学校类型') + sel('language', '授课语言') + trk + sub + visa;   // 「方向」只有旧版还有（旧版没有文理艺、细分方向）
  x.note = PROG ? `院校库${progSides() ? (PROG_SIDE === '院' ? '的大学院' : '的学部') : ''}一共 ${progUniq(progSide())} 个专业、${new Set(progSide().map(p => p.school)).size} 所学校。先搜、再看，打开就快。<button type="button" class="ps-link" data-act="ps-all">全部列出来 ›</button>` : '';
  return x;
}
// 「细分方向」下拉：groups＝[[大类代号, 大类名, [细分方向…]]…]（已经只留院校库里真有的）；每组第一项是「这一大类（全部）」（值写成 @大类代号）（2026-12-06）
function psSubSel(groups){
  const on = v => v ? 'selected' : '';
  const gs = groups.filter(([k, , ws, keep]) => ws.length || keep || PS.art === k);   // keep＝这一大类院校库里有专业（方向还没换成细分词的也算），没有细分词也要能选「这一大类（全部）」
  return `<select id="ps-sub" aria-label="细分方向"><option value="">细分方向：全部</option>${gs.map(([k, l, ws]) => `<optgroup label="${esc(l)}"><option value="@${k}" ${on(!PS.sub && PS.art === k)}>${esc(l)}（全部）</option>${ws.map(w => `<option ${on(w === PS.sub)}>${esc(w)}</option>`).join('')}</optgroup>`).join('')}</select>`;
}
function progStart(v2){
  const x = psParts(v2, true);
  return `<div class="ps-wrap" data-v2="${v2 ? 1 : ''}">${progSideBar()}<div class="ps-big"><input type="search" id="ps-q" value="${esc(PS.q)}" placeholder="${PROG_SIDE === '院' && progSides() ? progPh() : '搜学校、学部、学科（中日英文都行）'}" aria-label="搜院校库"><button class="btn pri" data-act="ps-go">搜索</button></div>
    <div class="ps-f">${x.f}</div><div class="ps-n" id="ps-n">${x.n}</div><div class="ps-prof">${x.prof}</div>
    <div class="ps-lab">${x.lab}</div><div class="ps-quick">${x.quick}</div>${typeof aimBox === 'function' ? aimBox() : ''}<div class="ps-note">${x.note}</div><div class="ps-chkbox">${progChkNote()}</div></div>`;
}
function psFill(all){   // 不重画整页，只把数字（all：连下拉的选项）换成新的——搜索框里正在打的字不受影响
  const w = document.querySelector('.ps-wrap'); if (!w) return;
  const x = psParts(!!w.dataset.v2, all), put = (q, h) => { const el = w.querySelector(q); if (el) el.innerHTML = h; };
  if (all) {   // 下拉框一个个换选项；正点开着的那个不动（换了会把展开的菜单关掉）
    const tmp = document.createElement('div'); tmp.innerHTML = x.f; let whole = false;
    psFill.skip = false;
    const su = tmp.querySelector('#ps-sub'), cu = w.querySelector('#ps-sub'), tk = w.querySelector('#ps-track');   // 选不选艺术：「细分方向」这一个下拉加上 / 拿掉，别的不动
    if (su && !cu && tk) tk.insertAdjacentElement('afterend', su.cloneNode(true)); else if (!su && cu) cu.remove();
    tmp.querySelectorAll('select').forEach(n => { const cur = w.querySelector('#' + n.id); if (!cur) whole = true; else if (cur !== document.activeElement) cur.innerHTML = n.innerHTML; else psFill.skip = true; });   // 跳过的那个：等它松开（focusout）再补
    const ids = new Set([...tmp.querySelectorAll('select')].map(n => n.id));
    if ([...w.querySelectorAll('.ps-f select')].some(n => !ids.has(n.id))) whole = true;   // 少了一个（不选艺术了，「细分方向」要拿掉）
    if (whole) { put('.ps-f', x.f); psFill.skip = false; }
    put('.ps-note', x.note);
  }
  put('#ps-n', x.n); put('.ps-prof', x.prof); put('.ps-lab', x.lab); put('.ps-quick', x.quick);
}
// 从搜索首页进到列表以后，列表上面那一行：怎么回搜索首页、现在是不是只列「常用入口」那一类
function progResBar(){
  if (!PROG) return '';
  const big = progBig(), chk = `<div class="ps-chkbox">${progChkNote()}</div>`; if (!big && !PF.quick) return chk;
  return chk + `<div class="ps-res">${big ? '<button type="button" class="ps-link" data-act="ps-back">‹ 回到搜索首页</button>' : ''}
    ${PF.quick ? `<span class="ps-chip">只列<b>${PS_QUICK[PF.quick] || ''}</b><button type="button" data-act="ps-quick-off" aria-label="不限这一条" title="不限这一条">×</button></span>` : ''}
    ${PROG_DEEP && !PROG_NOIDX ? '<span class="xs">关键词连要求、备注一起找</span>' : ''}</div>`;
}
const dS = d => !d ? '' : d.slice(0,4)===TODAY.slice(0,4) ? `${+d.slice(5,7)}/${+d.slice(8,10)}` : `${d.slice(2,4)}/${+d.slice(5,7)}/${+d.slice(8,10)}`;
const progName = p => [p.faculty, p.dept].filter(Boolean).join(' ');
// 这一轮过了没有：有出愿截止日看截止日；截止日没填的，看后面的日子（材料必着 / 考试 / 合格发表）过了没有——只知道「出愿已经开始」不能算截止（2026-11-25）
const roundOver = r => r.apply_end ? r.apply_end < TODAY : [r.docs_due, r.written_date, r.interview_date, r.result_date].some(d => d && d < TODAY);
// 下一轮：先看正在出愿的（截止最近的那一轮），没有就看最快开始出愿的；表里的轮次不一定按日期排，所以按日期挑，不按先后挑（2026-11-25）
function nextRound(p){
  const rs = progRs(p); if (!rs.length) return '';
  const live = rs.filter(r => !roundOver(r));
  if (!live.length) return '<span class="tag mute">本年度各轮已截止</span>';
  const by = f => (a, b) => f(a).localeCompare(f(b));
  const open = live.filter(roundOpen).sort(by(r => r.apply_end || '9999'))[0];
  if (open) return open.apply_end ? `<span class="tag seal">${esc(open.name||'')} 出愿中 · ${dS(open.apply_end)} 截止（还有 ${dBetween(TODAY, open.apply_end)} 天）</span>`
    : `<span class="tag seal">${esc(open.name||'')} 出愿中 · 截止日没填</span>`;
  const r = live.filter(r => r.apply_start || r.apply_end).sort(by(r => r.apply_start || r.apply_end))[0] || live[0];
  if (r.apply_start) return `<span class="tag warn">${esc(r.name||'')} · ${dS(r.apply_start)} 开始出愿</span>`;
  if (r.apply_end) return `<span class="tag warn">${esc(r.name||'')} · ${dS(r.apply_end)} 截止</span>`;
  return `<span class="tag mute">${esc(r.name||'')}</span>`;
}
const staleTag = p => { const v = pv(p, 'verified_on'); return v && dBetween(v, TODAY) > 180 ? '<span class="tag warn">超过半年没核验</span>' : ''; };

/* ───────── 页面 ───────── */
function pgSchools(){
  PROG_OLD = true; PF.track = ''; PF.art = ''; PF.sub = ''; PF.sort = '';   // 旧版没有「文理艺」按钮和排序：从新版切回来时，不能还留着看不见、清不掉的筛选（2026-11-25）
  const head =`<div class="ph"><h2>院校库</h2><span class="row"><a class="btn sm" href="院校库导入模板.xlsx" download>下载 Excel 模板</a>
    <label class="btn sm" for="prog-file">导入 Excel</label><input type="file" id="prog-file" accept=".xlsx,.csv" data-change="prog-import" hidden>${typeof resImportBtn === 'function' ? resImportBtn() : ''}${typeof prfImportBtn === 'function' ? prfImportBtn() : ''}
    <button class="btn pri" data-act="prog-new">＋ 添加专业</button></span></div>
  <div class="hint">一个专业一张卡片，点开看全部资料和各轮入试日期。学生的「大学与出愿」可以直接从这里带入。导入时，同年度、同学校、同学部学科的会更新，其他的新增。</div>`;
  if (typeof prfStat === 'function') prfStat();   // 教授库有多少位（读过的 10 分钟内不重读）
  const stLine = typeof prfStatLine === 'function' ? prfStatLine() : '';
  const gate = progGate(false); if (gate) return head + stLine + gate;   // 还没读进来：正在读 / 搜索首页
  const sel = (k, label) => `<select id="pf-${k}" aria-label="${label}"><option value="">${label}：全部</option>${pfOpts(k).map(x => `<option ${x===PF[k]?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
  return head + progResBar() + progSideBar() + stLine + `<div class="row"><input type="search" id="pf-q" placeholder="${progPh()}" value="${esc(PF.q)}" style="flex:1;min-width:200px">
    ${sel('year','年度')}${sel('level','类别')}${sel('field','方向')}${sel('school_type','学校类型')}${sel('language','授课语言')}${visaSel()}</div>
  <div id="pg-list">${progList()}</div>`;
}
// 搜索用的内容（简繁日汉字统一、带上学校的中文名 / 英文名 / 简称），算一次记住
const progHay = p => p._hay || (p._hay = fz([p.school, p.faculty, p.dept, p.field, p.region, ...Object.entries(p.info || {}).filter(([k]) => k !== 'school_ord').map(([, v]) => v),
  ...(p.rounds || []).flatMap(r => [r.name, ...Object.entries(r.info || {}).filter(([k]) => k !== 'r_visa' && k !== 'r_intake' && k !== 'r_url' && k !== 'r_url2').map(([, v]) => v)])].join(' ')) + ' ' + fzAliases(p.school + p.faculty));
/* 排列（2026-11-23）：学校按拼音（有中文校名用中文校名）；同一所学校里：类别（学部→大学院…）→ 校内分类 → 校内顺序 → 学部、学科名 → 年度新到旧。
   校内分类之间的先后：这一组里最小的「校内顺序」，用整个院校库算（筛选掉几个专业，组的位置也不变）；都没填顺序就按拼音，没分类的排最后。 */
const PROG_LV = ['学部', '大学院', '研究生', '专门学校'];
const progOrd = p => { const n = parseFloat(String(pv(p, 'school_ord')).replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))); return isFinite(n) ? n : Infinity; };
function progIdx(){   // 学校的排序名、各组的位置：整个院校库算一次，PROG 换了就重算
  const B = PROG;
  if (B._idx) return B._idx;
  const cn = {}, gr = {};
  B.forEach(p => { if (!cn[p.school] && pv(p, 'school_cn')) cn[p.school] = pv(p, 'school_cn');
    const g = [p.school, p.level, pv(p, 'school_group')].join('|'); gr[g] = Math.min(gr[g] ?? Infinity, progOrd(p)); });
  return (B._idx = {cn, gr});
}
const progSchoolKey = p => progIdx().cn[p.school] || p.school;
function progCmpIn(a, b){
  const lv = p => { const i = PROG_LV.indexOf(p.level); return i < 0 ? 9 : i; }, ga = pv(a, 'school_group'), gb = pv(b, 'school_group');
  const gr = p => progIdx().gr[[p.school, p.level, pv(p, 'school_group')].join('|')];
  return (lv(a) - lv(b)) || (ga === gb ? 0 : !ga ? 1 : !gb ? -1 : (gr(a) - gr(b)) || pyCmp(ga, gb))
    || ((progOrd(a) - progOrd(b)) || 0) || pyCmp(a.faculty || '', b.faculty || '') || pyCmp(a.dept || '', b.dept || '') || (b.year - a.year);
}
const progCmpAll = (a, b) => pyCmp(progSchoolKey(a), progSchoolKey(b)) || (a.school < b.school ? -1 : a.school > b.school ? 1 : 0) || progCmpIn(a, b);
// 筛选用的值：「方向」可能写了两个（「机械、工学」），拆开算，选「工学」也能筛出来
// 授课语言：各轮不一样的写成「【某某选拔】英语」一行一轮（2026-12-31），筛的时候只要有一轮是就算
const pfVals = (p, k) => k === 'language' ? [...new Set(String(pv(p, k)).split('\n').map(s => s.replace(/^【[^】]*】/, '').trim()))] : k === 'field' ? String(pv(p, k)).split(/[、,，\/／]/).map(s => s.trim()).filter(Boolean) : [String(pv(p, k))];
const pfOpts = (k, src) => [...new Set((src || (typeof AIM !== 'undefined' && AIM.on ? PROG || [] : progSide())).flatMap(p => pfVals(p, k)).filter(Boolean))].sort(k === 'field' ? pyCmp : undefined);
// 艺术（2026-11-25）：「文理艺」按考试方式分；学的是艺术类内容的（「方向」里写了设计、美术、音乐……），考试按文科 / 理科考，点「艺术」也查得出来
const ART_FIELD = /艺术|美术|设计|动画|漫画|游戏|影像|电影|写真|摄影|音乐|表演|戏剧|舞蹈|服装|时装|工艺|插画|书法|声优|造形/;
// 2026-12-05：「方向」里写的是细分方向（演奏、绘画、广播……）的，按整个词认是不是艺术；媒体传播、信息技术、建筑（工学部考理科的）不算。
//   写明了不是艺术内容的（媒体传播、信息技术、放射技术、历史……，而且没有别的艺术方向）：考试就算按艺术类考，「艺术」也不收（任务54 高 3）
// 2026-12-06：文科、理科专业的「方向」也换成了细分方向（75 个词分 8 大类，参照文部科学省「学校基本調査」的学科分类；院校库数据 2026-12-05_文理细分方向）。
//   院校库「文科」「理科」下面按它再分（大类 → 细分方向）；AI 找学校也按它找。小程序 plan-draft 的 M_SUB＝ART_SUBS＋WL_SUBS，改的话两边一起改。
//   建筑、媒体传播、信息技术两边都有（艺术那边是「名字像艺术、其实不是创作类」）
const WL_CATS = [
  ['hum', '人文', ['日本文学', '日语', '英语', '外语', '语言学', '文学', '历史', '考古', '哲学', '宗教', '文化研究', '地理']],
  ['edu', '教育·心理·体育', ['教育学', '学校教育', '幼儿保育', '特殊教育', '心理学', '体育']],
  ['soc', '社会科学', ['法学', '政治学', '国际关系', '国际学', '经济学', '经营学', '商学', '会计金融', '社会学', '社会福祉', '媒体传播', '观光', '公共政策', '综合教养']],
  ['info', '信息·环境·生活', ['信息技术', '数据科学', '环境', '家政']],
  ['sci', '理学', ['数学', '物理', '化学', '生物', '地球科学']],
  ['eng', '工学', ['机械', '电气电子', '土木', '建筑', '材料', '应用化学', '生物工程', '航空宇宙', '船舶海洋', '能源', '管理工程', '医疗工程', '城市规划']],
  ['agr', '农学', ['农学', '农业经济', '林学', '水产', '兽医', '动物科学', '食品']],
  ['med', '医疗保健', ['医学', '齿学', '药学', '看护', '理学疗法', '作业疗法', '言语听觉', '临床检验', '放射技术', '临床工学', '急救', '柔整针灸', '营养', '健康科学']],
];
const WL_SUBS = WL_CATS.flatMap(c => c[2]);
const isWlKey = k => WL_CATS.some(c => c[0] === k);
const wlLabel = k => (WL_CATS.find(c => c[0] === k) || ['', ''])[1];
const wlCatsOfWord = w => WL_CATS.filter(c => c[2].includes(w)).map(c => c[0]);   // 这个细分方向属于文理的哪个大类
const wlTrk = t => t === '文科' || t === '理科';
function wlCats(p){ if (p._wc) return p._wc; const t = pfVals(p, 'field'); return (p._wc = WL_CATS.filter(c => c[2].some(w => t.includes(w))).map(c => c[0])); }   // 这个专业沾文理的哪几个大类（算一次记住）
// 某个文理艺下面，院校库里真有专业标了的细分方向（按院校库这一版记住）
const wlHave = t => { if (!PROG) return null; const B = progSide(), m = B._wlh || (B._wlh = {}); return m[t] || (m[t] = new Set(B.filter(p => trkHit(p, t)).flatMap(p => pfVals(p, 'field')))); };
//   写明了不是艺术内容的：方向只标了文理的细分方向（法学、心理学、历史、放射技术……；建筑除外），考试就算按艺术类考，「艺术」也不收（任务54 高 3；2026-12-06 扩到整张文理词表）
const ART_NOT_CREATIVE = ['建筑', '媒体传播', '信息技术'], NONART_MARK = [...new Set(['语言教育', ...WL_SUBS.filter(w => w !== '建筑')])];
const artTok = t => ART_FIELD.test(t) || (ART_SUBS.includes(t) && !ART_NOT_CREATIVE.includes(t));
const nonArtByField = p => { const t = pfVals(p, 'field'); return t.length > 0 && t.some(x => NONART_MARK.includes(x)) && !t.some(artTok); };
const artByField = p => pv(p, 'track') !== '艺术' && pfVals(p, 'field').some(artTok);
/* 艺术再往下分（2026-12-02）：美术 / 设计工艺 / 动漫游戏 / 影像电影 / 音乐 / 表演舞台 / 其他。
   看两样：「方向」里写的词，和学部学科名里的字（映画、アニメ、音楽……）。一个专业可以同时算两类（比如「电影、影像」「教育、音乐」「设计、媒体」）。
   库里「方向」写的是细的（电影 5 个、影像 20 个、媒体 20 个……各写各的），以前搜「电影」只出 5 个；按大类找才是「拍片子的专业都在哪」。 */
const ART_CATS = [
  ['fine', '美术', ['纯艺术', '美术', '书法', '造形', '绘画', '雕塑', '版画', '油画', '日本画', '综合美术', '艺术学'], /美術|絵画|彫刻|日本画|油画|洋画|版画|書道|ファインアート/],
  ['design', '设计工艺', ['设计', '平面设计', '产品设计', '室内设计', '空间设计', '生活设计', '媒体设计', '服装', '工艺', '建筑', '陶艺', '纺织', '视觉设计', '信息设计'], /デザイン|ファッション|服飾|工芸|建築|インテリア|テキスタイル/],
  ['anime', '动漫游戏', ['动画', '漫画', '游戏', '插画', 'CG'], /アニメ|マンガ|漫画|ゲーム|イラスト|キャラクター/],
  ['film', '影像电影', ['电影', '影像', '写真', '媒体', '传媒', '摄影', '广播', '媒体艺术'], /映画|映像|放送|写真|フィルム/],
  ['music', '音乐', ['音乐', '演奏', '声乐', '作曲', '音乐学', '音响', '流行音乐'], /音楽|声楽|器楽|作曲|ピアノ|ミュージック/],
  ['stage', '表演舞台', ['表演', '戏剧', '舞蹈', '声优', '舞台技术'], /演劇|舞台|ダンス|舞踊|俳優|声優|ミュージカル/],
];
const ART_ALL = [...ART_CATS.map(c => [c[0], c[1]]), ['other', '其他']];
// 2026-12-05：艺术类专业的「方向」换成了细分方向（Codex 按学校官网标的，院校库数据 2026-12-05_艺术细分方向）。
//   AI 找学校按这张表找「对口」「相近」的专业；小程序 plan-draft 的 M_SUB 是同一张表，改的话两边一起改。媒体传播、信息技术＝名字像艺术、其实不是创作类
const ART_SUBS = ['绘画', '雕塑', '书法', '综合美术', '艺术学', '视觉设计', '产品设计', '空间设计', '建筑', '服装', '纺织', '工艺', '信息设计', '动画', '漫画', '插画', '游戏', 'CG', '写真', '电影', '影像', '广播', '媒体艺术', '演奏', '声乐', '作曲', '音乐学', '音响', '流行音乐', '戏剧', '舞蹈', '声优', '舞台技术', '文艺创作', '艺术管理', '艺术教育', '媒体传播', '信息技术'];
const MAJOR_SUBS = [...new Set([...ART_SUBS, ...WL_SUBS])];   // 艺术＋文理全部的细分方向（AI 找学校的「要学的专业」从这里挑）
const artSubCats = w => ART_CATS.filter(c => c[2].includes(w)).map(c => c[0]);   // 这个细分方向属于哪个大类
// 院校库「艺术」菜单再往下的细分方向（2026-12-05）：某一大类下面有哪些（其他＝文艺创作、艺术管理、艺术教育；媒体传播、信息技术不是创作类，不列）
const artSubsOf = k => k === 'other' ? ART_SUBS.filter(s => !artSubCats(s).length && !ART_NOT_CREATIVE.includes(s)) : ART_SUBS.filter(s => artSubCats(s).includes(k));
const artCatHas = k => { if (!PROG) return true; const B = progSide(), m = B._acs || (B._acs = new Set(B.filter(isArt).flatMap(artCats))); return m.has(k); };   // 院校库里有这一大类的艺术专业
const artSubHas = s => { if (!PROG) return true; const B = progSide(), m = B._subs || (B._subs = new Set(B.filter(isArt).flatMap(p => pfVals(p, 'field')))); return m.has(s); };   // 院校库里真有标了它的艺术专业
// 细分方向的别的叫法（中文、日文）：「不要映画」和「不要电影」一样，只去掉标了电影的（任务55 高 2）。
//   只放真正同义的叫法；比细分方向更窄的（油画、日本画、陶艺、インテリア……）不放——「不要油画」不能把整个绘画都去掉，那种词按学科名去掉（任务56）
const ART_SUB_ALIAS = {电影: ['映画', 'フィルム'], 写真: ['摄影', 'フォト', 'フォトグラフィー', '照片'], 影像: ['映像', '视频'], 动画: ['アニメ', 'アニメーション'], 漫画: ['マンガ', 'コミック'],
  插画: ['イラスト', '插图'], 游戏: ['ゲーム'], 广播: ['放送'], 媒体艺术: ['メディアアート', 'メディア芸術'], 服装: ['ファッション', '服飾', '时装'], 声优: ['声優'],
  戏剧: ['演劇'], 舞蹈: ['ダンス', '舞踊'], 演奏: ['器楽', '器乐'], 声乐: ['声楽'], 绘画: ['絵画'], 雕塑: ['彫刻'], 书法: ['書道'],
  视觉设计: ['グラフィックデザイン', '平面设计'], 产品设计: ['プロダクトデザイン', '工业设计'], 空间设计: ['空間デザイン'], 纺织: ['テキスタイル']};
// 说的是整个艺术大类（不要美术、不要设计……）：这种才按大类去掉。大类的名字（影像电影、设计工艺……）也直接认（任务57 中）
const ART_CAT_WORDS = ['美术', '设计', '设计工艺', '动漫', '动漫游戏', '影像电影', '音乐', '表演', '表演舞台', '艺术'];
const artCatOfLabel = w => { const x = fz(String(w || '').trim()); return (ART_CATS.find(c => fz(c[1]) === x) || [''])[0] || artCatOfWord(w); };
// 比细分方向更窄的词，学科名里常见的日文写法（「不要油画」也要去掉「油絵専攻」）（任务57 高）
const ART_NARROW_ALIAS = {油画: ['油絵', '油彩', '洋画'],陶艺: ['陶芸', '陶磁'], 漆艺: ['漆芸'], 玻璃: ['ガラス'], 室内设计: ['インテリア'], 染织: ['染織'], 首饰: ['ジュエリー'], 珠宝: ['ジュエリー'], 金工: ['メタル'], 版画: [], 日本画: [], 水彩: []};
const artNarrowWords = w => [w, ...(ART_NARROW_ALIAS[String(w || '').trim()] || [])];
const artSubOfWord = w => { const x = fz(String(w || '').trim()); if (!x) return ''; return ART_SUBS.find(s => fz(s) === x || (ART_SUB_ALIAS[s] || []).some(a => fz(a) === x)) || ''; };
const artLabel = k => (ART_ALL.find(c => c[0] === k) || ['', ''])[1];
const isArt = p => (pv(p, 'track') === '艺术' && !nonArtByField(p)) || artByField(p);
function artCats(p){   // 这个专业算哪几类（算一次记住）
  if (p._ac) return p._ac;
  const toks = pfVals(p, 'field'), name = (p.faculty || '') + ' ' + (p.dept || ''), out = [];
  ART_CATS.forEach(([k, , words, re]) => { if (toks.some(t => words.includes(t)) || re.test(name)) out.push(k); });
  const os = artCats.os || (artCats.os = new Set(artSubsOf('other')));   // 「其他」那几个细分方向，算一次记住（任务62 低）
  if (out.length && toks.some(t => os.has(t))) out.push('other');   // 标了文艺创作、艺术管理、艺术教育的，同时也算「其他」（「其他全部」不能比它下面的「艺术管理」还少）（任务61 高）
  return (p._ac = out.length ? out : ['other']);
}
// 搜的词正好是一类艺术方向的叫法（电影、音乐、动漫……）：算是哪一类
const ART_WORDS = {fine: ['美术', '纯艺术', '绘画', '油画', '雕塑'], design: ['设计', '工艺', '服装'], anime: ['动画', '漫画', '游戏', '动漫', '插画'], film: ['电影', '影像', '映画', '映像', '导演', '编导', '摄影', '写真'], music: ['音乐', '音楽'], stage: ['表演', '戏剧', '舞蹈', '声优', '舞台']};
const artCatOfWord = q => { const w = fz(String(q || '').trim()); return w ? (Object.entries(ART_WORDS).find(([, ws]) => ws.some(x => fz(x) === w)) || [''])[0] : ''; };
const trkHit = (p, t) => !t || (t === '艺术' ? isArt(p) : pv(p, 'track') === t || (pv(p, 'track') === '文理皆可' && (t === '文科' || t === '理科')));   // 文理艺：选文科、理科时「文理皆可」两边都算
const progFiltered = () => progMatch(PF);
// 不分学校块、一张张平铺的时候（按截止日排、旧版）：一次先画 400 张，下面给「再显示后面的」；换了条件、排序就从头来（近四千张一起画，旧一点的手机要卡好几秒）
const PG_STEP = 400;
function progCap(total){
  const sig = PROG_SIDE + PS_KEYS.map(k => PF[k] || '').join('|') + '|' + (PF.quick || '') + '|' + (PF.sort || '');
  if (progCap.sig !== sig) { progCap.sig = sig; progCap.n = PG_STEP; }
  return Math.min(total, progCap.n);
}
const progMore = (shown, total) => total > shown ? `<div class="pg-more"><button type="button" class="btn" data-act="pg-more">再显示后面的 ${Math.min(PG_STEP, total - shown)} 个（还有 ${total - shown} 个没列出来）</button></div>` : '';
// 每个专业有几位学生在报：先把出愿目标数一遍记着（以前每张卡片都把全部目标扫一遍）
function progUsed(id){
  const T = DB.targets || [];
  if (progUsed.t !== T) { progUsed.t = T; progUsed.m = new Map(); T.forEach(t => { if (t.program_id) progUsed.m.set(t.program_id, (progUsed.m.get(t.program_id) || 0) + 1); }); }
  return progUsed.m.get(id) || 0;
}
function progList(){
  if (PROG_DRAWN !== PROG_GEN) { PROG_DRAWN = PROG_GEN; setTimeout(progChkPaint, 0); }   // 记下列表是按哪一版画的（「有更新」的提示看这个）
  if (typeof v2ProgList === 'function' && document.body.classList.contains('v2')) return v2ProgList();   // 新版：按学校分块、可切换排序（v2d.js）
  if (!PROG.length) return `<div class="card empty">院校库还是空的。点右上角「下载 Excel 模板」，填好后「导入 Excel」；也可以「添加专业」一个个录。</div>`;
  progCap(0);   // 先对一下条件、排序变没变（变了就回到先画 400 张）
  const list = progFiltered();
  if (!list.length) return progProfs() + `<div class="card empty">${progNone()}</div>`;
  if (PF.quick && typeof v2ScDue === 'function') list.sort((a, b) => v2ScDue(a).localeCompare(v2ScDue(b)) || progCmpAll(a, b));   // 点了「快截止的」「出愿中的」：最急的排前面
  return progProfs() + `<div class="muted xs" style="margin:2px 0 6px">${progCountTxt(list)}${PF.quick ? ' · 按下一次出愿截止日，从近到远' : ''}${progDeepMore()}</div>` + list.slice(0, progCap(list.length)).map(progCard).join('') + progMore(progCap(list.length), list.length);
}
const SHOWN_IN_HEAD = ['year','level','track','field','school','school_cn','school_en','region','school_group','faculty','dept','school_ord','school_type','intake','campus','url','url2'];
/* 2026-11-25 全面检查：院校库到了 3,900 个专业、7,300 轮以后，每张卡片连里面的表格一起画，整页有 38 万个格子、13MB，每敲一个字要卡 1 秒多。
   改成：卡片先只画标题那一行，点开的时候才画里面（各轮日期、全部资料、编辑 / 删除按钮）。卡片上记着专业编号 data-pid。 */
function progCard(p, o = {}){   // o.inSchool：放在新版「学校块」里，校名、国公私、地区在块头上，卡片不再重复
  const used = progUsed(p.id), its = progIntakes(p);
  const itTag = its.length > 1 ? ' · ' + esc(its.join(' / ')) + '入学' : its[0] && its[0] !== '4月' ? ' · ' + esc(its[0]) + '入学' : '';
  return `<details class="card pg-card" data-pid="${p.id}"><summary><div class="row">${o.inSchool ? `<b class="pg-prog">${esc((o.noFac && p.dept) || progName(p) || '（没填学部学科）')}</b>` : `<b class="pg-school" title="${esc([pv(p,'school_cn'), pv(p,'school_en')].filter(Boolean).join(' / '))}">${esc(p.school)}</b>${pv(p,'school_group')?`<span class="muted">${esc(pv(p,'school_group'))}</span>`:''}<span>${esc(progName(p))}</span>`}
      <span class="tag mute">${p.year}${itTag}</span><span class="tag blue">${esc(p.level)}</span>${pv(p,'track')?`<span class="tag trk trk-${{'文科':'w','理科':'l','艺术':'y','文理皆可':'wl'}[pv(p,'track')]||'x'}">${esc(pv(p,'track'))}</span>`:''}${artByField(p)?`<span class="tag trk trk-y" title="考试按${esc(pv(p,'track')||'文科 / 理科')}考，学的是艺术类内容（设计、美术、音乐等）">艺术</span>`:''}${p.field?`<span class="tag gold">${esc(p.field)}</span>`:''}
      ${!o.inSchool && pv(p,'school_type')?`<span class="tag mute">${esc(pv(p,'school_type'))}</span>`:''}${!o.inSchool && p.region?`<span class="tag mute">${esc(p.region)}</span>`:''}
      ${used?`<span class="tag ok">${used} 位学生在报</span>`:''}${staleTag(p)}<span style="margin-left:auto">${nextRound(p)}</span></div></summary></details>`;
}
function progBody(p){
  const rs = p.rounds || [], rExtra = SF_R.filter(f => !f.core), mixIt = progIntakes(p).length > 1;
  const groups = P_GROUPS.map(g => {
    const items = SF_P.filter(f => f.g === g && !SHOWN_IN_HEAD.includes(f.k) && pv(p, f.k));
    return items.length ? `<div class="pg-grp"><div class="pg-gt">${g}</div><dl class="kv small">${items.map(f => `<dt>${f.l}</dt><dd style="white-space:pre-wrap">${mixHtml(p, pv(p, f.k))}</dd>`).join('')}</dl></div>` : '';   // 2026-12-09：按轮次分开写的（【Ⅰ期】…），轮次名加粗（mixHtml）
  }).join('');
  return `<div class="pg-body" style="display:flex;flex-direction:column;gap:10px;margin-top:8px">
      ${rs.length ? `<div class="tw"><table class="rt"><thead><tr><th>入试</th><th>出愿</th><th>材料必着</th><th>一次发表</th><th>笔试</th><th>面试</th><th>合格发表</th><th>手续截止</th><th>考试内容</th></tr></thead><tbody>
        ${rs.map(r => { const no = PF.visa && !visaOk(r, PF.visa), vt = visaTags(p, r), unk = no && !rv(r, 'r_visa');
          return `<tr class="${(r.apply_end||'9999') < TODAY ? 'muted' : ''}${no ? ' rt-no' : ''}"${no ? ` title="${unk ? '这一轮学校没写清没有留学签证能不能考，要问学校' : '按上面选的学生情况，这一轮考不了'}"` : ''}><td><b>${esc(r.name||'')}</b>${mixIt && roundIntake(p, r) ? ` <span class="tag mute">${esc(roundIntake(p, r))}入学</span>` : ''}${rv(r,'r_mode')?`<div class="xs">${esc(rv(r,'r_mode'))}${rv(r,'r_place')?' · '+esc(rv(r,'r_place')):''}</div>`:''}${vt ? `<div class="vz-row">${vt}</div>` : ''}${rLinks(r)}</td>
          <td class="num">${dS(r.apply_start)}${r.apply_start||r.apply_end?'–':''}${dS(r.apply_end)}</td><td class="num">${dS(r.docs_due)}</td><td class="num">${dS(r.first_result)}</td><td class="num">${dS(r.written_date)}</td><td class="num">${dS(r.interview_date)}</td><td class="num">${dS(r.result_date)}</td><td class="num">${dS(r.procedure_due)}</td>
          <td class="xs">${esc(rv(r,'content'))}${rExtra.filter(f => !['r_mode','r_place','content','r_visa','r_intake','r_url','r_url2'].includes(f.k) && rv(r, f.k)).map(f => `<div class="muted">${esc(rv(r, f.k))}</div>`).join('')}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<div class="muted small">还没有填入试日期</div>'}
      ${isGrad(p) ? (typeof prfSlot === 'function' ? prfSlot({school: p.school, faculty: p.faculty || '', dept: p.dept || ''}, {mode: 'dept', pid: p.id}) : '') : typeof resSlot === 'function' ? resSlot(p) : ''}
      ${pv(p,'campus')?`<div class="small" style="white-space:pre-wrap"><span class="muted">校区：</span>${mixHtml(p, pv(p,'campus'))}</div>`:''}
      <div class="pg-grps">${groups}</div>
      <div class="row">${webUrl(p,'url')?`<a class="btn sm" href="${esc(webUrl(p,'url'))}" target="_blank" rel="noopener">官方入试页面</a>`:''}${webUrl(p,'url2')?`<a class="btn sm" href="${esc(webUrl(p,'url2'))}" target="_blank" rel="noopener">募集要项 PDF</a>`:''}${rs.some(r => rLinks(r)) ? `<span class="muted xs" id="pg-linknote">${webUrl(p,'url') && webUrl(p,'url2') ? '有的轮次用的是另一个页面 / 另一份要项，链接在上面那一轮的名称下面' : '官方页面 / 要项 PDF 有的是按轮次给的，链接在上面各轮的名称下面；名称下面没有链接的那一轮，表里没填'}</span>` : ''}
        <span class="muted xs">${p.updated_by?`${esc(p.updated_by)} ${String(p.updated_at||'').slice(0,10)} 更新`:''}</span>
        <span style="margin-left:auto" class="row"><button class="btn sm" data-act="prog-edit" data-v="${p.id}">编辑</button><button class="btn sm danger" data-act="prog-del" data-v="${p.id}">删除</button></span></div>
    </div>`;
}
// 点开卡片时才画里面：点标题那一下先画好（键盘回车也是点），程序直接把卡片打开的（toggle）也补上。
// 2026-12-01：列表上只有短资料——点开的时候才去取这个专业的完整资料（同一所学校的一起取：接着点同校别的专业不用再等）
async function progFill(el, again){   // again＝人自己点的（点开卡片、点「再读一次」）：上次没读出来的话再试一次；程序补画的那一下不重试
  if (!el || el.dataset.loading) return;
  const id = el.dataset.pid, body = el.querySelector(':scope > .pg-body');
  if (again) progStale();   // 人在这一页上一直点着用：顺便看一下目录是不是放久了
  if (body) {   // 已经画过：人重新点开，而这份资料是 10 分钟以前取的、或者画完以后院校库重读过 → 换成最新的；否则不动
    if (!again || PROG_NOIDX || (Date.now() - (+body.dataset.at || 0) <= PROG_TTL && +body.dataset.gen === PROG_GEN)) return;
    body.remove(); if (!PROG_DEEP) { PFULL.delete(id); PFULL_AT.delete(id); }
  }
  if (!again && el.querySelector(':scope > .pg-wait')) return;
  el.querySelector(':scope > .pg-wait')?.remove();
  if (PFULL.has(id) && progOld(id) && !PROG_DEEP) { PFULL.delete(id); PFULL_AT.delete(id); }   // 放久了：重新取（别的教务可能刚改过）
  if (!PFULL.has(id)) {
    el.dataset.loading = '1'; el.insertAdjacentHTML('beforeend', '<div class="pg-wait muted small">正在读这个专业的资料…</div>');
    let bad = '';
    try { const me = (PROG || []).find(x => x.id === id); await progNeed([id, ...(me ? PROG.filter(x => x.school === me.school).map(x => x.id).slice(0, 150) : [])]); }
    catch (e) { bad = (e && e.message) || '读不出来'; }
    delete el.dataset.loading; el.querySelector(':scope > .pg-wait')?.remove();
    if (!el.isConnected) return;   // 等的时候列表重画过了：新的那张卡片再点开时，资料已经在手里
    if (bad) { el.insertAdjacentHTML('beforeend', `<div class="pg-wait small">资料没读出来（${esc(bad)}）。<button type="button" class="ps-link" data-act="pg-retry">再读一次</button></div>`); return; }
    if (!PFULL.has(id)) { el.insertAdjacentHTML('beforeend', '<div class="pg-wait small">这个专业刚刚被删掉了，刷新一下页面就不会再列出来</div>'); return; }
  }
  if (el.querySelector(':scope > .pg-body')) return;
  progBodyPut(el, id);
}
function progBodyPut(el, id){   // 把卡片里面画上（已经有的换掉），记下这份资料是什么时候取的
  el.querySelector(':scope > .pg-body')?.remove();
  el.insertAdjacentHTML('beforeend', progBody(PFULL.get(id))); if (typeof labelTables === 'function') labelTables();
  const nb = el.querySelector(':scope > .pg-body'); if (nb) { nb.dataset.at = PFULL_AT.get(id) || PROG_AT; nb.dataset.gen = PROG_GEN; }
  if (typeof resFill === 'function') resFill(el);   // 往年入试结果（results.js）：画好以后去取
}
document.addEventListener('click', e => { const s = e.target.closest?.('.pg-card > summary'); if (s && !s.parentElement.open) progFill(s.parentElement, true); }, true);
document.addEventListener('toggle', e => { if (e.target.matches?.('.pg-card') && e.target.open) progFill(e.target); }, true);

/* ───────── 添加 / 编辑 ───────── */
function sfInput(f, val, cls){
  if (f.k === 'note' || f.k === 'r_note') f = {...f, l: f.l + '（学生、家长、外部链接看得到；内部的事写在「内部备注」）'};   // 从第 89 步起是公开的
  const id = cls ? '' : `id="pg-${f.k}"`, c = cls ? `class="${cls}-${f.k}"` : '';
  const ph = f.h ? `placeholder="${esc(f.h)}"` : '';
  // 2026-12-09：按轮次分开写的内容（【Ⅰ期】…换行【Ⅱ期】…）带着换行——单行框、下拉框装不下换行，这时一律用多行框，保存以后换行还在
  if (f.t !== 'date' && String(val || '').includes('\n')) return `<label class="field"><span>${f.l}</span><textarea ${id} ${c} style="min-height:48px">${esc(val)}</textarea></label>`;
  if (f.t === 'select') return `<label class="field"><span>${f.l}</span><select ${id} ${c}><option value="">—</option>${f.o.map(o => `<option ${o===val?'selected':''}>${esc(o)}</option>`).join('')}${val && !f.o.includes(val) ? `<option selected>${esc(val)}</option>` : ''}</select></label>`;
  if (f.t === 'date') return `<label class="field"><span>${f.l}</span><input type="date" ${id} ${c} value="${esc(val||'')}"></label>`;
  if (f.t === 'area') return `<label class="field"><span>${f.l}</span><textarea ${id} ${c} style="min-height:48px" ${ph}>${esc(val||'')}</textarea></label>`;
  if (f.k === 'school_group') return `<label class="field"><span>${f.l}</span><input type="text" ${id} ${c} value="${esc(val??'')}" ${ph} list="dl-sgrp"><datalist id="dl-sgrp">${[...new Set((PROG || []).map(p => pv(p, 'school_group')).filter(Boolean))].sort(pyCmp).map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`;
  return `<label class="field"><span>${f.l}</span><input type="text" ${id} ${c} value="${esc(val??'')}" ${f.k === 'school_ord' ? 'inputmode="decimal"' : ''} ${ph}></label>`;
}
function progForm(p){
  p = p || {year: (+TODAY.slice(0,4) + (TODAY.slice(5,7) >= '04' ? 1 : 0)), level: PROG_SIDE === '院' && progSides() ? '大学院' : '学部', info:{}, rounds:[{}]};
  const block = g => { const fs = SF_P.filter(f => f.g === g); return `<b class="small">${g}</b><div class="fields pg-fields">${fs.map(f => sfInput(f, pv(p, f.k))).join('')}</div>`; };
  openModal(`${mHead(p.id ? '编辑专业' : '添加专业')}
  ${block('基本信息')}
  <b class="small">入试轮次 <span class="muted xs" style="font-weight:400">每一期各一块，日期没公布可以先空着</span></b>
  <div id="pg-rounds" style="display:flex;flex-direction:column;gap:8px">${(p.rounds||[]).map((r,i) => `<div class="card small pg-round" data-i="${i}" data-id="${r.id||''}">
    <div class="row"><input type="text" class="pr-name" value="${esc(r.name||'')}" placeholder="入试名称，例：留学生選抜 I期" style="flex:1"><button class="btn sm danger" data-act="pr-del" data-v="${i}">删掉这一轮</button></div>
    <div class="fields pg-fields">${SF_R.filter(f => f.k !== 'name').map(f => sfInput(f, rv(r, f.k), 'pr')).join('')}</div></div>`).join('')}</div>
  <div><button class="btn sm" data-act="pr-add">＋ 加一轮</button></div>
  ${P_GROUPS.filter(g => g !== '基本信息').map(block).join('')}
  <div class="row"><button class="btn pri" data-act="prog-save" data-v="${p.id||''}" data-ver="${esc(p.updated_at||'')}">保存</button></div>`, 'xl');
}
function progCollect(){
  const d = {info:{}};
  SF_P.forEach(f => { const el = document.getElementById('pg-'+f.k); if (!el) return; const v = el.value.trim(); if (f.core) d[f.k] = v; else if (v) d.info[f.k] = v; });
  d.rounds = [...document.querySelectorAll('.pg-round')].map(el => {
    const r = {info:{}};
    SF_R.forEach(f => { const x = el.querySelector('.pr-'+f.k); if (!x) return; const v = x.value.trim(); if (f.core) r[f.k] = v; else if (v) r.info[f.k] = v; });
    if (el.dataset.id) r.id = el.dataset.id;
    return r;
  });
  return d;
}

/* ───────── 学生「大学与出愿」：从院校库选 ───────── */
let TG_DRAFT = null;
async function progPicker(sid, tid){
  const mine = TG_DRAFT = {sid, tid, d: tgCollect()}, formEl = document.getElementById('tg-school');
  // 2026-12-01：以前先把整个院校库读进来；现在只读目录，输字再找，点了某一轮才取那个专业的完整资料
  try { await progLoad(); } catch(e) { toast('院校库没读出来：' + e.message, true); return; }
  if (TG_DRAFT !== mine || !formEl || document.getElementById('tg-school') !== formEl) return;   // 等目录的时候原来那张表单已经关了 / 换成了另一张：不再弹出来
  openModal(`${mHead('从院校库选')}
  <input type="search" id="pk-q" placeholder="搜学校、学部、学科（中文、日文、英文都行）">
  <div class="muted xs">点某一轮，就把这一轮的日期和要求带进出愿目标；带进去以后还可以改。</div>
  <div id="pk-list" style="display:flex;flex-direction:column;gap:6px">${pkList('')}</div>
  <div class="row"><button class="btn sm" data-act="pk-back">返回</button></div>`, true);
}
function pkList(q){
  const src = PROG || []; if (!src.length) return '<div class="empty">院校库还是空的，先到左侧「院校库」导入</div>';
  const g = ((TG_DRAFT && stu(TG_DRAFT.sid)) || {}).grad === true, off = p => isGrad(p) === g ? 0 : 1;   // 大学院的学生先列大学院，学部的学生先列学部
  const hit = src.filter(p => fzHit(q || '', progHay(p))).sort((a, b) => off(a) - off(b) || progCmpAll(a, b)), show = hit.slice(0, 60);
  return (show.length ? show.map(p => `<div class="card small pk-item">
    <div class="row"><b>${esc(p.school)}</b><span>${esc(progName(p))}</span><span class="tag mute">${p.year}</span>${isGrad(p) ? `<span class="tag blue">${esc(p.level)}</span>` : ''}${p.field?`<span class="tag gold">${esc(p.field)}</span>`:''}</div>
    <div class="row" style="margin-top:4px">${(p.rounds||[]).length ? p.rounds.map(r => `<button class="btn sm" data-act="pk-pick" data-v="${p.id}|${r.id}">${esc(r.name||'（未命名）')}${r.apply_end?` · ${dS(r.apply_end)} 截止`:''}</button>`).join('') : `<button class="btn sm" data-act="pk-pick" data-v="${p.id}|">带入（还没有轮次）</button>`}</div></div>`).join('') : '<div class="empty">没有找到，换个说法试试</div>')
    + (hit.length > show.length ? `<div class="muted xs">符合的还有 ${hit.length - show.length} 个没列出来，再多输几个字就能找到</div>` : '');
}
function tgCollect(){
  const g = id => document.getElementById(id)?.value ?? '';
  const d = {tier:g('tg-tier'), seq:g('tg-seq'), school:g('tg-school'), exam_way:g('tg-way'), requirement:g('tg-req'), score_req:g('tg-score'), status:g('tg-status'), result:g('tg-result'), doc_status:g('tg-doc'), next_step:g('tg-next'), program_id:g('tg-pid'), round_id:g('tg-rid')};
  DATE_KEYS.forEach(([k]) => d[k] = g('tg-'+k));
  const xi = tgExamInfo(); if (xi) d.exam_info = xi;   // 考试时间、备注（去院校库选完回来还在）
  d.updated_at = g('tg-ver');   // 打开窗口时这所学校的「最后改动时间」（第 46 步：保存时对不上就不保存）
  return d;
}

/* ───────── Excel / CSV 读取 ───────── */
let XLSX_1904 = false;   // 这份 Excel 用的是不是「1904 日期系统」（老的 Mac 版 Excel）：是的话日期数字要多加 1462 天
let XLSX_MAX = 60 * 1024 * 1024;   // 一张表（或共享文字）展开后的上限
// 读表之前先说一声（大一点的表要读好几秒，这段时间页面不动）：先让提示画出来再开始读
async function importBusy(file){
  if (!file || file.size < 300 * 1024) return;
  toast('正在读表…文件大的话要等一会儿，请先不要关页面', false, 60000); document.body.classList.add('busy');
  await new Promise(r => setTimeout(r, 60));
}
const importIdle = () => { document.body.classList.remove('busy'); const r = document.getElementById('toast-root'); if (r && /正在读表/.test(r.textContent)) { clearTimeout(toast.t); r.innerHTML = ''; } };
async function readXlsx(buf, want, only){   // want：要哪一张工作表（名字的写法）；不写＝院校库的。only：没有那一张就算了，不拿第一张顶
  XLSX_1904 = false;
  const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('这个文件打不开，请确认是 Excel（.xlsx）文件');
  const ents = {}; let p = dv.getUint32(eocd + 16, true);
  for (let i = 0, n = dv.getUint16(eocd + 10, true); i < n; i++){
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    ents[dec.decode(u8.subarray(p + 46, p + 46 + nlen))] = {method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), usize: dv.getUint32(p + 24, true), off: dv.getUint32(p + 42, true)};
    p += 46 + nlen + elen + clen;
  }
  const read = async name => {
    const e = ents[name]; if (!e) return null;
    // 2026-12-11：展开以后太大的表不读（压缩后的文件可以很小：16 万行的总表只有 15MB，展开 235MB，读它页面会卡死）
    if (e.usize > XLSX_MAX) throw new Error(`这张表太大了（展开后约 ${Math.round(e.usize / 1048576)}MB，最多 ${XLSX_MAX / 1048576}MB、大约 4 万行）。请拆成几份再导入；往年入试结果请用资料库里导出的「留学生」那份`);
    const start = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true), data = u8.subarray(start, start + e.size);
    if (e.method === 0) return dec.decode(data);
    if (typeof DecompressionStream === 'undefined') throw new Error('这个浏览器太旧，读不了 Excel，请换新版 Chrome / Edge / Safari');
    return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (n, name) => n.getElementsByTagNameNS('*', name);   // 2026-11-23：<row> 和 <x:row> 都认
  // 共享文字（跳过日文注音 rPh）
  const shared = [];
  const ss = await read('xl/sharedStrings.xml');
  if (ss) for (const si of tags(xml(ss), 'si')) {
    let t = '';
    for (const ch of si.childNodes) { if (ch.localName === 't') t += ch.textContent; else if (ch.localName === 'r') for (const x of ch.childNodes) if (x.localName === 't') t += x.textContent; }
    shared.push(t);
  }
  // 找工作表：优先叫「出愿数据库」「院校库」的，否则第一张
  const wb = xml(await read('xl/workbook.xml')), rels = xml(await read('xl/_rels/workbook.xml.rels') || '<x/>');
  XLSX_1904 = /^(1|true)$/i.test(tags(wb, 'workbookPr')[0]?.getAttribute('date1904') || '');
  const sheets = [...tags(wb, 'sheet')];
  const pick =sheets.find(s => (want || /出愿数据库|院校库/).test(s.getAttribute('name'))) || (only ? null : sheets[0]); if (only && !pick) return [];
  let target = 'xl/worksheets/sheet1.xml';
  if (pick) { const rid = pick.getAttribute('r:id') || pick.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); const rel = [...tags(rels, 'Relationship')].find(r => r.getAttribute('Id') === rid);
    if (rel) { const t = rel.getAttribute('Target'); target = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); } }
  const sh = await read(target); if (!sh) throw new Error('Excel 里找不到工作表');
  const colIdx = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const rows = [];
  for (const row of tags(xml(sh), 'row')) {
    const arr = [];
    for (const c of tags(row, 'c')) {
      const t = c.getAttribute('t'); let v = '', hasF = false;
      for (const ch of c.children) { if (ch.localName === 'v') v = ch.textContent; else if (ch.localName === 'f') hasF = true; }   // <v>、<f> 都是这一格的直接下一层：不用整格搜（大表快不少）
      let val = v;
      if (t === 's') val = shared[+v] ?? '';
      else if (t === 'inlineStr') val = [...tags(c, 't')].map(x => x.textContent).join('');
      else if (t === 'n' || !t) val = v === '' ? '' : {num: v};
      if (v === '' && t !== 'inlineStr' && hasF) arr.fx = 1;   // 有公式、文件里没存计算结果：读出来是空的（往年入试结果导入时当坏行；院校库导入照旧）
      arr[colIdx(c.getAttribute('r') || 'A1')] = val;
    }
    arr.n = +row.getAttribute('r') || 0;   // 原表第几行（Excel 不存空行，按顺序数会对不上）
    rows.push(arr);
  }
  return rows;
}
function readCsv(text){
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++){
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i+1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i+1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
// 表头 → 字段（去掉空格、星号、括号里的说明，再对名字）
const normH = h => String(h ?? '').replace(/[\s＊*]/g, '').replace(/[（(][^）)]*[）)]/g, '').replace(/[・·/／]/g, '');
const H_ALIAS = {'学校名称':'p.school','大学':'p.school','志愿校名称':'p.school','学部':'p.faculty','研究科':'p.faculty','学科':'p.dept','专业':'p.dept','专攻':'p.dept',
  '年度':'p.year','轮次':'r.name','入试':'r.name','考试日':'r.written_date','考试时间':'r.written_date','官方链接':'p.url','官方来源':'p.url','核验':'p.verified','作品集材料要求':'p.portfolio'};
function headerMap(row){
  const m = {}, all = [...SF_P.map(f => ['p.'+f.k, f.l]), ...SF_R.map(f => ['r.'+f.k, f.l])];
  row.forEach((h, i) => {
    const n = normH(typeof h === 'object' ? h?.num : h); if (!n) return;
    let hit = all.find(([, l]) => normH(l) === n)?.[0] || H_ALIAS[n];
    if (hit && !Object.values(m).includes(hit)) m[i] = hit;
  });
  return m;
}
// 日期：Excel 日期数字、2026/10/23、2026-10-23、2026年10月23日
function toDate(v){
  if (v == null || v === '') return {d: ''};
  if (typeof v === 'object') { const n = +v.num + (XLSX_1904 ? 1462 : 0); if (n > 20000 && n < 80000) return {d: new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000).toISOString().slice(0,10)}; v = v.num; }
  const m = String(v).match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/);
  if (m) {   // 2026-11-25：日历上没有的日子（2027-02-30）不当日期，免得数据库整批退回
    const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (t.getUTCFullYear() === +m[1] && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3] && +m[1] >= 1990 && +m[1] <= 2100) return {d: t.toISOString().slice(0,10)};
  }
  return {d: '', bad: String(v).trim()};
}
function rowsToPrograms(rows){
  const hi = rows.findIndex(r => r && r.some(c => typeof c === 'string' && /^\s*[＊*]?\s*(学校|学校名称|大学|志愿校名称)\s*[＊*]?\s*$/.test(c)));
  if (hi < 0) throw new Error('表里找不到「学校」这一列的表头，请用系统给的模板');
  const map = headerMap(rows[hi]), warn = [], groups = new Map();
  const txt = v => v == null ? '' : typeof v === 'object' ? String(v.num) : String(v).trim();
  // 2026-11-25：没认出来的表头说一声（表头被改过的话，那一列不会导入；「学科」没认出来还会把几个专业并成一个）。「居住地限制」是以前的栏，已经不用了，不提
  const unk = [...rows[hi]].map((h, i) => [txt(h), i]).filter(([h, i]) => h && !(i in map) && normH(h) && normH(h) !== '居住地限制').map(([h]) => `「${h.replace(/\s+/g, '')}」`);
  if (unk.length) warn.push(`这 ${unk.length} 列的表头系统没认出来，这几列不会导入：${unk.slice(0, 8).join('')}${unk.length > 8 ? '……' : ''}。表头请用模板里原来的写法`);
  let nEx = 0; const exOld = new Set(), exLines = [];
  // 旧模板的示例：先把备注是「示例行…」的那一行是哪个专业找出来（表被重新排过序，示例的第二行跑到前面也认得出）
  const colOf = key => { const i = Object.keys(map).find(i => map[i] === key); return i == null ? -1 : +i; }, cNote = colOf('p.note');
  if (cNote >= 0) rows.slice(hi + 1).forEach(r => { if (r && /^示例行/.test(txt(r[cNote]))) exOld.add(['p.year', 'p.school', 'p.faculty', 'p.dept'].map(k => colOf(k) < 0 ? '' : txt(r[colOf(k)])).join('|')); });
  const def = key => { const [kind, k] = key.split('.'); return (kind === 'p' ? SF_P : SF_R).find(f => f.k === k); };
  rows.slice(hi + 1).forEach((r, ri) => {
    if (!r || !r.some(c => txt(c))) return;
    const line = hi + ri + 2, p = {info:{}}, rd = {info:{}}; let hasRound = false;
    Object.entries(map).forEach(([i, key]) => {
      const [kind, k] = key.split('.'), f = def(key), v = r[i];
      let val;
      if (f.t === 'date') {
        const x = toDate(v); val = x.d;
        if (x.bad) {   // 写不成日期的，放进备注，不丢
          const box = kind === 'r' ? rd.info : p.info, nk = kind === 'r' ? 'r_note' : 'note';
          box[nk] = [box[nk], `${f.l}：${x.bad}`].filter(Boolean).join('；');
          warn.push(`第 ${line} 行「${f.l}」写的是「${x.bad}」，不是日期，已经放进${kind === 'r' ? '「本轮备注」' : '「备注」'}`);
          if (kind === 'r') hasRound = true;
        }
      }
      else val = txt(v);
      if (f.t === 'select' && val && !f.o.includes(val) && !f.core) warn.push(`第 ${line} 行「${f.l}」写的是「${val}」，不在选项里（照样导入了）`);
      const put = (o, info) => { if (f.core) o[k] = val; else if (val) info[k] = info[k] ? `${val}；${info[k]}` : val; };   // 备注里已有挪进来的日期说明，就接在后面
      if (kind === 'r') { if (val) hasRound = true; put(rd, rd.info); } else put(p, p.info);
    });
    if (!p.school) { warn.push(`第 ${line} 行没有填学校，跳过了`); return; }
    if (/^\s*[（(【\[]?\s*示例/.test(p.school)) { nEx++; exLines.push(line); return; }   // 模板自带的示例行：不导入
    // 旧模板的两行示例（校名前面没有「（示例）」）：第一行备注是「示例行…」，第二行是同一个专业的「留学生選抜 II期 2027-02-01 开始」。
    //   只跳过这两行本身；同一个专业后面真的补了别的轮次，照样导入（Codex 复查第 10 条）
    const exKey = [p.year, p.school, p.faculty || '', p.dept || ''].join('|');
    if (/^示例行/.test(p.info.note || '')) { exOld.add(exKey); exLines.push(line); nEx++; return; }
    if (exOld.has(exKey) && rd.name === '留学生選抜 II期' && rd.apply_start === '2027-02-01') { exLines.push(line); nEx++; return; }
    const rowIt = p.info.intake || ''; if (hasRound) rd._it = rowIt;   // 这一行写的入学时期，先记着，后面看同一个专业里是不是有两种
    p.year =String(p.year || '').replace(/[^\d]/g, '').slice(0,4) || String(+TODAY.slice(0,4) + 1);
    if (p.level && !['学部','大学院','研究生','专门学校'].includes(p.level)) { warn.push(`第 ${line} 行「类别」写的是「${p.level}」，已按「学部」处理`); p.level = '学部'; }
    const key = progSameKey(p);   // 同一个专攻的大学院和研究生分开（2027-01-01）
    if (!groups.has(key)) groups.set(key, {...p, info: {...p.info}, rounds: [], _rows: []});
    const g = groups.get(key);
    P_CORE.forEach(k => { if (p[k] && !g[k]) g[k] = p[k]; });
    Object.entries(p.info).forEach(([k, v]) => { if (v && !g.info[k]) g.info[k] = v; });   // 同一专业的多行：前面空着的用后面的补
    if (hasRound) g.rounds.push(rd);
    g._rows.push({info: p.info, rd: hasRound ? rd : null});   // 每一行自己写的专业栏先记着：后面看各行是不是写得不一样（mixRows）
  });
  let list = [...groups.values()];
  const mix = [];
  if (nEx) warn.push(`模板自带的示例没有导入（只是给你看怎么填的）${exLines.length ? '：第 ' + exLines.join('、') + ' 行' : ''}`);
  list.forEach(g => {
    // 同一个专业里既有 4 月入学又有 9 月入学的轮次：把每一行写的入学时期记到那一轮上（「本轮入学时期」）
    // 2026-11-26：有的行「入学时期」空着（按规矩＝4 月）、有的行写了 9 月：空着的那几行明确记成 4 月，专业上也写回 4 月。
    //   以前空着的行会被后面那行的「9月」补上，整个专业都成了 9 月入学，4 月那轮「办签证来不及」的提醒就漏了
    const blankRow = g.rounds.some(r => !r.info.r_intake && !r._it), other = g.rounds.some(r => { const v = r.info.r_intake || r._it; return v && v !== '4月'; });
    if (blankRow && other) { g.rounds.forEach(r => { if (!r.info.r_intake && !r._it) r._it = '4月'; }); g.info.intake = '4月'; }
    const its = new Set(g.rounds.map(r => r.info.r_intake || r._it).filter(Boolean));
    g.rounds.forEach(r => { if (its.size > 1 && !r.info.r_intake && r._it) r.info.r_intake = r._it; delete r._it; });
    const ns = g.rounds.map(r => (r.name || '') + '\u0001' + (r.info.r_intake || '')), dup = [...new Set(ns.filter((n, i) => ns.indexOf(n) !== i).map(n => n.split('\u0001')[0]))];   // 名称一样、入学时期不一样的不算重名
    if (dup.length) warn.push(`${g.school} ${[g.faculty, g.dept].filter(Boolean).join(' ')}：有重名的轮次（${dup.map(n => n || '没写名称').slice(0, 3).join('、')}），系统按表里的先后一个个对上；最好在名称里写清区别`);
    mixRows(g, warn, mix);
  });
  return {list, warn, mix};
}
/* 2026-12-09：同一个专业的几行（几轮），专业栏（其他资格、EJU 要求、考试方式、提交书类、募集人数……）写得不一样——
   以前只留第一个不空的那一行，后面几轮的规定就丢了（全库 1,300 多个专业是这样，九成五是各轮规定真的不同）。
   现在的规矩（b 版＝同日按 Codex 复查改的）：
   · 各轮写的都一样 → 照旧只写一遍；
   · 不一样 → 按轮次分开写，一段一行：「【Ⅰ期】……」「【Ⅱ期、Ⅲ期】……」，写得一样的几轮并在一个【】里；
   · 有的轮写了、有的轮空着 → 写明是哪几轮写的，空着的那几轮不带上（b 版：以前只要头一行有、别的行又没写出第二种，就当成整个专业的——
     比如日语授课的轮次写了 JLPT 门槛、英语授课的轮次空着，英语那几轮也被带上了日语门槛）；
   · 例外：整个专业只在头一行写了专业栏、后面几行这些栏全空着（手工填表「只写一遍」的习惯）→ 头一行写的就是整个专业的，照旧；
   · 不带轮次的行（只有专业栏）写的：各轮共用，放在最前面、不带【】。
   不这样处理的栏：文理艺、学校类型（筛选要用，只能是一个选项）、入学时期（另有「本轮入学时期」）、校名 / 校内分类 / 校内顺序、核验、内部评估——照旧取第一个不空的。
   c 版（同日）：① 校区也按上面的规矩分轮写；② 官方入试页面、募集要项 PDF 各轮不是同一个的：专业上仍放第一个（卡片下面的按钮），
     和它不一样的那几轮记到这一轮自己的「本轮官方页面」「本轮要项 PDF」上（空着＝和专业的一样），在那一轮的行上给链接；
     ③「只写一遍」的判断不看基本信息那一组的栏（授课语言、募集人数、校区——这种填法的表里每行也常重复写）。 */
const MIX_SKIP = ['intake', 'track', 'school_type', 'school_cn', 'school_en', 'school_group', 'school_ord', 'url', 'url2', 'verified', 'verified_on', 'difficulty', 'fit', 'internal_note'];
const MIX_KEYS = SF_P.filter(f => !f.core && f.t !== 'date' && !MIX_SKIP.includes(f.k)).map(f => f.k);
const MIX_BASIC = SF_P.filter(f => f.g === '基本信息').map(f => f.k);   // 基本信息那一组
const MIX_URL = [['url', 'r_url'], ['url2', 'r_url2']];
// 比两行写的是不是一样：不看首尾空白、句末的标点；中间的空白只有夹在两个数字 / 英文字母之间的才算数（「10 20」和「1020」不一样，
//   「35,000 日元」和「35,000日元」、「N2 以上」和「N2以上」算一样）。b 版：以前把空白全删了，「10 20」和「1020」会被当成一样
const mixNorm = v => String(v).replace(/\s+/g, ' ').trim().replace(/ /g, (m, i, s) => /[0-9A-Za-z０-９Ａ-Ｚａ-ｚ]/.test(s[i - 1] || '') && /[0-9A-Za-z０-９Ａ-Ｚａ-ｚ]/.test(s[i + 1] || '') ? ' ' : '').replace(/[。．.；;，,、]+$/, '');   // d 版：全角的数字、字母也算（「１０ ２０」和「１０２０」不一样）
// 每一轮在【】里叫什么——保证同一个专业里不重样：入试名称；重名的（4 月入学、9 月入学都叫「一期」）带上入学时期；
//   还是重名、或者都没写名称的，再带上「同名第 N 个」。返回的一列和 rounds 一一对应
function mixLabels(rounds){
  const rs = rounds || [], base = rs.map(r => r.name || '没写名称');
  const a = base.map((n, i) => { const it = (rs[i].info || {}).r_intake; return n + (it && base.filter(x => x === n).length > 1 ? `（${it}入学）` : ''); });
  const b = a.map((n, i) => a.filter(x => x === n).length > 1 ? `${n}（同名第${a.slice(0, i + 1).filter(x => x === n).length}个）` : n);
  // d 版：加了「同名第 N 个」以后还可能和别的轮次本来的名字撞上（有一轮真的就叫「A（同名第1个）」）——再撞就再加记号，直到不重样
  const used = new Set();
  return b.map(n => { let m = n, c = 1; while (used.has(m)) m = `${n}（重名${++c}）`; used.add(m); return m; });
}
// 从 s 的第 i 个字（一个「【」）起认一个轮次标签「【名1、名2…】」：里面的名字必须都是这个专业的轮次（整段照名字对，
//   所以轮次名自己带【】、带顿号、很长都认得出）。认得出返回 {names, end}，认不出返回 null
function mixLabelAt(s, i, labs){
  if (s[i] !== '【') return null;
  const sorted = [...new Set(labs)].filter(Boolean).sort((a, b) => b.length - a.length);
  const go = (pos, acc) => {
    for (const n of sorted) {
      if (!s.startsWith(n, pos)) continue;
      const e = pos + n.length;
      if (s[e] === '】') return {names: [...acc, n], end: e + 1};
      if (s[e] === '、') { const r = go(e + 1, [...acc, n]); if (r) return r; }
    }
    return null;
  };
  return go(i + 1, []);
}
// 把一栏的文字拆成「最前面各轮共用的一段 head」＋「一段段【轮次】内容 segs」。标签只在行首才算（正文中间提到的【…】照字面当正文）。
//   clean＝false：有一行开头是【…】却不是现在这些轮次的名字（轮次后来改过名、或者正文自己这样写的）——分不准，用的地方要整段给、别自己挑
//   根本没有分轮写：返回 null
function mixSplit(text, labs){
  const t = String(text ?? ''); if (t.indexOf('【') < 0) return null;
  const segs = []; let head = '', cur = null, clean = true, odd = false, pos = 0;
  for (;;) {
    const nl = t.indexOf('\n', pos), end = nl < 0 ? t.length : nl, line = t.slice(pos, end);
    const m = line[0] === '【' ? mixLabelAt(t, pos, labs) : null;
    if (m && m.end <= end) { cur = {names: m.names, t: t.slice(m.end, end)}; segs.push(cur); }
    else {
      if (/^【[^】]*】/.test(line)) { clean = false; odd = true; }
      if (cur) cur.t += '\n' + line; else head += (head ? '\n' : '') + line;
    }
    if (nl < 0) break; pos = nl + 1;
  }
  // 轮次标签出现在一行的中间（换行被弄丢了，或者正文里正好提到「【某一轮】」）：也分不准
  if (clean && segs.length) { scan: for (const s of [head, ...segs.map(x => x.t)]) for (let i = s.indexOf('【'); i >= 0; i = s.indexOf('【', i + 1)) if (mixLabelAt(s, i, labs)) { clean = false; break scan; } }
  return segs.length || odd ? {head: head.trim(), segs, clean} : null;
}
function mixRows(g, warn, mix){
  const rows = g._rows || []; delete g._rows;
  if (rows.length < 2) return;
  const who = `${g.school} ${[g.faculty, g.dept].filter(Boolean).join(' ')}`;
  const tr = [...new Set(rows.map(r => r.info.track).filter(Boolean))];
  if (tr.length > 1) warn.push(`${who}：「文理艺」各行写得不一样（${tr.join(' / ')}），系统用的是第一行的「${tr[0]}」。文科理科都能报的请写「文理皆可」`);
  const labs = mixLabels(g.rounds), rr = rows.filter(r => r.rd), cols = [];
  // 专业栏只在头一行写了一遍（后面几行除了基本信息那一组，这些栏全空着）：头一行写的就是整个专业的，照旧；基本信息那一组（授课语言、募集人数、校区）照常比
  const once = rows.slice(1).every(r => MIX_KEYS.every(k => MIX_BASIC.includes(k) || !r.info[k]));
  // c 版：这一行写的官方页面 / 要项 PDF 和专业上放的（第一个不空的）不是同一个 → 记到这一轮自己的栏上（表里「本轮…」那两栏自己填了的不动）
  // d 版：有的轮写了链接、有的轮没写（不是「只写一遍」的表，也没有不带轮次的共用行）——没写的那几轮不能当成「和别的轮用同一个」
  //   （比如 4 月入学的几轮有要项、9 月入学的要项还没出）：写了的各记到自己那一轮上，专业上不放
  MIX_URL.forEach(([k, rk]) => { const vals = rr.map(r => r.info[k] || ''), base = g.info[k] || ''; let n = 0;
    const partial = !once && vals.some(Boolean) && vals.some(v => !v) && !rows.some(r => !r.rd && r.info[k]);
    rr.forEach((r, i) => { const v = vals[i]; if (v && (partial || v !== base) && !r.rd.info[rk]) { r.rd.info[rk] = v; n++; } });
    if (partial) delete g.info[k];
    if (n) cols.push(SF_P.find(f => f.k === k).l); });
  MIX_KEYS.forEach(k => {
    if (once && !MIX_BASIC.includes(k)) return;
    const L = SF_P.find(f => f.k === k).l;
    const common = [...new Map(rows.filter(r => !r.rd && r.info[k]).map(r => [mixNorm(r.info[k]), r.info[k]])).values()];   // 不带轮次的行写的：各轮共用
    const vals = rr.map(r => r.info[k] || ''), seen = new Map();
    vals.forEach((v, i) => { if (!v) return; const n = mixNorm(v); if (!seen.has(n)) seen.set(n, {v, at: []}); seen.get(n).at.push(i); });
    if (!seen.size) { if (common.length > 1) { g.info[k] = common.join('\n'); cols.push(L); } return; }
    const one = seen.size === 1 ? [...seen.values()][0] : null;
    // 校区是整个专业的事：有的行没写不算「那一轮没有」，真写出两个不同的校区才分轮；「只写一遍」的专业，基本信息那几栏也一样
    //   （d 版：不带轮次的共用行写的和它不一样时不算——那是这一轮单独改了，要分开写）
    if ((k === 'campus' || once) && one && (!common.length || (common.length === 1 && mixNorm(common[0]) === mixNorm(one.v)))) return;
    if (one && one.at.length === rr.length && (!common.length || (common.length === 1 && mixNorm(common[0]) === mixNorm(one.v)))) return;   // 各轮写的都一样：照旧
    // 表里这一栏有的行已经是分轮写法（【轮次名】开头）：各行都是同一段就原样留着；和别的行混着写的没法自动并，照旧留第一行的，提醒一声
    if ([...seen.values()].some(x => { const sp = mixSplit(x.v, labs); return sp && sp.segs.length; })) {
      if (!one || common.length) { const lost = [...seen.values()].filter(x => x.v !== g.info[k]).map(x => `${x.at.map(i => labs[g.rounds.indexOf(rr[i].rd)]).join('、')}「${x.v.replace(/\s+/g, ' ').slice(0, 30)}${x.v.length > 30 ? '…' : ''}」`);
        warn.push(`${who}：「${L}」有的行已经写成了【轮次】…的样子，有的行没有，系统没法自动并在一起，只留了第一行写的${lost.length ? '；没并进去的：' + lost.slice(0, 3).join('；') + (lost.length > 3 ? ' 等' : '') : ''}。请把这一栏各行改成同一种写法（每行只写这一轮的，或者每行都写完整的）`); }
      return;
    }
    // 写成一段段【轮次】内容。写完自己核一遍：每一轮从这段文字里取回来的，是不是就是这一轮原来写的（d 版）。
    //   并在一个【】里会分不清的（一轮叫「A、B」，另两轮叫「A」「B」）→ 改成一轮一段；还分不清就提醒，让人把入试名称改开
    const segOf = x => x.at.map(i => labs[g.rounds.indexOf(rr[i].rd)]);
    const build = grouped => [...common, ...[...seen.values()].flatMap(x => grouped ? [`【${segOf(x).join('、')}】${x.v}`] : segOf(x).map(n => `【${n}】${x.v}`))].join('\n');
    const sure = t => { const sp = mixSplit(t, labs); return !!sp && sp.clean && rr.every((r, i) => { const me = labs[g.rounds.indexOf(r.rd)]; return mixNorm(sp.segs.filter(s => s.names.includes(me)).map(s => s.t.trim()).join('；')) === mixNorm(vals[i]); }); };
    let text = build(true);
    if (!sure(text)) { text = build(false);
      if (!sure(text)) warn.push(`${who}：「${L}」各轮写得不一样，可是系统分不准哪一段是哪一轮的（入试名称重名，或者内容里有一行正好以【某一轮的名称】开头）。内容都存下了，但「从院校库选」带进学生目标时会把各轮的都带上。请把入试名称改得各不相同`); }
    g.info[k] = text;
    cols.push(L);
    // 考试形式、考试地点各行不一样：这一轮自己的「本轮考试形式」「本轮考试地点」空着的，用这一行写的补上（每一轮的行上就看得到）
    const rk = {exam_mode: 'r_mode', exam_place: 'r_place'}[k];
    if (rk) rr.forEach((r, i) => { if (vals[i] && !r.rd.info[rk]) r.rd.info[rk] = vals[i]; });
  });
  if (cols.length) mix.push({name: who, cols});
}
// 专业栏是按轮次分开写的（【Ⅰ期】…【Ⅱ期】…）：取出某一轮的那一段（连同最前面各轮共用的）；没分开写的原样给。
//   带入学生的出愿目标时用（只带选中那一轮的要求）。分不准的时候（mixSplit 的 clean＝false）整段给，由人自己删
function pvRound(p, k, r){
  const v = String(pv(p, k) || ''), i = (p.rounds || []).indexOf(r);
  if (i < 0) return v;
  const labs = mixLabels(p.rounds), sp = mixSplit(v, labs);
  if (!sp || !sp.segs.length || !sp.clean) return v;
  return [sp.head, ...sp.segs.filter(s => s.names.includes(labs[i])).map(s => s.t.trim())].filter(Boolean).join('；');
}
// 这一栏看着是分轮写的，但是分不准（带入学生目标时整段都带过去了，要提醒人自己删）
function pvRoundUnsure(p, k){ const sp = mixSplit(String(pv(p, k) || ''), mixLabels(p.rounds)); return !!(sp && (!sp.clean || !sp.segs.length)); }
// 卡片上显示一栏：分轮写的，轮次名加粗；一个【】里的轮次多于 3 个，只写前两个＋「等 N 轮」（鼠标停上去看全部），免得一个标签占好几行
function mixHtml(p, text){
  const t = String(text ?? ''), sp = mixSplit(t, mixLabels(p.rounds));
  if (!sp || !sp.segs.length) return esc(t);
  return (sp.head ? esc(sp.head) + '\n' : '') + sp.segs.map(s => `<b${s.names.length > 3 ? ` title="${esc(s.names.join('、'))}"` : ''}>【${esc(s.names.length > 3 ? `${s.names[0]}、${s.names[1]} 等 ${s.names.length} 轮` : s.names.join('、'))}】</b>${esc(s.t)}`).join('\n');
}
let IMPORT_PENDING = null;
async function progImportFile(file){
  try {
    if (file.size > 20 * 1024 * 1024) { toast(`这个文件太大（${(file.size / 1048576).toFixed(1)}MB），最多 20MB。请拆成几份再导入`, true, 8000); return; }   // 2026-12-11：以前没有上限
    const isCsv = /\.csv$/i.test(file.name); if (isCsv) XLSX_1904 = false;
    await importBusy(file);
    let rows, list, warn, mix;
    try { rows = isCsv ? readCsv(await file.text()) : await readXlsx(await file.arrayBuffer()); ({list, warn, mix} = rowsToPrograms(rows)); } finally { importIdle(); }
    if (!list.length) { toast(warn.length ? '表里没有可以导入的内容（' + warn[0] + '）' : '表里没有可以导入的内容', true); return; }
    // 2026-11-25：导入前把院校库重新读一遍（页面开了很久的话，手里的可能是旧的）。读不出来就不导入——
    //   不然已有的专业会被算成「新增」，而且「空着就保留」的校内分类、校内顺序、文理艺会被清掉
    //   2026-12-01：另外读一份目录来比（学校、学部、学科、校内顺序都在目录里），不动页面上正在看的
    let cur; try { cur = (await progFetch(false, true)).list; } catch(e) { toast('院校库现在读不出来，先不导入（怕把已有的专业当成新的）。请稍后再试一次', true, 6000); return; }
    const old = new Map(cur.map(p => [progSameKey(p), p]));
    list.forEach(p => {
      const o = old.get(progSameKey(p));
      if (p.info.school_ord && !isFinite(progOrd(p))) { warn.push(`${p.school} ${progName(p)}：「校内顺序」写的是「${p.info.school_ord}」，不是数字，没有导入这一项${o && pv(o, 'school_ord') ? '（保留原来的）' : ''}`); delete p.info.school_ord; }
      // 校内分类、校内顺序、文理艺空着的：不在这里拿网页手里的旧值去填了，原样空着交上去，由数据库在写入那一刻保留当时的值（第 69 步；Codex 复查第 5 条）
    });
    const exist = new Set(old.keys());
    const nUpd = list.filter(p => exist.has(progSameKey(p))).length;
    IMPORT_PENDING = list;
    openModal(`${mHead('导入院校库')}
    <div class="stats"><div class="stat"><small>专业</small><b>${list.length}</b></div><div class="stat"><small>入试轮次</small><b>${list.reduce((a,p)=>a+p.rounds.length,0)}</b></div>
      <div class="stat"><small>新增</small><b>${list.length - nUpd}</b></div><div class="stat"><small>更新已有</small><b>${nUpd}</b></div></div>
    ${nUpd ? '<div class="note">「更新已有」的专业：资料换成表里的，<b>入试轮次按名字对上（比如「Ⅰ期」）原地更新</b>，学生目标里选好的轮次不会断；表里没有的轮次会删掉。</div>' : ''}
    ${mix.length ? `<div class="note" id="imp-mix"><b>有 ${mix.length} 个专业，各轮写得不一样：</b>已经按轮次分开写了（【Ⅰ期】…【Ⅱ期】…）；有的轮空着没写的，只记在写了的那几轮上。<br><span class="muted xs">${mix.slice(0, 5).map(x => esc(`${x.name}：${x.cols.join('、')}`)).join('<br>')}</span>${mix.length > 5 ? `<details class="muted xs"><summary>……共 ${mix.length} 个，点开看全部</summary>${mix.slice(5, 2000).map(x => esc(`${x.name}：${x.cols.join('、')}`)).join('<br>')}</details>` : ''}</div>` : ''}
    ${warn.length ? `<div class="note warn"><b>有 ${warn.length} 处要留意：</b><br>${warn.slice(0,12).map(esc).join('<br>')}${warn.length>12?`<br>……还有 ${warn.length-12} 处`:''}</div>` : ''}
    <div class="list">${list.slice(0,30).map(p => `<div class="li small"><div class="grow"><b>${esc(p.school)}</b> ${esc(progName(p))} <span class="muted">${p.year} · ${esc(p.level||'学部')}${p.field?' · '+esc(p.field):''}</span><br><span class="muted xs">${p.rounds.map(r => esc(r.name||'（未命名）') + (r.apply_end?` ${dS(r.apply_end)} 截止`:'')).join('、') || '没有轮次'}</span></div></div>`).join('')}${list.length>30?`<div class="muted xs">……共 ${list.length} 个</div>`:''}</div>
    <div class="row"><button class="btn pri" data-act="prog-import-go">确认导入</button><button class="btn" data-act="close">取消</button></div>`, true);
  } catch(e) { toast(e.message, true); }
}

/* ───────── 事件 ───────── */
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const v = a.dataset.v, k = a.dataset.act;
  try {
    if (k === 'pg-side' && v !== PROG_SIDE) {   // 学部 ↔ 大学院：搜的字留着，类别、方向这些两边不一样，清掉
      if (document.querySelector('.ps-wrap')) psRead();
      PROG_SIDE = v; ['level', 'track', 'art', 'sub'].forEach(x => { PF[x] = ''; PS[x] = ''; }); S.v2scOpen = {}; render();
    }
    if (k === 'prog-new') progForm();
    if (k === 'prog-edit') {   // 编辑前取一份最新的完整资料（不拿手里可能旧了的）
      let p = null; document.body.classList.add('busy');
      try { p = PROG_NOIDX ? PFULL.get(v) : (await progRpc('programs_by_ids', {ids: [v]}) || [])[0]; } catch(err) { toast('这个专业的资料没读出来：' + err.message, true); return; } finally { document.body.classList.remove('busy'); }
      if (!p) { toast('这个专业刚刚被删掉了，刷新一下页面就不会再列出来', true); return; }
      PFULL.set(p.id, p); PFULL_AT.set(p.id, Date.now());
      const oc = [...document.querySelectorAll('.pg-card')].find(c => c.dataset.pid === p.id && c.querySelector(':scope > .pg-body')); if (oc) progBodyPut(oc, p.id);   // 底下开着的那张卡片也换成刚取到的
      progForm(JSON.parse(JSON.stringify(p)));
    }
    if (k === 'pr-add' || k === 'pr-del') {
      const sv = a.closest('.modal').querySelector('[data-act="prog-save"]'), d = progCollect(); d.id = sv.dataset.v || undefined; d.updated_at = sv.dataset.ver || '';
      if (k === 'pr-add') d.rounds.push({info:{}}); else d.rounds.splice(+v, 1);
      progForm(d); mroot.dataset.dirty = '1';   // 2026-11-28：重画弹窗会把「还没保存」的记号清掉，补回来（不然误点弹窗外面，填的内容直接没了）
    }
    if (k === 'prog-save') {
      const d = progCollect(); if (!d.school) { toast('请填写学校', true); return; }
      if (d.info.school_ord && !isFinite(progOrd(d))) { toast('「校内顺序」请填数字，例如 10、20、30', true); return; }
      d.rounds = d.rounds.filter(r => r.name || R_DATES.some(x => r[x]) || Object.keys(r.info).length);
      // 2026-11-25：「添加专业」填的年度、学校、学部、学科和库里已有的一模一样——以前会悄悄盖掉原来那个专业、删掉它的轮次
      const yr = String(d.year || '').replace(/[^\d]/g, '') || '2027';
      if (!v && (PROG || []).some(x => progSameKey(x) === progSameKey({...d, year: yr}))) {
        toast('这个专业院校库里已经有了（年度、学校、学部、学科都一样）。请关掉这个窗口，搜这所学校找到它，点开以后点「编辑」', true, 7000); return; }
      if (v) { d.id = v; if (a.dataset.ver) d.ver = a.dataset.ver; }   // 打开窗口时这个专业的「最后改动时间」：之后被别人改过、重新导入过，数据库就不让这份旧的盖上去（第 69 步）
      await act('program_save', {d}, '已保存'); closeModal();
      PROG_SIDE = isGrad(d) ? '院' : '部';   // 存的是哪一边，就看哪一边
      if (!v) { Object.assign(PF, PF_CLEAR(), {q: d.school}); PS_ON = true; }   // 新加的专业：直接列出这所学校，看得到刚加的那个
      await progRefresh(false, !v);
    }
    if (k === 'prog-del') {
      const p = (PROG || []).find(x => x.id === v) || PFULL.get(v); if (!p) return;
      if (!confirm(`删除「${p.school} ${progName(p)}」？学生出愿目标里已经带入的内容不会受影响。`)) return;
      await act('program_delete', {xid: v}, '已删除'); await progRefresh();
    }
    if (k === 'prog-import-go') {
      const list = IMPORT_PENDING; if (!list || window.__progImporting) return;   // 2026-11-26：网慢时连点两下「确认导入」，只跑一遍
      window.__progImporting = true;
      document.body.classList.add('busy'); let n = 0, u = 0, i = 0;
      try { for (; i < list.length; i += 40) { const r = await rpc('programs_import', {rows: list.slice(i, i + 40)}); n += r.new; u += r.updated; } }
      catch(err) {
        // 2026-11-25：一批 40 个，前面几批已经写进去了——说清楚做到哪了；重新导入不会重复（已有的会变成「更新」）
        const bad = list.slice(i, i + 40);
        toast(`导入到第 ${i + 1}〜${Math.min(i + 40, list.length)} 个专业（${bad[0].school}${bad.length > 1 ? ' 等' : ''}）时出错了：${err.message}。前面 ${i} 个已经导入（新增 ${n}、更新 ${u}），这一批和后面的还没有。改好以后把整份再导一次就行，不会重复`, true, 15000);
        if (i > 0) await progRefresh();
        return; }
      finally { document.body.classList.remove('busy'); window.__progImporting = false; }
      IMPORT_PENDING = null; closeModal(); const shown = await progRefresh(true);
      toast(`导入完成：新增 ${n} 个，更新 ${u} 个` + (shown ? '' : '。不过院校库没能重新读出来，请刷新一下页面再看（已经导入了，不用再导一次）'), !shown, shown ? undefined : 10000);
    }
    if (k === 'tg-pick') { const was = !!mroot.dataset.dirty; progPicker(...v.split('|')); window.__tgDirty = was; }   // 记下去挑学校之前表单改没改过
    if (k === 'pk-back') { window.__pkTok = (window.__pkTok || 0) + 1; const t = TG_DRAFT; targetForm(t.sid, t.tid || undefined, t.d); if (window.__tgDirty) mroot.dataset.dirty = '1'; }
    if (k === 'pk-pick') {
      const [pid, rid] = v.split('|'), t = TG_DRAFT, tok = (window.__pkTok = (window.__pkTok || 0) + 1);
      // 目录里只有名字和日期——点了哪个专业，再去取它的完整资料（要求、分数这些要带进出愿目标）
      // 每次都取一份最新的（日期要带进学生的出愿目标，不能用手里可能旧了的）
      if (!PROG_NOIDX || !PFULL.has(pid)) { document.body.classList.add('busy'); try { await progNeed([pid], true); } catch(err) { toast('这个专业的资料没读出来：' + err.message, true); return; } finally { document.body.classList.remove('busy'); } }
      if (tok !== window.__pkTok || t !== TG_DRAFT || !document.getElementById('pk-list')) return;   // 等的时候已经点了「返回」、关了窗口或者改点了别的：这一次不算
      const p = PFULL.get(pid), r = p && (rid ? (p.rounds||[]).find(x => x.id === rid) : {});
      if (!p || !r) {   // 专业刚被删了 / 这一轮刚被换掉了：把目录重读一遍，挑学校的列表就地换成最新的（搜的词、学生的表单都还在）
        document.body.classList.add('busy'); try { await progLoad(true); } catch(_) {} finally { document.body.classList.remove('busy'); }
        const box = document.getElementById('pk-list'); if (box) box.innerHTML = pkList((document.getElementById('pk-q') || {}).value || '');
        toast(!p ? '这个专业刚刚被删掉了。列表已经换成最新的，请重新选' : '这一轮刚刚被别人改过了。列表已经换成最新的，请重新点一次', true, 7000); return;
      }
      const pr = k => pvRound(p, k, rid ? r : null);   // 2026-12-09：各轮规定不一样的专业，只带选中这一轮的那一段
      const unsure = !!rid && ['exam_way', 'practical', 'jp_req', 'eju_req', 'en_req'].some(k => pvRoundUnsure(p, k));   // b 版：分不准是哪一轮的（轮次后来改过名等），整段都带过来了，提醒人自己删
      const pre = {...t.d, school: `${p.school}／${progName(p)}`, exam_way: r.name || '',
        requirement: [pr('exam_way'), pr('practical') && `实技：${pr('practical')}`].filter(Boolean).join('；'),
        score_req: [pr('jp_req'), pr('eju_req'), pr('en_req')].filter(Boolean).join('；'), program_id: pid, round_id: rid || ''};
      // 2026-11-25：改选了别的专业 / 别的轮次，日期换了的那一场，原来填的考试时间、备注不能跟着留下（会拼成一场不存在的考试）
      const xi = {...(t.d.exam_info || {})}; let dropped = 0;
      DATE_KEYS.forEach(([dk]) => { const nv = r[dk] || ''; if (xi[dk] && (xi[dk].time || xi[dk].note) && nv !== (t.d[dk] || '')) { delete xi[dk]; dropped++; } pre[dk] = nv; });
      pre.exam_info = xi;
      targetForm(t.sid, t.tid || undefined, pre); mroot.dataset.dirty = '1'; toast((dropped ? '已带入，看一下再保存。日期换了的那几场，原来填的考试时间、备注已经清掉' : '已带入，看一下再保存') + (unsure ? '。这个专业各轮的要求不一样，系统没能分出这一轮的，「入试要求」「分数要求」里把各轮的都带进来了，请把别的轮的删掉' : ''), false, unsure ? 12000 : dropped ? 6000 : undefined);
    }
  } catch(err) { /* act() 已经提示过 */ }
});
function progSearchGo(q){
  PF.q = q; clearTimeout(PF._t);
  const go = () => { const box = document.getElementById('pg-list'); if (box) { box.innerHTML = progList(); labelTables(); } };
  if ((PROG || []).length > 800) PF._t = setTimeout(go, 180); else go();
}
document.addEventListener('compositionend', e => { if (e.target.id === 'pf-q') progSearchGo(e.target.value); if (e.target.id === 'pk-q') { const box = document.getElementById('pk-list'); if (box) box.innerHTML = pkList(e.target.value); } if (e.target.id === 'ps-q') psCount(); });
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'pf-q') {   // 院校库大了以后（八百个专业以上）等手停一下再筛，输入法拼到一半不筛（2026-11-25）
    S.dirtyMain = false;   // 搜索框里打字不算「填了一半没保存」
    if (e.isComposing) return;
    progSearchGo(el.value);
  }
  if (el.id === 'pk-q') { if (e.isComposing) return; const box = document.getElementById('pk-list'); if (box) box.innerHTML = pkList(el.value); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (/^pf-(year|level|field|school_type|language|visa)$/.test(el.id)) { PF[el.id.slice(3)] = el.value; const box = document.getElementById('pg-list'); if (box) { box.innerHTML = progList(); labelTables(); } }
  if (el.dataset && el.dataset.change === 'prog-import' && el.files.length) { progImportFile(el.files[0]); el.value = ''; }
});

/* ───────── 搜索首页的按钮和输入（2026-12-01） ───────── */
const psRead = () => { const t0 = PS.track; PS_KEYS.forEach(k => { const el = document.getElementById('ps-' + k); if (el) PS[k] = String(el.value || '').trim(); });
  if (document.getElementById('ps-track')) {
    if (PS.track.startsWith('艺术')) PS.track = '艺术';   // 旧的写法（艺术·音乐）：只认艺术
    const se = document.getElementById('ps-sub'), g = se && /^@(\w+)$/.exec(PS.sub); if (g) PS.sub = '';   // 「社会科学（全部）」「音乐（全部）」拆成 大类＝那一类、细分空着
    const moved = PS.track !== t0, art = PS.track === '艺术', okKey = k => art ? ART_ALL.some(c => c[0] === k) : wlTrk(PS.track) && isWlKey(k);   // 换了文理艺：下面那个「细分方向」还是上一个的，不留
    if (se) PS.art = g && okKey(g[1]) ? g[1] : '';   // 细分方向下拉在：大类看它选的是不是「某大类（全部）」；不在（「按这一类找」刚把它拿掉）就不动
    if (moved || !okKey(PS.art)) PS.art = '';
    if (moved || !(art ? ART_SUBS : wlTrk(PS.track) ? WL_SUBS : []).includes(PS.sub)) PS.sub = ''; } };
function psCount(){ psRead(); psFill(false); }
const PF_CLEAR = () => ({q: '', year: '', level: '', field: '', school_type: '', language: '', track: '', art: '', sub: '', visa: '', quick: '', sort: ''});
// 大学院：没有对得上的专业，但有对得上的教授（名字、研究内容），也进列表去看
async function psProf(f){ const w = PROG_SIDE === '院' && progSides() && f.q && typeof libWords === 'function' ? libWords(f.q) : []; if (!w.length) return false; try { return (await rpc('prof_find', {q: {w}})).n > 0; } catch (e) { return false; } }
// 从搜索首页进列表：quick＝点的是哪个常用入口；o.all＝全部列出来；o.deep＝连要求、备注一起搜（把完整资料读进来）
async function psGo(quick, o = {}){
  const my = psGo.n = (psGo.n || 0) + 1, old = () => my !== psGo.n; psGo.busy = true;   // 连着按几次：只算最后一次
  const onStart = !!document.querySelector('.ps-wrap'); if (onStart) psRead();
  try {
    if (!PROG || PROG_P || (o.deep && !PROG_DEEP)) {   // 还没读 / 正在重读（等它读完再数、再画，不拿马上要换掉的那份来筛）/ 要连完整资料
      document.body.classList.add('busy');
      try { if (PROG_P) await PROG_P.catch(() => {}); if (!PROG) await progLoad(); if (o.deep && !PROG_DEEP) await progLoad(true, true); } finally { if (!old()) document.body.classList.remove('busy'); }
    }
    if (old() || S.page !== 'schools') return;   // 等的时候已经去了别的页：不把人拉回来
    if (onStart) {
      if (o.all) PS_KEYS.forEach(k => PS[k] = '');
      const f = {...PF_CLEAR(), ...PS, quick: quick || ''};
      const none = PROG.length && !progMatch(f).length && !(await psProf(f)); if (old() || S.page !== 'schools' || !document.querySelector('.ps-wrap')) return; psRead(); if (PS_KEYS.some(k => String(PS[k] || '') !== String(f[k] || ''))) { psFill(false); return; }   // 等的时候又改了字、改了条件、去了别的页：不拿旧的进列表
      if (none) { psFill(false); toast(quick && psAny() ? `上面这些条件里，没有「${PS_QUICK[quick]}」专业` : quick ? `现在没有「${PS_QUICK[quick]}」专业` : PROG_SIDE === '院' && progSides() ? '专业和教授里都没有对得上的，换个说法试试' : '没有符合条件的专业，换个说法试试', true); return; }
      if (f.sub && !f.art) f.art = f.track === '艺术' ? artSubCats(f.sub)[0] || 'other' : wlCatsOfWord(f.sub)[0] || '';   // 「艺术（全部）」「文科」下面直接选了细分方向：大类补上，列表上那一排细分方向才看得到、清得掉
      Object.assign(PF, f); if (quick) PF.sort = 'due';   // 「快截止的」「出愿中的」：默认按截止日从近到远排
      S.v2scOpen = {}; S.v2scAll = undefined;
    }
    PS_ON = true; render(); if (onStart) window.scrollTo(0, 0);
  } catch (e) { if (!old()) toast('院校库没读出来：' + e.message, true); }
  finally { if (!old()) psGo.busy = false; }
}
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
  if (k === 'ps-go') psGo('');
  if (k === 'ps-quick') psGo(a.dataset.v);
  if (k === 'ps-all') psGo('', {all: true});
  if (k === 'ps-deep') psGo('', {deep: true});
  if (k === 'ps-back') {
    PS_KEYS.forEach(x => PS[x] = PF[x] || ''); Object.assign(PF, PF_CLEAR()); PS_ON = false; render(); window.scrollTo(0, 0);
    // 刚才是「连要求、备注一起搜」：回到首页就不再留着完整资料了，后台换回目录（不然以后每次保存、重读都要全读）
    if (PROG_DEEP && !PROG_NOIDX) progLoad(true).then(() => { if (S.page === 'schools' && document.querySelector('.ps-wrap')) { psRead(); psFill(true); } }, () => {});
  }
  if (k === 'ps-quick-off') { PF.quick = ''; if (PF.sort === 'due') PF.sort = ''; render(); }   // 排序也回到按学校（不然整个院校库会一张张平铺出来）
  if (k === 'ps-art-go') {   // 搜的词是一类方向：改成按这一大类找（搜索框里的词拿掉）
    const c = a.dataset.v, s = a.dataset.s || '';   // s＝细分方向（搜的是写真、绘画这种词）
    if (document.querySelector('.ps-wrap')) { if (psGo.busy) return;   // 正在搜（等院校库读回来）：这一下不接，免得条件改了、下拉拿掉了，搜索却没进列表（任务70 低）
      PS.q = ''; PS.track = '艺术'; PS.art = c; PS.sub = s; const q = document.getElementById('ps-q'), t = document.getElementById('ps-track'), u = document.getElementById('ps-sub'); if (q) q.value = ''; if (t) t.value = '艺术'; if (u) u.remove(); psGo(''); }
    else { PF.q = ''; PF.track = '艺术'; PF.art = c; PF.sub = s; S.v2scOpen = {}; render(); }
  }
  if (k === 'ps-only-q') {   // 放开别的条件，只按搜索框里的词找
    if (document.querySelector('.ps-wrap')) { PS_KEYS.forEach(x => { if (x !== 'q') { PS[x] = ''; const el = document.getElementById('ps-' + x); if (el) el.value = ''; } }); psGo(''); }
    else { const q = PF.q; Object.assign(PF, PF_CLEAR(), {q}); render(); }
  }
  if (k === 'pg-more') { progCap.n = (progCap.n || PG_STEP) + PG_STEP; const box = document.getElementById('pg-list'); if (box) { box.innerHTML = progList(); if (typeof labelTables === 'function') labelTables(); } }
  if (k === 'ps-retry') { PROG_ERR = ''; render(); }
  if (k === 'ps-recheck') { progChkSet('chk'); PROG_CHK_AT = 0; progChkPaint(); progVerify(); }
  if (k === 'ps-apply') { progListRedraw(); progChkPaint(); }   // 列表换成最新的，「有更新」那句马上拿掉
  if (k === 'pg-retry') progFill(a.closest('.pg-card'), true);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target && e.target.id === 'ps-q') { e.preventDefault(); psGo(''); } });
document.addEventListener('focusout', e => { if (psFill.skip && e.target && /^ps-(year|level|field|school_type|language|track|sub|visa)$/.test(e.target.id || '')) setTimeout(() => { if (document.querySelector('.ps-wrap')) { psRead(); psFill(true); } }, 0); });
document.addEventListener('input', e => { if (e.target && e.target.id === 'ps-q') { S.dirtyMain = false; PS.q = String(e.target.value || '').trim(); if (e.isComposing) return; clearTimeout(psCount.t); psCount.t = setTimeout(psCount, (PROG || []).length > 800 ? 160 : 0); } });
document.addEventListener('change', e => { if (e.target && /^ps-(year|level|field|school_type|language|track|sub|visa)$/.test(e.target.id || '')) { S.dirtyMain = false; if (e.target.id === 'ps-track') { psRead(); psFill(true); } else psCount(); } });   // 换了文理艺：「细分方向」跟着出现 / 换选项

/* ───────── 教务进系统以后，把这台电脑上记着的院校库目录提前备好（2026-12-02）：点「院校库」的时候不用再等 ───────── */
document.addEventListener('app-ready', () => {
  let n = 0;
  const t = setInterval(() => {
    let me = null; try { me = (typeof DB !== 'undefined' && DB) ? ME() : null; } catch (e) {}
    if (!me) { if (++n > 40) clearInterval(t); return; }   // 数据还没读回来：过一会儿再看（最多等一分钟）
    clearInterval(t);
    if (typeof PEEK !== 'undefined' && PEEK) return;   // 「打开看看」：不动
    if (me.role !== 'admin') { progCacheDrop(); return; }   // 老师、学生、家长的身份：这台电脑上要是记着院校库目录，清掉
    if (!progCacheOn()) return;
    const warm = () => { if (PROG || PROG_P) return; progCacheGet().then(c => { if (c && !PROG && !PROG_P) progLoad().catch(() => {}); }); };
    if (window.requestIdleCallback) requestIdleCallback(warm, {timeout: 6000}); else setTimeout(warm, 3000);   // 等首页画完、浏览器闲下来再做，不和首页抢
  }, 1500);
});
