/* ══════════════════════════════════════════════════════════════
   文件上传（作业照片、上课笔记、批改文件）和工资审核 / 结算
   依赖 app.js 里的工具和数据。
   ══════════════════════════════════════════════════════════════ */
const PURPOSE_LABEL = {hw: '作业', note: '上课笔记', grade: '批改', hwref: '作业图片', hwold: '以前那一稿的'};
const fileUrl = f => `${SB_URL}/storage/v1/object/public/files/${f.path}`;
const filesOf = (ref, purpose) => (DB.files || []).filter(f => f.ref === ref && (!purpose || f.purpose === purpose));
const isImg = f => /^image\//.test(f.mime || '') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.path);

// 文件列表：照片显示小图，PDF 显示文件名；点开在新窗口看
function fileList(ref, purpose, label){
  const fs = filesOf(ref, purpose);
  if (!fs.length) return '';
  // 2026-11-19：按链接编号认是不是自己传的（同名不会认错）。2026-11-28：老师批改过的作业，学生不能再删原图（数据库也挡）
  const canDel = f => (isTop() || f.mine) && !(ME().role === 'student' && (f.purpose === 'hwold' || (f.purpose === 'hw' && (DB.feedbacks.find(x => x.id === f.ref) || {}).hw_fb)));
  return `<div class="files">${label ? `<span class="muted xs">${label}</span>` : ''}${fs.map(f => `<span class="fitem">
    <a href="${fileUrl(f)}" target="_blank" rel="noopener" title="${esc(f.name)}">${isImg(f) ? `<img src="${fileUrl(f)}" alt="${esc(f.name)}" loading="lazy">` : `<span class="fpdf">PDF</span><span class="fname">${esc(f.name)}</span>`}</a>
    ${canDel(f) ? `<button class="fdel" data-act="file-del" data-v="${f.id}" aria-label="删除这个文件">×</button>` : ''}</span>`).join('')}</div>`;
}
// 上传按钮
function uploadBtn(purpose, ref, label, accept = 'image/*,.pdf,application/pdf', cls = ''){
  const id = `up-${purpose}-${ref}`, f0 = purpose === 'hw' || purpose === 'grade' ? DB.feedbacks.find(x => x.id === ref) : null, ver = f0 ? (purpose === 'hw' ? f0.hw_q : f0.hw_ver) : null;   // 画出来时看到的是第几道题 / 第几稿（第 84 步）：中途换了题、学生重交了，这一张就不收
  return `<label class="btn sm ${cls}" for="${id}" style="display:inline-block">${label}</label><input type="file" id="${id}" accept="${accept}" ${purpose === 'cvp' ? '' : 'multiple'} data-change="file-up" data-purpose="${purpose}" data-ref="${ref}" ${ver != null ? `data-ver="${ver}"` : ''} hidden>`;
}

// 照片上传前压缩：长边最多 1800 像素，转成 JPEG
async function shrink(file){
  if (!/^image\//.test(file.type) || file.size < 400 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', {type: 'image/jpeg'});
  } catch(e) { return file; }   // 浏览器读不了（比如有些 HEIC），就原样上传
}
const MIME_BY_EXT = {pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif'};
async function uploadOne(file, purpose, ref, ver){
  const f = await shrink(file), isCv = /^cv/.test(purpose), max = isCv ? 20 : 10;   // 老师履历的文件（cv / cvp / cvw）走单独的通道
  if (f.size > max * 1024 * 1024) throw new Error(`「${file.name}」超过 ${max}MB，请压缩后再传`);
  const ext = (f.name.split('.').pop() || '').toLowerCase() || (f.type === 'application/pdf' ? 'pdf' : 'jpg');
  const path = await rpc(isCv ? 'cv_ticket' : 'file_ticket', isCv ? {kind: purpose, tid: ref, ext} : {purpose, ref, ext, ...(ver != null && ver !== '' ? {ver: Number(ver)} : {})});
  let r;
  try {
    r = await fetch(`${SB_URL}/storage/v1/object/files/${path}`, {
      method: 'POST', headers: {apikey: SB_KEY, 'Content-Type': f.type || MIME_BY_EXT[ext] || 'application/octet-stream', 'x-upsert': 'false'}, body: f,
    });
  } catch(e) { throw new Error(`「${file.name}」没传上去，网络不太稳定，请换个网络或稍后再试`); }
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch(e) {} throw new Error('上传没成功，请稍后再试' + (m ? `（${m}）` : '')); }
  await rpc(isCv ? 'cv_done' : 'file_done', {fpath: path, fname: file.name, fmime: f.type || MIME_BY_EXT[ext] || '', fsize: f.size});
}
document.addEventListener('change', async e => {
  const el = e.target;
  if (!el.dataset || el.dataset.change !== 'file-up' || !el.files.length) return;
  const files = [...el.files], purpose = el.dataset.purpose, ref = el.dataset.ref, ver = el.dataset.ver;
  document.body.classList.add('busy'); toast(`正在上传 ${files.length} 个文件…`);
  const fails = [];
  try {
    for (const f of files) { try { await uploadOne(f, purpose, ref, ver); } catch(err) { fails.push(`「${f.name}」${err.message}`); } }
    // 2026-11-25：上传完会重画页面——同一条记录上已经写了、还没提交的字（比如批改意见）先记下，画完放回去
    const keep = ref ? [...document.querySelectorAll('#app textarea[id], #app input[type="text"][id]')].filter(x => x.id.includes(ref) && !/^rd-/.test(x.id) && x.value !== x.defaultValue).map(x => [x.id, x.value]) : [];
    try { await load(); render(); reopenModal(); keep.forEach(([id, v]) => { const x = document.getElementById(id); if (x && x.value !== v) { x.value = v; S.dirtyMain = true; const d = x.closest('.v2-det'); if (d) d.dataset.dirty = '1'; } }); } catch(err) {}
    if (fails.length) toast(`${files.length - fails.length} 个传上了，${fails.length} 个没传上：${fails.join('；')}。只要再选没传上的那几个就行`, true, 9000);
    else if (purpose === 'hw') { const f0 = DB.feedbacks.find(x => x.id === ref), l0 = f0 && L(f0.lesson_id);   // 2026-12-13：写清楚是哪一份、一共交了几张
      toast(`${l0 ? `${course(l0.course_id)?.subject || ''} ${sMD(l0.date)} 的作业：` : ''}已经交了 ${filesOf(ref, 'hw').length} 个文件，老师能看到了`); }
    else toast({hw: '作业已上传，老师能看到了', hwref: '作业图片已上传，学生能看到了', ck: '作品已上传', cv: '简历已上传', cvp: '照片已更新', cvw: '作品已上传'}[purpose] || '已上传，学生能看到了');
  } catch(err) { toast(err.message, true); }
  finally { document.body.classList.remove('busy'); el.value = ''; }
});

// 上传或删除后，如果是在弹窗里操作的，重新打开同一个弹窗
let lastModal = null;
function reopenModal(){ if (lastModal && document.querySelector('.modal')) lastModal(); }

/* ───────── 工资：审核 / 结算 ───────── */
const payOf = (tid, ym) => (DB.pay || []).find(p => p.teacher_id === tid && p.ym === ym && (p.book || 'K') === curBook()) || {};
// 2026-11-28（数据库第 71 步）：一节课的工资只发一次。数据库给一份名单 pay_skip：{课编号: '账本|月份|老师'}——
//   这些课已经在「它现在所在的那一格」以外的地方结算过了（学生换了账本，或者结算以后课被改到了别的月份）。
//   潘、金那边，在他们看不到的地方结算过的只写 'x'。算工资、列清单、数待核对，都跳过这些课；只有当初结算它的那一格在比对存档时还认它
const payPaid = () => { const src = (typeof DB_ALL !== 'undefined' && DB_ALL) || DB;
  if (!src._pp) Object.defineProperty(src, '_pp', {value: new Map(Object.entries(src.pay_skip || {})), enumerable: false});
  return src._pp; };
const payKey = (bk, ym, tid) => `${bk}|${ym}|${tid}`;
const lesBook = l => { const p = payPaid().get(l.id); return p === 'x' ? 'mine' : p ? p.split('|')[0] : (stu(course(l.course_id).student_id).private ? 'mine' : 'K'); };
// 这位老师这个月、算在现在这本账里的课
const payLs = (tid, ym) => lsOfT(tid).filter(l => { if (!l.date.startsWith(ym)) return false;
  const p = payPaid().get(l.id); if (!p) return true;
  if (isOwner() && S.book === 'all') { const [, m, t] = p.split('|'); return m === ym && t === tid; }   // 「全部」：同一个月、只是换了账本的照常算一次；在别的月份结算过的不算
  return false; });
// 这个月这位老师在哪几本账有课（「全部」视图里分开显示状态）
const payBooks = (tid, ym) => [...new Set(payLs(tid, ym).filter(l => paidH(l) > 0).map(lesBook))].sort();
const payOfBook = (tid, ym, bk) => (DB.pay || []).find(p => p.teacher_id === tid && p.ym === ym && (p.book || 'K') === bk) || {};
// 2026-11-26：「全部」视图里判断这位老师这个月办完没有，要把牵涉到的账本列齐——有计入工资的课、有待核对的课、结算时存过明细的都算。
//   只看「有计入的课」的话：课删光只剩存档的会被算成没结算；另一本账还有课待核对的会被算成全结算了。新版、旧版、页头的小标签共用这一个
const payBooksAll = (tid, ym) => { const bk = lesBook;
  // 2026-11-28：只看这个月真正该算的课（payLs）——已经在别的月份结算过、后来改到这个月的课，不让这个月多出一本「未审核」的账
  return [...new Set([...payLs(tid, ym).filter(l => paidH(l) > 0 || isPend(l)).map(bk), ...(DB.pay || []).filter(p => p.teacher_id === tid && p.ym === ym && p.snap).map(p => p.book || 'K')])].sort(); };
const payDone = (tid, ym, f) => isOwner() && S.book === 'all' ? (payBooksAll(tid, ym).length > 0 && payBooksAll(tid, ym).every(b => payOfBook(tid, ym, b)[f])) : !!payOf(tid, ym)[f];
// 2026-12-31（数据库第 91 步）：实付金额——结算时可以写实际发了多少，币种可以和按课算的不一样；没写＝和按课算的一样
const payPaidTxt = p => p && p.settled_at && p.paid_amt != null ? money(payNum(p.paid_amt), payCur(p.paid_cur)) : '';
const payPaidOf = (tid, ym) => isOwner() && S.book === 'all' ? payBooksAll(tid, ym).map(b => [b, payPaidTxt(payOfBook(tid, ym, b))]).filter(x => x[1]).map(([b, t]) => `${b === 'mine' ? 'Panda' : 'K'} ${t}`).join('、') : payPaidTxt(payOf(tid, ym));   // 「全部」视图：两本账各写各的
function payBadge(tid, ym){
  if (ME().role === 'teacher') {
    // 2026-11-26：老师自己看「课时记录」。老师的数据里分不出哪节课是哪本账的，就按给到他的工资记录里进度最慢的那一条来写
    //   （以前一律按 Project K 那本账看，只教 Panda 的老师永远显示「未审核」）
    const ps = (DB.pay || []).filter(p => p.teacher_id === tid && p.ym === ym);
    return ps.length && ps.every(p => p.settled_at) ? '<span class="tag ok">已结算</span>' : ps.length && ps.every(p => p.settled_at || p.reviewed_at) ? '<span class="tag blue">已审核</span>' : '<span class="tag mute">未审核</span>';
  }
  if (isOwner() && S.book === 'all') return payBooksAll(tid, ym).map(b => { const p = payOfBook(tid, ym, b);
    return `<span class="tag ${p.settled_at ? 'ok' : p.reviewed_at ? 'blue' : 'mute'}">${b === 'mine' ? 'Panda' : 'K'}：${p.settled_at ? '已结算' + (payPaidTxt(p) ? ` · 实付 ${payPaidTxt(p)}` : '') : p.reviewed_at ? '已审核' : '未审核'}</span>`; }).join('');
  const p = payOf(tid, ym), pd = payPaidTxt(p);
  return p.settled_at ? `<span class="tag ok">已结算</span>${pd ? ` <span class="tag">实付 ${pd}</span>` : ''}` : p.reviewed_at ? '<span class="tag blue">已审核</span>' : '<span class="tag mute">未审核</span>';
}
// 第 59 步：结算时把这个月这位老师的逐节明细存下来（时长、单价、金额），以后改了课也看得出当时发了多少
function payDetail(tid, ym){
  const rows = payLs(tid, ym).filter(l => paidH(l) > 0).map(l => { const c = course(l.course_id), rp = rateOf(c, l.date);   // 单价按那天的算（第 84 步）
    return {id: l.id, sid: c.student_id, d: l.date, s: l.start, e: l.end, stu: stu(c.student_id).name, subj: c.subject, h: paidH(l), rate: rp.rate || 0, cur: curOf(rp), st: l.status}; });
  // 2026-11-28：当初就是在这一格（这本账、这个月、这位老师）结算的、现在已经不在这一格的课（学生转去了另一本账，或者课被改到了别的月份），
  //   也按它现在的样子算进来——这样和存下的明细比：只是换了地方的不报改动；之后改了时长、单价的照样报；删掉的照样报「现在没有了」。
  //   这些课只有在这一格已经结算时才会在名单里，所以不会被带进一次新的结算
  if (!(isOwner() && S.book === 'all')) { const key = payKey(curBook(), ym, tid), pp = payPaid();
    if ([...pp.values()].includes(key)) {
      const src = isOwner() && S.book === 'mine' && typeof DB_ALL !== 'undefined' && DB_ALL ? DB_ALL : DB;   // Panda 视图里，转去 K 的学生的课要到全部数据里找；K 视图只看 K 自己的（转去 Panda 的不露出来）
      const cs = new Map(src.courses.map(c => [c.id, c])), ss = new Map(src.students.map(x => [x.id, x])), have = new Set(rows.map(r => r.id));
      src.lessons.filter(l => pp.get(l.id) === key && !have.has(l.id) && cs.has(l.course_id)).forEach(l => { const c = cs.get(l.course_id), rp = rateOf(c, l.date), h = paidH(l);
        if (h > 0) rows.push({id: l.id, sid: c.student_id, d: l.date, s: l.start, e: l.end, stu: (ss.get(c.student_id) || {}).name || '', subj: c.subject, h, rate: rp.rate || 0, cur: curOf(rp), st: l.status}); });
    } }
  const amt = {}; rows.forEach(r => amt[r.cur] = (amt[r.cur] || 0) + curRound(r.h * r.rate, r.cur));
  return {v: 1, h: +rows.reduce((a, r) => a + r.h, 0).toFixed(2), amt, rows};
}
const payNum = x => Number.isFinite(+x) ? +x : 0, payCur = c => c === 'JPY' ? 'JPY' : 'CNY';   // 2026-11-21：明细里的数字一律当数字显示
const payAmtTxt = a => sumMoney(Object.entries(a && typeof a === 'object' ? a : {}).map(([c, v]) => [payNum(v), payCur(c)]));
// 结算以后又改了课（时长、单价、删课、补课）：和存下的明细比
function payDiff(tid, ym){
  if (isOwner() && S.book === 'all') return null;   // 「全部」视图把两本账加在一起，不和单本账的明细比
  const p = payOf(tid, ym); if (!p.settled_at || !p.snap || !Array.isArray(p.snap.rows)) return null;
  const was = p.snap, now = payDetail(tid, ym), key = r => [r.h, r.rate, r.cur].join('|');
  const wm = new Map(was.rows.map(r => [r.id, r])), nm = new Map(now.rows.map(r => [r.id, r]));
  const gone = was.rows.filter(r => !nm.has(r.id)), added = now.rows.filter(r => !wm.has(r.id)), changed = now.rows.filter(r => wm.has(r.id) && key(wm.get(r.id)) !== key(r));
  return gone.length || added.length || changed.length ? {was, now, gone, added, changed} : null;
}
const payDiffTag = (tid, ym) => payDiff(tid, ym) ? '<span class="tag seal">结算后有改动</span>' : '';
function payDiffBox(tid, ym){
  const x = payDiff(tid, ym); if (!x) return '';
  const one = r => `${esc(sMD(String(r.d || '')))} ${esc(r.s)} ${esc(r.stu)} ${esc(r.subj)} ${payNum(r.h)} 小时 × ${money(payNum(r.rate), payCur(r.cur))}`;
  return `<div class="note warn" style="margin-top:8px"><b>结算以后，这个月的课有改动。</b>结算时：${payAmtTxt(x.was.amt)}（${x.was.rows.length} 节 ${hTxt(payNum(x.was.h))} 小时）${payPaidTxt(payOf(tid, ym)) ? `，实付 ${payPaidTxt(payOf(tid, ym))}` : ''}；现在按课表算：${payAmtTxt(x.now.amt)}（${x.now.rows.length} 节 ${hTxt(x.now.h)} 小时）。
    ${x.gone.length ? `<div>结算时有、现在没有了：${x.gone.map(one).join('；')}</div>` : ''}${x.added.length ? `<div>结算以后多出来的：${x.added.map(one).join('；')}</div>` : ''}
    ${x.changed.length ? `<div>改了时长或单价：${x.changed.map(r => { const w = x.was.rows.find(y => y.id === r.id); return `${esc(sMD(String(r.d || '')))} ${esc(r.stu)} ${payNum(w.h)} 小时 × ${money(payNum(w.rate), payCur(w.cur))} → ${payNum(r.h)} 小时 × ${money(payNum(r.rate), payCur(r.cur))}`; }).join('；')}</div>` : ''}
    <div class="muted xs">已经发出去的按结算时的算。要按现在的重新算，点「撤销结算」再结算一次；或者差额放到下个月补。</div></div>`;
}
// 2026-11-28：「结算完成」按钮上记下画出来那一刻的金额和节数。点的时候先读最新数据，和这个对一下：
//   变了就不结算，刷新给他看（以前悄悄按新金额入账——看着 3,760 去转账，回来一点，存进去的是 4,080）
const paySig = d => `${payAmtTxt(d.amt)}（${d.rows.length} 节 ${hTxt(d.h)} 小时）`;
function payButtons(tid, ym){
  if (isOwner() && S.book === 'all') return '<span class="muted xs">右上角切到「Project K」或「Panda」再审核、结算</span>';
  const p = payOf(tid, ym);
  // 2026-11-29：课程上没填单价的课按 0 元算——结算前在按钮旁边说一声（普通教务建课不能填单价，管理忘了补就会 0 元结清）
  const zr = p.settled_at ? 0 : payDetail(tid, ym).rows.filter(r => !(+r.rate > 0)).length, zt = zr ? `<span class="tag warn" title="课程上没填单价，这几节按 0 元算。到「学生档案 → 课程」里补上单价">${zr} 节课没填单价</span>` : '';
  if (p.settled_at) return `<span class="muted xs">${esc(p.settled_by || '')} ${bjAt(p.settled_at).slice(5,10).replace('-','/')} 结算${payPaidTxt(p) ? ` · 实付 ${payPaidTxt(p)}` : ''}</span><button class="btn sm" data-act="pay-paid" data-v="${tid}|${ym}">${payPaidTxt(p) ? '改实付金额' : '填实付金额'}</button><button class="btn sm" data-act="pay" data-v="${tid}|${ym}|settled|0">撤销结算</button>`;
  if (p.reviewed_at) return `${zt}<span class="muted xs">${esc(p.reviewed_by || '')} 已审核</span><button class="btn gold sm" data-act="pay" data-v="${tid}|${ym}|settled|1" data-sig="${esc(paySig(payDetail(tid, ym)))}">结算完成</button><button class="btn sm" data-act="pay" data-v="${tid}|${ym}|reviewed|0">撤销审核</button>`;
  return `${zt}<button class="btn pri sm" data-act="pay" data-v="${tid}|${ym}|reviewed|1">审核通过</button>`;
}
// 结算 / 补填实付金额的框。d＝按课算的明细（已经结算的用当时存下的）；sig＝打开这个框时的金额和节数，点确定前再对一次
function payPaidForm(tid, ym, settle){
  const p = payOf(tid, ym), d = settle ? payDetail(tid, ym) : p.snap && Array.isArray(p.snap.rows) ? p.snap : payDetail(tid, ym), sig = `${payAmtTxt(d.amt)}（${d.rows.length} 节 ${hTxt(payNum(d.h))} 小时）`, zero = settle ? d.rows.filter(r => !(+r.rate > 0)).length : 0;
  openModal(`${mHead(settle ? '结算完成' : '实付金额')}
    <p style="margin:0 0 12px">${esc(tea(tid).name)} · ${ymLabel(ym)}</p>
    <div class="card" style="margin:0 0 14px"><small class="muted">按课算</small><br><b style="font-size:18px">${sig}</b>${zero ? `<div class="tag warn" style="margin-top:8px">其中 ${zero} 节课没填单价，是按 0 元算的。要补单价请先点「取消」</div>` : ''}</div>
    <label class="field"><span>实付金额（可以不填）</span><div class="row" style="flex-wrap:nowrap"><input type="text" inputmode="decimal" id="pp-amt" maxlength="16" autocomplete="off" value="${p.paid_amt != null && !settle ? payNum(p.paid_amt) : ''}" placeholder="和上面一样就空着" style="flex:1;min-width:0">${curSel('pp-cur', settle || !p.paid_cur ? 'CNY' : p.paid_cur)}</div></label>
    <p class="muted xs" style="margin:6px 0 0">发的钱和上面不一样的时候才写，比如按日元算、发的是人民币。${settle ? '以后也能补填。' : '清空再保存，就是和上面一样。'}</p>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-act="close">取消</button><button class="btn pri" data-act="pay-ok" data-v="${tid}|${ym}|${settle ? 1 : 0}" data-sig="${esc(sig)}" data-was="${settle ? '' : payWas(p)}" data-at="${settle ? '' : esc(p.settled_at || '')}">${settle ? '结算完成' : '保存'}</button></div>`);
  const i = document.getElementById('pp-amt'); if (i && !v2PhoneIs()) i.focus();
}
const v2PhoneIs = () => typeof v2Phone === 'function' && v2Phone();   // 手机上不自动弹键盘（多数时候不用填）
// 2026-12-31（Antigravity 复查）：结算、撤销、改实付从头到尾锁住——读最新数据的那一下页面点不动。以前连点两下，后一次读会把前一次顶掉，
//   前一次没拿到新数据也不报错，就拿旧的去比，「金额变了不结算」等于没查
let PAY_BUSY = false;
async function payLock(fn){
  if (PAY_BUSY || act.busy) return;
  PAY_BUSY = true; document.body.classList.add('busy');
  try { return await fn(); } finally { PAY_BUSY = false; if (!act.busy) document.body.classList.remove('busy'); }
}
// 读一次最新的，而且确认真的换上了新的（读的时候被后台刷新顶掉的，再读）
async function payFresh(){
  try { for (let i = 0; i < 3; i++) { const was = DB_ALL; await load(); if (DB_ALL !== was) return true; } } catch(err) {}
  toast('网络不稳，没读到最新的工资，请稍后再点', true); return false;
}
const payWas = p => p.paid_amt != null ? `${payNum(p.paid_amt)}|${p.paid_cur}` : '';
// 2026-12-31（Codex 复查）：动一笔已经结算的工资之前，先读最新的，和页面上看到的对一下——还是不是那一次结算、实付有没有被别人改过。对不上就不做，刷新给他看。
//   （两个人同时开着这一页：一个刚填了实付，另一个的旧页面点「撤销」会把它清掉；一个撤销后重新结算了，另一个早就开着的框会把钱写进新的那一次）
async function paySame(tid, ym, at, was){
  if (!await payFresh()) return false;
  const p = payOf(tid, ym); if (p.settled_at === at && payWas(p) === was) return true;
  closeModal(); render(); toast(`这一笔工资刚刚有人动过：现在是「${p.settled_at ? '已结算' + (payPaidTxt(p) ? `，实付 ${payPaidTxt(p)}` : '，没填实付') : '还没结算'}」。已经刷新，请核对后再点`, true, 12000); return false;
}
// 框里写的金额：空＝不填；全角数字、逗号、空格、「元」「円」「¥」都认。写得不对返回提示的话
function payPaidRead(){
  const cur = document.getElementById('pp-cur').value, s = document.getElementById('pp-amt').value.normalize('NFKC').replace(/[\s,，、元円圆¥￥]/g, '');
  if (!s) return {amt: null, cur: null};
  if (!/^\d{1,8}(\.\d+)?$/.test(s) || !(+s > 0)) return {err: '实付金额只写数字，例：4700。和按课算的一样就空着'};
  if (cur === 'JPY' ? !/^\d+(\.0+)?$/.test(s) : !/^\d+(\.\d{1,2}0*)?$/.test(s)) return {err: cur === 'JPY' ? '日元请填整数' : '人民币最多填到分（两位小数）'};
  return {amt: +s, cur};
}

document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const v = a.dataset.v;
  try {
    if (a.dataset.act === 'file-del') { e.preventDefault();
      // 2026-12-13：教务正在「先修改措辞」时删这条反馈的图（换题时页面就是这么提示的）：删图会换版本号，写好的字和「换了一道题」别当成过期的丢掉
      const ref = ((DB.files || []).find(x => x.id === v) || {}).ref, ed = ref && S.editing === ref ? ['content', 'perf', 'hw', 'hwnew'].map(k => `ed-${k}-${ref}`).map(id => [id, document.getElementById(id)?.value]).filter(x => x[1] != null) : [];
      S.tdMine = ref || null;
      try { await act('file_delete', {fid: v}, '已删除'); } finally { S.tdMine = null; }
      ed.forEach(([id, t]) => { const el = document.getElementById(id); if (el && el.value !== t) { el.value = t; S.dirtyMain = true; } }); reopenModal(); }
    if (a.dataset.act === 'pay') { e.stopPropagation(); await payLock(async () => { const [tid, ym, what, on] = v.split('|');
      if (what === 'settled' && on === '1') { if (!await payFresh()) return;   // 2026-11-23：页面开久了，别拿旧数据算结算明细
        const p = payOf(tid, ym), np = payLs(tid, ym).filter(isPend).length, no = p.settled_at ? '这个月已经结算过了（可能别人刚结算的）' : !p.reviewed_at ? '这个月的审核刚刚被撤销了，要先「审核通过」' : np ? `这个月又有 ${np} 节课待核对，核对完才能结算` : '';
        if (no) { render(); toast(no + '。已经刷新，请核对后再点', true, 9000); return; }   // 已经不能结算了：不弹框，免得白填
        const was = a.dataset.sig || '', now = paySig(payDetail(tid, ym));
        if (was && was !== now) { render(); toast(`这位老师这个月的课刚刚有变动：页面上是 ${was}，现在是 ${now}。已经刷新了明细，请核对后再点「结算完成」`, true, 12000); return; }
        render(); payPaidForm(tid, ym, true); return; }   // 2026-12-31：确认的框里可以顺手写实付金额（第 91 步）
      const pd = what === 'settled' ? payPaidTxt(payOf(tid, ym)) : '';
      if (pd && !confirm(`撤销 ${tea(tid).name} ${ymLabel(ym)} 的结算？\n\n填过的实付金额（${pd}）也会一起清掉。`)) return;
      if (what === 'settled' && !await paySame(tid, ym, payOf(tid, ym).settled_at, payWas(payOf(tid, ym)))) return;   // 撤销之前再看一眼：别人刚填的实付不能不声不响清掉
      await act('pay_mark', {tid, month: ym, what, on_: on === '1', ...(isOwner() ? {ledger: curBook()} : {})}, what === 'settled' ? '已撤销结算' : (on === '1' ? '已审核' : '已撤销审核')); }); }
    if (a.dataset.act === 'pay-paid') { e.stopPropagation(); const [tid, ym] = v.split('|'); payPaidForm(tid, ym, false); }
    if (a.dataset.act === 'pay-ok') await payLock(async () => { const [tid, ym, st] = v.split('|'), m = payPaidRead(); if (m.err) { toast(m.err, true); document.getElementById('pp-amt').focus(); return; }
      const bk = isOwner() ? {ledger: curBook()} : {}, pd = m.amt === null ? '' : `，实付 ${money(m.amt, m.cur)}`;
      if (st === '1') { if (!await payFresh() || !document.contains(a)) return;   // 框开着的时候课也可能变：再对一次，变了就不结算；读的时候框被关掉了（按了取消）也不结算
        const now = paySig(payDetail(tid, ym)); if (a.dataset.sig !== now) { closeModal(); render(); toast(`这位老师这个月的课刚刚有变动：框里写的是 ${a.dataset.sig}，现在是 ${now}。已经刷新了明细，请核对后再点「结算完成」`, true, 12000); return; }
        await act('pay_mark', {tid, month: ym, what: 'settled', on_: true, ...bk, detail: payDetail(tid, ym), ...(m.amt === null ? {} : {amt: m.amt, cur: m.cur})}, '已标记结算完成' + pd, closeModal); }
      else if (await paySame(tid, ym, a.dataset.at, a.dataset.was)) await act('pay_paid', {tid, month: ym, ...bk, amt: m.amt, cur: m.cur, was: a.dataset.was}, m.amt === null ? '已清空，按课算的金额为准' : '已保存' + pd, closeModal); });
    if (a.dataset.act === 'makeup') { const [lid, on] = v.split('|'); await act('admin_update_lesson', {lid, d: {makeup: on === '1'}}, ME().role==='teacher' ? '已提交申请，教务批准后生效' : on === '1' ? '已标为补课' : '已取消补课标记'); lessonModal(lid); }
  } catch(err) { /* act() 已经提示过 */ }
});

/* ───────── 删除：课程、老师、私下备注、月度回访、链接 ───────── */
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const v = a.dataset.v, k = a.dataset.act;
  if (!['course-del','teacher-del','note-del','rv-del','link-del'].includes(k)) return;
  try {
    if (k === 'course-del') {
      const c = course(v), n = DB.lessons.filter(l => l.course_id === v).length;
      if (!confirm(`删除「${stu(c.student_id).name} · ${tea(c.teacher_id).name} · ${c.subject}」这门课？` + (n ? `\n已经排好的 ${n} 节课也会一起删掉。` : ''))) return;
      await act('admin_delete_course', {cid: v}, '已删除这门课'); studentModal(c.student_id);
    }
    if (k === 'teacher-del') {
      if (!confirm(`删除老师「${tea(v).name}」？\n他的专属链接会一起失效。`)) return;
      await act('admin_delete_teacher', {tid: v}, '已删除'); closeModal();
    }
    if (k === 'note-del') {
      if (!confirm('删除这条备注？')) return;
      await act('note_delete', {nid: v}, '已删除'); reopenModal();
    }
    if (k === 'rv-del') {
      const [sid, ym] = v.split('|');
      if (!confirm(`删除 ${ymLabel(ym)} 的月度家长反馈？学生的自我评价也会一起删掉。`)) return;
      await act('review_delete', {sid, month: ym}, '已删除'); if (document.querySelector('.modal')) reopenModal();
    }
    if (k === 'link-del') {
      const p = (DB.people || []).find(x => x.id === v);
      if (!confirm(`删除「${p ? p.name : ''}」的专属链接？删掉后这条链接马上打不开。\n（只是想暂时不让用，点「停用」就行，以后还能恢复。）`)) return;
      await act('admin_link_delete', {pid: v}, '已删除');
    }
  } catch(err) { /* act() 已经提示过 */ }
});

/* ───────── 数据备份：把能看到的全部数据下载成一个文件 ───────── */
// 第 60 步：每天的自动存档有没有在跑
let BKS = null, BKS_AT = 0, BKS_ING = false;
async function bksLoad(){ try { BKS = await rpc('backup_status') || {}; } catch(e) { BKS = {err: e.message}; } BKS_AT = Date.now(); BKS_ING = false; if (S.page === 'sys' && S.sysTab === 'backup' && !document.querySelector('.modal')) render(); }
function bksLine(){
  if (!isTop()) return '';
  if (!BKS_ING && Date.now() - BKS_AT > 60000) { BKS_ING = true; setTimeout(bksLoad); }   // 一分钟内看过就不再问
  if (!BKS) return '<div class="muted small">正在看每天的自动存档…</div>';
  if (BKS.err) return `<div class="note warn">没查到每天自动存档的情况：${esc(BKS.err)}</div>`;
  const h = BKS.last ? (Date.now() - Date.parse(BKS.last)) / 3600e3 : Infinity, when = BKS.last ? bjAt(BKS.last) : '';
  const bad = BKS.job === 0 || h > 36;
  return `<div class="note ${bad ? 'warn' : ''}">服务器每天自动存一份全部数据（保留 14 天，误删时可以找回）。${BKS.last ? `最近一次：<b>${+when.slice(5,7)}月${+when.slice(8,10)}日 ${when.slice(11)}</b>（北京时间），最近 14 天存了 ${BKS.n14} 份。` : '<b>还没有自动存过。</b>'}
    ${BKS.job === 0 ? '<br><b>每天自动存档的定时任务没有在运行</b>，请告诉 Claude 检查。' : h > 36 ? '<br><b>已经超过一天半没有自动存档了</b>，请告诉 Claude 检查。' : ''}</div>`;
}
function pgBackup(){
  let last = ''; try { last = localStorage.getItem('jw_backup') || ''; } catch(e) {}
  const all = isOwner() && S.book !== 'all' ? DB : (DB_ALL || DB);   // 2026-11-23：总管理在 K / Panda 视图里只算这个视图的
  const canExport = !PEEK && !(isOwner() && S.book !== 'all');
  return `<div class="ph"><h2>数据备份</h2></div>
  ${bksLine()}
  <div class="note">上面的自动存档放在数据库里面，万一整个数据库出问题会一起没。所以还是建议<b>每周点一次</b>下面的按钮，把备份文件存到电脑或网盘里。万一数据被误删，可以拿这个文件找我恢复。</div>
  <section class="card" style="display:flex;flex-direction:column;gap:10px">
    <div class="stats"><div class="stat"><small>学生</small><b>${all.students.length}</b></div><div class="stat"><small>老师</small><b>${all.teachers.length}</b></div>
      <div class="stat"><small>课次</small><b>${all.lessons.length}</b></div><div class="stat"><small>课后反馈</small><b>${all.feedbacks.length}</b></div></div>
    <div class="row">${canExport ? `<button class="btn pri" data-act="backup">导出全部数据（下载备份文件）</button>` : `<span class="note">${PEEK ? '「打开看看」里不能导出备份' : '备份文件包含两本账：请先把右上角切到「全部」再导出'}</span>`}
      <span class="muted small">${last ? `上次导出：${esc(last)}` : '还没有导出过'}</span></div>
    <div class="muted xs">包括：学生、老师、课程、课表、反馈、作业、请假申请、月计划、成绩、出愿目标、月度家长反馈（含面谈原始纪要、任课老师说的）、跟进记录、通关点检表、院校库、链接、AI 写法要求、老师履历（照片和文件只记地址）、学生留言、单词记录、点检模板内容。<br>
      上传的照片和 PDF 本身不在这个文件里（文件里只记录它们的地址），照片仍然保存在服务器上。${isOwner() && S.book !== 'all' ? '<br><b>注意：</b>现在是「' + (S.book === 'mine' ? 'Panda' : 'Project K') + '」视图，导出的仍然是全部数据。' : ''}</div>
  </section>`;
}
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act="backup"]'); if (!a) return;
  if (PEEK || (isOwner() && S.book !== 'all')) { toast(PEEK ? '「打开看看」里不能导出备份' : '请先把右上角切到「全部」再导出', true); return; }
  document.body.classList.add('busy');
  try {
    // 2026-11-19：每一类都读到了才导出；有一类没读出来就不导出、不记「上次导出」
    let schools, checks;
    try { try { schools = await rpc('programs_load') || []; } catch(e1) { if (!/statement timeout/i.test(String((e1 && e1.message) || ''))) throw e1; schools = await rpc('programs_load') || []; } } catch(err) { throw new Error('院校库没读出来（' + err.message + '），请稍后再试'); }
    try { checks = await rpc('checks_load'); } catch(err) { throw new Error('通关点检表没读出来（' + err.message + '），请稍后再试'); }
    if (isAdmin()) { await rvxLoad(); if (!RVX.ok) throw new Error('面谈原始纪要没读出来，请稍后再试'); }
    const need = async (fn, label) => { try { return await rpc(fn); } catch(err) { throw new Error(label + '没读出来（' + err.message + '），请稍后再试'); } };
    const teacher_cv = await need('cv_load', '老师履历'), messages = await need('msg_load', '学生留言'), words = await need('word_load', '单词记录'), lesson_changes = await need('changes_load', '老师排课申请');
    const data = {exported_at: new Date().toISOString(), by: ME().name, system: '学生教务管理系统', data: Object.assign({}, DB_ALL || DB, {changes: lesson_changes}), checklists: checks, schools, review_raw: RVX.raw || [], ai_review_rules: RVX.rules || '', teacher_cv, messages, words,
      ...(isOwner() ? {ai_review_rules_mine: RVX.rules_mine || ''} : {})};
    const blob = new Blob([JSON.stringify(data, null, 1)], {type: 'application/json'});
    const day = TODAY || new Date().toISOString().slice(0, 10);
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `教务系统备份_${day}.json`;
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    const stamp = `${day} ${new Date().toTimeString().slice(0, 5)}`;
    try { localStorage.setItem('jw_backup', stamp); } catch(err) {}
    toast('备份文件已经开始下载，下载好以后存到电脑或网盘'); render();
  } catch(err) { toast('导出没成功：' + err.message, true); }
  finally { document.body.classList.remove('busy'); }
});
