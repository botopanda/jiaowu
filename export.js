/* ══════════════════════════════════════════════════════════════
   课表导出成图片（月历样子）
   · 教务：课表与排课 → 按学生 → 选一个学生 → 「导出图片」
   · 学生 / 家长：课表页右上角「导出图片」，导出正在看的那个月
   · 图片在弹窗里显示：手机长按保存或转发，电脑点「下载图片」
   · 不管系统是深色还是浅色，导出的图片都用浅色，方便发给别人看
   ══════════════════════════════════════════════════════════════ */
const SX_C = {bg:'#f1f3f7', card:'#ffffff', ink:'#162136', muted:'#687386', line:'#e0e5ed', off:'#f6f7fa', gold:'#3257d3', seal:'#cf3a3a', am:'#0f9d82', pm:'#dc8418', ev:'#6a62d6'};
const SX_TINT = {am:'rgba(46,158,122,.11)', pm:'rgba(217,130,43,.12)', ev:'rgba(91,95,199,.11)'};
const sxSlot = t => { const h = +String(t).slice(0, 2); return h < 12 ? 'am' : h < 18 ? 'pm' : 'ev'; };
const sxBtn = sid => `<button class="btn sm" data-act="sx" data-v="${sid}">导出图片</button>`;
let SX_LOGO = null;
const sxLogo = () => SX_LOGO || (SX_LOGO = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'apple-touch-icon.png'; }));

function sxRound(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// 文字太长就截断，结尾加「…」
function sxFit(g, txt, w){ if (g.measureText(txt).width <= w) return txt; while (txt && g.measureText(txt + '…').width > w) txt = txt.slice(0, -1); return txt + '…'; }

async function sxCanvas(sid, ym){
  const s = stu(sid), [y, m] = ym.split('-').map(Number);
  const ls = lsOfS(sid).filter(l => l.date.startsWith(ym) && l.status === 'scheduled').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const byD = {}; ls.forEach(l => (byD[+l.date.slice(8)] ??= []).push(l));
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, last = new Date(y, m, 0).getDate(), rows = Math.ceil((lead + last) / 7);
  const W = 860, P = 24, CW = (W - P * 2) / 7, CH = 50, GAP = 6, DN = 32, HEAD = 128, WK = 40, FOOT = 70;
  const rowH = Array.from({length: rows}, (_, r) => { let mx = 0; for (let c = 0; c < 7; c++){ const d = r * 7 + c - lead + 1; if (d >= 1 && d <= last) mx = Math.max(mx, (byD[d] || []).length); } return Math.max(100, DN + mx * (CH + GAP) + 6); });
  const H = HEAD + WK + rowH.reduce((a, b) => a + b, 0) + FOOT;
  const F = getComputedStyle(document.body).fontFamily || 'sans-serif', font = (px, b) => `${b ? 600 : 400} ${px}px ${F}`;
  const k = 2, cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'); g.scale(k, k); g.textBaseline = 'alphabetic';

  // 底色 + 标题
  g.fillStyle = SX_C.bg; g.fillRect(0, 0, W, H);
  const logo = await sxLogo();
  if (logo) { g.save(); sxRound(g, W - P - 26, 34, 26, 26, 6); g.clip(); g.drawImage(logo, W - P - 26, 34, 26, 26); g.restore(); }
  g.textAlign = 'right'; g.fillStyle = SX_C.muted; g.font = font(14); g.fillText('学生教务管理系统', W - P - (logo ? 34 : 0), 52);
  g.textAlign = 'left'; g.fillStyle = SX_C.ink; g.font = font(28, true); g.fillText(`${s.name}　${y}年${m}月课表`, P, 62);
  const hrs = ls.reduce((a, l) => a + dur(l), 0);
  g.fillStyle = SX_C.muted; g.font = font(15); g.fillText(ls.length ? `北京时间 · 共 ${ls.length} 节课 · ${+hrs.toFixed(1)} 小时` : '北京时间 · 这个月还没有排课', P, 94);

  // 月历卡片
  const top = HEAD, bodyH = WK + rowH.reduce((a, b) => a + b, 0);
  g.save(); sxRound(g, P, top, W - P * 2, bodyH, 12); g.fillStyle = SX_C.card; g.fill(); g.clip();
  ['一','二','三','四','五','六','日'].forEach((d, i) => { g.fillStyle = i >= 5 ? SX_C.seal : SX_C.muted; g.font = font(14, true); g.textAlign = 'center'; g.fillText(d, P + CW * i + CW / 2, top + 26); });
  g.textAlign = 'left';
  let yy = top + WK;
  for (let r = 0; r < rows; r++){
    for (let c = 0; c < 7; c++){
      const d = r * 7 + c - lead + 1, x = P + CW * c;
      if (d < 1 || d > last) { g.fillStyle = SX_C.off; g.fillRect(x, yy, CW, rowH[r]); continue; }
      g.fillStyle = c >= 5 ? SX_C.seal : SX_C.ink; g.font = font(15, true); g.fillText(String(d), x + 10, yy + 22);
      (byD[d] || []).forEach((l, i) => {
        const cy = yy + DN + i * (CH + GAP), cx = x + 5, cw = CW - 10, sl = sxSlot(l.start), co = course(l.course_id);
        g.fillStyle = SX_TINT[sl]; sxRound(g, cx, cy, cw, CH, 6); g.fill();
        g.fillStyle = SX_C[sl]; sxRound(g, cx, cy, 4, CH, 2); g.fill();
        g.fillStyle = SX_C.ink; g.font = font(14, true); g.fillText(`${l.start}–${l.end}`, cx + 9, cy + 21);
        // 第二行：［补］科目·课程类型（放不下就只写科目）……右边是老师
        let lx = cx + 9;
        if (l.makeup) { g.fillStyle = SX_C.seal; g.font = font(12.5, true); g.fillText('补', lx, cy + 40); lx += g.measureText('补').width + 4; }
        const who = tea(co.teacher_id).name || '', avail = cx + cw - 5 - lx;
        g.font = font(12.5); const ww = g.measureText(who).width;
        let what = co.subject + (l.kind ? '·' + l.kind : '');
        g.font = font(12.5, true); if (g.measureText(what).width + ww + 6 > avail) what = co.subject;
        what = sxFit(g, what, Math.max(24, avail - ww - 6));
        g.fillStyle = SX_C[sl]; g.fillText(what, lx, cy + 40);
        const wl = g.measureText(what).width; g.fillStyle = SX_C.muted; g.font = font(12.5); g.textAlign = 'right'; g.fillText(sxFit(g, who, Math.max(0, avail - wl - 6)), cx + cw - 5, cy + 40); g.textAlign = 'left';
      });
    }
    yy += rowH[r];
  }
  // 格子线
  g.strokeStyle = SX_C.line; g.lineWidth = 1;
  let ly = top + WK; for (let r = 0; r <= rows; r++){ g.beginPath(); g.moveTo(P, ly + .5); g.lineTo(W - P, ly + .5); g.stroke(); ly += rowH[r] || 0; }
  for (let c = 1; c < 7; c++){ g.beginPath(); g.moveTo(P + CW * c + .5, top + WK); g.lineTo(P + CW * c + .5, top + bodyH); g.stroke(); }
  g.restore();
  g.strokeStyle = SX_C.line; sxRound(g, P + .5, top + .5, W - P * 2 - 1, bodyH - 1, 12); g.stroke();

  // 底部：颜色说明 + 导出日期
  const fy = H - 30; let fx = P; g.font = font(13);
  [['am','上午'],['pm','下午'],['ev','晚上']].forEach(([sl, t]) => { g.fillStyle = SX_C[sl]; sxRound(g, fx, fy - 10, 12, 12, 3); g.fill(); g.fillStyle = SX_C.muted; g.fillText(t, fx + 18, fy); fx += 18 + g.measureText(t).width + 18; });
  if (ls.some(l => l.makeup)) { g.fillStyle = SX_C.seal; g.font = font(13, true); g.fillText('补', fx, fy); g.fillStyle = SX_C.muted; g.font = font(13); g.fillText('＝补课', fx + 15, fy); }
  g.textAlign = 'right'; g.fillText(`${TODAY} 导出`, W - P, fy); g.textAlign = 'left';
  return cv;
}

let SX = null;   // 弹窗里正在看的 {学生, 月份}
async function sxOpen(sid, ym){
  SX = {sid, ym}; document.body.classList.add('busy');
  try {
    const url = (await sxCanvas(sid, ym)).toDataURL('image/png'), s = stu(sid), [y, m] = ym.split('-').map(Number);
    openModal(`<div class="row" style="justify-content:space-between;align-items:center"><h3 style="font-size:17px;margin:0">导出课表图片</h3>
        <span class="row"><button class="btn sm" data-act="sx-m" data-v="-1" aria-label="上个月">‹</button><b class="num">${y}.${pad(m)}</b><button class="btn sm" data-act="sx-m" data-v="1" aria-label="下个月">›</button></span></div>
      <div class="muted small" style="margin-top:6px">手机上：<b>长按图片</b>，可以保存到相册，或直接发给别人。电脑上：点下面的「下载图片」。</div>
      <img src="${url}" alt="${esc(s.name)} ${y}年${m}月课表" style="display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:8px;margin:10px 0">
      <div class="row" style="justify-content:flex-end"><button class="btn" data-act="close">关闭</button><a class="btn pri" href="${url}" download="${esc(s.name)}_${y}年${m}月课表.png">下载图片</a></div>`, true);
  } catch(err) { toast('图片没生成出来：' + err.message, true); }
  finally { document.body.classList.remove('busy'); }
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act, v = a.dataset.v;
  if (k === 'sx') sxOpen(v, ['student','parent'].includes(ME().role) ? (S.pMonth || TODAY.slice(0, 7)) : S.month);
  if (k === 'sx-m' && SX) sxOpen(SX.sid, ymShift(SX.ym, Number(v)));
});

/* ══════════════════════════════════════════════════════════════
   学习月报（一张和手机一样宽的竖图，发微信给家长）
   · 这个月：上了几节、几小时、请假、作业完成
   · 每门课：老师怎么说（课堂表现）＋ 这个月的状态标签
   · 通关进度（美术生）、接下来的出愿 / 考试、下个月计划
   · 只用教务审核过的反馈（家长本来就只看得到审核过的）
   ══════════════════════════════════════════════════════════════ */
const SX_HUE = {'--h1':'#3b6fd4','--h2':'#22997a','--h3':'#7b5fd3','--h4':'#cf5f4d','--h5':'#bf5590','--h6':'#2496a6','--h7':'#d48828','--h8':'#5565c8','--h9':'#84943a'};
const sxHue = subj => SX_HUE[(hue(subj).match(/--h\d/) || ['--h1'])[0]];
// 按宽度把一段话折成几行，最多 max 行（超出的最后一行加「……」）。英文、数字不从中间断开；句号、逗号、后括号不放在一行的最前面，前括号不留在一行的最后面
const SX_NOHEAD = '，。、；：！？）」』】》〉”’…—～·%,.!?;:)]', SX_NOTAIL = '（「『【《〈“‘([';
function sxWrap(g, txt, w, max){
  const fit = t => g.measureText(t).width <= w, out = []; let line = [];
  const toks = (String(txt || '').replace(/\s*\n\s*/g, ' ').match(/[A-Za-z0-9\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F.,:%+\-/'’&]*|[\s\S]/gu) || []).flatMap(t => fit(t) ? [t] : [...t]);
  for (const t of toks) {
    if (!line.length && t === ' ') continue;
    if (fit(line.join('') + t) || (line.length === 1 && SX_NOHEAD.includes(t))) { line.push(t); continue; }   // 一整行就一个很长的英文串：后面的逗号让它稍微出去一点，不单独放到下一行
    let next = [t];
    if (SX_NOHEAD.includes(t[0])) while (line.length > 1) { const p = line.pop(); next.unshift(p); if (!SX_NOHEAD.includes(p[0])) break; }
    while (line.length > 1 && SX_NOTAIL.includes(line[line.length - 1])) next.unshift(line.pop());
    out.push(line.join('').trimEnd()); line = next[0] === ' ' ? next.slice(1) : next;
    if (out.length > max) break;
  }
  if (line.length) out.push(line.join(''));
  return out.length > max ? [...out.slice(0, max - 1), sxFit(g, out[max - 1] + '……', w)] : out;
}
const sxTea = id => { const n = tea(id).name || ''; return /老师$/.test(n) ? n : n + '老师'; };   // 名字本来就写着「老师」的，不再加一个
const mrBtn = sid => `<button class="btn sm" data-act="mr" data-v="${sid}">月报图片</button>`;

// 2026-12-13（用户挑的小样 1）：图改成和手机一样宽的竖图、字放大。以前是 750 宽的横排，手机上缩到一半以下，字只剩五六个像素。内容没有减
async function mrCanvas(sid, ym){
  const s = stu(sid), [y, m] = ym.split('-').map(Number), st = monthStats(sid, ym, true);   // 2026-11-28：只算审批过的反馈——教务导出的图和家长自己看到的是一个数
  const done = lsOfS(sid).filter(l => l.date.startsWith(ym) && isDone(l)), hrs = +done.reduce((a, l) => a + realH(l), 0).toFixed(2);
  const fbs = fbOfS(sid).filter(f => f.status === 'approved' && L(f.lesson_id).date.startsWith(ym));
  // 2026-11-29：这个月的图和家长首页的圆环一个算法（已上 / 本月排了几节）；以前的月份照旧（已上 / 应上）
  const curM = ym === TODAY.slice(0, 7), totM = curM ? lsOfS(sid).filter(l => l.date.startsWith(ym) && l.status !== 'cancelled').length : st.req;
  const tiles = [[`${st.actual} / ${totM}`, curM ? '已上 / 本月排课（节）' : '上课（节）'], [String(hrs), '上课时长（小时）'], [String(st.leave), '请假（次）'], [st.fbN ? `${st.hwOk}%` : '—', '作业提交']];
  const byC = {}; fbs.forEach(f => (byC[L(f.lesson_id).course_id] ??= []).push(f));
  const cks = typeof ckListsOf === 'function' ? ckListsOf(sid) : [], ckItems = cks.flatMap(l => l.items), cst = cks.length ? ckStat({items: ckItems}) : null;
  const newly = ckItems.filter(i => i.level >= 3 && String(i.passed_on || '').startsWith(ym)).length;
  const ev = targetsOf(sid).map(t => ({t, nx: nextEventOf(t)})).filter(x => x.nx && x.nx.days <= 60).sort((a, b) => a.nx.days - b.nx.days).slice(0, 3);
  const nm = ymShift(ym, 1), plans = DB.courses.filter(c => c.student_id === sid && c.active).map(c => [c, planText(c.id, nm)]).filter(x => x[1]);
  const logo = await sxLogo();

  // W＝手机的宽度：在手机上点开，字就是这里写的大小
  const W = 390, P = 18, IN = 16, CW = W - P * 2, TW = CW - IN * 2, LH = 27, MUTED = '#596477', F = getComputedStyle(document.body).fontFamily || 'sans-serif', font = (px, b) => `${b ? 700 : 400} ${px}px ${F}`;
  // 画两遍：第一遍只算多高（go = false），第二遍才真的画，图正好这么高
  const paint = (g, go) => {
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const text = (t, x, yy, c, px, b) => { g.font = font(px, b); if (go) { g.fillStyle = c; g.fillText(t, x, yy); } };
    const box = (x, yy, w, h, r, c) => { if (go) { g.fillStyle = c; sxRound(g, x, yy, w, h, r); g.fill(); } };
    const wrap = (t, px, b, w, max) => { g.font = font(px, b); return sxWrap(g, t, w, max); };
    const h3 = (t, yy) => { text(t, P, yy + 18, SX_C.ink, 18, true); return yy + 30; };
    if (go) { g.fillStyle = SX_C.bg; g.fillRect(0, 0, W, go); }

    // 名字、几月
    let yy = 48; wrap(s.name, 28, true, CW, 3).forEach((t, i) => { yy = 48 + i * 36; text(t, P, yy, SX_C.ink, 28, true); });
    text(`${y} 年 ${m} 月 · 学习月报`, P, yy + 28, SX_C.gold, 17, true);
    yy += 46;

    // 四个数字：两行两列
    const tw = (CW - 10) / 2;
    tiles.forEach(([n, lb], i) => { const x = P + (i % 2) * (tw + 10), ty = yy + (i >> 1) * 92; box(x, ty, tw, 82, 12, SX_C.card);
      g.textAlign = 'center'; text(n, x + tw / 2, ty + 41, i === 2 && st.leave ? SX_C.seal : SX_C.ink, 27, true); text(lb, x + tw / 2, ty + 66, MUTED, 14); g.textAlign = 'left'; });
    yy += 92 * 2 + 14;

    // 每门课：老师怎么说
    yy = h3('老师怎么说', yy);
    if (!Object.keys(byC).length) { text('这个月还没有审核过的课后反馈。', P, yy + 18, MUTED, 15.5); yy += 40; }
    Object.keys(byC).forEach(cid => {
      const c = course(cid), fs = byC[cid], last = fs[fs.length - 1], tags = [...new Set(fs.flatMap(f => f.tags || []))].slice(0, 6);
      // 科目、老师、几节：一行放得下就一行；放不下，科目换行写全，老师和节数另起一行
      const who = `${sxTea(c.teacher_id)} · 这个月 ${fs.length} 节`, by1 = wrap(`${c.subject} · ${who}`, 14.5, false, TW - 18, 9);
      const say = wrap(last.perf || last.content, 17, false, TW, 12), by = by1.length < 2 ? by1 : [...wrap(c.subject, 14.5, false, TW - 18, 3), ...wrap(who, 14.5, false, TW - 18, 2)];
      const rows = []; g.font = font(14); let tx = 0;   // 标签：放不下就换一行
      tags.forEach(t => { const w = Math.min(TW, g.measureText(t).width + 20); if (!rows.length || tx + w > TW) { rows.push([]); tx = 0; } rows[rows.length - 1].push([t, tx, w]); tx += w + 6; });
      const h = IN + say.length * LH + 4 + by.length * 22 + (rows.length ? 6 + rows.length * 32 : 0) + IN - 6;
      box(P, yy, CW, h, 12, SX_C.card); let cy = yy + IN + 17;
      say.forEach(t => { text(t, P + IN, cy, SX_C.ink, 17); cy += LH; });
      cy += 1; box(P + IN, cy - 11, 11, 11, 3, sxHue(c.subject));
      by.forEach(t => { text(t, P + IN + 18, cy, MUTED, 14.5); cy += 22; });
      rows.forEach(r => { r.forEach(([t, x, w]) => { box(P + IN + x, cy - 8, w, 26, 13, '#ebf0fe'); g.font = font(14); text(sxFit(g, t, w - 20), P + IN + x + 10, cy + 10, '#2b4cbb', 14); }); cy += 32; });
      yy += h + 10;
    });
    yy += 14;

    // 通关进度（有点检表才有）
    if (cst) {
      const more = wrap([newly ? `这个月新通关 ${newly} 关` : '', cst.cur ? `现在：${cst.cur.stage} · ${cst.cur.name}` : ''].filter(Boolean).join(' · '), 15, false, TW, 3), h = 70 + more.length * 24;
      yy = h3('通关进度', yy); box(P, yy, CW, h, 12, SX_C.card);
      box(P + IN, yy + 18, TW, 12, 6, '#e6eaf1'); box(P + IN, yy + 18, Math.max(12, TW * cst.pct / 100), 12, 6, '#2a8a5e');
      text(`已通关 ${cst.pass} / ${cst.n} 关`, P + IN, yy + 54, SX_C.ink, 17, true);
      more.forEach((t, i) => text(t, P + IN, yy + 79 + i * 24, MUTED, 15));
      yy += h + 24;
    }

    // 接下来：出愿 / 考试（60 天内）＋ 下个月计划
    if (ev.length || plans.length) {
      const evs = ev.map(({t, nx}) => [nx, wrap(t.school, 17, false, TW - 96, 3)]), pls = plans.map(([c, t]) => [c, wrap(t, 17, false, TW, 8)]);
      const eh = evs.reduce((a, [, ls]) => a + ls.length * 24 + 30, 0), ph = pls.reduce((a, [, ls]) => a + 26 + ls.length * LH + 8, 0), h = IN + eh + (evs.length && pls.length ? 12 : 0) + ph + 6;
      yy = h3('接下来', yy); box(P, yy, CW, h, 12, SX_C.card); let cy = yy + IN + 17;
      evs.forEach(([nx, ls]) => { text(nx.days > 0 ? `还有 ${nx.days} 天` : '就是今天', P + IN, cy, nx.days <= 14 ? SX_C.seal : SX_C.gold, 17, true);
        ls.forEach(t => { text(t, P + IN + 96, cy, SX_C.ink, 17); cy += 24; });
        g.font = font(15); text(sxFit(g, `${+nx.date.slice(5, 7)} 月 ${+nx.date.slice(8)} 日 ${nx.label}`, TW - 96), P + IN + 96, cy - 1, MUTED, 15); cy += 30; });
      if (evs.length && pls.length) { if (go) { g.fillStyle = SX_C.line; g.fillRect(P + IN, cy - 20, TW, 1); } cy += 12; }
      pls.forEach(([c, ls]) => { g.font = font(15); text(sxFit(g, `${+nm.slice(5)} 月计划 · ${c.subject}`, TW), P + IN, cy - 2, MUTED, 15); cy += 26; ls.forEach(t => { text(t, P + IN, cy, SX_C.ink, 17); cy += LH; }); cy += 8; });
      yy += h + 24;
    }

    // 底部
    if (logo && go) { g.save(); sxRound(g, P, yy - 1, 18, 18, 4); g.clip(); g.drawImage(logo, P, yy - 1, 18, 18); g.restore(); }
    text('学生教务管理系统', P + (logo ? 25 : 0), yy + 13, MUTED, 12.5);
    g.textAlign = 'right'; text(`${TODAY} 生成 · 北京时间`, W - P, yy + 13, MUTED, 12.5); g.textAlign = 'left';
    return Math.ceil(yy + 34);
  };
  const H = paint(document.createElement('canvas').getContext('2d'), 0), k = Math.min(3, Math.sqrt(16e6 / (W * H)), 16000 / H);   // 3 倍清晰；特别长的时候放低一点：手机画不了超过 1600 万点、或者长边超过 16384 的图
  const out = document.createElement('canvas'); out.width = Math.round(W * k); out.height = Math.round(H * k);
  const g = out.getContext('2d'); g.scale(k, k); paint(g, H);
  return out;
}

let MR = null;   // 弹窗里正在看的 {学生, 月份}
async function mrOpen(sid, ym){
  MR = {sid, ym}; document.body.classList.add('busy');
  try {
    const url = (await mrCanvas(sid, ym)).toDataURL('image/png'), s = stu(sid), [y, m] = ym.split('-').map(Number), parent = typeof PRO === 'function' && PRO();
    if (url.length < 5000) throw new Error('图太长，这台手机画不出来，请换电脑打开再试');
    openModal(`<div class="row" style="justify-content:space-between;align-items:center"><h3 style="font-size:17px;margin:0">学习月报</h3>
        <span class="row"><button class="btn sm" data-act="mr-m" data-v="-1" aria-label="上个月">‹</button><b class="num">${y}.${pad(m)}</b><button class="btn sm" data-act="mr-m" data-v="1" aria-label="下个月" ${ym >= TODAY.slice(0, 7) ? 'disabled' : ''}>›</button></span></div>
      <div class="muted small" style="margin-top:6px">${innerWidth < 761 ? `<b>长按图片</b>，保存到相册或者${parent ? '发到家庭群' : '发给家长'}。` : `点「下载图片」保存，再${parent ? '发到家庭群' : '发给家长'}。`}${parent ? '' : '只用了教务审核过的反馈。'}</div>
      <img class="mr-img" src="${url}" alt="${esc(s.name)} ${y}年${m}月学习月报">
      <div class="row" style="justify-content:flex-end"><button class="btn" data-act="close">关闭</button><a class="btn pri" href="${url}" download="${esc(s.name)}_${y}年${m}月学习月报.png">下载图片</a></div>`, true);
  } catch(err) { toast('月报没生成出来：' + err.message, true); }
  finally { document.body.classList.remove('busy'); }
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act, v = a.dataset.v;
  // 每月 1–7 号默认看上个月（这个月才刚开始）
  if (k === 'mr') mrOpen(v, +TODAY.slice(8) <= 7 ? ymShift(TODAY.slice(0, 7), -1) : TODAY.slice(0, 7));
  if (k === 'mr-m' && MR) mrOpen(MR.sid, ymShift(MR.ym, Number(v)));
});
