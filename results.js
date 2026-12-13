/* ══════════════════════════════════════════════════════════════
   院校库：往年入试结果　2026-12-05　（数据库第 79 步 app.exam_results）
   · 各校公布的报名人数、参考人数、合格人数、入学人数、倍率，来自「过去问与入试结果」资料库（Codex 从官网收的，每行都有原件网址）
   · 点开专业卡片时按学校取一次（同一所学校的专业共用，10 分钟内不重取），显示在卡片里：
     先找这个专业自己的；学校只公布到学部的，显示整个学部的合计（写明）；只公布了全校合计的，显示全校的（写明）
   · 院校库页头「导入往年入试结果」：读 Excel / CSV（表头照资料库里的写法），同一所学校、同一类别、同一年度整组换成表里的
   · 这一版只显示、默认只导「留学生」的；一般入试等其他考法的结果，以后和一般入试的出愿资料一起导（同一张表）
   只有教务能用（和院校库一样）。数据库还没运行第 79 步时：卡片里什么都不显示，导入时说一句。
   ══════════════════════════════════════════════════════════════ */
const RES = new Map(), RES_P = new Map(), RES_TTL = 10 * 60 * 1000;   // 学校 → {at, rows}；正在取的；放多久重取
const RES_CAT = ['留学生', '一般', '共通テスト利用', '総合型', '学校推薦型', '帰国生・社会人等', '其他'];
const RES_BATCH = 1000, RES_GROUP_MAX = 3000, RES_FILE_MAX = 15 * 1024 * 1024;   // 一批尽量不超过 1,000 行（每批几秒内做完，离数据库时限远一点）；一组（学校＋类别＋年度）最多 3,000 行（数据库一次最多收 3,000）；文件最大 15MB
const resNoFnNow = () => RES_NOFN && Date.now() - RES_NOFN < 5 * 60 * 1000;
let RES_PENDING = null, RES_NOFN = 0;   // RES_NOFN：发现数据库还没有第 79 步的时间（5 分钟后再试一次：数据库补上以后不用刷新页面）
const resNoFn = e => /Could not find the function|exam_results_[a-z]*[^）]*does not exist|PGRST202/i.test(String((e && e.message) || ''));

/* ───────── 卡片里 ───────── */
function resSlot(p){   // 专业卡片里留一块地方，画好以后由 resFill 去取、去填
  if (!p || !p.school || resNoFnNow()) return '';
  return `<div class="pg-res" data-school="${esc(p.school)}" data-fac="${esc(p.faculty || '')}" data-dept="${esc(p.dept || '')}"></div>`;
}
async function resGet(school, fresh){
  const c = RES.get(school);
  if (c && !fresh && Date.now() - c.at < RES_TTL) return c.rows;
  if (RES_P.has(school)) return RES_P.get(school);
  const pr = (async () => {
    try { const rows = await rpc('exam_results_for', {school}) || []; RES.set(school, {at: Date.now(), rows}); return rows; }
    finally { RES_P.delete(school); }
  })();
  RES_P.set(school, pr); return pr;
}
// 这个专业该看哪几行：自己的 → 整个学部的 → 全校的
const resNf = s => String(s || '').normalize('NFKC').replace(/\s+/g, '');
function resPick(p, rows){
  // 2026-12-05 Codex 复查 任务48 高 3：学部、全校的数字一律写明范围，不当成「这个专业的」；
  //   有「对应院校库专业」的行只按它对（名字写的是别的专业也不算），没有的才按学部、学科名对（全角半角、空格不算差别）
  const fac = resNf(p.faculty), dept = resNf(p.dept), key = resNf((p.faculty || '') + '｜' + (p.dept || ''));   // 「｜」统一全角半角以后是「|」，两边都这样比
  // 写明了公布到哪一级的照写的算（2026-12-05 任务49 高 1：写着「学科」的行就算学科名空着，也不当成学部合计）；没写的才按名字推断
  const lv = r => r.level === '全校合计' ? 'all' : r.level === '学部' ? 'fac' : r.level === '学科' ? 'dept'
    : r.level ? 'x'   // 写了不认识的级别：哪里都不显示（导入时也会拦下）
    : !resNf(r.faculty) && !resNf(r.dept) ? 'all' : !resNf(r.dept) ? 'fac' : 'dept';
  const own = dept ? rows.filter(r => lv(r) === 'dept' && (r.program_key ? resNf(r.program_key) === key : !!resNf(r.dept) && resNf(r.faculty) === fac && resNf(r.dept) === dept)) : [];
  if (own.length) return {rows: own, scope: 'own'};
  const whole = fac ? rows.filter(r => lv(r) === 'fac' && resNf(r.faculty) === fac) : [];
  if (whole.length) return {rows: whole, scope: 'fac'};
  const all = rows.filter(r => lv(r) === 'all');
  if (all.length) return {rows: all, scope: 'all'};
  return {rows: [], scope: rows.length ? 'none' : 'empty'};
}
// 倍率：参考人数 ÷ 合格人数（没有参考人数的用报名人数，写明）；算不出来的用学校公布的
function resRatio(r){
  const base = r.examinees != null ? r.examinees : r.applicants, by = r.examinees != null ? '' : '（按报名）';
  if (base != null && r.passed > 0) return (base / r.passed).toFixed(1) + by;
  if (r.passed === 0) return r.applicants === 0 ? '没有人报名' : r.examinees === 0 ? '没有人到考' : '没有人合格';
  return r.ratio_pub ? String(r.ratio_pub) : '—';
}
const resN = v => v == null ? '—' : String(v);
function resHtml(p, rows){
  const {rows: list, scope} = resPick(p, rows);
  if (scope === 'empty') return `<div class="pg-res-note muted xs">往年入试结果：这所学校还没有收到（学校没公布或还没收）</div>`;
  if (scope === 'none') return `<div class="pg-res-note muted xs">往年入试结果：这所学校公布的结果对不上这个专业（学校可能按别的学部、学科分）</div>`;
  const what = scope === 'fac' ? `学校只公布到学部，下面是「${esc(p.faculty)}」整个学部的合计` : scope === 'all' ? '学校只公布了全校合计' : '这个专业的';
  const show = list.slice(0, 12), more = list.slice(12);
  const tr = r => `<tr title="${esc(r.note || '')}"><td class="num">${r.year}${r.intake && r.intake !== '4月' ? ' ' + esc(r.intake) : ''}</td><td>${esc(r.exam_name || '')}</td>
    <td class="num">${resN(r.applicants)}</td><td class="num">${resN(r.examinees)}</td><td class="num">${resN(r.passed)}</td><td class="num">${resN(r.enrolled)}</td><td class="num">${esc(resRatio(r))}</td>
    <td class="xs">${/^https?:\/\//i.test(r.source_url || '') ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer">原件${r.page ? ' p' + esc(r.page) : ''}</a>` : ''}</td></tr>`;
  const head = '<thead><tr><th>年度</th><th>入试</th><th>报名人数</th><th>到考人数</th><th>合格人数</th><th>入学</th><th>倍率</th><th>来源</th></tr></thead>';
  return `<div class="pg-res-box"><div class="pg-gt">往年留学生入试结果 <span class="muted xs" style="font-weight:400">学校公布的数字 · ${what}</span></div>
    <div class="tw"><table class="rt pg-res-t">${head}<tbody>${show.map(tr).join('')}</tbody></table></div>
    ${more.length ? `<details class="pg-res-more"><summary class="xs">还有 ${more.length} 行 ›</summary><div class="tw"><table class="rt pg-res-t">${head}<tbody>${more.map(tr).join('')}</tbody></table></div></details>` : ''}
    <div class="muted xs">倍率＝到考人数 ÷ 合格人数（学校没公布到考人数的，用报名人数算）。—＝学校没公布。</div></div>`;
}
async function resFill(root){   // 把这一块里还没填的「往年入试结果」填上
  const slots = [...(root || document).querySelectorAll('.pg-res:not([data-done])')];
  for (const el of slots) {
    el.dataset.done = '1';
    const school = el.dataset.school, p = {school, faculty: el.dataset.fac || '', dept: el.dataset.dept || ''};
    const c = RES.get(school);
    if (!c || Date.now() - c.at >= RES_TTL) el.innerHTML = '<div class="pg-res-note muted xs">正在读往年入试结果…</div>';
    try { const rows = await resGet(school); if (el.isConnected) { el.innerHTML = resHtml(p, rows); if (typeof labelTables === 'function') labelTables(); } }
    catch (e) {
      if (resNoFn(e)) { RES_NOFN = Date.now(); el.innerHTML = ''; continue; }   // 数据库还没运行第 79 步：什么都不显示
      if (el.isConnected) el.innerHTML = `<div class="pg-res-note small">往年入试结果没读出来（${esc((e && e.message) || '读不出来')}）。<button type="button" class="ps-link" data-act="res-retry">再读一次</button></div>`;
    }
  }
}

/* ───────── 导入 ───────── */
function resImportBtn(){ return `<label class="btn sm" for="res-file" title="各校公布的报名、合格人数和倍率（Excel / CSV）">导入往年入试结果</label><input type="file" id="res-file" accept=".xlsx,.csv" data-change="res-import" hidden>`; }
const RES_HEAD = {'学校': 'school', '学部・研究科': 'faculty', '学科・专攻・コース': 'dept', '入试类别': 'category', '入试名称（学校原文）': 'exam_name', '入学年度': 'year',
  '入学时期': 'intake', '募集人数': 'quota', '志愿者数': 'applicants', '受验者数': 'examinees', '合格者数': 'passed', '入学者数': 'enrolled', '倍率（学校公布）': 'ratio_pub',
  '公布到哪一级': 'level', '对应院校库专业': 'program_key', '来源网址': 'source_url', '原件文件': 'source_file', '页码': 'page', '核验日期': 'checked_on', '备注': 'note'};
const resTxt = v => v == null ? '' : typeof v === 'object' && 'num' in v ? String(v.num) : String(v).trim();
const RES_LV = ['学科', '学部', '全校合计'];
// 2026-12-05 Codex 复查 任务50 高 1、2：往年入试结果自己用一个严格的 CSV 读法（院校库导入照旧用 readCsv）——
//   引号只能在格子开头，配对的引号后面只能是逗号、换行或文件结束（"" 是格子里的一个引号）；不合规矩的整份不收，写明第几行。
//   每条记录记下它从原文件第几行开始（格子里可以换行，按记录数会对不上）
function resCsv(text){
  text = text.replace(/^﻿/, '');
  const rows = [], bad = m => new Error(`这个 CSV ${m}，后面的行会读乱，没有导入。请用 Excel 打开另存一份再导（引号没配对、或者格子里多了半个引号）`);
  let row = [], cell = '', q = false, quoted = false, line = 1, start = 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; continue; }
        q = false; const nx = text[i + 1];
        if (nx !== undefined && nx !== ',' && nx !== '\r' && nx !== '\n') throw bad(`第 ${line} 行有引号没配对（引号后面紧跟着「${nx}」）`);
        continue;
      }
      if (ch === '\n' || (ch === '\r' && text[i + 1] !== '\n')) line++;   // 格子里的换行也算行号（只用 \r 换行的文件也一样；\r\n 算一次）
      cell += ch; continue;
    }
    if (ch === '"') { if (cell !== '' || quoted) throw bad(`第 ${line} 行有引号没配对（格子中间出现了引号）`); q = quoted = true; continue; }
    if (ch === ',') { row.push(cell); cell = ''; quoted = false; continue; }
    if (ch === '\r' || ch === '\n') {
      row.push(cell); row.n = start; rows.push(row); row = []; cell = ''; quoted = false;
      if (ch === '\r' && text[i + 1] === '\n') i++;
      line++; start = line; continue;
    }
    cell += ch;
  }
  if (q) throw bad(`第 ${start} 行开始的引号一直没配对`);
  if (cell !== '' || row.length) { row.push(cell); row.n = start; rows.push(row); }
  return rows;
}
function resRows(rows, isCsv){   // 表格 → 要导入的行；不对的行列出来（有不对的行整次不让导）
  const norm = s => resTxt(s).replace(/\s/g, '');
  const hi = rows.findIndex(r => r && r.some(c => norm(c) === '学校') && r.some(c => norm(c) === '入试类别') && r.some(c => norm(c) === '入学年度'));
  if (hi < 0) throw new Error('这个表里找不到「学校」「入试类别」「入学年度」这几列表头，请用资料库里导出的那份');
  // 2026-12-05 Codex 复查 任务51：表头前面只能是空行——前面有内容的（例如先放了一段数据、后面才是表头）整份不收，不然前面那些会被悄悄丢掉
  const pre = rows.slice(0, hi).findIndex(r => r && (r.fx || r.some(c => resTxt(c))));   // 有公式没存结果的格子也算有内容（任务52）
  if (pre >= 0) throw new Error(`表头（第 ${rows[hi].n || hi + 1} 行）前面的第 ${rows[pre].n || pre + 1} 行还有内容，没有导入。请把表头放在第一行（前面只能是空行），再导`);
  const map = {}, dup = [];
  // 只认自己定义的表头（「constructor」这种程序里自带的名字不算）
  rows[hi].forEach((c, i) => { const h = norm(c), k = Object.prototype.hasOwnProperty.call(RES_HEAD, h) ? RES_HEAD[h] : ''; if (!k) return; if (k in map) dup.push(`「${h}」在第 ${map[k] + 1} 列和第 ${i + 1} 列`); else map[k] = i; });
  if (dup.length) throw new Error(`表头里有重复的列：${dup.join('、')}，不知道该用哪一列，没有导入`);
  // 2026-12-05 Codex 复查 任务48 高 1：少了这几列的表不收（导进去会把原来那一组的详细数字换成空的）
  const need = Object.entries(RES_HEAD).filter(([h, k]) => ['school', 'faculty', 'dept', 'category', 'exam_name', 'year', 'applicants', 'examinees', 'passed', 'level', 'program_key'].includes(k) && !(k in map)).map(([h]) => h);
  if (need.length) throw new Error(`这个表少了「${need.join('」「')}」这几列，没有导入。请用资料库里导出的那份`);
  const list = [], bad = [], width = rows[hi].length;
  rows.slice(hi + 1).forEach((r, ri) => {
    if (!r || !(r.fx || r.some(c => resTxt(c)))) return;
    const line = r.n || hi + ri + 2, d = {};
    if (r.fx) { bad.push(`第 ${line} 行有公式，但文件里没有保存计算出来的数（读出来是空的）。请在 Excel 里打开、保存一次再导`); return; }
    if (isCsv && r.length !== width) { bad.push(`第 ${line} 行有 ${r.length} 栏，表头有 ${width} 栏（可能是少了逗号，或者数字里带了逗号没加引号，后面的数字会错位）`); return; }
    Object.entries(map).forEach(([k, i]) => { d[k] = resTxt(r[i]); });
    ['applicants', 'examinees', 'passed', 'enrolled'].forEach(k => { const v = (d[k] || '').replace(/[,，\s]/g, ''); d[k] = /^\d+$/.test(v) ? v : ''; });
    d.year = (d.year || '').replace(/\.0+$/, '');
    let why = '';
    if (!d.school) why = '没有学校名'; else if (d.school.length > 200) why = '学校名超过 200 个字';
    else if (!RES_CAT.includes(d.category)) why = `「入试类别」写的是「${d.category}」`; else if (!/^\d{4}$/.test(d.year) || +d.year < 2000 || +d.year > 2100) why = `「入学年度」写的是「${d.year}」`;
    else if (d.level && !RES_LV.includes(d.level)) why = `「公布到哪一级」写的是「${d.level}」（只能写 学科 / 学部 / 全校合计，或者空着）`;
    if (why) { bad.push(`第 ${line} 行${why}`); return; }
    list.push(d);
  });
  return {list, bad};
}
function resBatches(list){   // 同一组（学校＋类别＋年度）放在同一批里，一批不超过 RES_BATCH 行
  const groups = new Map();
  list.forEach(d => { const g = [d.school, d.category, d.year].join('|'); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(d); });
  const out = [], tooBig = []; let cur = [];
  for (const [g, rs] of groups) {
    if (rs.length > RES_GROUP_MAX) { tooBig.push(g.split('|').join(' ') + `（${rs.length} 行）`); continue; }   // 一组太大的：整次都不让导（见 resPreview）
    if (cur.length && cur.length + rs.length > RES_BATCH) { out.push(cur); cur = []; }
    cur = cur.concat(rs);
  }
  if (cur.length) out.push(cur);
  return {batches: out, groups: groups.size, tooBig};
}
async function resImportFile(file){
  try {
    if (file.size > RES_FILE_MAX) { toast(`这个文件太大（${(file.size / 1048576).toFixed(1)}MB），最多 15MB。请用资料库里导出的「留学生」那份`, true, 8000); return; }
    const isCsv = /\.csv$/i.test(file.name); if (isCsv && typeof XLSX_1904 !== 'undefined') XLSX_1904 = false;
    let rows, list, bad;
    if (typeof importBusy === 'function') await importBusy(file);   // 2026-12-11：大表要读好几秒，先说一声
    try {
      if (isCsv) { try { rows = resCsv(await file.text()); } catch (e) { toast(e.message, true, 10000); return; } }   // 引号不合规矩：整份不收
      else rows = await readXlsx(await file.arrayBuffer());
      ({list, bad} = resRows(rows, isCsv));
    } finally { if (typeof importIdle === 'function') importIdle(); }
    if (!list.length && !bad.length) { toast('表里没有可以导入的行', true); return; }
    let sum = null; try { sum = await rpc('exam_results_summary'); } catch (e) { if (resNoFn(e)) { toast('数据库还没有「往年入试结果」（第 79 步还没运行），先运行第 79 步再导入', true, 8000); return; } }
    const ryu = list.filter(d => d.category === '留学生');
    RES_PENDING = {all: list, ryu, bad, sum, file: file.name};
    resPreview(false);
  } catch (e) { toast(e.message, true); }
}
function resPreview(withOther){
  const P = RES_PENDING; if (!P) return; P.withOther = withOther;
  const use = withOther ? P.all : P.ryu, other = P.all.length - P.ryu.length, b = resBatches(use);
  // 有不对的行、或者有一组太大：整次不让导——不然那几组会只导进去一部分，把原来完整的换掉（Codex 复查 任务48 高 1、中 1）
  const stop = P.bad.length ? `表里有 ${P.bad.length} 行不对，<b>这次没法导入</b>（跳过这几行的话，它们那一组会缺行）。请把这几行改好再导：<br>${P.bad.slice(0, 10).map(esc).join('<br>')}${P.bad.length > 10 ? `<br>……还有 ${P.bad.length - 10} 行` : ''}`
    : b.tooBig.length ? `这几组一组就超过 ${RES_GROUP_MAX.toLocaleString()} 行，<b>这次没法导入</b>：${b.tooBig.slice(0, 5).map(esc).join('、')}` : !use.length ? '没有要导入的行' : '';
  const cnt = (arr, k) => { const m = {}; arr.forEach(d => { m[d[k]] = (m[d[k]] || 0) + 1; }); return Object.entries(m).sort((x, y) => String(y[0]).localeCompare(String(x[0]))); };
  const nSch = new Set(use.map(d => d.school)).size;
  openModal(`${mHead('导入往年入试结果')}
    <div class="stats"><div class="stat"><small>要导入的行</small><b>${use.length.toLocaleString()}</b></div><div class="stat"><small>学校</small><b>${nSch}</b></div><div class="stat"><small>组（学校×年度${withOther ? '×类别' : ''}）</small><b>${b.groups}</b></div></div>
    <div class="note">同一所学校、同一类别、同一年度的结果，会<b>整组换成表里的</b>（系统里原来那一组先删掉）；表里没有的学校、年度不动。重新导一次不会重复。</div>
    ${P.sum ? `<div class="muted small">系统里现在有 ${(+P.sum.rows || 0).toLocaleString()} 行、${P.sum.schools || 0} 所学校的往年入试结果。</div>` : ''}
    <div class="small">年度：${cnt(use, 'year').map(([y, n]) => `${esc(y)} 年 ${n} 行`).join('、')}${withOther ? `<br>类别：${cnt(use, 'category').map(([c, n]) => `${esc(c)} ${n} 行`).join('、')}` : ''}</div>
    ${other ? `<label class="small row" style="gap:6px"><input type="checkbox" data-change="res-other" ${withOther ? 'checked' : ''}> 表里还有一般入试等其他考法的 ${other.toLocaleString()} 行，一起导（默认只导留学生的）</label>` : ''}
    ${stop ? `<div class="note warn">${stop}</div>` : ''}
    <div class="row"><button class="btn pri" data-act="res-import-go" ${stop ? 'disabled' : ''}>确认导入</button><button class="btn" data-act="close">取消</button></div>`, true);
}
async function resImportGo(){
  const P = RES_PENDING; if (!P || window.__resImporting) return;
  const {batches, tooBig} = resBatches(P.withOther ? P.all : P.ryu); let done = 0, rowsN = 0;
  if (P.bad.length || tooBig.length || !batches.length) return;   // 预览里按钮已经是灰的；这里再拦一次
  window.__resImporting = true; document.body.classList.add('busy');
  try {
    for (const b of batches) {
      toast(`正在导入：第 ${done + 1}／${batches.length} 批…`, false, 60000);
      const r = await rpc('exam_results_import', {rows: b}); done++; rowsN += (r && r.rows) || b.length;
      new Set(b.map(d => d.school)).forEach(s => RES.delete(s));   // 这一批的学校：卡片下次打开读新的（后面哪一批没成也一样）
    }
    RES.clear(); RES_PENDING = null; closeModal(); toast(`导入完成：${rowsN.toLocaleString()} 行（${batches.length} 批）`, false, 6000);
    document.querySelectorAll('.pg-res').forEach(el => { delete el.dataset.done; }); resFill();
  } catch (e) {
    toast(`第 ${done + 1} 批没导进去：${e.message}。前面 ${done} 批已经导好；改好以后把整份再导一次就行，不会重复`, true, 15000);
  } finally { window.__resImporting = false; document.body.classList.remove('busy'); }
}

/* ───────── 事件 ───────── */
document.addEventListener('change', e => {
  const el = e.target; if (!el || !el.dataset) return;
  if (el.dataset.change === 'res-import' && el.files && el.files.length) { resImportFile(el.files[0]); el.value = ''; }
  if (el.dataset.change === 'res-other') resPreview(el.checked);
});
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'res-import-go') resImportGo();
  if (a.dataset.act === 'res-retry') { const box = a.closest('.pg-res'); if (box) { RES.delete(box.dataset.school); delete box.dataset.done; resFill(box.parentElement); } }
});
