/* ══════════════════════════════════════════════════════════════
   学生教务管理系统（原名：一对一教务台）
   数据全部通过 Supabase 的「门卫函数」读写（见 数据库/01_建表与权限.sql）。
   网页只用浏览器自带的 fetch，不加载任何外部脚本。
   ══════════════════════════════════════════════════════════════ */
const SB_URL = 'https://euwsrpppykescwflgtgu.supabase.co';
const SB_KEY = 'sb_publishable_Lgyp6nefs88z4X01-1v3wA_gPJNl8fW';   // 公开用的大门钥匙，本来就放在网页里

/* ───────── 专属钥匙：链接里的 ?k=，本机记住一份 ───────── */
// 「打开看看」（2026-11-19，数据库第 61、63 步）：教务·管理在「链接与权限」点开别人的页面，地址是 ?peek=那个人的编号（不带对方的链接）。
//   打开时先用本机记住的管理链接向数据库换对方的钥匙（只放在这一页里）；这一页只能看、不能改，不记「最近打开」，本机记住的仍是管理自己的链接
const PEEK_PID = new URLSearchParams(location.search).get('peek') || '';
const PEEK = !!PEEK_PID;
let PEEK_ADMIN = ''; if (PEEK) { try { PEEK_ADMIN = localStorage.getItem('jw_k') || ''; } catch(e) {} }
const PEEK_OK = new Set(['app_load_peek', 'changes_load', 'checks_load', 'cv_load', 'msg_load', 'word_load', 'review_raw_load', 'admin_short_links', 'programs_load', 'programs_index', 'programs_by_ids', 'programs_stamp', 'lib_menu', 'lib_find', 'lib_get', 'prof_find', 'profs_stat', 'profs_links', 'art_list', 'art_get', 'quick_list', 'guest_links', 'guest_items', 'exam_results_for', 'exam_results_summary', 'change_log_load', 'backup_status', 'ping']);
// 2026-11-21：链接里带来的新钥匙先不记，打开成功了才记（打不开的不会把这台设备原来记住的身份冲掉）
let KEY_NEW = '';
function readKey(){
  if (PEEK) return '';   // 「打开看看」：钥匙在 readPeek 里核对完管理身份再拿
  const q = new URLSearchParams(location.search).get('k');
  if (q) { KEY_NEW = q; return q; }
  try { return localStorage.getItem('jw_k') || ''; } catch(e) { return ''; }
}
async function readPeek(){
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/peek_key`, {method:'POST', headers:{apikey: SB_KEY, 'Content-Type':'application/json'}, body: JSON.stringify({ak: PEEK_ADMIN, pid: PEEK_PID})});
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) return (j && j.message) || '网络不太稳定，请稍后再试';
    KEY = j; return '';
  } catch(e) { return '网络不太稳定，请稍后再试'; }
}
let KEY = readKey();
// 短链接：?s=10 位短代号（教务·管理复制时用）；还没有短代号的就给长链接
let SHORT = {};
const linkOf = key => SHORT[key] ? `${location.origin}${location.pathname}?s=${SHORT[key]}` : `${location.origin}${location.pathname}?k=${key}`;
// 打开短链接：先用短代号换出钥匙，本机记住
async function readShort(){
  const sq = new URLSearchParams(location.search).get('s');
  if (!sq || PEEK) return true;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/short_key`, {method:'POST', headers:{apikey: SB_KEY, 'Content-Type':'application/json'}, body: JSON.stringify({s: sq})});
    if (!r.ok) return r.status >= 500 ? 'net' : false;   // 2026-11-19：服务器临时出错（5xx）不当成链接失效，不清掉本机记住的身份
    const k = await r.json();
    if (!k) return false;
    KEY = k; KEY_NEW = k;   // 打开成功以后才记住
    return true;
  } catch(e) { return 'net'; }   // 网络出错：不能接着用这台设备上次记住的身份
}

// 2026-11-25 全面检查：总管理的署名（「Panda」还是 K 那边的名字）是数据库按「最后一次切到哪个视图」记的。
//   另开一个窗口、或手机上切过视图以后，这个窗口再保存，署名就会跟着那边走（K 账的工资审核被记成「Panda」）。
//   所以总管理每次保存前，先把这个窗口现在的视图告诉数据库一声。只读的入口不用。
const RPC_NOSIGN = new Set([...[...PEEK_OK].filter(f => !/^(art_|quick_|guest_)/.test(f)), 'app_load', 'ui_pref_load', 'ui_pref_set', 'ui_theme_set', 'admin_ui_stats', 'owner_set_view']);
async function ownerViewSync(fn){
  let own = false; try { own = !!(DB_ALL && DB_ALL.me && DB_ALL.me.owner); } catch(e) {}
  if (!own || PEEK || RPC_NOSIGN.has(fn)) return;
  if ((fn === 'programs_import' || fn === 'exam_results_import' || fn === 'profs_import') && ownerViewSync.b === S.book && Date.now() - (ownerViewSync.at || 0) < 3000) return;   // 导入院校库一批接一批：3 秒内不重复说（别的保存每次都说）
  ownerViewSync.b = S.book; ownerViewSync.at = Date.now();
  // 2026-12-13：没说成就不往下存——以前不管，断网那一下会把 Panda 窗口里的东西记到 K 那本账
  let msg = '网络不太稳定，没连上，请稍后再试';
  try { const r = await fetch(`${SB_URL}/rest/v1/rpc/owner_set_view`, {method: 'POST', headers: {apikey: SB_KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({k: KEY, b: S.book})});
    if (r.ok) return;
    const j = await r.json().catch(() => null); if (j && /[一-鿿]/.test(j.message || '')) msg = j.message; } catch(e) {}
  ownerViewSync.at = 0; throw new Error(msg);
}
async function rpc(fn, args = {}){
  if (PEEK && !PEEK_OK.has(fn)) throw new Error('现在是「打开看看」，只能看不能改。要改请回到你自己的教务页面');
  await ownerViewSync(fn);
  let r;
  try {
    r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {apikey: SB_KEY, 'Content-Type': 'application/json'},
      body: JSON.stringify({k: KEY, ...args}),
    });
  } catch(e) { throw new Error('网络不太稳定，没连上，请稍后再试'); }   // 断网、信号差时浏览器只会报英文 Failed to fetch
  const text = await r.text();
  let j = null; try { j = text ? JSON.parse(text) : null; } catch(e) {}
  if (!r.ok) {
    let m = (j && j.message) || '网络出错了，请稍后再试';
    // 数据库的英文报错翻成能看懂的话（我们自己写的中文提示原样显示）
    if (/invalid input syntax|violates not-null|null value/i.test(m)) m = '有一项没选或格式不对，请检查后再试';
    else if (/duplicate key/i.test(m)) m = '这条记录已经存在了';
    else if (/violates foreign key/i.test(m)) m = '关联的老师或学生不存在，请刷新页面后再试';
    else if (/^[\x00-\x7F]+$/.test(m)) m = '操作没成功，请刷新页面后再试（' + m + '）';
    throw new Error(m);
  }
  return j;
}

/* ───────── 小工具 ───────── */
const pad = n => String(n).padStart(2,'0');
const WD = '日一二三四五六';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const ds = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
// 2026-12-13：日期一律写成「12/16」（以前有的地方是 12.16）。和今天不同年的：以后的写上年份（2027/1/6），过去的隔了 60 天以上才写
const needY = s => !!TODAY && s.slice(0,4) !== TODAY.slice(0,4) && (s > TODAY || dBetween(s, TODAY) > 60);
const fmtMD = s => { const d = pd(s); return `${needY(s) ? d.getFullYear()+'年' : ''}${d.getMonth()+1}月${d.getDate()}日 周${WD[d.getDay()]}`; };
const sMD0 = s => `${+s.slice(5,7)}/${+s.slice(8,10)}`;   // 不带年份（上面已经有「几年几月」小标题的地方用）
const sMD = s => (needY(s) ? s.slice(0,4) + '/' : '') + sMD0(s);
const mins = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
const tstr = m => `${pad(Math.floor(m/60))}:${pad(m%60)}`;
const dBetween = (a,b) => Math.round((pd(b)-pd(a))/86400000);
const yen = n => '¥' + Math.round(n||0).toLocaleString('ja-JP');
// 币种：课程上写明（人民币 / 日元）；老数据没写时按老规则（4 位数以上算日元）
const curOf = c => (c && c.cur) || ((c && c.rate || 0) >= 1000 ? 'JPY' : 'CNY');
const curSel = (id, cur) => `<select id="${id}" aria-label="币种"><option value="CNY" ${cur!=='JPY'?'selected':''}>人民币</option><option value="JPY" ${cur==='JPY'?'selected':''}>日元</option></select>`;
// 2026-11-19：每一笔先按币种取整（日元到 1 円、人民币到 1 分），合计 = 每笔加起来，明细和合计对得上
// 2026-11-26：先把「小时 × 单价」这种乘出来的数收到 12 位有效数字再四舍五入——0.3333 × 450 在电脑里是 149.98499999…，
//   直接取整会得 149.98，数据库（十进制）算的是 149.99；两边要一样
const curRound = (n, cur) => { const d = cur==='JPY' ? 1 : 100; return Math.round(Number(((n||0) * d).toPrecision(12))) / d; };
const money = (n, cur) => cur==='JPY' ? '¥' + curRound(n, cur).toLocaleString('ja-JP') : curRound(n, cur).toLocaleString('zh-CN', {maximumFractionDigits: 2}) + ' 元';
// 2026-12-13（数据库第 84 步）：改过单价的课程记着每个价从哪天起（rates，从早到晚）；某一天的课按那天的价算。没改过的就是 rate 一个价
const rateOf = (c, d) => { const rs = c && Array.isArray(c.rates) ? c.rates : []; if (!rs.length || !d) return c || {}; let x = rs[0]; rs.forEach(y => { if (y.from <= d) x = y; }); return x; };
const rateTxt = c => (c && c.rate ? money(c.rate, curOf(c)) : '未设') + '/小时';
// 多种币种分开合计，比如「3,400 元 + ¥12,000」
const sumMoney = ls => { const t = {}; ls.forEach(([amt, cur]) => t[cur] = (t[cur]||0) + curRound(amt, cur)); return Object.keys(t).length ? Object.entries(t).sort().map(([c,v]) => money(v,c)).join(' + ') : money(0,'CNY'); };
const ymLabel = ym => `${+ym.slice(0,4)}年${+ym.slice(5)}月`;
const ymShift = (ym, n) => { const [y,m] = ym.split('-').map(Number); const d = new Date(y, m-1+n, 1); return `${d.getFullYear()}-${pad(d.getMonth()+1)}`; };
const HUES = ['--h1','--h2','--h3','--h4','--h5','--h6','--h7','--h8','--h9'];
const hueMap = {};
const hue = s => { const fi = typeof SUBJECTS !== "undefined" ? SUBJECTS.indexOf(s) : -1; if (fi >= 0) return `var(${HUES[fi]})`; if (!(s in hueMap)) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) % 9973; hueMap[s] = HUES[h % HUES.length]; }   // 不在固定科目里的：按名字算出一个固定的颜色，谁看、在哪一页看都一样
  return `var(${hueMap[s]})`; };
// 课表颜色按上课时间分：上午（0–12 点）/ 下午（12–18 点）/ 晚上（18–24 点）
const slotHue = t => { const h = +String(t).slice(0, 2); return h < 12 ? 'var(--am)' : h < 18 ? 'var(--pm)' : 'var(--ev)'; };
const slotLegend = () => '<span class="slot-lg"><i style="--hc:var(--am)"></i>上午<i style="--hc:var(--pm)"></i>下午<i style="--hc:var(--ev)"></i>晚上</span>';
// 固定科目（下拉选；不在里面的选「其他」自己填）
const SUBJECTS = ['日语','文综','数学','物理','化学','生物','不分科目'];
const KINDS = ['EJU','校内考','共通试验','面试','面谈','升学指导/规划','进度反馈'];   // 每节课的「课程」
// 艺术老师（老师档案里「类别」选艺术）排课时用这两组选项
const ART_SUBJECTS = ['素描','色彩','速写','漫画','插画','角色设计','动画','摄影','影像','设计','不分科目'];
const ART_KINDS = ['基础训练','作品集制作','实技对策','面试','面谈','研究计划书 / 志望理由书','升学指导/规划','进度反馈'];
// 教务老师（教务张老师、教务潘老师、教务金老师）：只用来排面谈、升学指导；不进老师档案、工资、链接
const isStaffT = tid => !!(DB.teachers.find(t => t.id===tid) || {}).staff;
const STAFF_KINDS = ['面谈','升学指导/规划','研究计划书 / 志望理由书','面试','进度反馈'];
const tCat = tid => isStaffT(tid) ? '教务' : (typeof CVS !== 'undefined' && CVS[tid] && CVS[tid].cat) || '学科';   // 老师类别：学科 / 艺术 / 教务
const subjsOf = tid => tCat(tid)==='艺术' ? ART_SUBJECTS : tCat(tid)==='教务' ? ['不分科目'] : SUBJECTS;
const kindsOf = tid => tCat(tid)==='艺术' ? ART_KINDS : tCat(tid)==='教务' ? STAFF_KINDS : KINDS;
const pyCmp = (() => { try { return new Intl.Collator('zh-Hans-CN-u-co-pinyin').compare; } catch(e) { return (a, b) => a.localeCompare(b, 'zh'); } })();   // 按拼音首字母排序
function subjField(id, cur){
  const other = cur && !SUBJECTS.includes(cur);
  return `<label class="field"><span>科目</span><select id="${id}" data-change="subj-sel"><option value="">选择科目…</option>${SUBJECTS.map(x => `<option ${x===cur?'selected':''}>${x}</option>`).join('')}<option value="__other" ${other?'selected':''}>其他（自己填）</option></select>
    <input type="text" id="${id}-x" value="${other ? esc(cur) : ''}" placeholder="写科目名称，例：电影" ${other ? '' : 'hidden'} style="margin-top:4px"></label>`;
}
const subjVal = id => val(id) === '__other' ? val(id + '-x').trim() : val(id);
// 菜单图标：按菜单名字配（四种身份共用）
const NAV_ICONS = (() => {
  const cal = '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>';
  const chat = '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/>';
  const flag = '<path d="M5 21V4h11l-2 4 2 4H5"/>';
  const me = '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>';
  const home = '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>';
  return {
    '总览': '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
    '课表与排课': cal, '课表': cal,
    '学生留言': '<path d="M4 5h16v11H8l-4 4z"/><path d="M12 13.5c-2-1.3-3-2.3-3-3.3a1.5 1.5 0 0 1 3-.4 1.5 1.5 0 0 1 3 .4c0 1-1 2-3 3.3z"/>',
    '改期 · 请假': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    '反馈审批': '<path d="M4 5h16v11H8l-4 4z"/><path d="M9 10l2 2 4-4"/>',
    '待处理': '<path d="M4 13l2.5-8h11l2.5 8v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
    '学生档案': '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><path d="M16 6h5M16 10h5M18 14h3"/>',
    '通关点检': flag, '通关': flag,
    '作品评估': '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/><path d="M8 21h8"/>', 'AI 看画': '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/><path d="M8 21h8"/>',
    '升学与出愿': '<path d="M3 9l9-5 9 5-9 5z"/><path d="M7 11v5c3 2 7 2 10 0v-5"/>',
    '院校库': '<path d="M3 21h18M5 21V10M19 21V10M9 21v-6h6v6M3 10l9-6 9 6"/>',
    '月度回访': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 13h8M8 17h5M8 3v4M16 3v4"/>',
    '月度家长反馈': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 13h8M8 17h5M8 3v4M16 3v4"/>',
    '月度': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 13h8M8 17h5M8 3v4M16 3v4"/>',
    '跟进记录': '<path d="M4 6h16M4 12h16M4 18h10"/>',
    '老师档案': '<circle cx="12" cy="7" r="3.5"/><path d="M5 21c1-4 3.5-6 7-6s6 2 7 6"/>',
    '课时与工资': '<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="2.5"/>',
    '链接与备份': '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    '链接与权限': '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    '数据备份': '<path d="M12 3v12M7 10l5 5 5-5M4 19h16"/>',
    '改动记录': '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4.5V9h4.5"/><path d="M12 7.5V12l3 2"/>',
    '首页': home, '概况': home,
    '作业': '<path d="M5 4h11l3 3v13H5z"/><path d="M9 12h6M9 16h6"/>',
    '上课记录': chat, '老师反馈': chat,
    '我的学生': '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 5 2 5.5 5"/>',
    '反馈·批改': '<path d="M4 5h16v11H8l-4 4z"/><path d="M9 10l2 2 4-4"/>',
    '档案': '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 16.5c.8-1.6 2-2.3 3.5-2.3s2.7.7 3.5 2.3M15 10h4M15 13h3"/>',
    '我的': me,
  };
})();
const navIcon = t => NAV_ICONS[t] ? `<svg class="nav-ic" viewBox="0 0 24 24" aria-hidden="true">${NAV_ICONS[t]}</svg>` : '';
const subjTag = s => `<span class="subj" style="--hc:${hue(s)}">${esc(s)}</span>`;
const TAGS_GOOD = ['优秀认真','积极配合','进步明显','基础扎实','主动提问'];
const TAGS_WARN = ['容易走神','未完成任务','基础需巩固','需要督促','今天状态有起伏'];
const tagWarn = t => TAGS_WARN.includes(t) || t==='基础薄弱' || t==='状态低迷';   // 后两个是 2026-12-13 以前的叫法，以前写的反馈里还有

/* ───────── 数据 ───────── */
let DB = null, TODAY = '';
const S = {page:'overview', tab:'a', month:'', calType:'all', calId:'', fbTab:'pending', sel:new Set(), editing:null, stuQ:'', payMonth:'', teaMonth:''};
const stu = id => DB.students.find(s => s.id===id) || {name:'（已删除）'};
const tea = id => DB.teachers.find(t => t.id===id) || {name:'（已删除）'};
const course = id => DB.courses.find(c => c.id===id);
const L = id => DB.lessons.find(l => l.id===id);
const fbOf = l => DB.feedbacks.find(f => f.lesson_id===l.id);
const cOfF = f => course(L(f.lesson_id).course_id);
const dur = l => (mins(l.end)-mins(l.start))/60;
const hTxt = n => +Number(n).toFixed(2);   // 2026-11-26：给人看的课时最多两位小数（50 分钟的课不再显示 0.8333333333333334）
const sameH = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;   // 两个课时算不算一样（和数据库同一个比法）
// 已经计入课时的课：教务确认上过、老师写了反馈、请假扣了课时、或者教务老师自己上完的课（和数据库 app.les_billed 同一个规则）
const lesBilled = l => !!l.done_manual || !!(l.has_fb || fbOf(l)) || (l.status==='leave' && Number(l.deduct) > 0) || (l.status==='scheduled' && lesEnded(l) && isStaffT(course(l.course_id)?.teacher_id));
const bjHM = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(11, 16);   // 现在几点（北京时间）
const bjAt = iso => new Date(iso).toLocaleString('sv-SE', {timeZone: 'Asia/Shanghai'}).slice(0, 16);   // 某个时刻的北京时间「YYYY-MM-DD HH:MM」
const lesEnded = l => l.date < TODAY || (l.date === TODAY && l.end <= bjHM());       // 这节课下课了吗
// 「已上课」= 老师写了反馈，或者教务手动确认过；时间过了但两样都没有 = 「待确认」，不计课时
// 教务老师的课（面谈、升学指导）下课时间一过就算已上
const isDone = l => l.status==='scheduled' && (l.has_fb || l.done_manual || !!fbOf(l) || (lesEnded(l) && isStaffT(course(l.course_id)?.teacher_id)));
const isPend = l => l.status==='scheduled' && lesEnded(l) && !isDone(l);   // 2026-11-19：今天下了课就算（以前要等到第二天）
const realH = l => l.actual_hours!=null ? Number(l.actual_hours) : dur(l);   // 实际上课时长（没改过就是排课时长）
const paidH = l => isDone(l) ? realH(l) : l.status==='leave' ? Number(l.deduct) : 0;
const hrsTag = l => l.actual_hours!=null && isDone(l) ? ` <span class="tag warn">实际 ${hTxt(realH(l))}h（排 ${hTxt(dur(l))}h）</span>` : '';
// 老师写反馈的「实际上课时长」选项：教务已经改过时长的，默认「保持」，老师不动就不会冲掉（数据库第 49 步）
const wHrsOpts = l => { if (!l) return ''; const pl = dur(l), hs = [...new Set([0.5,1,1.5,2,2.5,3,3.5,4].concat([h4(pl)]))].sort((a,b)=>a-b);
  return (l.actual_hours!=null ? `<option value="">保持 ${hTxt(realH(l))} 小时（已经记的${l.actual_note?'：'+esc(l.actual_note):''}）</option>` : `<option value="">和排课一样（${+pl.toFixed(2)} 小时）</option>`)
    + hs.map(h=>`<option value="${h}">${hTxt(h)} 小时${Math.abs(h - pl) < 1e-3 ?'（和排课一样）':''}</option>`).join(''); };
const timeFor = (l, tz) => `${l.start}–${l.end}`;   // 2026-10-13 起所有时间都是北京时间，不再换算
const lsOfS = sid => DB.lessons.filter(l => course(l.course_id)?.student_id===sid);
const lsOfT = tid => DB.lessons.filter(l => course(l.course_id)?.teacher_id===tid);
const fbOfS = sid => DB.feedbacks.filter(f => cOfF(f)?.student_id===sid);
const needFb = () => DB.lessons.filter(isPend);
const hasFb = l => !!(l.has_fb || fbOf(l));
// 课表格子里的小标记：✓ = 已写反馈，待 = 上完了还没写反馈
const fbMark = l => l.status!=='scheduled' || ['student','parent'].includes(ME().role) ? '' : hasFb(l) ? '<b class="mk ok" title="已写反馈">✓</b>' : isPend(l) ? '<b class="mk q" title="还没写反馈">待</b>' : '';
const ME = () => DB.me;
const isAdmin = () => ME().role==='admin';
const isTop = () => isAdmin() && ME().level==='top';
const canSched = () => isAdmin() || ME().role==='teacher';          // 排课、调课、删课（数据库里还会再按范围检查）
const myTz = () => 'CN';
const tzName = tz => '北京时间';
const wrap = m => tstr(((m % 1440) + 1440) % 1440);
const fromJST = t => t;   // 以前用来换算日本时间，现在全是北京时间，原样返回
const toJST = t => t;
// 2026-12-13：等教务审批的反馈（不含已经退给老师、等老师改的）；退给老师、还没改好的
const fbWait = f => f.status==='pending' && !f.back_at;
const fbBacked = () => DB.feedbacks.filter(f => f.status==='pending' && f.back_at && L(f.lesson_id) && course(L(f.lesson_id).course_id));
// 还没开始的课（停课、停一门课时问「后面排好的课怎么办」用）
const laterLs = ok => DB.lessons.filter(l => l.status==='scheduled' && !lesStarted(l) && !isDone(l) && ok(course(l.course_id) || {})).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
const planText = (cid, ym) => DB.plans.find(p => p.course_id===cid && p.ym===ym)?.text || '';
const reqOf = l => DB.requests.filter(q => q.lesson_id===l.id).slice(-1)[0];
const personOf = (role, field, id) => (DB.people||[]).find(p => p.role===role && p[field]===id && p.active);
// 这条反馈有没有留作业（写「无」「没有」的不算）
const hasHw = f => !/^(无|没有|暂无|—|-|\/)?$/.test((f.hw || '').trim());
// 写反馈时「三、课后作业」下面的按钮：点一下自动填「无」（2026-11-28；以前要手打，打成「今天不用做」会被当成留了作业去催学生）
// 写反馈时顶上那句（2026-12-13：以前是粉红底的一长句，每次都像出错）
const W_NOTE = '<div class="note soft w-note">学生马上能看到，家长在教务审核后能看到，请注意用词。<br>不方便给家长看的，写到「我的学生 → 私下备注」。</div>';
// 批改意见写了一半：记着（换页、学生中途重交都还在），批改完成就清掉
const grLeft = id => (S.grDraft && S.grDraft[id]) || '';
const W_NOHW = '<div class="row w-nohw"><button type="button" class="btn sm" data-act="w-nohw">这节没留作业</button><span class="muted xs">点一下自动填「无」，学生那边不会催交</span></div>';
// 作业到该交的时候了吗：交了就算；没交的，等这门课下一节课开始才算该交（后面没课了就等 7 天）
function hwDue(f){
  if (f.hw_sub) return true;
  const l = L(f.lesson_id); if (!l) return false;
  const nx = DB.lessons.filter(x => x.course_id === l.course_id && x.status !== 'cancelled' && x.date + x.start > l.date + l.start)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
  if (nx) return nx.date < TODAY || (nx.date === TODAY && nx.start <= bjHM());
  return Date.parse(l.date) + 7 * 864e5 < Date.parse(TODAY);
}
// okOnly：只算教务审批过的反馈（给家长的月报图片用：教务导出的要和家长自己看到的一个数，2026-11-28）
function monthStats(sid, ym, okOnly){
  // 取消的课不算应上。2026-11-28 晚：今天请的假当天就算（以前要到第二天才算，家长首页写「请假 1 次」、保存成图片却是 0 次）
  const ls = lsOfS(sid).filter(l => l.date.startsWith(ym) && l.status !== 'cancelled' && (l.date < TODAY || isDone(l) || (l.status === 'leave' && l.date === TODAY)));
  const actual = ls.filter(isDone).length, leave = ls.filter(l => l.status==='leave').length;
  const fs = fbOfS(sid).filter(f => (!okOnly || f.status==='approved') && L(f.lesson_id).date.startsWith(ym) && hasHw(f) && hwDue(f));
  return {req: ls.length, actual, leave, hwOk: fs.length ? Math.round(fs.filter(f => f.hw_sub).length / fs.length * 100) : 0, fbN: fs.length};
}
// 每门课最新一份作业。2026-11-28：停了的课不算（以前停课半年了，首页还一直催那份没交的作业）
const latestHw = sid => DB.courses.filter(c => c.student_id===sid && c.active!==false).map(c => DB.feedbacks.filter(f => L(f.lesson_id).course_id===c.id && hasHw(f)).slice(-1)[0]).filter(Boolean);   // 2026-11-19：写「无」的不算
// 作业分四组：这次要交的（每门课最新一份）、以前没交的（最近 12 份里的，停了的课不算）、等批改、批改好了。首页的数字和作业页都用这一个
function hwGroups(sid){
  const cur = latestHw(sid), rest = fbOfS(sid).filter(f => !cur.includes(f) && hasHw(f)), older = rest.filter((f, i) => i >= rest.length - 12 || !f.hw_sub || !f.hw_fb).reverse(), all = [...cur, ...older];   // 2026-11-29：最近 12 份＋更早但还没交、或者交了还没批改的（只有批改完的旧作业才只留最近的）
  return {now: cur.filter(f => !f.hw_sub), late: older.filter(f => !f.hw_sub && cOfF(f)?.active !== false), wait: all.filter(f => f.hw_sub && !f.hw_fb), done: [...cur, ...rest.slice().reverse()].filter(f => f.hw_fb)};   // 2026-12-13：批改好的给全部，数字才对；页面上先列 10 份，点「看以前的」再多列
}
const hwUnsub = sid => { const G = hwGroups(sid); return [...G.now, ...G.late]; };   // 没交的作业（这次的＋以前的）

let lastLoad = 0, LOAD_ERRS = [], LOAD_STALE = 0;
// 有填了一半没保存的内容（弹窗里或页面上），刷新前先问一句（2026-11-21）
const unsavedAsk = () => !((document.getElementById('modal-root')?.dataset.dirty) || (typeof S !== 'undefined' && S.dirtyMain)) || confirm('有填了一半还没保存的内容，刷新会丢掉。确定刷新吗？');
// B低3 页面一直开着、过了北京时间半夜 12 点：自动换成新的一天（2026-11-21）
setInterval(() => { if (typeof DB === 'undefined' || !DB || !TODAY) return; if (new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) !== TODAY) refresh(0); }, 60000);
// 2026-11-19：有几样没读出来、或者后台刷新失败时，顶上说一声（不然页面上看着像「没有」）
function loadBar(){
  const old = document.getElementById('load-bar'); if (old) old.remove();
  if (!LOAD_ERRS.length && !LOAD_STALE) return;
  const d = document.createElement('div'); d.id = 'load-bar'; d.className = 'upd-bar load-bar'; d.setAttribute('role', 'status');
  d.innerHTML = `<span>${LOAD_ERRS.length ? `有几样没读出来：${esc(LOAD_ERRS.join('、'))}，页面上这几处可能是空的` : `网络不太稳定，页面上是 ${esc(new Date(LOAD_STALE + 8 * 3600e3).toISOString().slice(11, 16))} 读的，最新的改动可能还没显示`}</span><button type="button" class="upd-go">刷新</button><button type="button" class="upd-x" aria-label="先不管" title="先不管">✕</button>`;
  d.querySelector('.upd-go').onclick = () => { if (unsavedAsk()) location.reload(); };
  d.querySelector('.upd-x').onclick = () => d.remove();
  document.body.appendChild(d);
}
let LOAD_SEQ = 0;
// 页面开着过了半夜：原来停在「今天 / 这个月 / 这一周」的，跟着走到新的一天；自己翻到别的日子的不动（2026-12-13）
function dayRoll(was){
  const m0 = was.slice(0,7), m1 = TODAY.slice(0,7), onToday = !S.pDay || S.pDay === was || !S.pDay.startsWith(S.pMonth || m0);
  if ((S.pMonth || m0) === m0 && onToday) { if (S.pMonth) S.pMonth = m1; if (S.pDay) S.pDay = TODAY; }
  if (S.month === m0) S.month = m1;
  if (S.teaMonth === m0) S.teaMonth = m1;
  if (typeof v2WkMon === 'function') { const w0 = v2WkMon(was), w1 = v2WkMon(TODAY); ['v2wk', 'v2twk', 'week'].forEach(k => { if (S[k] === w0) S[k] = w1; }); }
  if (S.v2day === was) S.v2day = TODAY;
}
async function load(){
  // 2026-11-19：先读进 D，全部读完才一起换成 DB；读的过程中页面还用上一次筛好的数据（总管理在 K 视图不会一闪出两本账）
  // 2026-11-21：每次读编个号，中途又开始了新的一次，这次就不用了（免得慢的旧数据盖掉刚保存后的新数据）
  const my = ++LOAD_SEQ, stale = () => my !== LOAD_SEQ;
  const D = await (PEEK ? rpc('app_load_peek', {ak: PEEK_ADMIN}) : rpc('app_load')); if (stale()) return; lastLoad = Date.now();
  D.changes = [];
  if (D.me.role === 'grader') { TODAY = D.today; LOAD_ERRS = []; LOAD_STALE = 0; DB_ALL = DB = graderData(D); return; }   // 评估老师：只有「作品评估」，别的都不读（art.js）
  const errs = [];
  if (D.me.role==='admin' || D.me.role==='teacher'){ try { D.changes = await rpc('changes_load') || []; } catch(e) { errs.push('老师排课申请'); } }
  if (D.me.role==='admin' && D.me.level==='top'){ try { const sl = await rpc('admin_short_links'); SHORT = Object.fromEntries(sl.map(x => [x.key, x.skey])); SIGN = Object.fromEntries(sl.map(x => [x.key, PEEK && x.key === KEY ? {...x, login: null} : x])); } catch(e) { errs.push('短链接'); } }
  const was = TODAY; TODAY = D.today; if (was && was !== TODAY) dayRoll(was);
  D.lessons.sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
  if (!DB) DB = D;   // 第一次打开：下面几样只看 DB.me（是谁）
  if (!S.month) S.month = TODAY.slice(0,7);
  if (!S.payMonth) S.payMonth = ymShift(TODAY.slice(0,7), -1);
  if (!S.teaMonth) S.teaMonth = TODAY.slice(0,7);
  try { const ck = await rpc('checks_load') || {templates: [], lists: []}; if (stale()) return; CK = ck; } catch(e) { if (stale()) return; CK = {templates: [], lists: []}; errs.push('通关点检'); }
  if (typeof cvLoad === 'function') { await cvLoad(); if (stale()) return; }   // 老师履历（teacher_cv.js）
  if (typeof msgLoad === 'function') { await msgLoad(); if (stale()) return; }   // 学生留言（msgs.js）
  if (typeof wkLoad === 'function') { await wkLoad(); if (stale()) return; }   // 今日单词记住的词（word.js）
  if (typeof rvxLoad === 'function') { await rvxLoad(); if (stale()) return; }   // 面谈原始纪要、AI 写法要求（track.js，只有教务）
  if (['admin','teacher'].includes(D.me.role) && typeof CVS_OK !== 'undefined' && !CVS_OK) errs.push('老师履历');
  if (typeof MSGS_OK !== 'undefined' && !MSGS_OK) errs.push('学生留言');
  if (typeof WK_OK !== 'undefined' && !WK_OK) errs.push('今日单词');
  if (D.me.role === 'admin' && typeof RVX !== 'undefined' && !RVX.ok) errs.push('面谈原始纪要');
  LOAD_ERRS = errs; LOAD_STALE = 0; setTimeout(loadBar);
  DB_ALL = D; DB = bookView(DB_ALL);   // 总管理：按「全部 / Project K / Panda」筛选；其他人原样
}
// 链接已经停用：清掉这一页上所有内容（弹窗、速览、提示条一起），只留一句话。之后不再重画
let KEY_DEAD = false;
function keyDead(){
  if (KEY_DEAD) return; KEY_DEAD = true;
  try { closeModal(); } catch(e) {}
  ['v2-peek', 'load-bar'].forEach(id => { const x = document.getElementById(id); if (x) x.remove(); });
  document.body.classList.remove('v2', 'busy');
  render = function(){};
  DB = null; DB_ALL = null;
  try { if (typeof progCacheDrop === 'function') progCacheDrop(); } catch(e) {}   // 链接失效：这台电脑上记着的院校库目录也清掉（schools.js）
  app.innerHTML = '<div class="center"><h2>这个链接已失效</h2><p class="muted">链接可能已经停用或更换。请联系教务老师重新发一条链接。</p><p><button class="btn" data-act="sgn-page">用登录名打开</button></p></div>';
}
// 点菜单、切回这个网页时：先马上显示，再在后台取最新数据（别人刚写的反馈、刚排的课）再画一遍
// 正在打字或开着弹窗时不重画，免得把填了一半的内容冲掉
async function refresh(minGap = 3000){
  if (KEY_DEAD || Date.now() - lastLoad < minGap) return;
  try { await load(); } catch(e) {
    if (/链接无效或已停用|这条链接已经停用或换过了|只能在你自己的教务·管理链接打开过的浏览器里用/.test(String((e && e.message) || ''))) { keyDead(); return; }   // 2026-11-29：链接被停用 / 换掉了——把页面清掉（以前内容还留着，只说「网络不太稳定」）
    if (!LOAD_STALE) LOAD_STALE = lastLoad; loadBar(); return; }
  const busy = document.querySelector('.modal') || S.dirtyMain || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  // 2026-11-25：院校库页不跟着后台刷新重画（它的内容不在这次读的数据里；重画会把点开的学校、专业卡片全收起来）
  if (!busy && !(S.page === 'schools' && document.querySelector('.pg-card[open], .v2-scblk[open]')) && !document.getElementById('lb-root')) render();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && DB) refresh(30000); });

/* ───────── 有新版本时提醒刷新（2026-11-18）─────────
   页面开着不刷新就一直是旧版本。切回这个页面、或者开着每隔 5 分钟，看一眼网站的版本号；
   变了就在顶上提醒「系统有更新，点这里刷新」。不自己刷新，免得把正在填的内容冲掉 */
const APP_VER = (() => { const sc = document.querySelector('script[src*="app.js?v="]'); return sc ? decodeURIComponent(sc.src.split('v=')[1] || '') : ''; })();
let verChecked = 0, verDismissed = '';
async function checkVersion(){
  if (!APP_VER || APP_VER.startsWith('dev') || Date.now() - verChecked < 60000) return;   // dev＝本机预览，不提醒
  verChecked = Date.now();
  try {
    const r = await fetch('version.txt?t=' + Date.now(), {cache: 'no-store'}); if (!r.ok) return;
    const v = (await r.text()).split(String.fromCharCode(10))[0].trim();
    if (v && v !== APP_VER && v !== verDismissed) showUpdateBar(v);
  } catch(e) {}
}
function showUpdateBar(v){
  const old = document.getElementById('upd-bar'); if (old) { old.dataset.v = v; return; }   // 提示还开着又出了新版本：记住最新的
  const d = document.createElement('div'); d.id = 'upd-bar'; d.className = 'upd-bar'; d.setAttribute('role', 'status'); d.dataset.v = v;
  d.innerHTML = '<span>系统有更新</span><button type="button" class="upd-go">点这里刷新</button><button type="button" class="upd-x" aria-label="先不刷新" title="先不刷新">✕</button>';
  d.querySelector('.upd-go').onclick = () => { if (unsavedAsk()) location.reload(); };
  d.querySelector('.upd-x').onclick = () => { verDismissed = d.dataset.v; d.remove(); };   // 点了 ✕：这个版本不再提醒，再有新版本才提醒
  document.body.appendChild(d);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });
setInterval(() => { if (document.visibilityState === 'visible') checkVersion(); }, 5 * 60000);
// 做完一个操作：刷新数据、重画页面、提示结果
async function act(fn, args, okMsg, after){
  // 2026-11-19：上一个操作还没做完就不再发（双击、慢网连点）；保存成功但刷新失败时说清楚「已经保存了」，免得再点一次又存一份
  if (act.busy) { toast('上一个操作还在进行，请稍等一下', true); throw new Error('busy'); }
  act.busy = true; document.body.classList.add('busy');
  try {
    let r;
    try { r = await rpc(fn, args); } catch(e){ toast(e.message, true); throw e; }
    try { await load(); }
    catch(e){ try { if (after) after(r); } catch(_){} render(); toast('已经保存好了，但页面没刷新出来。请刷新一下页面再看，不用再点保存', true, 6000); return r; }
    if (/^admin_link_/.test(fn) && typeof ART !== 'undefined') ART.at = 0;   // 链接停用、删掉、改名：作品评估的名单下次打开重新读
    if (after) after(r); render(); if (okMsg) toast(typeof okMsg==='function' ? okMsg(r) : okMsg); return r;
  } finally { act.busy = false; document.body.classList.remove('busy'); }
}

/* ───────── 渲染入口 ───────── */
const app = document.getElementById('app');
function render(){
  S.dirtyMain = false;   // 重画以后页面上没有填了一半的内容了
  const me = ME(); if (me.role === 'grader') return graderPage();
  const label = me.role==='admin' ? (me.owner ? '总管理' : me.level==='top' ? '教务 · 管理' : '教务') : {teacher:'任课老师', student:'学生', parent:'家长'}[me.role];
  setTimeout(labelTables);
  app.innerHTML = (PEEK ? `<div class="peek-bar" role="status"><span>正在用「打开看看」查看 <b>${esc(me.name)}</b> 的页面：只能看、不能改，不留登录记录。</span><button class="btn sm" data-act="peek-close">关掉这一页</button></div>` : '') + `<header class="top"><h1><span class="logo" aria-hidden="true">教</span>学生教务管理系统</h1>${me.owner ? bookSwitch() : ''}<span class="who"><span class="who-av" aria-hidden="true">${esc(String(me.name||'').slice(0,1))}</span><span>${esc(me.name)}${me.role==='student' ? '同学' : ''}</span>${me.role==='student' || me.role==='parent' || me.owner ? '' : `<small>${label}</small>`}</span>${['student','parent'].includes(me.role) ? '' : '<button class="btn sm" data-act="logout" title="让这台设备忘掉你的链接">退出</button>'}${me.role==='admin' && typeof sgnLink==='function' ? sgnLink('btn sm') : ''}</header>` + (isAdmin() ? adminView() : phoneView());
}

/* ═════════════ 教务端 ═════════════ */
function adminView(){
  // 2026-10-29 菜单从 15 项并成 11 项：改期·请假、老师排课申请、反馈审批、学生留言、跟进记录 → 「待处理」的五个页签；
  // 链接与权限、数据备份 → 「链接与备份」；月度回访 改名「月度家长反馈」。每页里面的功能原样搬过去
  const todoN = todoTabs().reduce((a, t) => a + (t[2] || 0), 0);
  const stuGrp = ['学生',[['students','学生档案'],['reviews','月度家长反馈'],['apply','升学与出愿'],['schools','院校库'],['checks','通关点检'],...(typeof pgArt==='function' ? [['art','作品评估']] : [])]];
  const items = isTop()
    ? [['日常',[['overview','总览'],['calendar','课表与排课'],['todo','待处理',todoN]]], stuGrp,
       ['管理',[['teachers','老师档案'],['payroll','课时与工资'],['sys','链接与备份'],['log','改动记录']]]]
    : [['日常',[['overview','总览'],['calendar','课表与排课'],['todo','待处理',todoN]]], stuGrp];
  const nav = items.map(([g,list]) => `<div class="grp">${g}</div>` + list.map(([k,t,n]) =>
    `<button class="nav ${S.page===k || (k==='students' && S.page==='student')?'on':''}" data-act="page" data-v="${k}">${navIcon(t)}<span>${t}</span>${n?`<span class="cnt">${n}</span>`:''}</button>`).join('')).join('');
  const P = {todo:pgTodo, sys:pgSys, log:typeof pgLog==='function' ? pgLog : pgOverview, checks:pgChecks, overview:pgOverview, calendar:pgCalendar, apply:pgApply2, reviews:pgReviews, students:pgStudents, student:pgStudent, teachers:pgTeachers, payroll:pgPayroll, schools:pgSchools, ...(typeof pgArt==='function' ? {art:pgArt} : {})};
  const page = (isTop() || ['overview','calendar','todo','students','student','checks','apply','schools','reviews','art'].includes(S.page)) ? (P[S.page]||pgOverview) : pgOverview;
  return `<div class="layout"><nav class="side" aria-label="教务导航">${nav}</nav><main class="main">${page()}</main></div>`;
}
const scopeNote = () => !isTop() ? `<div class="scope">你负责 ${DB.students.length} 位学生，只显示他们的资料。</div>` : '';

/* ───────── 老师的排课 / 调课 / 删课申请（教务审批后才生效） ───────── */
const isT = () => ME().role==='teacher';
const chPend = () => (DB.changes||[]).filter(x => x.status==='pending');
const chPendOf = lid => chPend().find(x => x.lesson_id===lid);
// 2026-11-18：老师提交申请后、教务批之前就写了反馈 → 写了反馈的课不能再改，这条批不了（第 54 步以后写反馈时会自动关掉）
const chStuck = x => !!(x.status==='pending' && x.kind!=='add' && L(x.lesson_id) && fbOf(L(x.lesson_id)));
const chKind = {add:'排课', move:'调课', delete:'删课'};
// 审批反馈时带上打开页面时看到的版本：老师在这之后改过的，数据库不批（第 60 步）
// 2026-11-21：版本按「画在屏幕上 / 勾选的时候」的，不按点击时内存里最新的（后台刷新了但页面没重画时，按的是你看到的那一版）
const fbVers = ids => Object.fromEntries(ids.map(id => [id, (S.selVer || {})[id] || (DB.feedbacks.find(f => f.id === id) || {}).ver]).filter(x => x[1]));
const tShow = t => esc(t);   // 申请里的时间是老师那边发来的，显示前一定转义（体检 C-01）
function chText(x){
  if (x.kind==='add'){ const ds = x.d.dates || []; return `${ds.length} 节：${ds.slice(0,8).map(sMD).join('、')}${ds.length>8?' 等':''} · ${tShow(x.d.st)}–${tShow(x.d.et)}${x.d.makeup?' · 补课':''}${x.d.kind?` · ${esc(x.d.kind)}`:''}${x.d.topic?` · 内容：${esc(x.d.topic)}`:''}${x.d.murl?` · 已填上课链接${ds.length>1?(x.d.mall?'（每节都用）':'（只填第一节）'):''}`:''}`; }
  const wd = d => `${sMD(d)} 周${WD[pd(d).getDay()]}`;
  const o = x.old ? `${wd(x.old.date)} ${tShow(x.old.start)}–${tShow(x.old.end)}` : '（这节课已不在）';
  if (x.kind==='delete') return `删掉 ${o} 这节课`;
  const nd = x.d.date || x.old?.date, ns = x.d.start || x.old?.start, ne = x.d.end || x.old?.end;
  const timeCh = !!(x.d.date || x.d.start || x.d.end), parts = [];
  // 2026-11-18：以前只写时间的变化，老师改「课程」、取消调课标记时卡片是空的。现在每一种改动都写出来
  if (x.d.kind!=null){ const ok = x.status==='pending' ? (L(x.lesson_id)?.kind || '') : '';
    parts.push(ok && ok!==x.d.kind ? `课程「${esc(ok)}」改成 <b>「${esc(x.d.kind)}」</b>` : `课程改成 <b>「${esc(x.d.kind)}」</b>`); }
  if (x.d.makeup!=null) parts.push(x.d.makeup ? '<b>标为补课</b>' : '<b>取消补课标记</b>');
  if (x.d.moved===false) parts.push(timeCh ? '只改时间，不算调课' : '<b>取消「调课」标记</b>');
  const head = timeCh ? `${o} → <b>${wd(nd)} ${tShow(ns)}–${tShow(ne)}</b>` : `${o} 这节课`;
  return head + (parts.length ? '：' + parts.join('；') : timeCh ? '' : '：（没有具体改动）') + (x.d.note && x.d.note!=='已调课' ? ` · 原因：${esc(x.d.note)}` : '');
}
// 卡片左边的小标签：改了时间才叫「调课」，只改课程、补课标记这些叫「修改」
const chLabel = x => x.kind!=='move' ? chKind[x.kind] : !(x.d.date || x.d.start || x.d.end) ? '修改' : x.d.moved===false ? '改时间' : '调课';
// 老师看过的处理结果，点「知道了」就不再显示（记在这台设备上；7 天后也会自动消失）
const chSeen = () => { try { return JSON.parse(localStorage.getItem('jw_chseen') || '[]'); } catch(e) { return []; } };
const chStatus = x => x.status==='pending' ? '<span class="tag warn">等教务审批</span>' : x.status==='approved' ? `<span class="tag ok">已批准</span>` : x.status==='rejected' ? '<span class="tag seal">未批准</span>' : x.result ? '<span class="tag mute">已关掉</span>' : '<span class="tag mute">已撤回</span>';
// 老师申请会不会撞课（网页先查一遍给教务看；批准时数据库还会再严格查）
// 返回 ['11/21 老师已有 朴世珍 的课 19:00–21:00', …]；也查「两条待批申请互相撞」
function chClash(x){
  const all = (ownerUI() && typeof DB_ALL !== 'undefined' && DB_ALL) || DB, cOf = id => all.courses.find(c => c.id===id), c = cOf(x.course_id);   // K 视图只看 K（2026-11-21）
  if (!c || x.kind==='delete') return [];
  const slots = x.kind==='add' ? (x.d.dates||[]).map(d => [String(d).slice(0,10), tShow(x.d.st), tShow(x.d.et), null])
    : (x.d.date || x.d.start || x.d.end) && x.old ? [[x.d.date || x.old.date, x.d.start || x.old.start, x.d.end || x.old.end, x.lesson_id]] : [];
  const out = [], md = d => `${+d.slice(5,7)}/${+d.slice(8,10)}`;
  // 2026-11-26：名字也从「两本账合起来」的那份里找（Panda 视图里另一本账的学生，以前显示成「（已删除）」）
  const sN = id => (all.students.find(s => s.id===id) || {name:'（已删除）'}).name, tN = id => (all.teachers.find(t => t.id===id) || {name:'（已删除）'}).name;
  slots.forEach(([d, st, et, except]) => {
    all.lessons.filter(l => l.date===d && l.status==='scheduled' && l.id!==except && l.start < et && st < l.end).forEach(l => { const c2 = cOf(l.course_id); if (!c2) return;
      if (c2.teacher_id===c.teacher_id) out.push(`${md(d)} 老师已有 ${sN(c2.student_id)} 的课 ${l.start}–${l.end}`);
      else if (c2.student_id===c.student_id) out.push(`${md(d)} 学生已有 ${tN(c2.teacher_id)} 的课 ${l.start}–${l.end}`); });
    chPend().filter(y => y.id!==x.id && y.kind==='add').forEach(y => { const cy = cOf(y.course_id); if (!cy || (cy.teacher_id!==c.teacher_id && cy.student_id!==c.student_id)) return;
      if ((y.d.dates||[]).some(d2 => String(d2).slice(0,10)===d) && tShow(y.d.st) < et && st < tShow(y.d.et)) out.push(`${md(d)} 和另一条待批的申请（${y.by_name} · ${sN(cy.student_id)}）撞了`); });
  });
  return [...new Set(out)];
}
// 2026-11-28：学生名字。教务在新版里点一下，右边滑出这位学生的「速览」（v2d.js），不用离开正在办的那一页；其余情况（旧版、老师自己看）就是普通的字
const stuN = sid => { const n = esc(stu(sid).name); return typeof v2PeekOn === 'function' && v2PeekOn() && DB.students.some(s => s.id === sid) ? `<button type="button" class="stu-n" data-act="v2-peek" data-v="${sid}" title="点一下，在右边看这位学生的近况">${n}</button>` : n; };
function chCard(x, forAdmin){
  const cl = forAdmin && x.status==='pending' ? chClash(x) : [];
  const stuck = chStuck(x);
  const c = course(x.course_id) || {}, who = forAdmin ? `<b>${esc(x.by_name)}</b> · ${stuN(c.student_id)} ${c.subject?subjTag(c.subject):''}` : `<b>${esc(stu(c.student_id).name)}</b> ${c.subject?subjTag(c.subject):''}`;
  return `<div class="li li-ch ${cl.length?'li-clash':''}"><span class="tag ${x.kind==='delete'?'seal':x.kind==='add'?'blue':'warn'}">${chLabel(x)}</span><div class="grow">${who}<br><span class="small">${chText(x)}</span>
    ${cl.length ? `<div class="ch-clash">撞课：${cl.map(esc).join('；')}</div>` : ''}
    ${stuck ? `<div class="ch-clash">${forAdmin ? '老师已经写了这节课的反馈，写了反馈的课不能再改，这条批不了。点「关掉」就行，课和反馈都不受影响。' : '这节课你已经写了反馈，不能再改了，这条申请会被关掉。'}</div>` : ''}
    ${x.status==='withdrawn' && x.result ? `<div class="xs muted">已关掉：${esc(x.result)}</div>` : ''}
    ${x.status!=='pending' && x.status!=='withdrawn' ? `<div class="xs" style="color:${x.status==='approved'?'var(--ok)':'var(--seal)'}">${x.status==='approved'?'已批准':'未批准'}（${esc(x.handled_by||'')}）${x.result?'：'+esc(x.result):''}${x.reply?'：'+esc(x.reply):''}</div>`:''}</div>
    ${x.status==='pending' ? (forAdmin ? (stuck ? `<span class="row"><button class="btn pri sm" data-act="ch-close" data-v="${x.id}">关掉</button></span>` : `<span class="row"><button class="btn sm" data-act="ch-no" data-v="${x.id}">不批准</button><button class="btn pri sm" data-act="ch-ok" data-v="${x.id}">批准</button></span>`) : `<span class="row">${chStatus(x)}<button class="btn sm" data-act="ch-withdraw" data-v="${x.id}">撤回</button></span>`) : (forAdmin ? '' : `<span class="row">${chStatus(x)}<button class="btn sm" data-act="ch-seen" data-v="${x.id}">知道了</button></span>`)}</div>`;
}
// 待确认：按老师数一下「X 老师 3 节」
const pendByT = ls => { const n = {}; ls.forEach(l => { const t = tea(course(l.course_id).teacher_id).name; n[t] = (n[t]||0) + 1; });
  return Object.entries(n).map(([t,k]) => `<b>${esc(t)}</b> ${k} 节`).join('、'); };
const pendRow = l => { const c=course(l.course_id); return `<div class="li li-pend"><span class="tag warn">待确认</span><div class="grow">${esc(tea(c.teacher_id).name)} · ${stuN(c.student_id)} ${subjTag(c.subject)}<br><span class="muted xs">${fmtMD(l.date)} ${l.start}–${l.end} · ${dBetween(l.date,TODAY) ? dBetween(l.date,TODAY) + ' 天没写反馈' : '今天刚下课，还没写反馈'}</span></div>
  <span class="row li-acts"><button class="btn sm" data-act="copy-remind" data-v="${l.id}">复制提醒</button><button class="btn sm" data-act="lesson" data-v="${l.id}">改时长 / 取消</button><button class="btn pri sm" data-act="lstate" data-was="${lesKey(l)}" data-v="${l.id}|done|q">已上课</button></span></div>`; };
function pgOverview(){
  const today = DB.lessons.filter(l => l.date===TODAY);
  const pend = DB.feedbacks.filter(fbWait);
  const miss = needFb();
  const reqs = DB.requests.filter(q => q.status==='pending');
  const bad = DB.feedbacks.filter(f => f.confirm==='不满意' && L(f.lesson_id).date >= ymShift(TODAY.slice(0,7),-1)+'-01');
  const empty = !DB.students.length;
  const evs = upcomingEvents(14), fus = (DB.followups||[]).filter(f=>f.next_date && f.confirm!=='已确认' && f.next_date<=TODAY);
  return `<div class="ph"><h2>总览</h2><span class="muted small">${fmtMD(TODAY)}</span></div>${scopeNote()}
  ${empty && isTop() ? `<div class="note">系统是空的，按这个顺序开始：① <b>老师档案</b>里添加老师 → ② <b>学生档案</b>里添加学生，并在学生里添加课程（哪位老师、什么科目、单价）→ ③ <b>课表与排课</b>里排课 → ④ <b>链接与备份</b>里复制每个人的专属链接发给他们。</div>` : ''}
  <div class="stats">
    <button class="stat" data-act="page" data-v="calendar"><small>今天的课</small><b>${today.filter(l=>l.status!=='cancelled').length}</b></button>
    ${isTop() ? `<button class="stat ${reqs.length?'al':''}" data-act="page" data-v="requests"><small>待处理申请</small><b>${reqs.length}</b></button>
    <button class="stat ${pend.length?'al':''}" data-act="page" data-v="feedback"><small>待审批反馈</small><b>${pend.length}</b></button>` : ''}
    <button class="stat ${chPend().length?'al':''}" data-act="page" data-v="requests-ch"><small>老师排课申请</small><b>${chPend().length}</b></button>
    <button class="stat ${miss.length?'al':''}" data-act="page" data-v="feedback-missing"><small>待确认的课</small><b>${miss.length}</b></button>
  </div>
  ${ownerClashBlock()}
  <div class="grid2 ov-grid">
    <div class="ov-col">
    <section class="card ov-today"><h3>今天的课</h3><div class="list">${today.length ? today.map(l => { const c=course(l.course_id);
      return `<div class="li"><span class="num ov-t">${l.start}–${l.end}</span><div class="grow"><b>${esc(stu(c.student_id).name)}</b> · ${esc(tea(c.teacher_id).name)} ${subjTag(c.subject)}</div>${l.status==='leave'?'<span class="tag seal">请假</span>':l.status==='cancelled'?'<span class="tag mute">已取消</span>':''}</div>`}).join('') : '<div class="empty">今天没有课</div>'}</div></section>
    <section class="card ov-exam"><div class="row"><h3 style="margin:0 auto 0 0">近期考试 <span class="muted small" style="font-weight:400">14 天内</span></h3><button class="btn sm" data-act="page" data-v="apply">升学与出愿 ›</button></div><div class="list">${evs.length ? evs.map(e=>`<div class="li"><span class="tag ${e.days<=7?'seal':'mute'}">${e.days===0?'今天':e.days+' 天'}</span><div class="grow"><b>${esc(stu(e.t.student_id).name)}</b> · ${esc(e.t.school)}</div><span class="num small ov-d">${e.label} ${sMD(e.date)}</span></div>`).join('') : '<div class="empty">14 天内没有考试</div>'}</div></section>
    </div>
    <section class="card ov-todo"><h3>需要处理</h3><div class="list">
      ${isTop() ? reqs.map(q => { const l=L(q.lesson_id), c=course(l.course_id); return `<div class="li"><span class="tag ${q.type==='请假'?'seal':'warn'}">${q.type}</span><div class="grow">${esc(stu(c.student_id).name)} · ${sMD(l.date)} ${esc(c.subject)}：${esc(q.reason)}</div><button class="btn sm" data-act="page" data-v="requests">去处理</button></div>`}).join('') : ''}
      ${isTop() && pend.length ? `<div class="li"><span class="tag seal">审批</span><div class="grow">${pend.length} 条反馈等待审批，审批后家长才能看到</div><button class="btn sm" data-act="page" data-v="feedback">去审批</button></div>` : ''}
      ${bad.map(f => { const l=L(f.lesson_id), c=course(l.course_id); return `<div class="li"><span class="tag seal">不满意</span><div class="grow">${esc(stu(c.student_id).name)} 对 ${sMD(l.date)} ${esc(tea(c.teacher_id).name)} 的课评价「不满意」</div></div>`}).join('')}
      ${chPend().map(x => chCard(x, true)).join('')}
      ${miss.length ? `<div class="li"><span class="tag warn">待确认</span><div class="grow">${pendByT(miss)}<br><span class="muted xs">上课时间过了、老师还没写反馈的课，暂时不计课时和工资。</span></div>${miss.length>1?`<button class="btn sm" data-act="done-all">全部标为已上课</button>`:''}</div>` : ''}
      ${miss.length ? `<details class="ov-more"><summary>逐条处理（${miss.length} 节）</summary>${miss.slice(0,8).map(pendRow).join('')}${miss.length>8?`<div class="muted xs" style="padding:4px 2px">还有 ${miss.length-8} 节，在「待处理 → ${isTop()?'反馈审批 → 待确认':'待确认的课'}」里看全部</div>`:''}</details>` : ''}
      ${fus.map(f=>`<div class="li"><span class="tag gold">跟进</span><div class="grow">${esc(stu(f.student_id).name)} · ${esc(f.next_action||f.task||'')}（${sMD(f.next_date)}）</div><button class="btn sm" data-act="fu-edit" data-v="${f.id}">更新</button></div>`).join('')}
      ${!chPend().length && !reqs.length && !pend.length && !bad.length && !miss.length && !fus.length ? '<div class="empty">没有要处理的事</div>' : ''}
    </div></section>
  </div>`;
}

// 考试日（来自「升学与出愿」的一次结果 / 笔试 / 面试 / 结果日，第 45 步起每场能写时间、备注）：在课表上标出来，不算课
// 教务在课表上加 / 改 / 删考试的弹窗在 exams.js
const EXAM_KEYS = [['first_result','一次结果'],['written_date','笔试'],['interview_date','面试'],['result_date','结果']];
// 2026-12-13：这所学校不用再往下走了（资料标了「已放弃」，或者出愿结果是落榜 / 放弃）——以后的考试、日程不再显示、不再提醒；以前的留着
const tgOff = t => t.doc_status==='已放弃' || ['落榜','放弃'].includes(t.result);
const exLabel = (t, k) => k==='result_date' && t.first_result ? '最终结果' : (EXAM_KEYS.find(x => x[0]===k) || [k,k])[1];
// sids：一位学生（编号）、好几位（编号数组），或 null＝全部；ym：只要这个月的（可不填）
function examsOf(sids, ym){
  const ok = sids==null ? () => true : Array.isArray(sids) ? id => sids.includes(id) : id => id===sids;
  const out = [];
  (DB.targets||[]).filter(t => ok(t.student_id)).forEach(t => EXAM_KEYS.forEach(([k]) => { const d = t[k]; if (!d || (ym && !d.startsWith(ym)) || (d >= TODAY && (tgOff(t) || t.result==='合格'))) return;   // 合格的也不用再考了
    const inf = (t.exam_info && t.exam_info[k]) || {};
    out.push({date:d, kind:k, label:exLabel(t,k), school:t.school, sid:t.student_id, tid:t.id, time:String(inf.time||''), note:String(inf.note||'')}); }));
  return out.sort((a,b) => a.date.localeCompare(b.date) || exMin(a.time) - exMin(b.time));
}
// 时间里认得出的开始钟点换成分钟（「9:30–11:30」→570、「13時」→780）；没写或认不出（「上午」「待定」）排在后面
const exMin = tm => { const m = String(tm||'').match(/(\d{1,2})\s*[:：時时点]\s*(\d{1,2})?/); return m && +m[1] < 24 ? (+m[1])*60 + (+(m[2]||0)) : 9999; };
// 同一天、同一所学校的几场并成一块（例：东京工艺 12/12「笔试·面试」）；items 里是每一场
function examGroups(list){
  const m = new Map();
  list.forEach(e => { const key = e.tid + '|' + e.date; m.has(key) ? m.get(key).items.push(e) : m.set(key, {...e, items:[e]}); });
  return [...m.values()].map(g => ({...g, label: g.items.map(x => x.label).join('·'), time: g.items.map(x => x.time).filter(Boolean).sort((a,b) => exMin(a) - exMin(b))[0] || ''}));
}
// 手机月历格子很窄：「一次结果」→「一次」，「最终结果」→「结果」，同一天好几场→「笔·面」
const exCellLabel = g => g.items.length>1 ? g.items.map(x => x.label[0]).join('·') : g.label==='一次结果' ? '一次' : g.label==='最终结果' ? '结果' : g.label;
const exShort = s => String(s||'').replace(/大学.*$/, '').replace(/[\s（(／/].*$/, '') || String(s||'');
const exStart = tm => String(tm||'').split(/[–\-~〜～]/)[0].trim();   // 「9:30–11:30」→「9:30」
const exStudentsOfTeacher = tid => [...new Set(DB.courses.filter(c => c.teacher_id===tid && c.active).map(c => c.student_id))];
// 教务课表（月 / 周）现在在看谁的考试：按学生看＝这位学生；按老师看＝这位老师正在教的学生；其他＝全部
const calExSids = () => S.calType==='s' ? (S.calId || null) : S.calType==='t' && S.calId ? exStudentsOfTeacher(S.calId) : null;
const exTitle = g => `${stu(g.sid).name} · ${g.school}\n` + g.items.map(x => `${x.label}${x.time?' '+x.time:''}${x.note?'：'+x.note:''}`).join('\n');
// 手机课表下面「当天」那一栏、列表看法里的一行考试（withName：老师看时前面写学生名字）
const exLine = (g, withName) => `<div class="li ex-li"><span class="tag seal">考</span><div class="grow"><b>${withName?esc(stu(g.sid).name)+' · ':''}${esc(g.school)}</b>
  ${g.items.map(x => `<div class="small"><b class="ex-lb">${x.label}</b>${x.time?` <span class="num">${esc(x.time)}</span>`:''}${x.note?` · ${esc(x.note)}`:''}</div>`).join('')}</div></div>`;
const exAddBtn = () => isAdmin() ? '<button class="btn" data-act="ex-new">＋ 加考试</button>' : '';

function pgCalendar(){
  if (S.calView==='week' && typeof pgWeek==='function') return pgWeek();   // 周视图在 week.js
  const [y,m] = S.month.split('-').map(Number);
  const first = new Date(y,m-1,1), last = new Date(y,m,0).getDate(), lead = (first.getDay()+6)%7;
  let ls = DB.lessons.filter(l => l.date.startsWith(S.month));
  if (S.calType==='s' && S.calId) ls = ls.filter(l => course(l.course_id).student_id===S.calId);
  if (S.calType==='t' && S.calId) ls = ls.filter(l => course(l.course_id).teacher_id===S.calId);
  const chip = l => { const c = course(l.course_id);
    const who = S.calType==='s' ? tea(c.teacher_id).name : S.calType==='t' ? stu(c.student_id).name : `${stu(c.student_id).name}·${tea(c.teacher_id).name.replace('老师','')}`;
    return `<button class="lc ${l.status!=='scheduled'?'leave':''} ${isPend(l)?'pend':''} ${l.moved?'moved':''}" style="--hc:${slotHue(l.start)}" data-act="lesson" data-v="${l.id}" ${l.topic?`title="本节：${esc(l.topic)}"`:''}><span class="t">${l.start}</span>${l.makeup?'<b class="mk">补</b>':''}${fbMark(l)} ${esc(who)}<br>${esc(c.subject)}${l.kind?'·'+esc(l.kind):''}${l.status==='leave'?' 请假':l.status==='cancelled'?' 取消':''}</button>`; };
  const exs = examGroups(examsOf(calExSids(), S.month));
  const exChip = e => `<button class="lc ex" data-act="exam" data-v="${e.tid}|${e.date}" title="${esc(exTitle(e))}"><b class="exk">考</b>${e.time?` <span class="t">${esc(exStart(e.time))}</span>`:''} ${S.calType==='s'&&S.calId?'':esc(stu(e.sid).name)+'·'}${esc(exShort(e.school))}<br>${e.label}${e.items.some(x=>x.note)?' <span class="ex-n">备注</span>':''}</button>`;
  let cells = ['一','二','三','四','五','六','日'].map((d,i) => `<div class="hd ${i>=5?'we':''}">${d}</div>`).join('');
  for (let i=0;i<lead;i++) cells += `<div class="day off"></div>`;
  for (let d=1; d<=last; d++){ const dd=`${S.month}-${pad(d)}`; cells += `<div class="day ${dd===TODAY?'today':''} ${isAdmin()?'can-add':''}" ${isAdmin()?`data-act="cal-day" data-v="${dd}" title="点空白处在这天排课"`:''}><span class="dn">${d}</span>${exs.filter(e=>e.date===dd).map(exChip).join('')}${ls.filter(l=>l.date===dd).map(chip).join('')}</div>`; }
  for (let i=0;i<(7-(lead+last)%7)%7;i++) cells += `<div class="day off"></div>`;
  const byD = {}; ls.forEach(l => (byD[l.date] ??= []).push(l)); exs.forEach(e => byD[e.date] ??= []);
  const agenda = Object.keys(byD).sort().map(d => `<div class="dg ${d===TODAY?'today':''}">${fmtMD(d)}</div>` + exs.filter(e=>e.date===d).map(exChip).join('') + byD[d].map(chip).join('')).join('') || '<div class="empty">这个月没有课</div>';
  const who = S.calType==='s' ? DB.students : S.calType==='t' ? DB.teachers : [];
  const title = S.calType==='s' && S.calId ? `${y}年${m}月｜${stu(S.calId).name}` : S.calType==='t' && S.calId ? `${y}年${m}月｜${tea(S.calId).name}` : `${y}年${m}月｜全部课程`;
  const hours = ls.filter(l=>l.status==='scheduled').reduce((a,l)=>a+dur(l),0);   // 请假、取消的课不算
  return `<div class="ph"><h2>课表与排课</h2>${isAdmin()?`<span class="row">${exAddBtn()}<button class="btn pri" data-act="add-lesson" ${DB.courses.length?'':'disabled title="先在学生档案里添加课程"'}>＋ 排课</button></span>`:'<span class="tag mute">只读</span>'}</div>${scopeNote()}
  <div class="cal-bar">
    <button class="btn sm" data-act="month" data-v="-1" aria-label="上个月">‹</button><span class="mon">${S.month.replace('-','.')}</span><button class="btn sm" data-act="month" data-v="1" aria-label="下个月">›</button>
    <button class="btn sm" data-act="month" data-v="0">本月</button>
    ${typeof calViewSeg==='function' ? calViewSeg() : ''}
    <div class="seg">${[['all','全部'],['s','按学生'],['t','按老师']].map(([k,t])=>`<button class="${S.calType===k?'on':''}" data-act="caltype" data-v="${k}">${t}</button>`).join('')}</div>
    ${who.length ? `<select id="cal-who" data-change="calwho"><option value="">选择${S.calType==='s'?'学生':'老师'}…</option>${who.map(x=>`<option value="${x.id}" ${S.calId===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`:''}
  </div>
  <div class="row"><h3 style="font-size:16px">${esc(title)}</h3><span class="muted xs">共 ${ls.filter(l=>l.status==='scheduled').length} 节 · ${hTxt(hours)} 小时${[['leave','请假'],['cancelled','取消']].map(([k,t]) => { const n = ls.filter(l=>l.status===k).length; return n ? ` · ${t} ${n} 节` : ''; }).join('')} · 北京时间 · 划线＝请假或取消 · 「调」＝调过课 · 红色「考」＝考试，点开看时间、备注 · ${slotLegend()}</span>${S.calType==='s' && S.calId ? `<span style="margin-left:auto">${sxBtn(S.calId)}</span>` : ''}</div>
  <div class="cal">${cells}</div><div class="agenda">${agenda}</div>`;
}

// 「全部批准」后，列出撞课没批的申请
function chClashModal(bad, ok){
  openModal(`${mHead(ok ? `已批准 ${ok} 条，下面 ${bad.length} 条撞课没批` : `这 ${bad.length} 条都撞课，没有批准`)}
  <div class="note warn">这些申请还留在「待处理 → 老师排课申请」里。可以先「不批准」请老师改时间，或者先把撞的那节课调开，再点「批准」。</div>
  <div class="list">${bad.map(([x, why]) => { const c = course(x.course_id) || {};
    return `<div class="li li-clash"><div class="grow"><b>${esc(x.by_name)}</b> · ${esc(stu(c.student_id).name)} ${c.subject?subjTag(c.subject):''}<br><span class="small">${chText(x)}</span><div class="ch-clash">撞课：${esc(why)}</div></div></div>`; }).join('')}</div>
  <div class="row" style="justify-content:flex-end"><button class="btn pri" data-act="close">知道了</button></div>`, true);
}
/* ───────── 待处理：改期·请假 / 老师排课申请 / 反馈审批 / 学生留言 / 跟进，一个页签一样（数字＝要处理的条数） ───────── */
// 普通教务原来就看不到改期·请假、老师申请、反馈审批，这里也只有后两个页签
function todoTabs(){
  const fuDue = (DB.followups||[]).filter(f => f.next_date && f.confirm!=='已确认' && f.next_date<=TODAY).length;
  // 2026-11-28：普通教务也能办自己负责学生的老师排课申请和待确认的课（新版早就放开了，旧版没跟上）
  return (isTop() ? [['req','改期 · 请假',DB.requests.filter(q=>q.status==='pending').length],['ch','老师排课申请',chPend().length],['fb','反馈审批',DB.feedbacks.filter(fbWait).length]]
                  : [['ch','老师排课申请',chPend().length],['pend','待确认的课',needFb().length]])
    .concat([['msg','学生留言',typeof msgUnread==='function'?msgUnread():0],['fu','跟进记录',fuDue]]);
}
const PEND_NOTE = '上课时间过了、老师还没写反馈的课是「待确认」，<b>不计课时和工资</b>。老师写了反馈会自动变成「已上课」；也可以在这里直接标为已上课，或者点「改时长 / 取消」。';
function pendBody(){
  const miss = needFb();
  return `<div class="ph"><h2>待确认的课</h2></div>` + (miss.length ? `<div class="note">${PEND_NOTE}<div class="row" style="margin-top:6px">${pendByT(miss)}${miss.length>1?`<button class="btn sm" style="margin-left:auto" data-act="done-all">全部标为已上课</button>`:''}</div></div><div class="card list">${miss.map(pendRow).join('')}</div>` : '<div class="card empty">没有待确认的课</div>');
}
// 并进来的页面：去掉它自己的大标题，标题旁边的按钮留着
const subPage = h => h.replace(/^\s*<div class="ph"><h2>[^<]*<\/h2>/, '<div class="ph ph-sub">');
const tabBar = (list, cur, act) => `<div class="sp-tabs pg-tabs">${list.map(([k,t,n]) => `<button class="${cur===k?'on':''}" data-act="${act}" data-v="${k}">${t}${n?` <span class="cnt">${n}</span>`:''}</button>`).join('')}</div>`;
function pgTodo(){
  const ts = todoTabs(); if (!ts.some(t => t[0]===S.todoTab)) S.todoTab = ts[0][0];
  const body = {req:reqStuBody, ch:reqChBody, fb:pgFeedback, pend:pendBody, msg:typeof pgMsgs==='function' ? pgMsgs : () => '', fu:pgFollowups}[S.todoTab];
  return `<div class="ph"><h2>待处理</h2></div>${tabBar(ts, S.todoTab, 'todo-tab')}${subPage(body())}`;
}
function pgSys(){
  const t = ['backup','ai'].includes(S.sysTab) ? S.sysTab : 'links';
  return `<div class="ph"><h2>链接与备份</h2></div>${tabBar([['links','链接与权限'],['backup','数据备份'],['ai','AI 写法要求']], t, 'sys-tab')}${subPage(t==='backup' ? pgBackup() : t==='ai' ? pgAiRules() : pgLinks())}`;
}
// 旧的菜单名都能跳到新位置（总览、学生页里的「去处理」「去审批」按钮用的还是这些名字）
const PAGE_OLD = {requests:['todo','req'], 'requests-ch':['todo','ch'], feedback:['todo','fb'], 'feedback-missing':['todo','fb'], msgs:['todo','msg'], followups:['todo','fu'], links:['sys','links'], backup:['sys','backup']};
function goPage(v){
  const o = PAGE_OLD[v];
  if (o){ S.page = o[0]; if (o[0]==='todo') S.todoTab = o[1]; else S.sysTab = o[1]; if (v==='feedback') S.fbTab = 'pending'; if (v==='feedback-missing') { S.fbTab = 'missing'; if (!isTop()) S.todoTab = 'pend'; } return; }
  if (v==='todo'){ const ts = todoTabs(); S.todoTab = (ts.find(t => t[2]) || ts.find(t => t[0]===S.todoTab) || ts[0])[0]; if (S.todoTab==='fb') S.fbTab = 'pending'; }
  S.page = v;
}
function reqChBody(){
  const cp = chPend(), cpOk = cp.filter(x => !chStuck(x)), cd = (DB.changes||[]).filter(x => x.status==='approved' || x.status==='rejected' || (x.status==='withdrawn' && x.result)).slice(0,10);
  return `<div class="ph"><h2>老师排课申请</h2>${cpOk.length>1?`<button class="btn pri sm" data-act="ch-ok-all">全部批准（${cpOk.length} 条）</button>`:''}</div>
  <div class="note">老师自己排课、调课、删课，要你们批准后才会改到课表上。</div>
  <section class="card"><div class="list">${cp.length ? cp.map(x => chCard(x, true)).join('') : '<div class="empty">没有待审批的老师申请</div>'}</div>
    ${cd.length ? `<details style="margin-top:6px"><summary class="muted small">最近处理过的 ${cd.length} 条</summary><div class="list">${cd.map(x => chCard(x, true)).join('')}</div></details>` : ''}</section>`;
}
// 一条改期 / 请假申请（旧版「待处理 → 改期·请假」和新版待处理右边详情共用，2026-11-22）
function reqCard(q){ if (!L(q.lesson_id) || !course(L(q.lesson_id).course_id)) return `<section class="card"><div class="muted small">这条申请对应的课已经不在了，请刷新页面。</div></section>`;   // 2026-11-28：原课查不到时不让整页报错
    const l=L(q.lesson_id), c=course(l.course_id), at = bjAt(q.created_at), same = at.slice(0,10)===l.date;   // 2026-11-19：按北京时间的日期算当天
    return `<section class="card" style="display:flex;flex-direction:column;gap:8px">
      <div class="row"><span class="tag ${q.type==='请假'?'seal':'warn'}">${q.type}</span><b>${stuN(c.student_id)}</b>${subjTag(c.subject)}<span class="muted small">${esc(tea(c.teacher_id).name)} · ${q.status==='pending'?'原定':'课程'} ${fmtMD(l.date)} ${l.start}–${l.end} · ${+at.slice(5,7)}/${+at.slice(8,10)} ${at.slice(11)} 申请</span></div>
      <dl class="kv small"><dt>原因</dt><dd>${esc(q.reason)}</dd>${q.wish?`<dt>希望时间</dt><dd>${esc(q.wish)}</dd>`:''}</dl>
      ${q.status==='pending' ? `${rqGone(l) ? `<div class="rq-v bad" id="rq-gone-${q.id}">✕ ${rqGone(l)}，不能再同意${q.type}了。在下面写一句回复，点「不同意」把这条申请关掉。</div>` : q.type==='改期'
        ? `<div class="fields"><label class="field"><span>新日期</span><input type="date" id="rq-d-${q.id}" value="${l.date}"></label><label class="field"><span>开始（北京时间）</span><input type="time" id="rq-s-${q.id}" value="${l.start}"></label><label class="field"><span>结束</span><input type="time" id="rq-e-${q.id}" value="${l.end}"></label></div>
           <div class="rq-free" id="rq-free-${q.id}">${rqFreeHtml(q, l.date, l.start, l.end, true)}</div>` : ''}
        ${rqActs(q, l, q.type==='改期' ? '' : `<label class="field"><span>扣学生课时${same?'（当天请假）':'（提前请假）'}</span><select id="rq-dd-${q.id}"><option value="0" ${same?'':'selected'}>不扣</option><option value="${h4(dur(l)/2)}" ${same?'selected':''}>扣 ${hTxt(dur(l)/2)} 小时（一半）</option><option value="${h4(dur(l))}">扣全部 ${hTxt(dur(l))} 小时</option></select></label>`)}`
      : `<div class="small" style="color:${q.status==='accepted'?'var(--ok)':'var(--seal)'}">${q.status==='accepted'?'已同意':'未同意'}（${esc(q.handled_by)}）：${esc(q.reply)}</div>`}
    </section>`; }
// 2026-11-28：改期卡片里当场看「选的这个时间，老师和学生有没有空」，不用跳去课表查了再回来填。
//   撞不撞的查法和数据库批准时一样：这位老师、这位学生在这段时间有没有别的正常的课（这节要改的课自己不算）。
//   下面列老师那一周已经排的课。潘、金这边只看得到 Project K 的课，所以只按 K 的课来说（和批准时一样）
// 原来那节课已经不能再改期 / 请假了（和数据库批准时的规矩一样：已经请假或取消、已经上过——老师写了反馈、教务确认过、或者教务老师自己的课到点下课）。
//   这时卡片上不给「同意」，免得点了才被数据库挡回来
const rqGone = l => !l ? '这节课已经不在了' : l.status !== 'scheduled' ? '这节课已经请假或取消了' : isDone(l) ? '这节课已经上过了（老师写了反馈、教务确认过，或者是已经下课的面谈 / 升学指导）' : '';
function rqFreeHtml(q, d, st, et, open){
  const l = L(q.lesson_id), c = course(l.course_id), t = tea(c.teacher_id), s = stu(c.student_id);
  const noDate = !/^\d{4}-\d{2}-\d{2}$/.test(d || ''); if (noDate) d = l.date;   // 日期被清空了：下面的表先按原来那一周列，结论那一行只提示先选日期
  const wdN = x => '周' + WD[pd(x).getDay()], mdN = x => `${+x.slice(5, 7)}/${+x.slice(8, 10)}`;
  const other = x => x.status === 'scheduled' && x.id !== l.id, by = (a, b) => a.start.localeCompare(b.start);
  const tDay = lsOfT(t.id).filter(x => other(x) && x.date === d).sort(by), sDay = lsOfS(s.id).filter(x => other(x) && x.date === d).sort(by);
  const sName = x => esc(stu(course(x.course_id).student_id).name);
  // 总管理停在 Panda 视图时，页面上只有 Panda 的课，但数据库批准时这位老师两本账的课都查——这里也到全部数据里看老师那边有没有占着（只说时间，不列是谁的课）
  const xBook = typeof isOwner === 'function' && isOwner() && S.book === 'mine' && typeof DB_ALL !== 'undefined' && DB_ALL
    ? (() => { const cs = new Map(DB_ALL.courses.map(y => [y.id, y])), mine = new Set(DB.lessons.map(y => y.id)); return DB_ALL.lessons.filter(x => other(x) && x.date === d && !mine.has(x.id) && (cs.get(x.course_id) || {}).teacher_id === t.id).sort(by); })() : [];
  let v;
  if (noDate) v = '<div class="rq-v bad">✕ 请先选新的日期</div>';
  else if (d === l.date && st === l.start && et === l.end) v = '<div class="rq-v">先选新的日期和时间，这里会告诉你排不排得进去。</div>';
  else if (!st || !et || mins(et) <= mins(st)) v = '<div class="rq-v bad">✕ 结束时间要晚于开始时间</div>';
  else { const hit = x => x.start < et && st < x.end, seen = new Set(), hs = [];
    tDay.filter(hit).forEach(x => { seen.add(x.id); hs.push(`${esc(t.name)}老师 ${x.start}–${x.end} ${sName(x)}的课`); });
    sDay.filter(x => hit(x) && !seen.has(x.id)).forEach(x => hs.push(`${esc(s.name)} ${x.start}–${x.end} 的${esc(course(x.course_id).subject)}课`));
    xBook.filter(hit).forEach(x => hs.push(`${esc(t.name)}老师 ${x.start}–${x.end} 在 Project K 那边的课`));
    v = hs.length ? `<div class="rq-v bad">✕ ${mdN(d)} ${wdN(d)} ${st}–${et} 排不进去：和 ${hs.join('、')} 撞了</div>` : `<div class="rq-v ok">✓ ${mdN(d)} ${wdN(d)} ${st}–${et}：${esc(t.name)}老师和${esc(s.name)}都有空</div>`; }
  const day = (who, xs, f) => `<span><b>${who}</b> 这天：${xs.length ? xs.map(f).join('、') : '没有别的课'}</span>`;
  const mon = (() => { const x = pd(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return ds(x); })();
  const kSide = isOwner() && S.book === 'mine' && typeof DB_ALL !== 'undefined' && DB_ALL ? (() => { const mine = new Set(DB.lessons.map(y => y.id)), cs = new Map(DB_ALL.courses.map(c => [c.id, c])); return DB_ALL.lessons.filter(y => y.status === 'scheduled' && !mine.has(y.id) && (cs.get(y.course_id) || {}).teacher_id === t.id); })() : [];
  const wk = Array.from({length: 7}, (_, i) => { const x = pd(mon); x.setDate(x.getDate() + i); return ds(x); }).map(x => { const xs = lsOfT(t.id).filter(y => y.status === 'scheduled' && y.date === x).sort(by), ks = kSide.filter(y => y.date === x).sort(by);
    const cells = xs.map(y => `<span class="${y.id === l.id ? 'me' : ''}">${y.start}–${y.end} ${sName(y)}${y.id === l.id ? '（要改的就是这节）' : ''}</span>`).concat(ks.map(y => `<span>${y.start}–${y.end}（Project K 那边的课）</span>`));
    return `<tr class="${x === d ? 'on' : ''}"><td>${mdN(x)} ${wdN(x)}</td><td>${cells.length ? cells.join('、') : '<span class="muted">没有课</span>'}</td></tr>`; }).join('');
  return `<div class="muted xs">改「开始」时间，「结束」会自动跟着走（按原来的 ${hTxt(dur(l))} 小时）。</div>${v}
    <div class="rq-day">${day(esc(t.name) + '老师', tDay, x => `${x.start}–${x.end} ${sName(x)}`)}${day(esc(s.name), sDay, x => `${x.start}–${x.end} ${esc(course(x.course_id).subject)}`)}${xBook.length ? `<span><b>${esc(t.name)}老师</b> 这天在 Project K 那边还有：${xBook.map(x => `${x.start}–${x.end}`).join('、')}</span>` : ''}</div>
    <details class="rq-week" ${open ? 'open' : ''}><summary>${esc(t.name)}老师这一周已经排的课</summary><table>${wk}</table></details>`;
}
function rqFree(qid){
  const box = document.getElementById('rq-free-' + qid), q = DB.requests.find(x => x.id === qid); if (!box || !q || !L(q.lesson_id)) return;
  const dt = box.querySelector('details');
  box.innerHTML = rqFreeHtml(q, val('rq-d-' + qid), val('rq-s-' + qid), val('rq-e-' + qid), dt ? dt.open : true);
}
// 2026-12-13（用户挑的小样 1）：「不同意…」「同意」挨着放右下角，一条一条往下办眼睛不用左右找。点了「不同意…」才出来写原因的框；
//   输入框一直在页面里（只是不显示），这样别的卡片办完、整页重画的时候，写了一半的原因照旧能放回来（v2d.js 的 v2TdDraft）
//   旧版没有「重画以后放回去」那一套，写了一半的就记在这里（编号 → 写的字），重画时直接填回
const RQ_NO = new Map();
document.addEventListener('input', e => { const m = /^rq-r-(.+)$/.exec(e.target?.id || ''); if (m) RQ_NO.set(m[1], e.target.value); });
//   left：和按钮同一行、放左边的东西（请假的「扣学生课时」）
const rqActs = (q, l, left = '') => { const gone = rqGone(l), old = !(typeof V2 !== 'undefined' && V2.ver === 'new');
  return `<div class="rq-do ${gone || RQ_NO.has(q.id) ? 'no' : ''}" id="rq-do-${q.id}">
    ${gone ? '' : `<div class="acts-r rq-yes">${left}<span class="acts-g"><button class="btn sm" data-act="req-no-open" data-v="${q.id}">不同意…</button><button class="btn ${q.type === '改期' ? 'pri' : 'seal'} sm" data-act="req-ok" data-v="${q.id}">${q.type === '改期' ? '同意，改到这个时间' : '同意请假'}</button></span></div>`}
    <div class="rq-no"><input type="text" id="rq-r-${q.id}" value="${old ? esc(RQ_NO.get(q.id) || '') : ''}" aria-label="不同意的原因，学生看得到" placeholder="写一句原因回复学生"><div class="acts-r">${gone ? '' : `<button class="btn sm" data-act="req-no-x" data-v="${q.id}">返回</button>`}<button class="btn pri sm" data-act="req-no" data-v="${q.id}">不同意</button></div></div></div>`; };
const rqFreeAll = () => document.querySelectorAll('.rq-free[id]').forEach(b => rqFree(b.id.slice(8)));
document.addEventListener('change', e => { const m = /^rq-([dse])-(.+)$/.exec(e.target?.id || ''); if (!m) return;
  if (m[1] === 's') { const q = DB.requests.find(x => x.id === m[2]), l = q && L(q.lesson_id), en = document.getElementById('rq-e-' + m[2]);   // 开始时间改了：结束时间按原来的时长跟着走（过了半夜就不动）
    if (l && en && e.target.value) { const to = mins(e.target.value) + (mins(l.end) - mins(l.start)); if (to < 1440) en.value = tstr(to); } }
  rqFree(m[2]); });
function reqStuBody(){
  const pend = DB.requests.filter(q=>q.status==='pending'), done = DB.requests.filter(q=>q.status!=='pending').slice().reverse().slice(0,20), card = reqCard;
  return `<div class="ph"><h2>改期 · 请假</h2></div>
  <div class="note">学生在自己的链接里申请。你们在这里处理，<b>学生和任课老师同时看到结果</b>，课表自动更新。当天请假扣不扣课时由你们决定。</div>
  ${pend.length ? pend.map(card).join('') : '<div class="card empty">没有待处理的申请</div>'}
  ${done.length ? `<h3 style="font-size:15px">最近处理过的</h3>${done.map(card).join('')}` : ''}`;
}

const tagRow = f => (f.tags||[]).length ? `<div class="chips">${f.tags.map(t=>`<span class="tag ${tagWarn(t)?'warn':'ok'}">${esc(t)}</span>`).join('')}</div>` : '';
const confirmTag = f => f.confirm ? `<span class="tag ${f.confirm==='不满意'?'seal':'ok'}">上了·${f.confirm}</span>` : '<span class="tag mute">未确认</span>';
function fbCard(f, o={}){
  const l = L(f.lesson_id), c = course(l.course_id), edit = S.editing===f.id;
  const sec = (k,t) => edit ? `<label class="field"><span>${t}</span><textarea id="ed-${k}-${f.id}">${esc(f[k])}</textarea></label>` : `<div class="sec"><b>${t}</b><p>${esc(f[k])}</p></div>`;
  return `<article class="card fb">${f.status==='approved' ? `<div class="stamp" aria-label="已审批">已审</div>`:''}
    <div class="row" style="padding-right:${f.status==='approved'?'64px':'0'}">
      ${o.check && f.status==='pending' ? `<input type="checkbox" class="chk" id="sel-${f.id}" data-act="sel" data-v="${f.id}" data-ver="${esc(f.ver||'')}" ${S.sel.has(f.id)?'checked':''} aria-label="选择这条">`:''}
      <b>${stuN(c.student_id)}</b>${subjTag(c.subject)}<span class="muted small">${esc(tea(c.teacher_id).name)} · ${fmtMD(l.date)} ${l.start}–${l.end}</span></div>
    ${f.status==='pending' ? fbBackNote(f) : ''}${tagRow(f)}${sec('content','一、本节授课内容')}${sec('perf','二、学生课堂表现')}${sec('hw','三、课后作业')}${edit ? hwNewSel(f, 'ed') : ''}${fileList(f.id,'hwref','作业图片')}${fileList(f.id,'note','上课笔记')}${fileList(f.id,'hw','学生交的作业')}${fileList(f.id,'grade','批改文件')}${fileList(f.id,'hwold','以前那一稿的')}
    <div class="row xs"><span class="muted">上次作业</span><span class="tag ${f.last_hw==='已完成'?'ok':f.last_hw==='未完成'?'seal':'warn'}">${esc(f.last_hw||'—')}</span>
      <span class="muted">本次作业</span><span class="tag ${f.hw_fb?'ok':f.hw_sub?'blue':'mute'}">${f.hw_fb?'已批改':f.hw_sub?'已交·待批改':'未交'}</span>
      <span class="muted">学生确认</span>${confirmTag(f)}<span class="muted">${f.status==='approved'?'家长可见':'家长暂不可见'}</span></div>
    ${o.actions ? `<div class="acts-r">${edit ? `<button class="btn sm" data-act="cancel-edit">取消</button><button class="btn pri sm" data-act="save-edit" data-v="${f.id}" data-ver="${esc(f.ver||'')}" data-hwv="${f.hw_ver??''}">保存修改</button>`
      : f.status==='pending' && f.back_at ? `<button class="btn sm" data-act="edit" data-v="${f.id}">我自己改</button><button class="btn sm" data-act="fb-unback" data-v="${f.id}" data-ver="${esc(f.ver||'')}">不用改了，收回</button>`
      : f.status==='pending' ? `${f.hw_ver==null ? '' : `<button class="btn sm" data-act="fb-back" data-v="${f.id}" data-ver="${esc(f.ver||'')}">退回给老师改</button>`}<button class="btn sm" data-act="edit" data-v="${f.id}">先修改措辞</button><button class="btn seal sm" data-act="approve" data-v="${f.id}" data-ver="${esc(f.ver||'')}">审批通过</button>`
      : `<button class="btn sm" data-act="unapprove" data-v="${f.id}">撤回审批</button>`}</div>` : ''}
  </article>`;
}
/* ───────── 退回给老师重写（2026-12-13，数据库第 84 步） ───────── */
// 反馈卡片上那一句：退回中＝等老师改；老师改好交上来以后，还看得到上次为什么退
const fbBackNote = f => !f.back_note ? '' : f.back_at
  ? `<div class="note soft"><b>已经退给老师，等老师改：</b>${esc(f.back_note)}<span class="muted xs"> · ${esc(f.back_by||'')} ${sMD(bjAt(f.back_at).slice(0,10))}</span></div>`
  : `<div class="note soft"><b>老师改过了。</b>上次退回的原因：${esc(f.back_note)}</div>`;
// 学生已经交了这份作业时，改作业要说清楚是改字还是换题（换题＝学生要重新交）
const hwTouched = f => !!(f.hw_sub || f.hw_fb || f.hw_note || filesOf(f.id, 'hw').length || filesOf(f.id, 'grade').length);   // 和数据库 app.hw_has 一个规则：撤回了、图还在的也算
const hwNewSel = (f, pre) => { if (!hwTouched(f)) return ''; const id = `${pre}-hwnew-${f.id}`, on = (S.rdDraft && S.rdDraft[id]) === '1';
  return `<label class="field"><span>学生已经交过这份作业。上面的作业如果改了：</span><select id="${id}"><option value="0">只是改了字，学生不用重新交</option><option value="1" ${on ? 'selected' : ''}>换了一道题，要学生重新交</option></select></label>${filesOf(f.id, 'hwref').length ? '<div class="muted xs">换题的话，原来那道题的作业图片要自己点 × 删掉。</div>' : ''}`; };
// 选了「换了一道题」：文字没改、或者原来的作业图片还在，先问清楚（题目有时候写在图里，只换了图也算换题）
const hwNewAsk = (f, hw) => { const n = filesOf(f.id, 'hwref').length, same = hw.trim()===String(f.hw||'').trim();
  return !(same || n) || confirm(`换了一道题，学生以前交的这份会作废、要重新交。${same ? '\n\n作业的文字没有改。' : ''}${n ? `\n\n下面有 ${n} 张作业图片，学生会当成新题的图——原来那道题的请先删掉。` : ''}\n\n确定就这样吗？`); };
function fbBackModal(fid, ver){
  const f = DB.feedbacks.find(x => x.id===fid), l = f && L(f.lesson_id), c = l && course(l.course_id); if (!c) return;
  openModal(`${mHead('退回给老师改')}
  <div class="small">${esc(tea(c.teacher_id).name)} · ${esc(stu(c.student_id).name)} ${esc(c.subject)} ${fmtMD(l.date)}</div>
  <label class="field"><span>要老师改什么（老师能看到这句话，学生和家长看不到）</span><textarea id="fb-why" maxlength="500" placeholder="例：课堂表现写具体一点，比如哪里进步了、哪里还要练"></textarea></label>
  <div class="muted xs">老师打开「反馈批改」就能看到，改好交上来以后会重新排进待审批。这期间学生看到的还是原来那份，家长看不到。</div>
  <div class="row"><button class="btn pri" data-act="fb-back-go" data-v="${fid}" data-ver="${esc(ver||'')}">退回</button><button class="btn" data-act="close">取消</button></div>`);
}
// 老师改退回来的那一条（新旧两版共用）
function redoForm(f){
  const K = ['content','perf','hw','hwnew'].map(k => `rd-${k}-${f.id}`), D = S.rdDraft || {}, round = S.rdRound ??= {};
  if (round[f.id] && round[f.id] !== f.back_at) { if (S.rdTags) delete S.rdTags[f.id];
    if (K.some(k => D[k] != null)) { (S.rdOld ??= {})[f.id] = K.slice(0, 3).map(k => D[k]).filter(Boolean).join('\n\n'); K.forEach(k => delete D[k]); } }
  round[f.id] = f.back_at;
  const old = (S.rdOld && S.rdOld[f.id]) || '';
  const ta_ = (k, t) => `<label class="field"><span>${t}</span><textarea id="rd-${k}-${f.id}">${esc((S.rdDraft && S.rdDraft[`rd-${k}-${f.id}`]) ?? f[k] ?? '')}</textarea></label>`;
  const tags = (S.rdTags && S.rdTags[f.id]) || f.tags || [], all = [...TAGS_GOOD, ...TAGS_WARN]; all.push(...(f.tags || []).filter(t => !all.includes(t)));
  return `<div class="note warn"><b>教务请你改一下：</b>${esc(f.back_note||'')}<span class="muted xs"> · ${esc(f.back_by||'')} ${f.back_at ? sMD(bjAt(f.back_at).slice(0,10)) : ''}</span></div>
    ${old ? `<details class="note soft"><summary>你上一次写的、没有交上去的（要用可以从这里复制）</summary><div style="white-space:pre-wrap;margin-top:4px">${esc(old)}</div></details>` : ''}
    ${ta_('content','一、本节授课内容')}${ta_('perf','二、学生课堂表现')}
    <div class="field"><span>学生状态（点选，可多选）</span><div class="chips w-tags">${all.map(x => `<button type="button" class="chip ${tags.includes(x)?'on':''}" data-act="rd-tag" data-v="${f.id}|${esc(x)}">${esc(x)}</button>`).join('')}</div></div>
    ${ta_('hw','三、课后作业安排')}${hwNewSel(f, 'rd')}${fileList(f.id,'hwref','作业图片')}<div class="row">${uploadBtn('hwref', f.id, '补传作业图片')}</div>
    <div class="row"><button class="btn pri" data-act="fb-redo" data-v="${f.id}" data-ver="${esc(f.ver||'')}">改好了，重新提交</button><span class="muted xs">提交后学生马上看到新的，教务再审批</span></div>`;
}
// 已经审批的反馈：按审批的时间排，刚批的在最前（以前按上课日期排、只给 15 条，补录的旧课刚批完就找不到「撤回审批」）
const fbApproved = () => DB.feedbacks.filter(f => f.status==='approved').sort((a,b) => String(b.approved_at||'').localeCompare(String(a.approved_at||'')) || (L(b.lesson_id)?.date||'').localeCompare(L(a.lesson_id)?.date||''));
function pgFeedback(){
  const pend = DB.feedbacks.filter(fbWait), done = fbApproved(), miss = needFb(), backs = fbBacked(), nDone = S.fbDoneN || 15;
  let body;
  if (S.fbTab==='pending') body = pend.length ? `<div class="card row"><label class="row"><input type="checkbox" class="chk" id="sel-all" data-act="sel-all" ${S.sel.size===pend.length?'checked':''}> 全选</label>
      <span class="muted small">已选 ${S.sel.size} 条</span><button class="btn seal sm" data-act="approve-sel" ${S.sel.size?'':'disabled'}>批量审批通过</button></div>${pend.map(f => fbCard(f,{check:true,actions:true})).join('')}` : '<div class="card empty">没有待审批的反馈</div>';
  if (S.fbTab==='pending' && backs.length) body += `<h3 style="font-size:15px">已经退给老师、等老师改的 ${backs.length} 条</h3>${backs.map(f => fbCard(f,{actions:true})).join('')}`;
  if (S.fbTab==='pending') { /* 上面已经排好了 */ }
  else if (S.fbTab==='approved') body = (done.slice(0,nDone).map(f => fbCard(f,{actions:true})).join('') || '<div class="card empty">还没有</div>') + (done.length>nDone ? `<div class="row" style="justify-content:center"><button class="btn sm" data-act="fb-more">看更早批过的（还有 ${done.length-nDone} 条）</button></div>` : '');
  else body = miss.length ? `<div class="note">${PEND_NOTE}<div class="row" style="margin-top:6px">${pendByT(miss)}${miss.length>1?`<button class="btn sm" style="margin-left:auto" data-act="done-all">全部标为已上课</button>`:''}</div></div><div class="card list">${miss.map(pendRow).join('')}</div>` : '<div class="card empty">没有待确认的课</div>';
  return `<div class="ph"><h2>反馈审批</h2></div>
  <div class="note">老师写完反馈，学生马上能看到；<b>审批通过后，家长才能看到</b>。措辞不合适可以先改再通过。</div>
  <div class="seg">${[['pending',`待审批 ${pend.length}`],['approved','已通过'],['missing',`待确认 ${miss.length}`]].map(([k,t])=>`<button class="${S.fbTab===k?'on':''}" data-act="fbtab" data-v="${k}">${t}</button>`).join('')}</div>${body}`;
}

// 学生的任课老师排成一行：同一位老师的几门课合在一起，比如「刘天曦 数学·物理」
function teacherChips(cs){
  const by = {}; cs.filter(c => c.active !== false).forEach(c => (by[c.teacher_id] ??= []).push(c.subject));
  return Object.entries(by).length ? `<span class="tchips">${Object.entries(by).map(([tid, subs]) =>
    `<span class="tchip"><b>${esc(tea(tid).name)}</b>${subs.map(x => `<span class="subj" style="--hc:${hue(x)}">${esc(x)}</span>`).join('')}</span>`).join('')}</span>` : '';
}
function pgStudents(){
  const q = S.stuQ.trim();
  const list = DB.students.filter(s => !q || s.name.includes(q) || (s.track||'').includes(q));
  const ym = TODAY.slice(0,7);
  return `<div class="ph"><h2>学生档案</h2>${isTop()?`<button class="btn pri" data-act="student-form">＋ 新增学生</button>`:''}</div>${scopeNote()}
  <div class="row"><input type="text" id="stu-q" placeholder="搜索姓名或方向" value="${esc(S.stuQ)}" data-input="stuq" style="width:200px"></div>
  ${list.length ? `<div class="tw"><table class="rt stu-tbl"><thead><tr><th>编号</th><th>姓名</th><th>方向</th><th>任课老师</th><th>负责教务</th><th>${+ym.slice(5)} 月出勤</th><th>作业</th><th>${+ym.slice(5)} 月计划</th></tr></thead><tbody>
  ${list.map(s => { const cs = DB.courses.filter(c=>c.student_id===s.id), st = monthStats(s.id, ym), un = hwUnsub(s.id).length;
    const pn = cs.filter(c => planText(c.id, ym)).length;
    return `<tr class="click" data-act="student" data-v="${s.id}"><td class="num">${esc(s.code||'')}</td><td><b>${esc(s.name)}</b>${isMine(s) && ownerUI()?' <span class="tag gold">Panda</span>':''}${s.active?'':' <span class="tag mute">停课</span>'}<br><span class="xs muted">${esc(s.loc||'')}</span></td><td>${esc(s.direction||s.track||'')}${s.target_ym?`<br><span class="xs muted">目标 ${esc(s.target_ym)}</span>`:''}</td>
    <td>${teacherChips(cs) || '<span class="tag warn">还没有课程</span>'}</td><td>${esc(s.staff)}</td>
    <td class="num">${st.actual}/${st.req}${st.leave?` <span class="tag seal">请假 ${st.leave}</span>`:''}</td><td>${un?`<span class="tag warn">${un} 份未交</span>`:'<span class="tag ok">已交齐</span>'}</td>
    <td>${cs.length ? `<span class="tag ${pn===cs.length?'ok':'warn'}">${pn}/${cs.length}</span>` : ''}</td></tr>`}).join('')}
  </tbody></table></div>` : `<div class="card empty">${DB.students.length ? '没有符合的学生' : '还没有学生。点右上角「新增学生」开始。'}</div>`}`;
}

function pgTeachers(){
  return `<div class="ph"><h2>老师档案</h2><button class="btn pri" data-act="teacher-form">＋ 新增老师</button></div>
  <div class="hint">点「履历」看、填老师的简历和资料（学生和家长看不到）；老师也可以在自己链接的「我的」里填。</div>
  ${DB.teachers.some(t => !t.staff) ? `<div class="grid2 cards-fix">${DB.teachers.filter(t => !t.staff).map(t => { const cs = DB.courses.filter(c=>c.teacher_id===t.id), ym = TODAY.slice(0,7);
    const ms = lsOfT(t.id).filter(l=>l.date.startsWith(ym)), p = teacherRealLink(t);
    const done = ms.filter(l=>paidH(l)>0), plan = ms.filter(l=>l.status==='scheduled'), pn = ms.filter(isPend).length;
    const hDone = +done.reduce((a,l)=>a+paidH(l),0).toFixed(2), hPlan = +plan.reduce((a,l)=>a+dur(l),0).toFixed(2);
    const names = [...new Set(cs.map(c=>stu(c.student_id).name))];
    return `<section class="card"><div class="row" style="margin-bottom:6px">${cvPhoto(t, 'sm')}<h3 style="margin-right:auto;font-size:16px">${esc(t.name)} ${tBookTag(t)}${tCat(t.id)==='艺术'?' <span class="tag mute">艺术</span>':''}</h3>${t.subject?subjTag(t.subject):''}${t.loc?`<span class="tag mute">${esc(t.loc)}</span>`:''}</div>
    ${cvOf(t.id).tagline ? `<div class="small" style="margin:-2px 0 6px">${esc(cvOf(t.id).tagline)}</div>` : ''}
    <dl class="kv small">${cvBrief(t)}
    <dt>带的学生</dt><dd>${names.map(esc).join('、')||'—'}</dd>
    ${typeof meetBtn==='function' ? `<dt>上课链接</dt><dd>${meetTeacherSummary(t)}</dd>` : ''}
    <dt>本月已上</dt><dd><b class="num">${hDone}</b> 小时 <span class="muted xs">（${done.length} 节）</span>${pn?` <span class="tag warn">${pn} 节待确认</span>`:''}</dd>
    <dt>本月应上</dt><dd><b class="num">${hPlan}</b> 小时 <span class="muted xs">（${plan.length} 节）</span></dd></dl>
    <div class="row" style="margin-top:8px"><button class="btn pri sm" data-act="cv-open" data-v="${t.id}">履历</button><button class="btn sm" data-act="teacher-form" data-v="${t.id}">编辑</button>${p?`<button class="btn sm" data-act="copy-link" data-v="${p.key}">复制老师链接</button>`:''}${ownerFullLinkBtn(t)}</div></section>`}).join('')}</div>` : '<div class="card empty">还没有老师。点右上角「新增老师」开始。</div>'}`;
}

function pgPayroll(){
  const ym = S.payMonth;
  const rows = DB.teachers.filter(t => !t.staff).map(t => { const ls = payLs(t.id, ym).filter(l => paidH(l)>0);   // payLs：另一本账已经结算过的课不算（extras.js）
    const parts = ls.map(l => { const p = rateOf(course(l.course_id), l.date); return [paidH(l)*(p.rate||0), curOf(p)]; });
    const hr = ls.reduce((a,l)=>a+paidH(l),0);
    return {t, ls, hr, h: +hr.toFixed(2), parts, amt: sumMoney(parts), pn: payLs(t.id, ym).filter(isPend).length}; }).filter(r => r.ls.length || r.pn || (DB.pay || []).some(p => p.teacher_id === r.t.id && p.ym === ym && p.snap));   // 结算过的老师：课删光了也列出来，看得到差额
  const total = sumMoney(rows.flatMap(r => r.parts));
  const months = [...new Set(DB.lessons.map(l=>l.date.slice(0,7)).concat([TODAY.slice(0,7), ymShift(TODAY.slice(0,7),-1)], (DB.pay||[]).map(p=>p.ym)))].sort().reverse();
  return `<div class="ph"><h2>课时与工资</h2><select id="pay-m" data-change="paym">${months.map(v=>`<option value="${v}" ${v===ym?'selected':''}>${ymLabel(v)}</option>`).join('')}</select></div>
  <div class="note">只有<b>教务 · 管理</b>能看到这一页。<b>老师写了反馈（或教务标为已上课）的课才计入课时</b>，按实际上课时长算；当天请假扣学生的课时，照样计入老师工资。单价和币种（人民币 / 日元）在学生档案 → 课程里设置。每位老师每月：<b>核对课时 → 审核通过 → 结算完成</b>。</div>
  <div class="stats"><div class="stat"><small>计费课时</small><b>${+rows.reduce((a,r)=>a+r.hr,0).toFixed(2)}</b></div><div class="stat"><small>工资合计</small><b style="font-size:18px">${total}</b></div>
    <div class="stat"><small>已审核</small><b>${rows.filter(r=>payDone(r.t.id,ym,'reviewed_at')).length}/${rows.length}</b></div><div class="stat"><small>已结算</small><b>${rows.filter(r=>payDone(r.t.id,ym,'settled_at')).length}/${rows.length}</b></div></div>
  ${rows.length ? '' : '<div class="card empty">这个月还没有上完的课</div>'}
  ${rows.map(r => `<details class="card"><summary class="row"><b style="margin-right:auto;font-family:var(--f-disp)">${esc(r.t.name)}</b><span class="num small">${r.ls.length} 节 · ${r.h} 小时</span>${r.pn?`<span class="tag warn">${r.pn} 节待确认未计入</span>`:''}<b class="num">${r.amt}</b>${payBadge(r.t.id, ym)}${payDiffTag(r.t.id, ym)}<span class="muted xs">展开明细</span></summary>
    ${payDiffBox(r.t.id, ym)}
    <div class="tw" style="margin-top:8px"><table><thead><tr><th>日期</th><th>时间（北京）</th><th>学生</th><th>科目</th><th>计费</th><th>单价</th><th>金额</th><th>备注</th></tr></thead><tbody>
    ${r.ls.map(l=>{const c=course(l.course_id), rp=rateOf(c, l.date);return `<tr><td class="num">${sMD(l.date)}</td><td class="num">${l.start}–${l.end}</td><td>${esc(stu(c.student_id).name)}</td><td>${subjTag(c.subject)}</td><td class="num">${+paidH(l).toFixed(2)}h</td><td class="num">${rateTxt(rp)}</td><td class="num">${money(paidH(l)*(rp.rate||0), curOf(rp))}</td><td class="xs">${l.status==='leave'?'<span class="tag seal">当天请假</span> ':''}${l.done_manual&&!l.has_fb&&!fbOf(l)?'<span class="tag mute">教务确认</span> ':''}${hrsTag(l)} ${esc(l.actual_note||'')} ${esc(l.note)}</td></tr>`}).join('')}
    </tbody></table></div><div class="row" style="margin-top:8px"><button class="btn sm" data-act="copy-pay" data-v="${r.t.id}">复制课时清单（发给老师核对）</button><span style="margin-left:auto" class="row">${payButtons(r.t.id, ym)}</span></div></details>`).join('')}`;
}

// 最近打开：今天 / 昨天 / 几天前 ＋ 用过哪些设备；学生、家长的链接在 3 类以上设备打开过，提醒可能被转发了
function seenTxt(p){
  if (p.last_seen === undefined) return '<span class="muted">—</span>';
  if (!p.last_seen) return '<span class="muted">还没打开过</span>';
  const bj = iso => new Date(iso).toLocaleString('sv-SE', {timeZone: 'Asia/Shanghai'}).slice(0, 16);
  const t = bj(p.last_seen), d = t.slice(0, 10), n = dBetween(d, TODAY);
  const when = n <= 0 ? `今天 ${t.slice(11)}` : n === 1 ? `昨天 ${t.slice(11)}` : n < 30 ? `${n} 天前` : d;
  const dev = p.devices || [], many = ['student','parent'].includes(p.role) && dev.length >= 3;
  return `${when}${n >= 14 ? ' <span class="tag warn">很久没打开</span>' : ''}${dev.length ? `<div class="muted xs">${dev.map(esc).join('、')}</div>` : ''}${many ? '<span class="tag warn">设备较多，可能被转发</span>' : ''}`;
}
function pgLinks(){
  const P = DB.people || [];
  const scopeTxt = p => p.role==='admin' ? (p.level==='top' ? '全部' : (p.scope||[]).map(id=>stu(id).name).join('、')||'（未分配学生）')
    : p.role==='teacher' ? '自己带的：'+(DB.courses.filter(c=>c.teacher_id===p.teacher_id).map(c=>stu(c.student_id).name).join('、')||'—')
    : p.role==='grader' ? '只有「作品评估」一页：自己新建的，和教务交给 TA 的' : p.role==='student' ? '自己的课表、作业、上课记录' : `${stu(p.student_id).name} 的出勤、审批过的反馈、课表`;
  const grp = [['教务','admin'],['任课老师','teacher'],['评估老师','grader'],['学生','student'],['家长','parent']];
  return `<div class="ph"><h2>链接与权限</h2><button class="btn" data-act="seen-clear-all">清除登录记录</button><button class="btn pri" data-act="link-new">＋ 新建链接</button></div>
  <div class="note">每个人一条专属链接，打开就能用。点「复制链接」发到对方微信。<b>链接被转发、老师离职、学生毕业</b>时，点「重新生成」或「停用」，旧链接和旧登录名马上失效。新增老师、学生时会自动生成链接。</div>
  <div class="note">想看学生、老师、家长那边是什么样子，点那一行的<b>「打开看看」</b>：新开一页、只能看，<b>不留登录记录</b>，这台电脑记住的也还是你自己的链接。<br>直接点开别人的链接还是会记成「最近打开」，看完可以点「清除」（只清这一条）或上面的「清除登录记录」（全部）。</div>
  ${grp.map(([g,r]) => { const ps = P.filter(p=>p.role===r && !ownerShadow(p)); return ps.length ? `<section><h3 style="font-size:15px;margin:6px 0">${g}</h3><div class="tw"><table class="rt"><thead><tr><th>姓名</th><th>身份</th><th>能看到</th><th>最近打开</th><th>状态</th><th></th></tr></thead><tbody>
    ${ps.map(p => `<tr><td><b>${esc(p.name)}</b>${p.id===ME().id?' <span class="tag gold">我</span>':''}${ownerLinkTag(p)}${typeof sgnRow==='function' ? sgnRow(p) : ''}</td><td><span class="tag ${p.level==='top'?'seal':p.role==='admin'?'gold':'mute'}">${p.role==='admin'?(p.level==='top'?'教务 · 管理':'教务 · 普通'):g}</span></td>
      <td class="small">${esc(scopeTxt(p))}${p.role==='admin'&&p.level!=='top'?` <button class="btn sm" data-act="scope-edit" data-v="${p.id}">改范围</button>`:''}</td>
      <td class="small">${seenTxt(p)}${p.last_seen || (p.devices||[]).length ? ` <button class="btn sm" data-act="seen-clear" data-v="${p.id}" title="清掉这条链接的最近打开时间和设备">清除</button>` : ''}</td>
      <td>${p.active?'<span class="tag ok">启用</span>':'<span class="tag seal">已停用</span>'}</td>
      <td><div class="row"><button class="btn sm" data-act="copy-link" data-v="${p.key}" ${p.active?'':'disabled'}>复制链接</button>${p.id!==ME().id && p.active ? `<button class="btn sm" data-act="peek" data-v="${p.id}" title="用这个人的身份看他的页面：只能看，不留登录记录">打开看看</button>` : ''}<button class="btn sm" data-act="link-regen" data-v="${p.id}">重新生成</button>${ownerLinkToggle(p)}
        ${p.id===ME().id?'':`<button class="btn sm ${p.active?'danger':''}" data-act="link-toggle" data-v="${p.id}">${p.active?'停用':'恢复'}</button><button class="btn sm danger" data-act="link-del" data-v="${p.id}">删除</button>`}</div></td></tr>`).join('')}
  </tbody></table></div></section>` : ''; }).join('')}`;
}

/* ═════════════ 手机端（老师 / 学生 / 家长） ═════════════ */
function phoneView(){
  const me = ME(); let tabs, body;
  if (me.role==='teacher'){
    const t = tea(me.teacher_id);
    const n = needFb().length + DB.feedbacks.filter(f => f.hw_sub && !f.hw_fb).length + fbBacked().length;
    tabs = [['a','课表'],['b','我的学生'],['c','反馈·批改',n],['f','通关点检'],...(typeof pgArt==='function' ? [['g','作品评估']] : []),...(typeof libTab==='function' ? [['h','院校库']] : []),['d','我的']];
    body = S.tab==='g' && typeof pgArt==='function' ? pgArt() : S.tab==='h' && typeof libTab==='function' ? libTab() : ({a:tSchedule,b:tStudents,c:tWrite,d:tMe,f:tChecks}[S.tab] || tSchedule)(t);
  } else if (me.role==='student'){
    const s = stu(me.student_id);
    tabs = sTabs(s); body = sView(s);   // 学生端在 student.js
  } else {   // 家长：和学生端一样的页面，只能看（student.js 里按 PRO() 去掉按钮）
    const s = stu(me.student_id);
    tabs = sTabs(s); body = sView(s);
  }
  // 电脑上菜单在左侧（和教务一样），手机上在底部（大拇指好点）；学生的左侧菜单上下多一张名片和「我的老师」
  const sd = ['student','parent'].includes(me.role) ? sSide(stu(me.student_id)) : {top:'', bottom:''};
  const low = ['student','parent'].includes(me.role) ? tabs.filter(t => t[0] !== 'h') : tabs;   // 学生、家长手机上底部放不下「院校库」，从首页进
  return `<div class="layout pl"><nav class="side pside" aria-label="菜单">${sd.top}${tabs.map(([k,t,n])=>`<button class="nav ${S.tab===k?'on':''}" data-act="tab" data-v="${k}">${navIcon(t)}<span>${t}</span>${n?`<span class="cnt">${n}</span>`:''}</button>`).join('')}${sd.bottom}</nav>
    <div class="pw"><div class="phone"><div class="p-body">${body}</div></div></div></div>
    <nav class="tabbar" style="grid-template-columns:repeat(${low.length},1fr)">${low.map(([k,t,n])=>`<button class="${S.tab===k?'on':''}" data-act="tab" data-v="${k}">${navIcon(t)}<span>${t}</span>${n?`<span class="dot">${n}</span>`:''}</button>`).join('')}</nav>`;
}
function reqLine(q){
  if (!q) return '';
  if (q.status==='pending') return `<div class="xs" style="color:var(--warn)">已申请${q.type}，等教务处理 · ${esc(q.reason)}${q.wish?` · 希望：${esc(q.wish)}`:''}</div>`;
  return `<div class="xs" style="color:${q.status==='accepted'?'var(--ok)':'var(--seal)'}">${q.type}申请${q.status==='accepted'?'已同意':'未同意'}（${esc(q.handled_by)}）：${esc(q.reply)}</div>`;
}
// exs：要一起列出来的考试（examGroups 的结果）；只列到最后一节课那天为止，课不满 n 节就列到 60 天后
function agenda(ls, tz, whoFn, n=12, canReq=false, canEdit=false, exs=[], exWho=false){
  const up = ls.filter(l=>l.date>=TODAY).slice(0,n);
  const end = up.length===n ? up[up.length-1].date : addDay(TODAY, 60), ex = exs.filter(e => e.date>=TODAY && e.date<=end);
  if (!up.length && !ex.length) return '<div class="empty">近期没有课</div>';
  return [...new Set([...up.map(l=>l.date), ...ex.map(e=>e.date)])].sort().map(d =>
    `<div class="dg ${d===TODAY?'today':''}">${d===TODAY?'今天 · ':''}${fmtMD(d)}</div>` + ex.filter(e=>e.date===d).map(e => exLine(e, exWho)).join('')
    + up.filter(l=>l.date===d).map(l => lessonItem(l, tz, whoFn, canReq, canEdit)).join('')).join('');
}
// 学生、家长端：每个上课时间旁边都写「北京时间」（2026-11-18，怕学生没看到页面上方那一行）
const bjOn = () => ['student','parent'].includes(ME().role);
const BJ = '<span class="bj-tag">北京时间</span>';
const tzNote = tz => bjOn() ? '<div class="bj-note"><span class="bj-tag">北京时间</span>课表上的时间都是北京时间</div>' : '<div class="muted xs">北京时间</div>';

/* 手机端课表：月历 / 列表 两种看法，每个人自己选，本机记住 */
let PV = 'cal'; try { PV = localStorage.getItem('jw_view') || 'cal'; } catch(e) {}
function lessonItem(l, tz, whoFn, canReq, canEdit){
  const c = course(l.course_id), q = reqOf(l), leave = l.status!=='scheduled';
  return `<div class="les" style="--hc:${slotHue(timeFor(l,tz))}${leave?';opacity:.6':''}"><div class="when">${timeFor(l,tz)}${bjOn() ? '<span class="bj-sub">北京时间</span>' : ''}</div><div style="min-width:0;flex:1">${subjTag(c.subject)}${l.kind?` <span class="tag mute">${esc(l.kind)}</span>`:''} · ${esc(whoFn(c))}${l.makeup?' <span class="tag blue">补课</span>':''}${l.moved?' <span class="tag warn">调课</span>':''}${l.status==='leave'?' <span class="tag seal">请假</span>':''}${l.status==='cancelled'?' <span class="tag mute">已取消</span>':''}${['student','parent'].includes(ME().role) ? (isDone(l) ? ' <span class="tag mute">已上</span>' : '') : `${isDone(l)?(hasFb(l)?' <span class="tag ok">已反馈</span>':' <span class="tag ok">已上</span>'):''}${isPend(l)?` <span class="tag warn">${ME().role==='teacher'?'待写反馈':'待确认'}</span>`:''}`}${hrsTag(l)}${l.topic?`<div class="les-topic">本节：${esc(l.topic)}</div>`:''}
    ${reqLine(q)}${ME().role==='student' && !leave && l.date>=TODAY && typeof meetBtn==='function' && meetOk(l) ? `<div style="margin-top:6px">${meetBtn(l)}</div>` : ''}${canReq && !leave && l.date>=TODAY && !(q && q.status==='pending') ? `<button class="btn sm" style="margin-top:4px" data-act="req-open" data-v="${l.id}">申请改期 / 请假</button>`:''}${canEdit && !leave && !fbOf(l) ? `<button class="btn sm" style="margin-top:4px" data-act="lesson" data-v="${l.id}">调课 / 删除</button>`:''}${isT() && fbOf(l) ? `<button class="btn sm" style="margin-top:4px" data-act="t-fb" data-v="${fbOf(l).id}">看反馈</button>`:''}</div></div>`;
}
// sid：要标考试的学生（学生、家长＝自己；老师＝自己正在教的学生，传编号数组，格子里写学生名字）
function schedule(ls, tz, whoFn, canReq=false, canEdit=false, extra='', sid=null){
  const exAll = sid && (!Array.isArray(sid) || sid.length) ? examGroups(examsOf(sid)) : [], exWho = Array.isArray(sid);
  const toggle = `<div class="seg" role="group" aria-label="课表看法">${[['cal','月历'],['list','列表']].map(([k,t])=>`<button class="${PV===k?'on':''}" data-act="pview" data-v="${k}">${t}</button>`).join('')}</div>`;
  if (PV==='list') return `<div class="row" style="justify-content:space-between">${tzNote(tz)}<span class="row">${extra}${toggle}</span></div>${agenda(ls,tz,whoFn,30,canReq,canEdit,exAll,exWho)}`;
  const ym = S.pMonth || (S.pMonth = TODAY.slice(0,7)), [y,m] = ym.split('-').map(Number);
  const first = new Date(y,m-1,1), last = new Date(y,m,0).getDate(), lead = (first.getDay()+6)%7;
  const sel = S.pDay && S.pDay.startsWith(ym) ? S.pDay : (TODAY.startsWith(ym) ? TODAY : `${ym}-01`);
  const mine = ls.filter(l => l.date.startsWith(ym));
  let cells = ['一','二','三','四','五','六','日'].map((d,i)=>`<div class="ph-hd ${i>=5?'we':''}">${d}</div>`).join('');
  for (let i=0;i<lead;i++) cells += '<div></div>';
  for (let d=1; d<=last; d++){
    const ds_ = `${ym}-${pad(d)}`, dl = mine.filter(l=>l.date===ds_), de = exAll.filter(e=>e.date===ds_);
    const st = l => l.start;
    const tot = de.length + dl.length;   // 考试和课一起算格子（手机 3 块、电脑 5 块，多的显示 +几）；学生、家长考试排前面，老师自己的课排前面
    const exCells = de.slice(0, exWho ? Math.max(0, 5-dl.length) : 5).map(e=>{ const nm = exWho ? stu(e.sid).name : exShort(e.school); return `<span class="pc ex"><span class="pt"><b class="exk">考</b>${exCellLabel(e)}</span><span class="pn ${nm.length>3?'long':''}">${esc(nm)}</span></span>`; }).join('');
    const lsCells = dl.slice(0, exWho ? 5 : Math.max(0, 5-de.length)).map(l=>{ const c=course(l.course_id); return `<span class="pc ${l.status!=='scheduled'?'lv':''} ${l.date<TODAY?'past':''}" style="--hc:${slotHue(st(l))}"><span class="pt">${st(l)}${l.makeup?'<b class="mk">补</b>':''}${fbMark(l)}<span class="ps"> ${esc(c.subject)}</span></span><span class="pn ${whoFn(c).length>3?'long':''}">${esc(whoFn(c))}</span></span>`; }).join('');
    cells += `<button class="ph-day ${ds_===TODAY?'today':''} ${ds_===sel?'sel':''} ${tot?'has':''}" data-act="pday" data-v="${ds_}" aria-label="${fmtMD(ds_)}，${dl.length} 节课${de.length?`，${de.length} 场考试`:''}"><span class="n">${d}</span>
      ${exWho ? lsCells + exCells : exCells + lsCells}
      ${tot>3?`<span class="more m">+${tot-3}</span>`:''}${tot>5?`<span class="more d">+${tot-5}</span>`:''}</button>`;
  }
  const day = mine.filter(l=>l.date===sel);
  return `<div class="row" style="justify-content:space-between">${tzNote(tz)}<span class="row">${extra}${toggle}</span></div>
  <div class="card ph-cal">
    <div class="row" style="justify-content:space-between;margin-bottom:6px"><button class="btn sm" data-act="pmonth" data-v="-1" aria-label="上个月">‹</button>
      <b class="num" style="font-size:16px">${y}.${pad(m)}</b><span class="row"><button class="btn sm" data-act="pmonth" data-v="0">本月</button><button class="btn sm" data-act="pmonth" data-v="1" aria-label="下个月">›</button></span></div>
    <div class="ph-grid">${cells}</div>
    <div class="muted xs" style="margin-top:6px">这个月共 ${mine.filter(l=>l.status==='scheduled').length} 节课 · 点日期看当天的课${canEdit ? '，<b>再点一下</b>就能排课 / 调课' : ''} · ${slotLegend()}</div>
  </div>
  <div class="dg ${sel===TODAY?'today':''}" id="pday-list">${sel===TODAY?'今天 · ':''}${fmtMD(sel)}</div>
  ${exAll.filter(e=>e.date===sel).map(e => exLine(e, exWho)).join('')}
  ${day.length ? day.map(l=>lessonItem(l,tz,whoFn,canReq,canEdit)).join('') : `<div class="empty" style="padding:10px">这天没有课${canEdit ? '<div style="margin-top:8px"><button class="btn pri sm" data-act="add-lesson">＋ 申请这天排课</button></div>' : ''}</div>`}`;
}
// 老师在月历上再点一下已选中的日期：这天没课 → 申请排课；只有一节能调的课 → 调课；有好几节 → 滑到下面当天的课
function pdayOpen(d){
  const all = lsOfT(ME().teacher_id).filter(l => l.date===d), can = all.filter(l => l.status==='scheduled' && !fbOf(l));
  if (!all.length) return addLessonModal();
  if (all.length===1 && can.length===1) return lessonModal(can[0].id);
  document.getElementById('pday-list')?.scrollIntoView({block:'start'});
}
// 老师：我的排课 / 调课申请（等批准的、7 天内批过还没点「知道了」的）；旧版课表和新版课表共用（2026-11-22）
function tChBox(){
  const mine = (DB.changes||[]).filter(x => x.status==='pending' || (x.status!=='withdrawn' && x.handled_at && dBetween(x.handled_at.slice(0,10), TODAY) <= 7 && !chSeen().includes(x.id)));
  const done = mine.filter(x => x.status!=='pending').map(x => x.id);
  return mine.length ? `<section class="card"><div class="row"><h3 style="font-size:15px;margin-right:auto">我的排课 / 调课申请</h3>${done.length>1?`<button class="btn sm" data-act="ch-seen-all" data-v="${done.join(',')}">全部知道了（${done.length} 条）</button>`:''}</div><div class="muted xs">教务批准后才会改到课表上。</div><div class="list">${mine.map(x => chCard(x, false)).join('')}</div></section>` : '';
}
function tSchedule(t){
  const miss = needFb();
  return `<h2 style="font-size:19px">${esc(t.name)}</h2>
  ${miss.length?`<div class="note warn row" style="justify-content:space-between">有 ${miss.length} 节课还没写反馈 <button class="btn sm" data-act="tab" data-v="c">去写</button></div>`:''}
  ${typeof meetTodoNote==='function' ? meetTodoNote(t) : ''}
  ${tChBox()}
  <div class="row" style="justify-content:flex-end"><span class="muted xs" style="margin-right:auto">排课、调课提交后要教务批准</span><button class="btn pri sm" data-act="add-lesson">＋ 申请排课</button></div>
  ${schedule(lsOfT(t.id),t.tz,c=>stu(c.student_id).name,false,true,'',exStudentsOfTeacher(t.id))}`;
}
function tStudents(t){
  const cs = DB.courses.filter(c=>c.teacher_id===t.id && c.active);
  return (typeof msgTeacherBox==='function' ? msgTeacherBox() : '') + (cs.length ? cs.map(c => { const s=stu(c.student_id), fs=DB.feedbacks.filter(f=>L(f.lesson_id).course_id===c.id), lastF=fs[fs.length-1], next=DB.lessons.find(l=>l.course_id===c.id && l.status==='scheduled' && !lesStarted(l));
    return `<section class="card" style="display:flex;flex-direction:column;gap:6px"><div class="row"><h3 style="font-size:16px;margin-right:auto">${esc(s.name)}</h3>${subjTag(c.subject)}</div>
    <dl class="kv small"><dt>方向</dt><dd>${esc(s.track||'—')}</dd><dt>下节课</dt><dd>${next?`${fmtMD(next.date)} ${timeFor(next,t.tz)}`:'—'}</dd>
    <dt>本月计划</dt><dd>${esc(planText(c.id, TODAY.slice(0,7))||'还没写')}</dd><dt>上次作业</dt><dd>${lastF?`${esc(lastF.hw)} ${lastF.hw_sub?'<span class="tag ok">已交</span>':'<span class="tag warn">未交</span>'}`:'—'}</dd></dl>
    <button class="btn sm" data-act="t-stu" data-v="${c.id}">档案 · 月计划 · 月度反馈 · 私下备注</button></section>`}).join('') : '<div class="empty">还没有分配学生</div>');
}
// 老师看自己写过的反馈（2026-11-09）：课表上「看反馈」弹窗、「反馈·批改 → 我写过的反馈」展开，共用下面这段
function tFbRest(f){
  const st = (v, ok, bad) => `<span class="tag ${v===ok?'ok':v===bad?'seal':'warn'}">${esc(v||'—')}</span>`;
  return `${tagRow(f)}<div class="sec"><b>二、学生课堂表现</b><p>${esc(f.perf||'—')}</p></div><div class="sec"><b>三、课后作业</b><p>${esc(f.hw||'—')}</p></div>
    ${fileList(f.id,'hw','学生交的作业')}${fileList(f.id,'grade','我的批改文件')}${fileList(f.id,'hwold','以前那一稿的')}
    ${f.hw_note?`<div class="small t-fb-txt"><span class="muted">学生说：</span>${esc(f.hw_note)}</div>`:''}${f.hw_fb?`<div class="small t-fb-txt"><span class="muted">我的批改：</span>${esc(f.hw_fb)}${typeof ME === 'function' && ME().role === 'teacher' && document.body.classList.contains('v2') ? ` <button type="button" class="v2-link" data-act="v2-regrade" data-v="${f.id}" data-ver="${f.hw_ver??''}">改批语</button>` : ''}</div>`:''}
    <div class="row xs"><span class="muted">上次作业</span>${st(f.last_hw,'已完成','未完成')}<span class="muted">本次作业</span><span class="tag ${f.hw_fb?'ok':f.hw_sub?'blue':'mute'}">${f.hw_fb?'已批改':f.hw_sub?'已交·待批改':'未交'}</span><span class="muted">学生确认</span>${confirmTag(f)}</div>`;
}
function tFbModal(fid){
  const f = DB.feedbacks.find(x => x.id===fid), l = f && L(f.lesson_id), c = l && course(l.course_id);
  if (!c) return;
  lastModal = () => tFbModal(fid);
  openModal(`${mHead(`${esc(stu(c.student_id).name)} · ${esc(c.subject)} · ${fmtMD(l.date)}`)}
  <div class="fb"><div class="row xs"><span class="num">${timeFor(l, tea(c.teacher_id).tz)}</span>${l.kind?`<span class="tag mute">${esc(l.kind)}</span>`:''}<span class="tag ${f.status==='approved'?'ok':'warn'}">${f.status==='approved'?'已审核·家长可见':f.back_at?'教务请你改一下':'待教务审核'}</span>${hrsTag(l)}</div>
  <div class="sec"><b>一、本节授课内容</b><p>${esc(f.content||'—')}</p></div>${tFbRest(f)}${fileList(f.id,'hwref','作业图片')}${fileList(f.id,'note','上课笔记')}</div>
  <div class="muted xs">补传作业图片、上课笔记，在「反馈·批改 → 我写过的反馈」里。反馈内容要改，请联系教务老师。</div>`, true);
}
function tWrite(t){
  const cand = DB.lessons.filter(l => (l.date < TODAY || (l.date === TODAY && l.start <= bjHM())) && l.status==='scheduled' && !fbOf(l)).reverse();   // 今天还没开始的课不列
  // 我写过的反馈：按上课日期从新到旧，可以按月份、按学生筛选
  const sidOf = f => course(L(f.lesson_id).course_id).student_id, dOf = f => L(f.lesson_id).date;
  const allF = DB.feedbacks.filter(f => L(f.lesson_id) && course(L(f.lesson_id).course_id)).sort((a,b) => dOf(b).localeCompare(dOf(a)));
  const fMonths = [...new Set(allF.map(f => dOf(f).slice(0,7)))];
  const fm = S.tfbM && (S.tfbM==='all' || fMonths.includes(S.tfbM)) ? S.tfbM : (fMonths[0] || 'all');
  const fSids = [...new Set(allF.map(sidOf))];
  const mine = allF.filter(f => (fm==='all' || dOf(f).startsWith(fm)) && (!S.tfbS || sidOf(f)===S.tfbS));
  const fbBar = `<div class="row" style="justify-content:space-between;margin-top:6px"><span class="dg" style="margin:0">我写过的反馈 · ${mine.length} 条</span><span class="row">
    <select data-change="tfb-m" aria-label="月份">${fMonths.map(m=>`<option value="${m}" ${m===fm?'selected':''}>${ymLabel(m)}</option>`).join('')}<option value="all" ${fm==='all'?'selected':''}>全部月份</option></select>
    ${fSids.length>1?`<select data-change="tfb-s" aria-label="学生"><option value="">全部学生</option>${fSids.map(id=>`<option value="${id}" ${id===S.tfbS?'selected':''}>${esc(stu(id).name)}</option>`).join('')}</select>`:''}</span></div>`;
  const toGrade = DB.feedbacks.filter(f => f.hw_sub && !f.hw_fb);
  const grade = toGrade.length ? `<div class="dg">学生交上来的作业 · 待批改 ${toGrade.length}</div>` + toGrade.map(f=>{const l=L(f.lesson_id);return `<section class="card small" style="display:flex;flex-direction:column;gap:6px">
    <div class="row"><b>${esc(stu(course(l.course_id).student_id).name)}</b><span class="muted">${sMD(l.date)} 布置</span></div><div>${esc(f.hw)}</div>${f.hw_note?`<div class="note">学生说：${esc(f.hw_note)}</div>`:''}${fileList(f.id,'hw','学生交的作业')}${fileList(f.id,'grade','我的批改文件')}
    <textarea id="gr-${f.id}" placeholder="批改意见（学生能看到）">${esc(grLeft(f.id))}</textarea><div class="row"><button class="btn pri sm" data-act="grade" data-v="${f.id}" data-ver="${f.hw_ver??''}">批改完成</button>${uploadBtn('grade', f.id, '上传批改文件')}<button class="btn sm" style="margin-left:auto" data-act="grade-seen" data-v="${f.id}" data-ver="${f.hw_ver??''}">看过了，不用批改</button></div></section>`}).join('') : '';
  const form = cand.length ? `<section class="card" style="display:flex;flex-direction:column;gap:8px">
    <h3 style="font-size:16px">课后反馈</h3>
    ${W_NOTE}
    <label class="field"><span>哪一节课</span><select id="w-lesson" data-change="w-lesson">${cand.map(l=>`<option value="${l.id}">${sMD(l.date)} ${l.start} ${esc(stu(course(l.course_id).student_id).name)} ${esc(course(l.course_id).subject)}</option>`).join('')}</select></label>
    <label class="field"><span>一、本节授课内容</span><textarea id="w-content" placeholder="例：听解练习，要求学生用日语复述听力内容" data-auto="${esc(cand[0].topic||'')}">${esc(cand[0].topic||'')}</textarea></label>
    <label class="field"><span>二、学生课堂表现</span><textarea id="w-perf" placeholder="例：课堂状态良好，能积极参与练习"></textarea></label>
    <div class="field"><span>学生状态（点选，可多选）</span><div class="chips w-tags">${[...TAGS_GOOD,...TAGS_WARN].map(x=>`<button class="chip ${wTags.has(x)?'on':''}" data-act="w-tag" data-v="${x}">${x}</button>`).join('')}</div></div>
    <label class="field"><span>三、课后作业安排</span><textarea id="w-hw" placeholder="例：1. 复习本节生词  2. 完成长文 1–10"></textarea></label>${W_NOHW}
    <label class="field"><span>作业图片 / PDF（可以不选；学生在「作业」里能看到，最多 9 个）</span><input type="file" id="w-hwfiles" accept="image/*,.pdf,application/pdf" multiple></label>
    <div class="fields"><label class="field"><span>实际上课时长</span><select id="w-hrs">${wHrsOpts(cand[0])}</select></label>
    <label class="field"><span>时长不一样的原因</span><input type="text" id="w-why" placeholder="例：学生临时有事，提前半小时结束"></label></div>
    <div class="muted xs">提前结束或者上超了，在这里改；工资按实际时长算。</div>
    <label class="field"><span>上次作业完成情况</span><select id="w-last"><option>已完成</option><option>部分完成</option><option>未完成</option><option>没有布置</option></select></label>
    <button class="btn pri" data-act="submit-fb">提交反馈</button></section>` : `<div class="card empty">上完的课都写好反馈了</div>`;
  const redo = fbBacked().map(f => `<section class="card" style="display:flex;flex-direction:column;gap:8px"><h3 style="font-size:16px">${esc(stu(sidOf(f)).name)} · ${fmtMD(dOf(f))} 的反馈要改一下</h3>${redoForm(f)}</section>`).join('');
  return redo + form + grade + (allF.length ? fbBar + (mine.length ? '' : '<div class="card empty">这个月没有反馈</div>') + mine.map(f=>{const l=L(f.lesson_id);return `<div class="card small"><div class="row"><b>${sMD(l.date)} ${esc(stu(course(l.course_id).student_id).name)}</b>${hrsTag(l)}<span style="margin-left:auto">${confirmTag(f)}</span><span class="tag ${f.status==='approved'?'ok':'warn'}">${f.status==='approved'?'已审核·家长可见':f.back_at?'教务请你改一下':'待教务审核'}</span></div><div class="muted">${esc(f.content)}</div><details class="t-fb-more"><summary class="xs">展开：课堂表现、课后作业、学生确认</summary><div class="fb" style="margin-top:6px">${tFbRest(f)}</div></details>${fileList(f.id,'hwref','作业图片')}${fileList(f.id,'note','上课笔记')}<div class="row" style="margin-top:4px">${uploadBtn('hwref', f.id, '补传作业图片')}${uploadBtn('note', f.id, '上传上课笔记')}</div></div>`}).join('') : '');
}
function tMe(t){
  const ls = lsOfT(t.id).filter(l=>l.date.startsWith(S.teaMonth) && paidH(l)>0), h = ls.reduce((a,l)=>a+paidH(l),0);
  const months = [TODAY.slice(0,7), ymShift(TODAY.slice(0,7),-1), ymShift(TODAY.slice(0,7),-2)];
  return `${typeof meetSelfCard==='function' ? meetSelfCard(t) : ''}<h3 class="dg" style="margin-top:0">我的履历</h3>${cvView(t)}
  <section class="card"><div class="row" style="margin-bottom:4px"><h3 style="font-size:16px;margin-right:auto">课时记录</h3><select id="tea-m" data-change="team">${months.map(v=>`<option value="${v}" ${v===S.teaMonth?'selected':''}>${ymLabel(v)}</option>`).join('')}</select></div>
  <div class="muted xs" style="margin-bottom:4px">自动记录，不用再整理清单发给教务。${ls.length?` 这个月：${payBadge(t.id, S.teaMonth)}`:''}</div>
  ${ls.length?`<div class="list">${ls.map(l=>`<div class="li small"><span class="num">${sMD(l.date)}</span><span class="num">${timeFor(l,t.tz)}</span><span class="grow">${esc(stu(course(l.course_id).student_id).name)}</span><span class="num">${+paidH(l).toFixed(2)}h</span>${l.status==='leave'?'<span class="tag seal">请假</span>':''}</div>`).join('')}</div>
  <div class="row" style="justify-content:flex-end;margin-top:4px"><b class="num">共 ${hTxt(h)} 小时</b></div>`:'<div class="empty">这个月还没有上完的课</div>'}</section>${typeof sgnCard==='function' ? sgnCard() : ''}`;
}
function mpView(sid, ym){
  const cs = DB.courses.filter(c=>c.student_id===sid && c.active);
  return cs.some(c=>planText(c.id,ym)) ? `<div class="list">${cs.map(c=>`<div class="li small"><span style="min-width:74px">${subjTag(c.subject)}</span><span class="grow">${planText(c.id,ym)?esc(planText(c.id,ym)):'<span class="muted">还没写</span>'}</span></div>`).join('')}</div>` : '<div class="muted small">这个月的计划还没写</div>';
}
function sHome(s){
  const un = latestHw(s.id).filter(f=>!f.hw_sub).length, nc = fbOfS(s.id).filter(f=>!f.confirm).length;
  const r = [...(un?[['b',`有 ${un} 份作业还没交`]]:[]), ...(nc?[['c',`有 ${nc} 节课还没确认`]]:[])];
  return `<h2 style="font-size:19px">${esc(s.name)}</h2>
  ${r.length?`<div class="remind"><b>提醒</b>${r.map(([t,x])=>`<button data-act="tab" data-v="${t}">${esc(x)}</button>`).join('')}</div>`:''}
  <details class="card" ${DB.courses.some(c=>planText(c.id,TODAY.slice(0,7)))?'open':''}><summary class="row"><b style="font-family:var(--f-disp);margin-right:auto">${+TODAY.slice(5,7)} 月学习计划</b><span class="muted xs">展开 / 收起</span></summary><div style="margin-top:6px">${mpView(s.id,TODAY.slice(0,7))}</div></details>
  <div class="muted xs">有事可以在当天的课下面直接申请改期或请假</div>${schedule(lsOfS(s.id),s.tz,c=>tea(c.teacher_id).name,true,false,'',s.id)}`;
}
function sHomework(s){
  const cur = latestHw(s.id), older = fbOfS(s.id).filter(f=>!cur.includes(f)).slice(-5).reverse();
  const item = (f, now) => { const l=L(f.lesson_id), c=course(l.course_id);
    return `<div class="les" style="--hc:${hue(c.subject)}"><div style="min-width:0;flex:1"><div class="row xs">${subjTag(c.subject)}<span class="muted">${esc(tea(c.teacher_id).name)} · ${sMD(l.date)} 布置</span><span style="margin-left:auto" class="tag ${f.hw_fb?'ok':f.hw_sub?'blue':'warn'}">${f.hw_fb?'已批改':f.hw_sub?'已交':'未交'}</span></div>${esc(f.hw)}
    ${now && !f.hw_sub ? `<textarea id="hw-${f.id}" style="margin-top:6px;min-height:48px" placeholder="写一句完成情况（照片可以用下面的按钮上传）"></textarea><div class="row" style="margin-top:4px"><button class="btn pri sm" data-act="hw-done" data-v="${f.id}" data-q="${f.hw_q ?? ''}">我完成了</button>${uploadBtn('hw', f.id, '上传作业照片 / PDF')}</div>`:''}
    ${now && f.hw_sub && !f.hw_fb ? `<div class="row" style="margin-top:4px">${uploadBtn('hw', f.id, '再传几张')}</div>` : ''}
    ${fileList(f.id,'hw','我交的作业')}${fileList(f.id,'grade','老师的批改')}
    ${f.hw_note?`<div class="muted xs">我说：${esc(f.hw_note)}</div>`:''}${f.hw_fb?`<div class="note" style="margin-top:6px"><b>老师批改：</b>${esc(f.hw_fb)}</div>`:''}</div></div>`; };
  return `<div class="dg">最新作业</div>${cur.map(f=>item(f,true)).join('')||'<div class="empty">暂无作业</div>'}${older.length?`<div class="dg">以前的作业</div>${older.map(f=>item(f,false)).join('')}`:''}`;
}
function fbMini(f, student){
  const l=L(f.lesson_id), c=course(l.course_id);
  return `<article class="card fb small"><div class="row">${subjTag(c.subject)}<span class="muted">${esc(tea(c.teacher_id).name)} · ${fmtMD(l.date)}</span>${student&&f.confirm?`<span style="margin-left:auto">${confirmTag(f)}</span>`:''}</div>${tagRow(f)}
  <div class="sec"><b>本节授课内容</b><p>${esc(f.content)}</p></div><div class="sec"><b>课堂表现</b><p>${esc(f.perf)}</p></div><div class="sec"><b>课后作业</b><p>${esc(f.hw)}</p></div>${fileList(f.id,'hwref','老师给的作业图片')}${fileList(f.id,'note','老师的上课笔记')}
  ${student && !f.confirm ? `<div class="row" style="border-top:1px solid var(--line-2);padding-top:6px"><span class="muted xs">确认上了这节课：</span><button class="btn pri sm" data-act="confirm" data-v="${f.id}|满意">满意</button><button class="btn sm" data-act="confirm" data-v="${f.id}|不满意">不满意</button></div>`:''}</article>`;
}
const sFeedback = s => fbOfS(s.id).slice().reverse().slice(0,20).map(f=>fbMini(f,true)).join('') || '<div class="empty">还没有上课记录</div>';
function pOverview(s){
  const ym = TODAY.slice(0,7), prev = ymShift(ym,-1);
  const block = (m) => { const st = monthStats(s.id, m), leaves = lsOfS(s.id).filter(l=>l.date.startsWith(m) && l.status==='leave' && l.date<=TODAY);
    return `<div class="dg">${ymLabel(m)}</div>${!st.req ? '<div class="card small muted">这个月还没有上完的课</div>' : `<div class="bst"><div><b>${st.actual}/${st.req}</b><small>出勤</small></div><div><b style="${st.leave?'color:var(--seal)':''}">${st.leave}</b><small>请假</small></div><div><b>${st.fbN ? st.hwOk + '%' : '—'}</b><small>作业完成</small></div></div>`}
    ${leaves.map(l=>`<div class="card small"><span class="tag seal">请假</span> ${fmtMD(l.date)} ${esc(course(l.course_id).subject)} · ${esc(l.note)}</div>`).join('')}`; };
  return `<h2 style="font-size:19px">${esc(s.name)} 的学习情况</h2>${block(ym)}
  <div class="dg">${+ym.slice(5)} 月学习计划</div><div class="card">${mpView(s.id, ym)}</div>
  ${block(prev)}<div class="dg">接下来的课</div>${agenda(lsOfS(s.id),'JP',c=>tea(c.teacher_id).name,4)}`;
}
const pFeedback = s => `<div class="muted xs">老师的课后反馈经教务审核后显示在这里。</div>` + (fbOfS(s.id).slice().reverse().slice(0,20).map(f=>fbMini(f,false)).join('') || '<div class="empty">还没有反馈</div>');
const pSchedule = s => schedule(lsOfS(s.id),'JP',c=>tea(c.teacher_id).name,false,false,sxBtn(s.id),s.id);

/* ═════════════ 弹窗 ═════════════ */
const mroot = document.getElementById('modal-root');
function openModal(html, wide){ mroot.dataset.dirty = ''; mroot.innerHTML = `<div class="mb" data-act="close-bg"><div class="modal ${wide==='xl'?'wide xl':wide?'wide':''}" role="dialog" aria-modal="true">${html}</div></div>`; labelTables(); }
// 手机上把宽表格变成卡片：每个格子前面显示它的列名
function labelTables(){ document.querySelectorAll('table.rt').forEach(t => { const hs = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim()); t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => td.setAttribute('data-label', hs[i] || ''))); }); }
function closeModal(){ mroot.innerHTML=''; mroot.dataset.dirty = ''; lastModal = null; }
const mHead = t => `<div class="mh"><h3>${t}</h3><button class="btn sm" data-act="close" aria-label="关闭">✕</button></div>`;

// 请假卡片里的「扣学生课时」：已经请假的课带出原来扣的数（以前一律回到「不扣」，只想补一句备注点「更新请假」会把扣的课时清零）
const LV_AUTO = /^(当天请假，扣 [\d.]+ 小时|请假，不扣课时)$/;   // 系统自己写的备注：换了扣法就跟着重写
const h4 = n => +Number(n).toFixed(4);   // 发给数据库的课时最多四位小数（50 分钟的一半不再发 0.4166666666666667）
function lvSelect(l){
  const half = h4(dur(l)/2), full = h4(dur(l)), on = l.status==='leave', cur = on ? Number(l.deduct) || 0 : (l.date===TODAY ? half : 0);
  const std = [0, half, full].some(x => sameH(x, cur));
  const o = (v, t) => `<option value="${v}" ${sameH(v, cur)?'selected':''}>${t}</option>`;
  return `<select id="lv-d">${o(0, '不扣')}${o(half, `扣 ${hTxt(half)} 小时（一半）`)}${o(full, `扣全部 ${hTxt(full)} 小时`)}${std ? '' : `<option value="${h4(cur)}" selected>扣 ${hTxt(cur)} 小时（现在记的）</option>`}</select>`;
}
// 今天还没开始的课：不能标「已上课」（和老师写反馈一个规矩）
const lesStarted = l => l.date < TODAY || (l.date === TODAY && l.start <= bjHM());
// 一节课现在的样子（和数据库 app.les_key 一样）：窗口打开时记在按钮上，保存时对一下，别人中途改过就不动
const lesKey = l => [l.status, l.date, l.start, l.end, l.done_manual ? 1 : 0, +(+l.deduct || 0), l.actual_hours == null ? '' : +l.actual_hours].join('|');
function lessonModal(id){
  lastModal = () => lessonModal(id);
  const l = L(id), c = course(l.course_id), s = stu(c.student_id), t = tea(c.teacher_id), f = fbOf(l), q = reqOf(l);
  const st = isDone(l)?`<span class="tag ok">已上课</span>${!f&&!l.has_fb&&!t.staff?' <span class="tag mute">教务确认</span>':''}${hrsTag(l)}`:l.status==='leave'?'<span class="tag seal">请假</span>':l.status==='cancelled'?'<span class="tag mute">已取消</span>':isPend(l)?'<span class="tag warn">待确认</span> <span class="muted xs">老师还没写反馈，暂不计课时</span>':'<span class="tag blue">待上课</span>';
  openModal(`${mHead(`${esc(s.name)} · ${esc(c.subject)}${l.kind?' · '+esc(l.kind):''}`)}
  <dl class="kv"><dt>课程</dt><dd>${canSched() && l.status==='scheduled' ? `<select data-change="l-kind" data-lid="${l.id}" data-orig="${esc(l.kind||'')}"><option value="">—</option>${kindsOf(t.id).map(x => `<option ${x===l.kind?'selected':''}>${x}</option>`).join('')}${l.kind && !kindsOf(t.id).includes(l.kind) ? `<option selected>${esc(l.kind)}</option>` : ''}<option value="__other">其他（自己填）…</option></select>${isT() ? `<span id="l-kind-go" class="row" style="display:inline-flex;margin-left:6px" hidden><button class="btn pri sm" data-act="l-kind-submit" data-v="${l.id}">保存</button><button class="btn sm" data-act="l-kind-cancel" data-v="${l.id}">取消</button></span>` : ''}` : esc(l.kind || '—')}</dd><dt>老师</dt><dd>${esc(t.name)}${t.loc?`（${esc(t.loc)}）`:''}</dd><dt>时间</dt><dd>${fmtMD(l.date)} ${l.start}–${l.end} <span class="muted">北京时间</span></dd>
  <dt>本节内容</dt><dd id="tp-view">${l.topic?esc(l.topic):'<span class="muted">还没写</span>'}${canSched()?` <button class="btn sm" data-act="topic" data-v="${l.id}">${l.topic?'修改':'填写'}</button>`:''}</dd>${typeof meetLessonRow==='function' ? meetLessonRow(l) : ''}
  <dt>状态</dt><dd>${st} ${l.makeup?'<span class="tag blue">补课</span>':''} ${l.moved?'<span class="tag warn">调过课</span>':''}${l.moved && canSched() && (!f || isTop()) && !(isT() && lesBilled(l)) ? ` <button class="btn sm" data-act="unmove" data-v="${l.id}">取消调课标记</button>` : ''}${canSched() && (!f || isTop()) && !(isT() && lesBilled(l)) ? ` <button class="btn sm" data-act="makeup" data-v="${l.id}|${l.makeup?0:1}">${l.makeup?'取消补课标记':'标为补课'}</button>` : ''}</dd>${l.note?`<dt>备注</dt><dd>${esc(l.note)}</dd>`:''}
  ${l.status==='leave'?`<dt>扣学生课时</dt><dd class="num">${hTxt(l.deduct)} 小时（老师照发）</dd>`:''}${l.actual_note?`<dt>时长说明</dt><dd>${esc(l.actual_note)}</dd>`:''}${(isDone(l)||isPend(l)) && !t.staff?`<dt>反馈</dt><dd>${f?(f.status==='approved'?'已审批':'待审批'):l.has_fb?'已写':'<span class="tag warn">老师未写</span>'}</dd>`:''}
  ${q?`<dt>申请</dt><dd>${reqLine(q)}</dd>`:''}${chPendOf(l.id)?`<dt>老师申请</dt><dd><span class="tag warn">${chLabel(chPendOf(l.id))}待审批</span> <span class="small">${chText(chPendOf(l.id))}</span></dd>`:''}</dl>
  ${isAdmin() && l.date>TODAY && l.status==='scheduled' && (isTop() || !lesBilled(l)) ? `<section class="card" style="display:flex;flex-direction:column;gap:8px"><b>这次不上了？</b>
    <div class="row"><input type="text" id="ls-why" maxlength="200" style="flex:1;min-width:150px" placeholder="写一句原因，例：老师出差"><button class="btn" data-act="lstate" data-was="${lesKey(l)}" data-v="${l.id}|cancelled">取消这节课</button></div>
    <div class="muted xs">课表上会划掉，不计课时和工资，以后随时能恢复。学生自己请假的，${isTop() ? '用下面的「标记请假」' : '请教务·管理处理'}。</div></section>` : ''}
  ${isAdmin() && (l.date<=TODAY || l.status==='cancelled') && l.status!=='leave' ? `<section class="card" style="display:flex;flex-direction:column;gap:8px"><b>上课确认</b>
    ${!isTop() && lesBilled(l) ? '<div class="muted small">这节课已经计入课时了。要撤销确认、标成取消或者改时长，请联系教务·管理。</div>' : !lesStarted(l) && l.status==='scheduled' && !isDone(l) ? `<div class="muted small" id="ls-early">这节课 ${l.start} 才开始，上完课再来标「已上课」。</div>${!f&&!l.has_fb?`<div class="row"><input type="text" id="ls-why" maxlength="200" style="flex:1;min-width:150px" placeholder="写一句原因，例：老师临时来不了"><button class="btn" data-act="lstate" data-was="${lesKey(l)}" data-v="${l.id}|cancelled">取消这节课</button></div>`:''}` : l.status==='cancelled' ? `<div class="row"><span class="muted small">这节课已取消，不计课时。${l.date>TODAY ? '要上的话点「恢复」。' : ''}</span><button class="btn sm" data-act="lstate" data-was="${lesKey(l)}" data-v="${l.id}|reset">恢复这节课</button></div>` : `
    <div class="fields"><label class="field"><span>实际上课时长（小时）</span><input type="number" id="ls-h" min="0.1" max="8" step="0.01" value="${hTxt(realH(l))}"></label>
    <label class="field"><span>原因（时长和排课不一样时填）</span><input type="text" id="ls-why" value="${esc(l.actual_note||'')}" placeholder="例：学生有事，提前结束"></label></div>
    <div class="row"><button class="btn pri" data-act="lstate" data-was="${lesKey(l)}" data-v="${l.id}|done">${isDone(l)?'保存时长':'标为已上课'}</button>${!f&&!l.has_fb?`<button class="btn" data-act="lstate" data-was="${lesKey(l)}" data-v="${l.id}|cancelled">这节课没上（取消）</button>`:''}${l.done_manual&&!f&&!l.has_fb?`<button class="btn sm" data-act="lstate" data-was="${lesKey(l)}" data-v="${l.id}|reset">撤销确认</button>`:''}</div>
    <div class="muted xs">工资和课时按实际时长算。老师写反馈时也可以自己填实际时长。</div>`}</section>` : ''}
  ${canSched() && (!f || isTop()) && (isTop() || !lesBilled(l)) && l.status==='scheduled' && !(isT() && chPendOf(l.id)) ? `<section class="card" style="display:flex;flex-direction:column;gap:8px"><b>${isT()?'申请调课':'调课'}</b>
    <div class="fields"><label class="field"><span>日期</span><input type="date" id="mv-date" value="${l.date}"></label><label class="field"><span>开始（${tzName(myTz())}）</span><input type="time" id="mv-s" value="${fromJST(l.start)}"></label><label class="field"><span>结束</span><input type="time" id="mv-e" value="${fromJST(l.end)}"></label></div>
    <label class="field"><span>原因</span><input type="text" id="mv-note" placeholder="例：老师发烧，改到周二"></label>
    <div class="row"><button class="btn pri" data-act="move" data-v="${l.id}">${isT()?'提交调课申请':'保存调课'}</button><button class="btn" data-act="move-fix" data-v="${l.id}" title="比如时间填错了：改过来，但不标「调过课」">只改时间，不算调课</button><span class="muted xs">${isT()?'教务批准后，学生和家长的课表才会更新':'老师、学生、家长的课表同时更新'}</span></div></section>` : ''}
  ${!isTop() && canSched() && !f && lesBilled(l) ? '<div class="muted xs">这节课已经计入课时了（教务确认上过，或者请假扣了课时），不能再调课或删除。需要改的话请联系教务·管理。</div>' : ''}
  ${!isTop() && canSched() && !f && !lesBilled(l) && !(isT() && chPendOf(l.id)) ? `<div class="row" id="del-row"><button class="btn danger sm" data-act="del-ask" data-v="${l.id}">${isT()?'申请删除这节课':'删除这节课'}</button><span class="muted xs">学生请假、扣课时请联系教务·管理处理</span></div>` : ''}
  ${!isTop() && canSched() && f ? '<div class="muted xs">这节课已经写了反馈，不能再调课或删除。需要改的话请联系教务老师。</div>' : ''}
  ${isTop() && !f && l.status!=='cancelled' ? `<section class="card" style="display:flex;flex-direction:column;gap:8px"><b>${l.status==='leave'?'请假':'标记请假'}</b>
    <div class="muted xs">当天请假原则上扣一半课时，也可以酌情不扣。</div>
    <div class="fields"><label class="field"><span>扣学生课时</span>${lvSelect(l)}</label>
    <label class="field"><span>备注</span><input type="text" id="lv-note" value="${l.status==='leave' && !LV_AUTO.test(l.note||'') ? esc(l.note||'') : ''}" placeholder="例：第一次，已口头提醒"></label></div>
    <div class="row"><button class="btn seal" data-act="leave" data-v="${l.id}">${l.status==='leave'?'更新请假':'确认请假'}</button>${l.status==='leave'?`<button class="btn" data-act="unleave" data-v="${l.id}">取消请假</button>`:''}</div></section>
  <div class="row" id="del-row"><button class="btn danger sm" data-act="del-ask" data-v="${l.id}">删除这节课</button><span class="muted xs">排错了才删，删了找不回来；这次不上用「取消」</span></div>` : isTop() && l.status==='cancelled' && !f ? `<div class="row" id="del-row"><button class="btn danger sm" data-act="del-ask" data-v="${l.id}">删除这节课</button><span class="muted xs">排错了才删，删了找不回来</span></div>` : (isTop() && f ? `<div class="row" id="del-row"><button class="btn danger sm" data-act="del-ask" data-v="${l.id}">删除这节课</button><span class="muted xs">这节课已经写了反馈，删除时反馈会一起删掉</span></div>` : '')}`);
}
function addLessonModal(){
  const isT = ME().role==='teacher';
  const my = DB.courses.filter(c => c.active && (!isT || c.teacher_id===ME().teacher_id));
  if (isT && !my.length){ toast('你还没有分配学生，请联系教务老师', true); return; }
  const studs = (isT ? DB.students.filter(s => my.some(c => c.student_id===s.id)) : DB.students.filter(s => s.active!==false)).slice().sort((x, y) => pyCmp(x.name, y.name));
  const teas = isT ? [tea(ME().teacher_id)] : DB.teachers.filter(t => t.active!==false).slice().sort((x, y) => pyCmp(x.name, y.name));
  const pre = S.alPre; S.alPre = null;   // 周视图点空白处带来的 {日期, 开始, 结束}；新版「老师×一周」点空格还带老师（tid，2026-11-22）
  const preS = (pre && pre.sid) || (S.calType==='s' ? S.calId : ''), preT = isT ? ME().teacher_id : (pre && pre.tid) || (S.calType==='t' ? S.calId : '');
  // 老师在月历上点了哪天，日期就默认填那天（和月历下面显示的那天一致）
  const ym = S.pMonth || TODAY.slice(0,7), preD = pre ? pre.d : isT && PV==='cal' ? (S.pDay && S.pDay.startsWith(ym) ? S.pDay : (TODAY.startsWith(ym) ? TODAY : `${ym}-01`)) : TODAY;
  openModal(`${mHead(`${isT ? '申请排课' : '排课'} <span class="al-n" id="al-n"></span>`)}
  ${isT ? '' : exSwitch('lesson')}
  <div class="fields">
    <label class="field"><span>学生 *</span><select id="al-stu" data-change="al-pick"><option value="">选择学生…</option>${studs.map(x => `<option value="${x.id}" ${x.id===preS?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label class="field"><span>老师 *</span><select id="al-tea" data-change="al-pick" ${isT?'disabled':''}>${isT?'':'<option value="">选择老师…</option>'}${(() => { const o = t => `<option value="${t.id}" ${t.id===preT?'selected':''}>${esc(t.name)}</option>`, st = teas.filter(t => t.staff);
      return st.length ? `<optgroup label="老师">${teas.filter(t => !t.staff).map(o).join('')}</optgroup><optgroup label="教务（面谈、升学指导）">${st.map(o).join('')}</optgroup>` : teas.map(o).join(''); })()}</select></label>
  </div>
  <div class="fields">
    <label class="field"><span>科目 *</span><select id="al-subj" data-change="al-pick">${alSubjOpts(preT)}</select>
      <input type="text" id="al-subj-x" placeholder="写科目名称，例：电影" data-change="al-pick" hidden style="margin-top:4px"></label>
    <div class="field"><span>课程 *</span><div class="row" style="flex-wrap:nowrap"><select id="al-kind" style="flex:1" data-change="al-pick">${alKindOpts(preT)}</select>
      <button type="button" class="mk-btn" data-act="al-mk" aria-pressed="false" title="补课：按一下变蓝，再按一下取消">补</button><input type="hidden" id="al-mk" value="0"></div><input type="text" id="al-kind-x" placeholder="写课程名称，例：色彩构成" maxlength="30" hidden style="margin-top:4px"></div>
  </div>
  <div id="al-note"></div>
  <div class="fields"><label class="field"><span>第一节日期</span><input type="date" id="al-d" value="${preD}"></label><label class="field"><span>开始（${tzName(myTz())}）</span><input type="time" id="al-s" value="${pre ? pre.s : '18:00'}"></label><label class="field"><span>结束</span><input type="time" id="al-e" value="${pre ? pre.e : '20:00'}"></label></div>
  <div class="fields"><label class="field"><span>重复</span><select id="al-rep"><option value="month">每周同一时间，到这个月底</option><option value="1" ${pre && pre.one ? 'selected' : ''}>只排这一节</option><option value="4">每周同一时间，共 4 周</option><option value="8">每周同一时间，共 8 周</option></select></label></div>
  <label class="field"><span>本节内容（可以不填）</span><input type="text" id="al-topic" maxlength="200" placeholder="例：第3节｜两点透视"></label>
  ${typeof meetAddFields==='function' ? meetAddFields() : ''}
  <div class="muted xs">和这位老师已有的课时间重叠的，会自动跳过。每周重复排的课，本节内容只写进第一节，其他几节之后点开那节课再填。</div>
  <div class="row"><button class="btn pri" id="al-go" data-act="save-lesson" data-t="${isT ? '提交排课申请' : '排课'}">${isT ? '提交排课申请' : '排课'}</button></div>`);
  alPick(); alGoSync();
}
// 2026-11-28：排课按钮上写清这一下会排出几节（月初选「到这个月底」会一口气排四五节）
function alGoSync(){
  const b = document.getElementById('al-go'); if (!b) return;
  const d = val('al-d'), n = d ? lessonDates(d, val('al-rep')).length : 0;
  b.textContent = n ? `${b.dataset.t}（共 ${n} 节）` : b.dataset.t;
  const h = document.getElementById('al-n'), rep = val('al-rep'); if (h) h.textContent = !n ? '' : n===1 ? '本次 1 节' : `本次 ${n} 节 · 每周一次${rep==='month' ? '，到月底' : ''}`;
}
document.addEventListener('change', e => { if (['al-rep', 'al-d'].includes(e.target?.id)) alGoSync(); });
document.addEventListener('input', e => { if (e.target?.id === 'al-d') alGoSync(); });
// 选好学生、老师、科目后：看这门课程（学生 × 老师 × 科目）有没有，没有的话排课时自动建立
const alSubj = () => val('al-subj')==='__other' ? val('al-subj-x').trim() : val('al-subj');
const alTeacher = () => ME().role==='teacher' ? ME().teacher_id : val('al-tea');
const alCourse = () => DB.courses.find(c => c.student_id===val('al-stu') && c.teacher_id===alTeacher() && c.subject===alSubj());
// 科目 / 课程下拉：学科老师和艺术老师用不同的选项
function alSubjOpts(tid, cur=''){
  const list = subjsOf(tid), extra = [...new Set(DB.courses.filter(c => !tid || c.teacher_id===tid).map(c => c.subject))].filter(x => x && !list.includes(x));   // 现有课程里列表外的科目，比如「电影」
  if (tCat(tid)==='教务' && cur!=='__other' && ![...list, ...extra].includes(cur)) cur = '不分科目';   // 教务老师默认「不分科目」
  return `<option value="">选择科目…</option>${[...list, ...extra].map(x => `<option ${x===cur?'selected':''}>${esc(x)}</option>`).join('')}<option value="__other" ${cur==='__other'?'selected':''}>其他（自己填）</option>`;
}
const alKindOpts = (tid, cur='') => `<option value="">选择课程…</option>${kindsOf(tid).map(x => `<option ${x===cur?'selected':''}>${x}</option>`).join('')}<option value="__other" ${cur==='__other'?'selected':''}>其他（自己填）</option>`;
const alKind = () => val('al-kind')==='__other' ? val('al-kind-x').trim() : val('al-kind');
function alPick(){
  const sel = document.getElementById('al-subj'), tid0 = alTeacher();
  if (sel && sel.dataset.cat !== tCat(tid0)){   // 换了老师类别：重新列科目和课程
    sel.innerHTML = alSubjOpts(tid0, val('al-subj')); sel.dataset.cat = tCat(tid0);
    const k = document.getElementById('al-kind'); if (k) k.innerHTML = alKindOpts(tid0, val('al-kind'));
  }
  const x = document.getElementById('al-subj-x'); if (x) x.hidden = val('al-subj')!=='__other';
  const kx = document.getElementById('al-kind-x'); if (kx) kx.hidden = val('al-kind')!=='__other';
  const box = document.getElementById('al-note'); if (!box) return;
  const sid = val('al-stu'), tid = alTeacher(), subj = alSubj();
  if (!sid || !tid || !subj){ box.innerHTML = ''; return; }
  const c = alCourse();
  if (c){ box.innerHTML = `<div class="muted xs">${esc(stu(sid).name)} 跟 ${esc(tea(tid).name)} 已经有「${esc(subj)}」这门课${c.active?'':'（目前标为「停了」）'}</div>`; return; }
  if (ME().role==='teacher'){ box.innerHTML = `<div class="note warn">你和 ${esc(stu(sid).name)} 还没有「${esc(subj)}」这门课，请先联系教务老师建立。</div>`; return; }
  const prev = DB.courses.filter(y => y.teacher_id===tid && y.rate), last = prev[prev.length-1], guess = last ? last.rate : '';
  box.innerHTML = `<div class="note">${esc(stu(sid).name)} 跟 ${esc(tea(tid).name)} 还没有「${esc(subj)}」这门课，排课时会<b>自动建立</b>。
    ${isTop() ? `<label class="field" style="margin-top:6px"><span>老师单价（每小时）</span><div class="row" style="flex-wrap:nowrap"><input type="number" id="al-rate" min="0" step="10" value="${guess}" style="flex:1;min-width:0">${curSel('al-cur', last ? curOf(last) : 'CNY')}</div></label>` : '<div class="muted xs">单价由教务·管理在学生档案里设置。</div>'}</div>`;
}
// 停课（学生）、停一门课：后面还有排好的课，当场问怎么办（2026-12-13 用户定；以前原样留在课表上，老师可能照着上）
const stopBox = (id, ls) => !ls.length ? '' : `<div class="note warn stop-box" id="${id}" data-ids="${esc(JSON.stringify(ls.map(l => l.id)))}" hidden><b>后面还有 ${ls.length} 节排好的课（${sMD(ls[0].date)}${ls.length>1 ? ` ～ ${sMD(ls[ls.length-1].date)}` : ''}），怎么办？</b>
  <label><input type="radio" name="${id}" value="cancel"> 都取消（课表上划掉，不计课时；以后能一节一节恢复）</label>
  <label><input type="radio" name="${id}" value="keep"> 先留着（过几天还会回来上）</label></div>`;
const stopPick = id => { const b = document.getElementById(id); return !b || b.hidden ? '' : (document.querySelector(`input[name="${id}"]:checked`)?.value || 'ask'); };
document.addEventListener('change', e => { const t = e.target;
  if (t?.id==='sf-active' || t?.id==='ce-active') { const b = document.getElementById(t.id==='sf-active' ? 'sf-stop' : 'ce-stop'); if (b) b.hidden = t.value!=='false'; }
  if (['ce-rate','ce-cur','ce-from-d'].includes(t?.id) || t?.name==='ce-from') ceRateSync(); });
document.addEventListener('input', e => { if (e.target?.id==='ce-from-d') e.target.dataset.mine = '1'; if (['ce-rate','ce-from-d'].includes(e.target?.id)) ceRateSync(); });
function studentForm(id){
  const s = id ? stu(id) : {name:'', track:'', grad:false, loc:'', tz:'JP', staff:'', memo:'', active:true};
  openModal(`${mHead(id?'编辑学生':'新增学生')}
  <div class="fields"><label class="field"><span>姓名 *</span><input type="text" id="sf-name" value="${esc(s.name)}"></label>
  <label class="field"><span>方向</span><input type="text" id="sf-track" value="${esc(s.track)}" placeholder="例：学部 · 文科 / 大学院 · 写真"></label>
  <label class="field"><span>类别</span><select id="sf-grad"><option value="false" ${s.grad?'':'selected'}>学部</option><option value="true" ${s.grad?'selected':''}>大学院</option></select></label>
  <label class="field"><span>所在地</span><input type="text" id="sf-loc" value="${esc(s.loc)}" placeholder="例：东京 / 杭州"></label>
  <input type="hidden" id="sf-tz" value="CN">
  <label class="field"><span>负责教务</span><input type="text" id="sf-staff" value="${esc(s.staff)}" placeholder="例：金老师"></label>
  ${id?`<label class="field"><span>状态</span><select id="sf-active"><option value="true" ${s.active?'selected':''}>在读</option><option value="false" ${s.active?'':'selected'}>停课 / 毕业</option></select></label>`:''}</div>
  ${id && s.active!==false ? stopBox('sf-stop', laterLs(c => c.student_id===id)) : ''}
  ${ownerStudentField(s)}
  <label class="field"><span>教务备注（只有教务能看到）</span><textarea id="sf-memo">${esc(s.memo||'')}</textarea></label>
  ${id?'':'<div class="muted xs">保存后会自动生成这位学生和家长的两条专属链接。</div>'}
  <div class="row"><button class="btn pri" data-act="save-student" data-v="${id||''}">保存</button></div>`);
}
function teacherForm(id){
  const t = id ? tea(id) : {name:'', subject:'', loc:'', tz:'JP', edu:'', exp:'', good:'', active:true};
  openModal(`${mHead(id?'编辑老师':'新增老师')}
  <div class="fields"><label class="field"><span>姓名 *</span><input type="text" id="tf-name" value="${esc(t.name)}" placeholder="例：陆老师"></label>
  <label class="field"><span>主要科目</span><input type="text" id="tf-subject" value="${esc(t.subject)}" placeholder="可以从列表选，也可以直接写" list="subj-list"><datalist id="subj-list">${[...new Set([...SUBJECTS, ...ART_SUBJECTS])].map(x => `<option value="${x}">`).join('')}</datalist></label>
  <label class="field"><span>所在地</span><input type="text" id="tf-loc" value="${esc(t.loc)}" placeholder="例：北京"></label>
  <input type="hidden" id="tf-tz" value="CN">
  <label class="field"><span>类别</span><select id="tf-cat"><option value="学科" ${tCat(id)==='学科'?'selected':''}>学科老师（日语、文综、数理化生）</option><option value="艺术" ${tCat(id)==='艺术'?'selected':''}>艺术老师</option></select></label>
  ${id?`<label class="field"><span>状态</span><select id="tf-active"><option value="true" ${t.active?'selected':''}>在职</option><option value="false" ${t.active?'':'selected'}>离职</option></select></label>`:''}</div>
  ${id ? '<div class="muted xs">学历、工作经历、简历原件在老师卡片上的「履历」里填。</div>' : ''}
  ${id?'<div class="muted xs">老师离职后，记得到「链接与备份」里停用他的链接。</div>':'<div class="muted xs">保存后会自动生成这位老师的专属链接。</div>'}
  ${ownerTeacherField(t)}
  <div class="row"><button class="btn pri" data-act="save-teacher" data-v="${id||''}">保存</button>${id && isTop()?`<button class="btn danger sm" style="margin-left:auto" data-act="teacher-del" data-v="${id}">删除这位老师</button>`:''}</div>`);
}
// 学生页各页签的内容（学生页本身在 stupage.js）
function stuTabBody(id, tab){
  const s = stu(id), cs = DB.courses.filter(c=>c.student_id===id);
  const ym = TODAY.slice(0,7), nx = ymShift(ym,1), pv = ymShift(ym,-1);
  let body = '';
  if (tab==='tl') body = tlTab(id);
  else if (tab==='pfview') body = `<div class="hint" style="margin:0">这就是学生和家长在自己链接「档案」里看到的页面，照 Excel 第一页的顺序。</div>${profilePage(s)}`;
  else if (tab==='board') body = boardView(id);
  else if (['profile','score','target','review','fu'].includes(tab)) body = studentTrackTab(id, tab);
  else if (tab==='mp') {
    const editable = cs.filter(c=>c.active);
    const edit = m => `<section class="card" style="display:flex;flex-direction:column;gap:8px"><b>${ymLabel(m)}计划</b>${editable.map(c=>`<label class="field"><span>${esc(c.subject)} · ${esc(tea(c.teacher_id).name)}${DB.plans.find(p=>p.course_id===c.id&&p.ym===m)?.updated_by?` <span class="xs">（${esc(DB.plans.find(p=>p.course_id===c.id&&p.ym===m).updated_by)} 写）</span>`:''}</span><textarea id="mp-${m}-${c.id}" style="min-height:52px" placeholder="这个月这门课要完成什么">${esc(planText(c.id,m))}</textarea></label>${typeof mpTools==='function' ? mpTools(m, c.id) : ''}`).join('')||'<div class="muted small">还没有课程</div>'}
      ${editable.length?`<div class="row"><button class="btn pri sm" data-act="mp-save" data-v="${id}|${m}">保存${+m.slice(5)}月计划</button></div>`:''}</section>`;
    body = `<div class="hint" style="margin:0">每门课每月写一句，学生和家长能看到。任课老师也可以在自己的链接里写。进度快了慢了，下个月重新写就行。</div>${edit(ym)}${edit(nx)}<section class="card"><b>${ymLabel(pv)}计划</b>${mpView(id,pv)}</section>`;
  } else if (tab==='fb') body = fbOfS(id).slice().reverse().slice(0,6).map(f=>fbCard(f)).join('') || '<div class="empty">还没有反馈</div>';
  else body = `<div class="note">私下备注只有老师和教务能看到，学生和家长看不到。</div>${DB.notes.filter(n=>n.student_id===id).slice().reverse().map(n=>`<div class="card small"><div class="row"><b>${esc(n.author)}</b> <span class="muted">${sMD(bjAt(n.created_at).slice(0,10))}</span><button class="btn sm" style="margin-left:auto" data-act="note-del" data-v="${n.id}">删除</button></div><p style="margin:4px 0 0;white-space:pre-wrap">${esc(n.text)}</p></div>`).join('')||'<div class="empty">暂无备注</div>'}
    <textarea id="note-new" placeholder="写一条备注"></textarea><div class="row"><button class="btn sm" data-act="note-add" data-v="${id}">添加备注</button></div>`;
  return body;
}
function courseEdit(cid){
  const c = course(cid);
  openModal(`${mHead(`${esc(stu(c.student_id).name)} · ${esc(tea(c.teacher_id).name)}`)}
  <input type="hidden" id="ce-was" value="${esc(JSON.stringify({rate:Number(c.rate||0), cur:curOf(c), rates:c.rates||[], active:!!c.active, subject:c.subject}))}">
  <div class="fields">${subjField('ce-subj', c.subject)}${isTop()?`<label class="field"><span>老师单价（每小时）</span><div class="row" style="flex-wrap:nowrap"><input type="number" id="ce-rate" step="10" min="0" value="${c.rate||0}" style="flex:1;min-width:0">${curSel('ce-cur', curOf(c))}</div></label>`:''}
  <label class="field"><span>状态</span><select id="ce-active"><option value="true" ${c.active?'selected':''}>在上</option><option value="false" ${c.active?'':'selected'}>停了</option></select></label></div>
  ${isTop() && (c.rates||[]).length ? `<div class="muted xs">单价记录：${c.rates.map((x,i) => i===0 ? `原来 ${money(x.rate, curOf(x))}` : `${sMD(x.from)} 起 ${money(x.rate, curOf(x))}`).join(' → ')}</div>` : ''}
  ${isTop() && (c.rate || (c.rates||[]).length) ? `<div class="note stop-box" id="ce-from" data-c="${cid}" data-from="${(c.rates||[]).length ? c.rates[c.rates.length-1].from : ''}" hidden><b id="ce-from-t">新单价从哪天起算？</b>
    <label><input type="radio" name="ce-from" value="date" checked> 从 <input type="date" id="ce-from-d" value="${(c.rates||[]).length ? c.rates[c.rates.length-1].from : TODAY}"> 这天的课起，以前的课还按原来的价</label>
    <label><input type="radio" name="ce-from" value="all"> 以前填错了，全部的课都按新价算</label>
    <div class="small" id="ce-from-n"></div></div>` : ''}
  ${c.active ? stopBox('ce-stop', laterLs(x => x.id===cid)) : laterLs(x => x.id===cid).length ? `<div class="note warn row"><span>这门课已经停了，课表上还有 ${laterLs(x => x.id===cid).length} 节后面的课</span><button class="btn sm" style="margin-left:auto" data-act="stop-cancel" data-v="${cid}" data-c="1">都取消</button></div>` : ''}
  <div class="row"><button class="btn pri" data-act="save-course" data-v="${cid}">保存</button><button class="btn danger sm" style="margin-left:auto" data-act="course-del" data-v="${cid}">删除这门课</button></div>
  <div class="muted xs">填错了可以直接删除；已经上过、写过反馈的课不能删，不上了就把状态改成「停了」。</div>`);
  ceRateSync();
}
// 打开课程窗口时的样子（后台刷新过数据、窗口没重画时，也按打开时看到的算）
const ceWas = () => { try { return JSON.parse(val('ce-was') || '{}'); } catch(e) { return {}; } };
// 照数据库同样的办法，先算一下改完以后每个价从哪天起（用来数哪些课的价会变）
function rateSim(w, rate, cur, from){
  const same = rate===w.rate && cur===w.cur; let rs = w.rates.slice(); if (same && rs.length) rs.pop();
  if (!from || from==='all' || (!w.rate && !w.rates.length)) return {rate, cur, rates:[]};
  if (!rs.length) rs = [{from:'2000-01-01', rate:w.rate, cur:w.cur}];
  rs = rs.filter(x => x.from < from); const l = rs[rs.length-1]; if (!(l && Number(l.rate)===rate && l.cur===cur)) rs.push({from, rate, cur});
  return {rate, cur, rates: rs.length<2 ? [] : rs};
}
// 单价或币种改了才问「从哪天起」，并且当场数一下会影响哪些课
function ceRateSync(){
  const b = document.getElementById('ce-from'); if (!b) return;
  const c = course(b.dataset.c), w = ceWas(), nr = Number(val('ce-rate'))||0, nc = val('ce-cur'), chg = !!c && val('ce-rate')!=='' && (nr!==w.rate || nc!==w.cur), seg = !!c && (w.rates||[]).length > 0; if (!c) return;
  const dEl = document.getElementById('ce-from-d'), tEl = document.getElementById('ce-from-t'); if (tEl) tEl.textContent = chg ? '新单价从哪天起算？' : '现在这个价从哪天起算（填错了可以在这里改）';
  if (seg && dEl && !dEl.dataset.mine) dEl.value = chg ? TODAY : b.dataset.from;   // 日期没自己动过：改了价就先填今天，没改价就是现在记着的那天
  b.hidden = !(chg || seg); if (b.hidden) return;
  const all = document.querySelector('input[name="ce-from"]:checked')?.value==='all', d = all ? '' : val('ce-from-d'), n = document.getElementById('ce-from-n'); if (!n) return;
  if (!all && !d) { n.textContent = '请选日期'; return; }
  const sim = rateSim(w, chg ? nr : w.rate, chg ? nc : w.cur, all ? 'all' : d), px = (o, l) => { const p = rateOf(o, l.date); return `${Number(p.rate)||0}|${curOf(p)}`; };
  const ls = DB.lessons.filter(l => l.course_id===c.id && (l.status==='scheduled' || (l.status==='leave' && Number(l.deduct)>0)) && px(w, l)!==px(sim, l)), past = ls.filter(l => paidH(l)>0 || isPend(l)), next = ls.filter(l => l.status==='scheduled' && !past.includes(l));
  const set_ = [...new Set(past.map(l => l.date.slice(0,7)))].filter(m => typeof payOfBook==='function' && payOfBook(c.teacher_id, m, stu(c.student_id).private ? 'mine' : 'K').settled_at);   // 看这位学生是哪本账的（「全部」视图里也对）
  const drop = all || !chg ? [] : (w.rates||[]).slice(1).filter(x => x.from >= d);
  n.innerHTML = !ls.length ? (chg ? '没有课的价会变。' : '') : `价会变的：上过的 ${past.length} 节、后面排好的 ${next.length} 节。${set_.length ? `<br>其中 ${set_.map(ymLabel).join('、')}已经结算过，存下的金额不会变，工资页上会提示「结算后有改动」。` : ''}${drop.length ? `<br>原来定的「${drop.map(x => `${sMD(x.from)} 起 ${money(x.rate, curOf(x))}`).join('、')}」会被这次的取代。` : ''}`;
}
function tStuModal(cid){
  lastModal = () => tStuModal(cid);
  const c = course(cid), s = stu(c.student_id), ym = TODAY.slice(0,7), nx = ymShift(ym,1);
  openModal(`${mHead(`${esc(s.name)} · ${esc(c.subject)}`)}
  ${teacherTrackBlock(s.id)}
  ${teacherReviewBlock(s.id)}
  <b class="small">月计划 <span class="muted xs" style="font-weight:400">学生和家长能看到</span></b>
  ${[ym,nx].map(m=>`<label class="field"><span>${ymLabel(m)}</span><textarea id="mp-${m}-${cid}" style="min-height:52px" placeholder="这个月要完成什么，例：日本史近代收尾，每周 1 篇记述">${esc(planText(cid,m))}</textarea></label>${typeof mpTools==='function' ? mpTools(m, cid) : ''}`).join('')}
  <div class="row"><button class="btn pri sm" data-act="t-mp-save" data-v="${cid}">保存计划</button></div>
  <b class="small">私下备注 <span class="muted xs" style="font-weight:400">只有你和教务能看到</span></b>
  ${DB.notes.filter(n=>n.student_id===s.id).map(n=>`<div class="card small row"><span class="muted">${sMD(bjAt(n.created_at).slice(0,10))}</span><span class="grow">${esc(n.text)}</span>${n.teacher_id===ME().teacher_id?`<button class="btn sm" data-act="note-del" data-v="${n.id}">删除</button>`:''}</div>`).join('')}
  <textarea id="t-note" placeholder="例：学生最近状态不好，家长比较焦虑"></textarea><div class="row"><button class="btn sm" data-act="t-note-save" data-v="${s.id}">添加备注</button></div>`);
}
function reqModal(lid){
  const l = L(lid), c = course(l.course_id);
  openModal(`${mHead('申请改期 / 请假')}
  <div class="small">${fmtMD(l.date)} ${l.start}–${l.end}（北京时间）· ${esc(c.subject)} · ${esc(tea(c.teacher_id).name)}</div>
  ${l.date===TODAY?'<div class="note warn">这是今天的课。当天请假原则上要扣一半课时，最终由教务老师决定。</div>':''}
  <label class="field"><span>申请什么</span><select id="rq-type" data-change="rq-type"><option>改期</option><option>请假</option></select></label>
  <label class="field"><span>原因（必填）</span><textarea id="rq-reason" placeholder="例：学校有考试 / 身体不舒服"></textarea></label>
  <label class="field" id="rq-wish-f"><span>希望改到什么时候（可以写几个候选）</span><textarea id="rq-wish" placeholder="例：周一 19 点以后，或周二全天"></textarea></label>
  <div class="row"><button class="btn pri" data-act="req-submit" data-v="${lid}">提交申请</button><span class="muted xs">教务老师处理后，你和老师都会看到结果</span></div>`);
}
function linkModal(){
  openModal(`${mHead('新建链接')}
  <div class="muted small">老师、学生、家长的链接在新增时已经自动生成。这里一般用来<b>给新的教务老师开链接</b>，或者给同一个学生多开一条家长链接（比如爸爸妈妈各一条）。</div>
  <div class="fields"><label class="field"><span>身份</span><select id="ln-role" data-change="ln-role"><option value="normal">教务 · 普通</option><option value="top">教务 · 管理</option><option value="parent">家长</option><option value="student">学生</option><option value="teacher">任课老师</option><option value="grader">评估老师（只看得到作品评估）</option></select></label>
  <label class="field"><span>姓名</span><input type="text" id="ln-name" placeholder="例：甘老师"></label>
  <label class="field" id="ln-target-f" hidden><span>对应的人</span><select id="ln-target"></select></label></div>
  <div class="note warn" id="ln-empty" hidden></div>
  <div id="ln-scope-f" class="field"><span>负责哪些学生（点选）</span><div class="chips">${DB.students.map(s=>`<button class="chip" data-act="ln-chip" data-v="${s.id}">${esc(s.name)}</button>`).join('')||'<span class="muted small">还没有学生</span>'}</div></div>
  <div class="row"><button class="btn pri" data-act="link-create">生成链接</button></div>`);
}
function scopeModal(pid){
  const p = DB.people.find(x=>x.id===pid); scopeSel = new Set(p.scope||[]);
  openModal(`${mHead(`${esc(p.name)} 负责的学生`)}
  <div class="chips">${DB.students.map(s=>`<button class="chip ${scopeSel.has(s.id)?'on':''}" data-act="scope-chip" data-v="${s.id}">${esc(s.name)}</button>`).join('')}</div>
  <div class="row"><button class="btn pri" data-act="scope-save" data-v="${pid}">保存</button><span class="muted xs">立即生效，不用重新发链接</span></div>`);
}

/* ═════════════ 交互 ═════════════ */
function toast(msg, err, ms){ const r=document.getElementById('toast-root'); r.innerHTML=`<div class="toast ${err?'err':''}" role="status">${esc(msg)}</div>`; clearTimeout(toast.t); toast.t=setTimeout(()=>r.innerHTML='', ms || (err?5000:2800)); }   // ms：要多停一会儿的提示
const val = id => document.getElementById(id)?.value ?? '';
function copyText(t, ok){
  const done = () => toast(ok), fail = () => { openModal(`${mHead('请手动复制')}<textarea readonly style="min-height:90px" onclick="this.select()">${esc(t)}</textarea>`); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fail); else fail();
}
let lnScope = new Set(), wTags = new Set(), scopeSel = new Set();
function lessonDates(first, rep){
  const out = [], d0 = pd(first), m = d0.getMonth();
  if (rep==='1') return [first];
  for (let d = new Date(d0), i = 0; ; d = new Date(d.getFullYear(), d.getMonth(), d.getDate()+7), i++){
    if (rep==='month' ? d.getMonth()!==m : i >= Number(rep)) break;
    out.push(ds(d));
  }
  return out;
}

document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const v = a.dataset.v, k = a.dataset.act;
  if (k==='close-bg' && e.target!==a) return;
  try {
  switch(k){
    case 'page': goPage(v); render(); window.scrollTo(0,0); refresh(); break;
    case 'todo-tab': S.todoTab=v; if (v==='fb') S.fbTab='pending'; S.sel.clear(); S.editing=null; render(); break;
    case 'sys-tab': S.sysTab=v; render(); break;
    case 'tab': S.tab=v; render(); window.scrollTo(0,0); refresh(); break;
    case 'pview': PV=v; if (!PEEK) { try{ localStorage.setItem('jw_view', v); }catch(_){} } render(); break;   // 「打开看看」：只在这一页换看法，不动本机记的（2026-11-22 Codex 复查）
    case 'pday': {
      const ym = S.pMonth || TODAY.slice(0,7), cur = S.pDay && S.pDay.startsWith(ym) ? S.pDay : (TODAY.startsWith(ym) ? TODAY : `${ym}-01`);
      S.pDay = v;
      if (v === cur && ME().role === 'teacher') { pdayOpen(v); break; }   // 老师再点一下已选中的那天
      render(); break; }
    case 'pmonth': S.pMonth = v==='0' ? TODAY.slice(0,7) : ymShift(S.pMonth || TODAY.slice(0,7), Number(v)); S.pDay = S.pMonth===TODAY.slice(0,7) ? TODAY : S.pMonth+'-01'; render(); break;
    case 'month': S.month = v==='0' ? TODAY.slice(0,7) : ymShift(S.month, Number(v)); render(); break;
    case 'caltype': S.calType=v; S.calId=''; render(); break;
    case 'lesson': lessonModal(v); break;
    case 't-fb': tFbModal(v); break;   // 老师看自己写过的一条反馈
    case 'topic': { const box = document.getElementById('tp-view'), l = L(v); if (!box || !l) break;
      box.innerHTML = `<div class="row"><input type="text" id="tp-text" maxlength="200" value="${esc(l.topic||'')}" placeholder="例：第3节｜两点透视" style="flex:1;min-width:0"><button class="btn sm pri" data-act="topic-save" data-v="${v}">保存</button></div>`;
      document.getElementById('tp-text').focus(); break; }
    case 'topic-save': await act('lesson_set_topic', {lid:v, t:val('tp-text')}, '本节内容已保存'); lessonModal(v); break;
    case 'add-lesson': addLessonModal(); break;
    case 'cal-day': S.alPre = {d:v, s:'18:00', e:'20:00', one:true}; addLessonModal(); break;   // one：从课表上点某一天进来的，「重复」先选「只排这一节」（2026-11-28）   // 教务月历：点某天空白处直接排课
    case 'al-mk': { const on = val('al-mk')!=='1'; document.getElementById('al-mk').value = on ? '1' : '0'; a.classList.toggle('on', on); a.setAttribute('aria-pressed', on); break; }
    case 'close': case 'close-bg': if (mroot.dataset.dirty && !confirm('填的内容还没保存，确定关掉吗？')) break; closeModal(); break;
    case 'fbtab': S.fbTab=v; S.sel.clear(); S.selVer = {}; S.editing=null; render(); break;
    case 'sel': S.selVer = S.selVer || {}; if (S.sel.has(v)) { S.sel.delete(v); delete S.selVer[v]; } else { S.sel.add(v); S.selVer[v] = a.dataset.ver; } render(); break;
    case 'sel-all': {   // 2026-11-28：只选屏幕上已经画出来的那些，并记下画出来时的版本（以前直接拿内存里最新的，可能把没看过的新内容一起批掉）
      const els=[...document.querySelectorAll('[data-act="sel"]')]; S.selVer = S.selVer || {};
      if (els.length && els.every(el => S.sel.has(el.dataset.v))) { S.sel.clear(); S.selVer = {}; }
      else els.forEach(el => { S.sel.add(el.dataset.v); if (!S.selVer[el.dataset.v]) S.selVer[el.dataset.v] = el.dataset.ver; });
      render(); break; }
    case 'approve': await act('admin_feedback_approve', {ids:[v], vers: a.dataset.ver ? {[v]: a.dataset.ver} : fbVers([v])}, r => r ? '已审批，家长现在能看到这条反馈' : '这条反馈刚刚有变化（老师改过，或者被退回了），请重新看一遍再批'); S.sel.delete(v); break;
    case 'approve-sel': { const pend=new Set(DB.feedbacks.filter(fbWait).map(f=>f.id)), ids=[...S.sel].filter(id=>pend.has(id));
      if (!ids.length){ S.sel.clear(); render(); toast('这一页上没有选中的反馈', true); break; }
      await act('admin_feedback_approve', {ids, vers:fbVers(ids)}, r => r === ids.length ? `已审批 ${r} 条` : `已审批 ${r} 条；另外 ${ids.length - r} 条老师刚改过，请重新看一遍再批`); S.sel.clear(); S.selVer = {}; render(); break; }
    case 'fb-more': S.fbDoneN = (S.fbDoneN || 15) + 30; render(); break;
    case 'fb-back': fbBackModal(v, a.dataset.ver); break;
    case 'fb-back-go': { const why = val('fb-why').trim(); if (!why){ toast('写一句要老师改什么', true); break; }
      await act('admin_feedback_back', {fid:v, on_:true, why, ver:a.dataset.ver||null}, '已退给老师，老师改好以后会重新排进待审批'); S.sel.delete(v); if (S.selVer) delete S.selVer[v]; closeModal(); render(); break; }
    case 'fb-unback': await act('admin_feedback_back', {fid:v, on_:false, why:'', ver:a.dataset.ver||null}, '已收回，这条回到待审批'); break;
    case 'fb-redo': { const f = DB.feedbacks.find(x=>x.id===v); if (!f) break; const [c,p,h] = ['content','perf','hw'].map(k => val(`rd-${k}-${v}`).trim());
      if (!c||!p||!h){ toast('三项内容都要填', true); break; }
      const hs = document.getElementById(`rd-hwnew-${v}`), hn = !!hs && hs.value==='1', tg = (S.rdTags && S.rdTags[v]) || f.tags || []; if (hn && !hwNewAsk(f, h)) break;
      if (!hn && c===String(f.content||'').trim() && p===String(f.perf||'').trim() && h===String(f.hw||'').trim() && tg.join()===(f.tags||[]).join() && !confirm('内容一个字都没改，就这样重新提交吗？')) break;
      const clean = () => { if (S.rdDraft) ['content','perf','hw','hwnew'].forEach(x => delete S.rdDraft[`rd-${x}-${v}`]); if (S.rdTags) delete S.rdTags[v]; if (S.rdOld) delete S.rdOld[v]; if (S.rdRound) delete S.rdRound[v]; };
      try { await act('feedback_submit', {lid:f.lesson_id, content:c, perf:p, hw:h, tags:tg, last_hw:f.last_hw||'', actual:null, why:'', ...(a.dataset.ver ? {ver:a.dataset.ver} : {}), ...(hs ? {hw_new:hn} : {})}, '已重新提交，教务会再审批', clean); }
      catch(err){ const m = String(err?.message||''); if (/刚刚有变化|先选一下/.test(m)) { (S.rdDraft ??= {}); [['content',c],['perf',p],['hw',h]].forEach(([x,t]) => S.rdDraft[`rd-${x}-${v}`] = t); try { await load(); } catch(_) {}
          const f1 = DB.feedbacks.find(x=>x.id===v), still = f1 && f1.back_at; if (!still) clean(); render(); toast(still ? m.replace(/，请刷新后再改$/, '') + '。你写的还留着' : '教务已经自己处理了这条，不用再改了', true, 9000); } throw err; }
      break; }
    case 'rd-tag': { const i = v.indexOf('|'), id = v.slice(0, i), t = v.slice(i+1), f = DB.feedbacks.find(x=>x.id===id); if (!f) break; const now = new Set((S.rdTags && S.rdTags[id]) || f.tags || []); now.has(t) ? now.delete(t) : now.add(t); (S.rdTags ??= {})[id] = [...now]; a.classList.toggle('on', now.has(t)); break; }
    case 'unapprove': await act('admin_feedback_unapprove', {fid:v}, '已撤回，家长暂时看不到'); break;
    case 'edit': S.editing=v; render(); break;
    case 'cancel-edit': S.editing=null; render(); break;
    case 'save-edit': { const args={fid:v, content:val(`ed-content-${v}`), perf:val(`ed-perf-${v}`), hw:val(`ed-hw-${v}`)};
      const hn = document.getElementById(`ed-hwnew-${v}`), f0 = DB.feedbacks.find(x=>x.id===v);
      if (hn && hn.value==='1') { if (f0 && !hwNewAsk(f0, args.hw)) break; args.hw_new = true; } else if (hn) args.hw_new = false;
      if (a.dataset.hwv) args.hwv = Number(a.dataset.hwv);   // 告诉数据库：这是会问「改字还是换题」的新网页
      if (a.dataset.ver) args.ver = a.dataset.ver;   // 2026-11-25（第 69 步）：带上打开修改时这条反馈的版本；别人刚审批了、老师又改了，就不让这份旧的盖上去
      S.editing=null; try { await act('admin_feedback_edit', args, '已保存修改，可以审批了'); }
      catch(err) { S.editing = v; if (/先选一下/.test(String(err?.message||''))) { try { await load(); render(); } catch(_) {} ['content','perf','hw'].forEach(x => { const el = document.getElementById(`ed-${x}-${v}`); if (el) el.value = args[x]; }); toast('学生刚刚交了这份作业。下面多了一栏，选一下是改字还是换题，再点保存', true, 9000); } throw err; } break; }   // 没保存成：还留在修改状态，写的字不丢
    case 'copy-remind': { const l=L(v), c=course(l.course_id); copyText(`${tea(c.teacher_id).name}您好，${sMD(l.date)} ${stu(c.student_id).name}的${c.subject}课反馈还没写，麻烦抽空填一下，谢谢！`, '提醒文字已复制，发到老师微信就行'); break; }
    case 'student': studentModal(v); break;
    case 'stu-tab': { const [id,t]=v.split('|'); studentModal(id,t); break; }
    case 'stu-cal': closeModal(); S.page='calendar'; S.calType='s'; S.calId=v; render(); break;
    case 'student-form': studentForm(v); break;
    case 'save-student': { if(!val('sf-name').trim()){toast('请填写姓名',true);break;}
      const stop = v ? stopPick('sf-stop') : ''; if (stop==='ask'){ toast('后面排好的课怎么办，请选一下', true); break; }
      const d={name:val('sf-name'), track:val('sf-track'), grad:val('sf-grad')==='true', loc:val('sf-loc'), tz:val('sf-tz'), staff:val('sf-staff'), memo:val('sf-memo')};
      if (v){ d.id=v; d.active = val('sf-active')!=='false'; }
      else if (isOwner()) d.private = val('sf-book')==='mine';   // 新建 Panda 学生：一次存好归属，不先进 Project K
      if (stop==='cancel') { d.cancel_later = true; d.later_ids = JSON.parse(document.getElementById('sf-stop').dataset.ids); }   // 和停课一次办完（数据库里同一步），不会停了课、后面的课却没取消
      const before = v ? stu(v).private : false;   // 新建的照样再确认一次归属（数据库已经存好就什么都不做）
      const sid = await act('admin_save_student', {d}, v ? (stop==='cancel' ? '已停课，后面排好的课都取消了' : '已保存') :'已添加。接下来在「概况与课程」里给他添加课程'); await ownerAfterSave('student', sid, before);
      studentModal(sid,'info'); break; }
    case 'stop-cancel': { const one = a.dataset.c==='1', ls = laterLs(c => (one ? c.id : c.student_id)===v); if (!ls.length) { render(); break; }
      if (!confirm(`把 ${one ? `${stu(course(v).student_id).name} 的${course(v).subject}课` : stu(v).name} 后面排好的 ${ls.length} 节课都取消？\n课表上会划掉，不计课时；以后能一节一节恢复。`)) break;
      await act('admin_cancel_future', one ? {cid:v, why:'这门课停了，后面的课取消', ids:ls.map(l => l.id)} : {sid:v, why:'停课，后面的课取消', ids:ls.map(l => l.id)}, n => `后面 ${n} 节课都取消了`); if (one) courseEdit(v); break; }   // 转进 Panda 时 ownerAfterSave 会提示重新发链接
    case 'teacher-form': teacherForm(v); break;
    case 'save-teacher': { if(!val('tf-name').trim()){toast('请填写姓名',true);break;}
      const d={name:val('tf-name'), subject:val('tf-subject'), loc:val('tf-loc'), tz:val('tf-tz'), cat:val('tf-cat')||'学科'};
      if (v){ d.id=v; d.active = val('tf-active')!=='false'; }
      else if (isOwner()) d.book = val('tf-book') || 'K';
      const before = v ? tea(v).book : 'K';
      await act('admin_save_teacher', {d}, v?'已保存':'已添加，老师的专属链接也生成好了');
      // 新建老师的归属保存时已经一起存好（第 40 步）；改已有老师的归属失败时表单不关，可以再点保存重试（复查 S-02）
      if (v && await ownerAfterSave('teacher', v, before) === 'fail') break;
      closeModal(); break; }
    case 'add-course': { if(!subjVal('cf-subj')){toast('请选择科目',true);break;} if (Number(val('cf-rate')) < 0){ toast('单价不能是负数', true); break; }
      await act('admin_save_course', {d:{student_id:v, teacher_id:val('cf-t'), subject:subjVal('cf-subj'), rate:Number(val('cf-rate'))||0, cur:val('cf-cur')||'CNY'}}, '课程已添加，可以去排课了'); studentModal(v,'info'); break; }
    case 'course-edit': courseEdit(v); break;
    case 'save-course': { const c=course(v), stop=stopPick('ce-stop'), fb=document.getElementById('ce-from'), ask=fb && !fb.hidden;
      if (stop==='ask'){ toast('后面排好的课怎么办，请选一下', true); break; }
      const w = ceWas(); if (isTop() && w.rate && val('ce-rate').trim()===''){ toast('单价空着。不改就填回原来的数；真的不算钱，填 0', true); break; }
      const nr = Number(val('ce-rate'))||0; if (isTop() && nr < 0){ toast('单价不能是负数', true); break; }
      const seg = (w.rates||[]).length > 0, chg = isTop() && (nr!==w.rate || val('ce-cur')!==w.cur), actv = val('ce-active')==='true';   // 没动单价就不发这两栏：免得把别人刚改的价写回去
      const from = !ask ? null : document.querySelector('input[name="ce-from"]:checked')?.value==='all' ? 'all' : val('ce-from-d');
      if (ask && !from){ toast('请选新单价从哪天起算', true); break; }
      const dateChg = isTop() && !chg && seg && from && from !== w.rates[w.rates.length-1].from;   // 价没动、只更正从哪天起
      await act('admin_save_course', {d:{id:v, subject:subjVal('ce-subj') || c.subject, ...((subjVal('ce-subj') || w.subject)===w.subject ? {subj_same:true} : {}), ...(actv!==w.active || stop==='cancel' ? {active:actv} : {}), ...(stop==='cancel' ? {cancel_later:true, later_ids:JSON.parse(document.getElementById('ce-stop').dataset.ids)} : {}),
        ...(chg || dateChg ? {rate:nr, cur:val('ce-cur')||undefined, was_rate:w.rate, was_cur:w.cur, was_rates:w.rates, ...(from ? {rate_from:from} : {})} : {})}}, stop==='cancel' ? '这门课停了，后面排好的课都取消了' : '已保存');
      studentModal(c.student_id,'info'); break; }
    case 'move': { const d=val('mv-date'), s=toJST(val('mv-s')), en=toJST(val('mv-e')); if(!d||!s||!en||mins(en)<=mins(s)){toast('请检查日期和时间（不能跨过半夜 12 点）',true);break;}
      { const l0 = L(v); if (l0 && d===l0.date && s===l0.start && en===l0.end){ toast('日期和时间都没有改，不用提交',true); break; } }
      await act('admin_update_lesson', {lid:v, d:{date:d, start:s, end:en, moved:true, note:val('mv-note')||'已调课'}}, isT()?'已提交调课申请，教务批准后课表才会更新':'已调课，各方的课表已更新'); closeModal(); break; }
    case 'move-fix': { const d=val('mv-date'), s=toJST(val('mv-s')), en=toJST(val('mv-e')); if(!d||!s||!en||mins(en)<=mins(s)){toast('请检查日期和时间（不能跨过半夜 12 点）',true);break;}
      const l0 = L(v), clr = isTop() && l0 && l0.note==='已调课' ? {note:''} : {};   // 之前误存成调课留下的「已调课」备注一起清掉
      if (l0 && d===l0.date && s===l0.start && en===l0.end && !l0.moved && !('note' in clr)){ toast('日期和时间都没有改，不用提交',true); break; }
      await act('admin_update_lesson', {lid:v, d:{date:d, start:s, end:en, moved:false, ...clr}}, isT()?'已提交改时间申请，教务批准后课表才会更新':'时间已改好，不算调课'); closeModal(); break; }
    case 'l-kind-submit': { const el = document.querySelector('[data-change="l-kind"]'), kind = el ? (el.dataset.pick ?? el.value) : null;
      if (kind==null || kind==='__other' || kind===(el.dataset.orig||'')) break;
      await act('lesson_set_kind', {lid:v, kd:kind}, '课程已保存'); lessonModal(v); break; }
    case 'l-kind-cancel': lessonModal(v); break;
    case 'unmove': { const l0 = L(v), clr = isTop() && l0 && l0.note==='已调课' ? {note:''} : {};
      await act('admin_update_lesson', {lid:v, d:{moved:false, ...clr}}, isT()?'已提交申请，教务批准后生效':'已取消调课标记'); lessonModal(v); break; }
    case 'leave': { const dd=Number(val('lv-d')); let nt=val('lv-note').trim();
      if (/^学生请假：/.test(nt)) nt = nt.replace(/（(扣 [\d.]+ 小时|不扣课时)）$/, dd ? `（扣 ${hTxt(dd)} 小时）` : '（不扣课时）');   // 学生申请留下的备注：后面那句跟着这次选的扣法走
      await act('admin_update_lesson', {lid:v, d:{status:'leave', deduct:dd, note:(nt && !LV_AUTO.test(nt)) ? nt : (dd?`当天请假，扣 ${hTxt(dd)} 小时`:'请假，不扣课时')}}, '已标记请假'); closeModal(); break; }
    case 'unleave': await act('admin_update_lesson', {lid:v, d:{status:'scheduled', deduct:0, note:''}}, '已取消请假'); closeModal(); break;
    case 'del-ask': document.getElementById('del-row').innerHTML=`<span class="small">${L(v) && fbOf(L(v)) ? '确定删除？<b>老师写的反馈也会一起删掉，不能恢复。</b>' : '确定删除这节课？'}</span><button class="btn danger sm" data-act="del" data-v="${v}">删除</button><button class="btn sm" data-act="close">算了</button>`; break;
    case 'del': await act('admin_delete_lesson', {lid:v}, isT()?'已提交删课申请，教务批准后才会删除':'已删除'); closeModal(); break;
    case 'ch-ok': await act('change_handle', {cid:v, accept:true, why:'', strict:true}, r=>r.added!=null && (r.added||r.skipped) ? `已批准，排了 ${r.added} 节`+(r.skipped?`，${r.skipped} 节时间冲突跳过`:'') : '已批准，课表已更新'); break;
    case 'ch-ok-all': {   // 撞课的一条都不批；其余一条条批准（数据库再严格查一遍），最后列出没批的和原因
      const all = chPend().filter(x => !chStuck(x)), flagged = all.map(x => [x, chClash(x)]).filter(([, c]) => c.length), go = all.filter(x => !flagged.some(([y]) => y.id===x.id));
      if (!go.length) { chClashModal(flagged.map(([x, c]) => [x, c.join('；')]), 0); break; }
      if (!confirm(`批准 ${go.length} 条老师申请？${flagged.length ? `\n另外 ${flagged.length} 条撞课，不会批准，批完会列出来给你看。` : ''}`)) break;
      document.body.classList.add('busy'); let ok = 0; const bad = flagged.map(([x, c]) => [x, c.join('；')]);
      for (const x of go) { try { await rpc('change_handle', {cid:x.id, accept:true, why:'', strict:true}); ok++; } catch(err) { bad.push([x, err.message.replace(/^撞课，没有批准：/, '')]); } }
      document.body.classList.remove('busy'); await load(); render();
      if (bad.length) chClashModal(bad, ok); else toast(`已批准 ${ok} 条`); break; }
    case 'ch-close': await act('change_handle', {cid:v, accept:false, why:'这节课已经写了反馈，不能再改'}, '已关掉'); break;
    case 'ch-no': { const why = prompt('不批准的原因（老师能看到，可以不写）', ''); if (why===null) break;
      await act('change_handle', {cid:v, accept:false, why}, '已回复老师'); break; }
    case 'peek-close': window.close(); setTimeout(() => toast('直接关掉这个浏览器标签就行'), 300); break;
    case 'logout': if (PEEK) { window.close(); break; }   // 「打开看看」：不动本机记住的管理链接
      if (!confirm(ME().owner ? '退出后，这台设备要重新点专属链接才能进来。确定退出吗？' : '退出后，这台设备要重新输登录名，或者点专属链接，才能进来。确定退出吗？')) break;
      try { localStorage.removeItem('jw_k'); } catch(e) {}
      try { if (typeof progCacheDrop === 'function') progCacheDrop(); } catch(e) {}   // 这台电脑上记着的院校库目录也清掉（schools.js）
      location.href = location.origin + location.pathname; break;
    case 'ch-seen-all': { if (PEEK) { toast('现在是「打开看看」，只能看不能改', true); break; } const ids = chSeen().concat(v.split(',')).slice(-500); try { localStorage.setItem('jw_chseen', JSON.stringify(ids)); } catch(e) {} render(); break; }
    case 'ch-seen': { if (PEEK) { toast('现在是「打开看看」，只能看不能改', true); break; } const ids = chSeen().concat(v).slice(-200); try { localStorage.setItem('jw_chseen', JSON.stringify(ids)); } catch(e) {} render(); break; }
    case 'ch-withdraw': if (!confirm('撤回这条申请？')) break; await act('change_withdraw', {cid:v}, '已撤回'); break;
    case 'save-lesson': { const d=val('al-d'), s=toJST(val('al-s')), en=toJST(val('al-e'));
      if(!val('al-stu')||!alTeacher()||!alSubj()){toast('请选择学生、老师和科目',true);break;}
      if(!alKind()){toast(val('al-kind')==='__other' ? '请写上课程名称' : '请选择课程',true);break;}
      if(!d||!s||!en||mins(en)<=mins(s)){toast('请检查日期和时间（不能跨过半夜 12 点）',true);break;}
      const mt = typeof meetAddVals==='function' ? meetAddVals() : {}; if (!mt) break;
      let c = alCourse(); if (!c && Number(val('al-rate')) < 0){ toast('单价不能是负数', true); break; }
      if (!c){ if (ME().role==='teacher'){toast('你和这位学生还没有这门课，请先联系教务老师建立',true);break;}
        if (document.body.classList.contains('busy')) break;   // 连点：第一次还没做完
        const nk = `${val('al-stu')}|${alTeacher()}|${alSubj()}`;
        if (S.newCourse && S.newCourse.k === nk) c = {id: S.newCourse.id};   // 上次已经建好这门课、只是排课没成功：直接用，不再建一门
        else { document.body.classList.add('busy');
          try { const cid = await rpc('admin_save_course', {d:{student_id:val('al-stu'), teacher_id:alTeacher(), subject:alSubj(), rate:Number(val('al-rate'))||0, cur:val('al-cur')||'CNY'}}); c = {id:cid}; S.newCourse = {k: nk, id: cid}; }
          finally { document.body.classList.remove('busy'); } } }
      await act('admin_add_lessons', {course:c.id, kind:alKind(), ...(val('al-topic').trim()?{topic:val('al-topic').trim()}:{}), dates:lessonDates(d, val('al-rep')), st:s, et:en, ...(val('al-mk')==='1'?{makeup:true}:{}), ...mt}, r=>r.pending?'已提交排课申请，教务批准后会出现在课表上':`已排 ${r.added} 节课`+(r.skipped?`，${r.skipped} 节和老师或学生已有的课撞了，已跳过`:'')); S.month=d.slice(0,7); closeModal(); render(); break; }
    case 'req-ok': { const q=DB.requests.find(x=>x.id===v);
      // 2026-11-28：卡片开了很久、原来那节课其实已经上过了（比如面谈课到点下课）：不发给数据库，当场把卡片换成「不能再同意」的样子，写了一半的回复留着
      if (q && rqGone(L(q.lesson_id))) { const r = val('rq-r-'+v); render(); const el = document.getElementById('rq-r-'+v); if (el && r) el.value = r; toast(rqGone(L(q.lesson_id)) + '，不能再同意了；可以点「不同意」回复学生', true, 7000); break; }
      const args = q.type==='改期' ? {rid:v, accept:true, reply:'', nd:val('rq-d-'+v), ns:val('rq-s-'+v), ne:val('rq-e-'+v), deduct:0} : {rid:v, accept:true, reply:'', deduct:Number(val('rq-dd-'+v))};
      await act('admin_handle_request', args, '已处理，学生和老师都能看到结果'); break; }
    case 'req-no-open': { RQ_NO.set(v, ''); const b = document.getElementById('rq-do-' + v); if (b) { b.classList.add('no'); document.getElementById('rq-r-' + v).focus(); } break; }
    case 'req-no-x': { RQ_NO.delete(v); const b = document.getElementById('rq-do-' + v); if (b) { document.getElementById('rq-r-' + v).value = ''; b.classList.remove('no'); b.querySelector('[data-act="req-no-open"]')?.focus(); } if (document.querySelector('.v2-td') && typeof v2TdDraft === 'function') S.dirtyMain = v2TdDraft().length > 0; break; }
    case 'req-no': await act('admin_handle_request', {rid:v, accept:false, reply:val('rq-r-'+v)}, '已回复学生'); RQ_NO.delete(v); break;
    case 'mp-save': { const [sid,m]=v.split('|'); const cs=DB.courses.filter(c=>c.student_id===sid && c.active);
      const fails = [], vals = Object.fromEntries(cs.map(c => [c.id, val(`mp-${m}-${c.id}`)])), bad = []; document.body.classList.add('busy');
      try { for (const c of cs) { try { await rpc('plan_save', {cid:c.id, month:m, txt:vals[c.id]}); } catch(e){ fails.push(`${c.subject}：${e.message}`); bad.push(c.id); } } }
      finally { document.body.classList.remove('busy'); }
      await load(); render(); studentModal(sid,'mp');
      bad.forEach(id => { const el = document.getElementById(`mp-${m}-${id}`); if (el) el.value = vals[id]; }); if (bad.length) mroot.dataset.dirty = '1';   /* 没存上的留着刚写的 */ toast(fails.length ? `有 ${fails.length} 门没存上（${fails.join('；')}），其余已保存` : '计划已保存，学生和家长能看到', !!fails.length); break; }
    case 't-mp-save': { const ym=TODAY.slice(0,7), fails=[], ms=[ym, ymShift(ym,1)], vals=Object.fromEntries(ms.map(m => [m, val(`mp-${m}-${v}`)])), bad=[]; document.body.classList.add('busy');
      try { for (const m of ms) { try { await rpc('plan_save', {cid:v, month:m, txt:vals[m]}); } catch(e){ fails.push(`${ymLabel(m)}：${e.message}`); bad.push(m); } } }
      finally { document.body.classList.remove('busy'); }
      await load(); render(); tStuModal(v);
      bad.forEach(m => { const el = document.getElementById(`mp-${m}-${v}`); if (el) el.value = vals[m]; }); if (bad.length) mroot.dataset.dirty = '1'; toast(fails.length ? `没存上：${fails.join('；')}` : '计划已保存', !!fails.length); break; }
    case 'note-add': await act('note_add', {sid:v, txt:val('note-new')}, '已保存，学生和家长看不到'); studentModal(v,'note'); break;
    case 't-note-save': { const c=DB.courses.find(x=>x.student_id===v && x.teacher_id===ME().teacher_id); await act('note_add', {sid:v, txt:val('t-note')}, '已保存，只有你和教务能看到'); if(c) tStuModal(c.id); break; }
    case 't-stu': tStuModal(v); break;
    case 'w-tag': wTags.has(v)?wTags.delete(v):wTags.add(v); a.classList.toggle('on'); break;
    case 'w-nohw': { const el = document.getElementById('w-hw'); if (el) { el.value = '无'; el.dispatchEvent(new Event('input', {bubbles: true})); const fi = document.getElementById('w-hwfiles'); if (fi) fi.value = ''; } break; }
    case 'submit-fb': { const c=val('w-content').trim(), p=val('w-perf').trim(), h=val('w-hw').trim(); if(!c||!p||!h){toast('三项内容都要填',true);break;}
      const hrs = val('w-hrs') ? Number(val('w-hrs')) : null, why = val('w-why').trim(), lid = val('w-lesson');
      if (hrs!=null && Math.abs(hrs - dur(L(lid))) >= 0.005 && !why){ toast('实际时长和排课不一样，请写一句原因',true); break; }
      { const pc = chPendOf(lid); if (pc && !confirm(`这节课还有一条「${chLabel(pc)}」申请在等教务批准。写了反馈以后这节课就不能再改了，这条申请会自动关掉。\n\n继续提交反馈吗？`)) break; }
      const hwFiles = [...(document.getElementById('w-hwfiles')?.files || [])].slice(0, 9);   // 先记下选的作业图片（提交后页面会重画）
      try { await act('feedback_submit', {lid, content:c, perf:p, hw:h, tags:[...wTags], last_hw:val('w-last'), actual:hrs, why, ver:'new'}, '已提交，学生已经能看到了'); }
      catch(err){ if (/反馈已经有了/.test(String(err?.message||''))) { try { await load(); } catch(_) {} if (DB.feedbacks.some(x => x.lesson_id===lid)) { wTags.clear(); render(); toast(err.message, true, 9000); } } throw err; }
      wTags.clear(); render();
      const nf = DB.feedbacks.find(x => x.lesson_id===lid);
      if (nf && hwFiles.length){ document.body.classList.add('busy'); toast(`正在上传 ${hwFiles.length} 个作业图片…`);
        try { for (const fl of hwFiles) await uploadOne(fl, 'hwref', nf.id); await load(); render(); toast('反馈和作业图片都提交好了，学生已经能看到了'); }
        catch(err) { toast('反馈已提交，但作业图片没传上去：' + err.message + '。可以在下面「我写过的反馈」里补传', true); }
        finally { document.body.classList.remove('busy'); } }
      else if (hwFiles.length) toast('反馈已提交，但作业图片还没传：页面没刷新出来。请刷新以后在「我写过的反馈」里补传', true, 8000);
      break; }
    case 'lstate': { const [id,state,from]=v.split('|'); const l=L(id);
      if (state==='done' && from==='q'){ await act('admin_lesson_state', {lid:id, state:'done', ...(a.dataset.was ? {was:a.dataset.was} : {})}, '已标为已上课，计入课时'); break; }
      const hrs = state==='done' ? Number(val('ls-h')) : null, why = (document.getElementById('ls-why')?.value||'').trim();
      if (state==='done' && !(hrs>0)){ toast('请填实际上课时长',true); break; }
      if (state==='done' && !sameH(hrs, dur(l)) && !why){ toast('实际时长和排课不一样，请写一句原因',true); break; }   // 2026-11-26：50 分钟的课框里显示 0.83，和排课差一点点也算一样
      if (state==='cancelled' && !confirm(l && !lesStarted(l) ? '取消这节课？课表上会划掉，不计课时和工资；以后要上，点开它再点「恢复」。' : '确定这节课没上（取消）吗？取消后不计学生课时，也不计老师工资。')) break;
      await act('admin_lesson_state', {lid:id, state, hours:hrs, why, ...(a.dataset.was ? {was:a.dataset.was} : {})}, state==='done'?'已保存，按 '+hTxt(sameH(hrs, dur(l)) ? dur(l) : hrs)+' 小时计入课时':state==='cancelled'?'已标为取消':'已恢复'); lessonModal(id); break; }
    case 'done-all': { const ids = needFb().map(l=>l.id); if (!confirm(`把 ${ids.length} 节待确认的课全部标为已上课（按排课时长计入课时）？\n有提前结束、上超或者没上的，请先单独处理。`)) break;
      await act('admin_mark_done_many', {ids}, '已标为已上课'); break; }
    case 'grade-seen': case 'grade': { const t = k==='grade' ? val('gr-'+v).trim() : '老师已看过'; if(!t){toast('先写批改意见',true);break;}
      // 2026-12-13：带上画出来时学生交的是第几稿。学生中途撤回重交、加了图的，数据库不收——换成最新的给老师看，写好的批语留着
      try { await act('teacher_grade', {fid:v, fb:t, ...(a.dataset.ver ? {ver:Number(a.dataset.ver)} : {})}, k==='grade' ? '批改完成，学生能看到了' : '已标记：看过了', () => { if (S.grDraft) delete S.grDraft[v]; }); }
      catch(err){ if (/又改了这份作业|还没交（或者刚撤回了）/.test(String(err?.message||''))) { if (k==='grade') (S.grDraft ??= {})[v] = t; const m = err.message; try { await load(); render(); } catch(_) {} toast(m + (k==='grade' ? '。你写的批语还留着' : ''), true, 9000); } throw err; }
      break; }
    case 'confirm': { const [id,r]=v.split('|'); await act('student_confirm', {fid:id, rating:r}, r==='满意'?'已确认，谢谢':'已确认，教务老师会看到你的评价'); break; }
    case 'hw-done': { const f0 = DB.feedbacks.find(x=>x.id===v), l0 = f0 && L(f0.lesson_id), hwN = l0 ? `${course(l0.course_id)?.subject||''} ${sMD(l0.date)} 的作业` : '作业';   // 说清楚是哪一份：几份长得很像，容易点到下一份
      const hq = a.dataset.q ?? (f0 && f0.hw_q);
      try { await act('student_hw_done', {fid:v, note:val('hw-'+v), ...(hq!=null && hq!=='' ? {q:Number(hq)} : {})}, `${hwN}交好了，老师会批改。点错了可以在「作业」页撤回`); }
      catch(err){ if (/题目刚刚改过/.test(String(err?.message||''))) { try { await load(); render(); } catch(_) {} toast(err.message, true, 8000); } throw err; }
      if (S.hwNote) delete S.hwNote[v]; break; }
    case 'req-open': reqModal(v); break;
    case 'req-submit': { const t=val('rq-type'), why=val('rq-reason').trim(), wish=val('rq-wish').trim(); if(!why){toast('请写原因',true);break;} if(t==='改期'&&!wish){toast('请写希望的时间',true);break;}
      await act('student_request', {lid:v, typ:t, reason:why, wish}, '已提交，教务老师处理后你会在这里看到结果'); closeModal(); break; }
    case 'copy-link': copyText(linkOf(v), '链接已复制，发到对方微信就行'); break;
    case 'copy-pay': { const ls=payLs(v, S.payMonth).filter(l=>paidH(l)>0); const t=tea(v);
      copyText(`${t.name} ${ymLabel(S.payMonth)}课时\n`+ls.map(l=>`${sMD(l.date)} ${timeFor(l,t.tz)} ${stu(course(l.course_id).student_id).name} ${+paidH(l).toFixed(2)}h${l.status==='leave'?'（当天请假）':''}${l.actual_hours!=null&&isDone(l)?`（排课 ${+dur(l).toFixed(2)}h${l.actual_note?'，'+l.actual_note:''}）`:''}`).join('\n')+`\n共 ${hTxt(ls.reduce((a,l)=>a+paidH(l),0))} 小时`, '已复制，发给老师核对'); break; }
    case 'link-regen': { const p=DB.people.find(x=>x.id===v); const isMe=p.id===ME().id;
      if (!document.body.classList.contains('v2') && !confirm(`给「${p.name}」换一条新链接？\n旧链接和登录名马上打不开，要把新的重新发给${isMe ? '自己（这台设备会自动换成新链接）' : '他'}。`)) break;   // 新版在 v2d.js 里问
      const nk = await act('admin_link_update', {pid:v, d:{regen:'true'}}, `已为 ${p.name} 生成新链接，旧链接已失效`);
      if (isMe && nk){ try{localStorage.setItem('jw_k', nk);}catch(e){} location.href = linkOf(nk); } break; }
    case 'link-toggle': { const p=DB.people.find(x=>x.id===v); await act('admin_link_update', {pid:v, d:{active: p.active?'false':'true'}}, p.active?`${p.name} 的链接已停用`:`${p.name} 的链接已恢复`); break; }
    case 'link-new': lnScope=new Set(); linkModal(); break;
    case 'ln-chip': lnScope.has(v)?lnScope.delete(v):lnScope.add(v); a.classList.toggle('on'); break;
    case 'link-create': { const r=val('ln-role'), name=val('ln-name').trim(); if(!name){toast('请填写姓名',true);break;}
      const d = {name, role: (r==='normal'||r==='top')?'admin':r, level: (r==='normal'||r==='top')?r:null, scope:[...lnScope]};
      if (r==='teacher'||r==='student'||r==='parent'){ if(!val('ln-target')){toast('请先选择对应的人',true);break;} if (r==='teacher') d.teacher_id=val('ln-target'); else d.student_id=val('ln-target'); }
      if (r==='teacher' && document.getElementById('ln-full')?.checked) d.full = true;
      if (r==='grader') Object.assign(d, artBk());   // 归哪本账：按这个窗口现在停的
      const nk = await act('admin_link_create', {d}); closeModal(); copyText(linkOf(nk), `已生成 ${name} 的链接并复制`); break; }
    case 'go-add': closeModal(); S.page = v==='teacher' ? 'teachers' : 'students'; render(); if (v==='teacher') teacherForm(); else studentForm(); break;
    case 'scope-edit': scopeModal(v); break;
    case 'scope-chip': scopeSel.has(v)?scopeSel.delete(v):scopeSel.add(v); a.classList.toggle('on'); break;
    case 'scope-save': await act('admin_link_update', {pid:v, d:{scope:[...scopeSel]}}, '范围已更新'); closeModal(); break;
  }
  } catch(err){ /* act() 已经提示过错误 */ if (!String(err?.message||'').length) toast('出错了', true); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]'); if (!el) return;
  const k = el.dataset.change;
  if (k==='calwho'){ S.calId=el.value; render(); }
  else if (k==='paym'){ S.payMonth=el.value; render(); }
  else if (k==='al-pick'){ alPick(); }
  else if (k==='w-lesson'){ const box = document.getElementById('w-content'), tp = L(el.value)?.topic || '';   // 换了哪节课：没自己改过的话，换成那节课的本节内容
    if (box && box.value === (box.dataset.auto || '')){ box.value = tp; box.dataset.auto = tp; }
    const hs = document.getElementById('w-hrs'); if (hs) hs.innerHTML = wHrsOpts(L(el.value)); }
  else if (k==='l-kind'){ let kind = el.value;
    if (kind==='__other'){ kind = (prompt('写课程名称（例：色彩构成）', '') || '').trim().slice(0, 30); if (!kind){ lessonModal(el.dataset.lid); return; } }
    if (isT()){   // 老师：选完再点「保存」才存（2026-11-18；直接保存，和「本节内容」一样不用教务批准，第 51 步）
      if (el.value==='__other'){ const o = document.createElement('option'); o.value = o.textContent = kind; el.insertBefore(o, el.lastElementChild); el.value = kind; }
      el.dataset.pick = kind; const go = document.getElementById('l-kind-go'); if (go) go.hidden = kind === (el.dataset.orig || ''); return; }
    act('admin_update_lesson', {lid:el.dataset.lid, d:{kind}}, '课程已改').then(() => lessonModal(el.dataset.lid)).catch(() => {}); }
  else if (k==='subj-sel'){ const x = document.getElementById(el.id + '-x'); if (x) { x.hidden = el.value !== '__other'; if (!x.hidden) x.focus(); } }
  else if (k==='tfb-m'){ S.tfbM=el.value; render(); }
  else if (k==='tfb-s'){ S.tfbS=el.value; render(); }
  else if (k==='team'){ S.teaMonth=el.value; render(); }
  else if (k==='rq-type'){ document.getElementById('rq-wish-f').hidden = el.value!=='改期'; }
  else if (k==='ln-role'){ const r=el.value, adm=r==='normal'||r==='top'||r==='grader', list = r==='teacher'?DB.teachers.filter(t => !t.staff):DB.students;
    const emptyBox=document.getElementById('ln-empty'), noOne = !adm && !list.length;
    document.getElementById('ln-target-f').hidden=adm||noOne; document.getElementById('ln-scope-f').hidden=r!=='normal';
    document.querySelector('[data-act="link-create"]').disabled = noOne;
    emptyBox.hidden = !noOne;
    if (noOne) emptyBox.innerHTML = r==='teacher'
      ? `还没有老师。请先到「老师档案」新增老师，<b>保存后会自动生成他的链接</b>，不用在这里建。 <button class="btn sm" data-act="go-add" data-v="teacher">去新增老师</button>`
      : `还没有学生。请先到「学生档案」新增学生，<b>保存后会自动生成学生和家长的链接</b>。 <button class="btn sm" data-act="go-add" data-v="student">去新增学生</button>`;
    if(!adm && !noOne) document.getElementById('ln-target').innerHTML=list.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join(''); }
});
document.addEventListener('input', e => {
  if (e.target.dataset?.input==='stuq' && !e.isComposing){ S.stuQ=e.target.value; render(); const i=document.getElementById('stu-q'); i.focus(); i.setSelectionRange(i.value.length,i.value.length); }
});
document.addEventListener('compositionend', e => { if (e.target.id==='stu-q'){ S.stuQ=e.target.value; render(); const i=document.getElementById('stu-q'); i.focus(); } });
document.addEventListener('keydown', e => { if (e.key==='Escape' && mroot.innerHTML && (!mroot.dataset.dirty || confirm('填的内容还没保存，确定关掉吗？'))) closeModal(); });
// 填了东西就记一下：弹窗里的（关的时候问）、页面上的（后台刷新时先不重画，免得冲掉）（2026-11-19）
document.addEventListener('input', e => { if (e.target.closest?.('#modal-root')) mroot.dataset.dirty = '1'; else if (e.target.closest?.('#app')) S.dirtyMain = true; });

/* ───────── 启动 ───────── */
document.addEventListener('app-ready', async function start(){
  if (PEEK){ const pe = await readPeek(); if (pe){ app.innerHTML = `<div class="center"><h2>「打开看看」打不开</h2><p class="muted">${esc(pe)}</p></div>`; return; } }
  const sr = await readShort();
  if (sr === 'net'){ app.innerHTML = `<div class="center"><h2>暂时打不开</h2><p class="muted">网络好像不太稳定，请稍后刷新再试。</p><p><button class="btn" onclick="location.reload()">刷新</button></p></div>`; return; }
  if (!sr){ app.innerHTML = `<div class="center"><h2>这个链接已失效</h2><p class="muted">链接可能已经停用或更换。请联系教务老师重新发一条链接。</p><p><button class="btn" data-act="sgn-page">用登录名打开</button></p></div>`; return; }
  // 2026-12-17：这台设备没记住是谁 → 输登录名（login.js）。地址后面带 ?login 的一律先问（链接失效页上的按钮）
  if (!KEY || (!PEEK && new URLSearchParams(location.search).has('login'))){ loginPage(); return; }
  await openSite();
});
async function openSite(){
  try { await load(); render(); if (KEY_NEW && !PEEK) { try { localStorage.setItem('jw_k', KEY_NEW); } catch(_){} } if (SGN.fresh) { SGN.fresh = false; try { history.replaceState(null, '', location.pathname); } catch(_){} } }   // 打开成功了才记住新钥匙；输登录名进来的，网址收拾干净
  catch(e){
    if (PEEK){ app.innerHTML = `<div class="center"><h2>「打开看看」打不开</h2><p class="muted">${esc(e.message)}</p></div>`; return; }   // 不动本机记住的管理链接
    const bad = /无效|停用/.test(e.message);
    if (bad && !KEY_NEW){ try{ localStorage.removeItem('jw_k'); }catch(_){} }   // 只清掉本机原来记住、现在已经失效的那一个
    if (bad) { try { if (typeof progCacheDrop === 'function') progCacheDrop(); } catch(_) {} }   // 链接失效：这台电脑上记着的院校库目录也清掉
    app.innerHTML = `<div class="center"><h2>${bad?'这个链接已失效':'暂时打不开'}</h2><p class="muted">${bad?'链接可能已经停用或更换。请联系教务老师重新发一条链接。':`网络好像不太稳定，请稍后${SGN.fresh ? '点下面的「再试一次」' : '刷新再试'}。`}</p>${bad?'<p><button class="btn" data-act="sgn-page">用登录名打开</button></p>':`<p><button class="btn" onclick="${SGN.fresh ? "this.disabled=true;openSite()" : 'location.reload()'}">${SGN.fresh ? '再试一次' : '刷新'}</button></p>`}</div>`;
    return;
  }
  sgnStart();   // 登录名：读自己的，老师、教务没设过的弹框问一次（login.js）
}

// 2026-11-29：交作业时写给老师的那句话——边打字边记下来（传照片、页面重画以后还在）；点「交好了」存上以后清掉
document.addEventListener('input', e => { const t = e.target; if (t && t.classList && t.classList.contains('hw-note') && /^hw-/.test(t.id || '')) { const id = t.id.slice(3); (S.hwNote ??= {})[id] = t.value; (S.hwNoteQ ??= {})[id] = t.dataset.q ?? ''; } });
// 写了一半、题目又换了（题号变了）：那句话是写给原来那道题的，不带到新题上（2026-12-13）
const hwNoteOf = f => { if (S.hwNote && S.hwNote[f.id] != null && S.hwNoteQ && S.hwNoteQ[f.id] !== String(f.hw_q ?? '')) { delete S.hwNote[f.id]; delete S.hwNoteQ[f.id]; } return (S.hwNote && S.hwNote[f.id]) ?? f.hw_note ?? ''; };
document.addEventListener('input', e => { const id = e.target?.id || ''; if (/^gr-/.test(id)) (S.grDraft ??= {})[id.slice(3)] = e.target.value; else if (/^rd-(content|perf|hw)-/.test(id)) (S.rdDraft ??= {})[id] = e.target.value; });
document.addEventListener('change', e => { const id = e.target?.id || ''; if (/^rd-hwnew-/.test(id)) (S.rdDraft ??= {})[id] = e.target.value; });
// 已经算交了、但那句话还没存上的作业：在卡片上留着输入框和一个「交给老师」的按钮
const hwNoteLeft = f => hwNoteOf(f) !== (f.hw_note || '') && S.hwNote && S.hwNote[f.id] != null ? `<div class="row"><input type="text" id="hw-${f.id}" class="hw-note" data-q="${f.hw_q ?? ''}" style="flex:1;margin:0" value="${esc(S.hwNote[f.id])}" maxlength="200"><button class="btn pri sm" data-act="hw-done" data-v="${f.id}" data-q="${f.hw_q ?? ''}">把这句话交给老师</button></div>` : '';
/* ───────── 把文件拖进来上传 ─────────
   不用每个地方单独写：页面上每个选文件的框（input type=file），它的「上传 / 导入」按钮（label for=…）、包着它的 label、
   以及写了 data-drop-for="框的 id" 的整块区域，拖着文件时都会亮起来；放上去＝替你选好这些文件，后面照「点按钮选文件」那一套走。
   打开了弹窗时，只认弹窗里的。放到别处不会把文件在浏览器里打开，只提示放到亮起来的地方。 */
const DROP = {map: null, at: 0};
const dropHasFiles = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
function dropTargets(){
  const out = [], modal = document.querySelector('#modal-root .modal');
  (modal || document).querySelectorAll('input[type="file"]').forEach(inp => {
    if (inp.disabled) return;
    const els = new Set();
    if (inp.id) (modal || document).querySelectorAll(`label[for="${CSS.escape(inp.id)}"], [data-drop-for="${CSS.escape(inp.id)}"]`).forEach(el => els.add(el));
    const wrap = inp.closest('label'); if (wrap) els.add(wrap);
    els.forEach(el => { if (el.getClientRects().length) out.push([el, inp]); });
  });
  return out;
}
function dropMark(on){
  document.querySelectorAll('[data-drop-on]').forEach(el => { el.removeAttribute('data-drop-on'); el.classList.remove('drop-hot'); });
  DROP.map = on ? new Map() : null; DROP.at = Date.now();
  if (on) dropTargets().forEach(([el, inp]) => { el.setAttribute('data-drop-on', ''); DROP.map.set(el, inp); });
  document.body.classList.toggle('dragging-files', !!on);
}
// 这个框收什么文件，说成人话（「图片、PDF」「Excel、CSV」）
function dropKinds(acc){
  const m = {'image/*': '图片', '.pdf': 'PDF', 'application/pdf': 'PDF', '.xlsx': 'Excel', '.xls': 'Excel', '.csv': 'CSV'};
  return [...new Set(String(acc || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean).map(x => m[x] || x))].join('、');
}
function dropAccept(inp, f){
  const acc = String(inp.accept || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean); if (!acc.length) return true;
  const name = String(f.name || '').toLowerCase(), type = String(f.type || '').toLowerCase();
  return acc.some(a => a.startsWith('.') ? name.endsWith(a) : a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : type === a);
}
function dropInto(inp, files){
  let ok = files.filter(f => dropAccept(inp, f)); const bad = files.length - ok.length;
  if (!ok.length) { toast(`文件格式不对，这里只收${dropKinds(inp.accept) || '规定格式的文件'}`, true); return; }
  if (!inp.multiple && ok.length > 1) { ok = ok.slice(0, 1); toast('这里一次只能放一个文件，先放了第一个', true, 6000); }
  else if (bad) toast(`有 ${bad} 个文件格式不对，没有放进去（这里只收${dropKinds(inp.accept)}）`, true, 6000);
  try { const dt = new DataTransfer(); ok.forEach(f => dt.items.add(f)); inp.files = dt.files; }
  catch(e) { toast('这个浏览器不支持把文件拖进来，请点按钮选文件', true); return; }
  inp.dispatchEvent(new Event('change', {bubbles: true}));
}
window.addEventListener('dragenter', e => { if (dropHasFiles(e)) e.preventDefault(); });
window.addEventListener('dragover', e => {
  if (!dropHasFiles(e)) return;
  e.preventDefault();
  if (!DROP.map || Date.now() - DROP.at > 800) dropMark(true);   // 拖的时候页面可能刷新过：隔一会儿重新找一遍能放的地方
  const t = e.target && e.target.closest ? e.target.closest('[data-drop-on]') : null;
  document.querySelectorAll('.drop-hot').forEach(x => { if (x !== t) x.classList.remove('drop-hot'); });
  if (t) t.classList.add('drop-hot');
  e.dataTransfer.dropEffect = t ? 'copy' : 'none';
});
window.addEventListener('dragleave', e => { if (dropHasFiles(e) && !e.relatedTarget) dropMark(false); });   // 拖出了窗口
window.addEventListener('drop', e => {
  if (!dropHasFiles(e)) return;
  e.preventDefault();
  if (!DROP.map) dropMark(true);
  const t = e.target && e.target.closest ? e.target.closest('[data-drop-on]') : null, inp = t && DROP.map ? DROP.map.get(t) : null, has = DROP.map && DROP.map.size;
  dropMark(false);
  const files = [...((e.dataTransfer && e.dataTransfer.files) || [])];
  if (!files.length) return;
  if (!inp) { toast(has ? '请把文件拖到亮起来的「上传 / 导入」那里再松手' : '这一页没有可以放文件的地方', true); return; }
  dropInto(inp, files);
});
