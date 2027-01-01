/* ══════════════════════════════════════════════════════════════
   AI 看画的外部页面（ai.html）：给没有教务账号的人用。数据库第 83 步，小程序 art-review（kind = guest）。
   · 教务·管理在「作品评估 › 外部链接」里发链接；这里只认那个链接，不加载教务系统本体，也进不去。
   · 第一次打开：写称呼、同意 → 数据库给这台设备一个记号（记在这个浏览器里），靠它只看得到自己传的。
   · 传一张画 → AI 看 → 点评留在这一页。等的时候断网、切出去都不要紧：结果以数据库里的为准，连上以后自己显示出来。
   · 链接勾了「也能查院校库」的（2026-12-29，数据库第 89 步）：上面多一排页签，「查院校库」那一页在 guest_lib.js，用到时才加载。
   ══════════════════════════════════════════════════════════════ */
const SB_URL = 'https://euwsrpppykescwflgtgu.supabase.co';
const SB_KEY = 'sb_publishable_Lgyp6nefs88z4X01-1v3wA_gPJNl8fW';   // 公开用的大门钥匙，本来就放在网页里
const TOK = (new URLSearchParams(location.search).get('g') || '').trim().toLowerCase();
const KINDS = ['素描', '速写', '色彩', '构成', '板绘', '漫画 / 插画', '其他'];
const EDGE = 1800;   // 长边最多这么多像素（和教务系统里一样）
// wait：正在等 AI 看的是哪一张；unsure：刚才断网了，不知道看好了没有，要接着读；hold：交给 AI 的那一下断了，不知道交到没有，先确认一会儿
const G = {d: null, err: '', net: false, busy: '', wait: '', unsure: false, hold: '', holdTo: 0, kind: '素描', ask: '', name: '', timer: 0, comp: false, late: false, tab: '', lib: ''};
const app = document.getElementById('app');

/* ───────── 小工具 ───────── */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const para = t => esc(t || '').replace(/\n/g, '<br>');
const fileUrl = p => `${SB_URL}/storage/v1/object/public/files/${String(p).split('/').map(encodeURIComponent).join('/')}`;
const dayCn = s => { const [y, m, d] = String(s).split('-').map(Number); return `${y === new Date().getFullYear() ? '' : y + ' 年 '}${m} 月 ${d} 日`; };
const timeCn = t => { const d = new Date(t); return isNaN(d) ? '' : `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function toast(msg, err, ms){ const r = document.getElementById('toast-root'); r.innerHTML = `<div class="toast ${err ? 'err' : ''}" role="status">${esc(msg)}</div>`; clearTimeout(toast.t); toast.t = setTimeout(() => r.innerHTML = '', ms || (err ? 6000 : 2800)); }
const hush = () => { clearTimeout(toast.t); document.getElementById('toast-root').innerHTML = ''; };   // 已经往下走了：上一条提示收起来
let SEC = ''; try { SEC = localStorage.getItem('kan_' + TOK) || ''; } catch(e) {}
const keep = s => { SEC = s; try { localStorage.setItem('kan_' + TOK, s); } catch(e) {} };   // 浏览器不让存的话，关掉这一页就要重新同意一次
const key = () => `g.${TOK}.${SEC}`;
// 发请求并把回话读完，一共最多等 ms 毫秒：手机切出去再回来，有时候连接断了也不报错，会一直等下去（回话读到一半断了也算在里面）
async function ask(url, init, ms, ac){
  const c = ac || new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, {...init, signal: c.signal}), s = await r.text(); let j = null; try { j = s ? JSON.parse(s) : null; } catch(e) {} return {ok: r.ok, status: r.status, j}; }
  finally { clearTimeout(t); }
}
const human = m => m && !/^[\x00-\x7F]+$/.test(m) ? m : '';   // 英文的内部报错不给对方看

async function rpc(fn, args){
  let r;
  try { r = await ask(`${SB_URL}/rest/v1/rpc/${fn}`, {method: 'POST', headers: {apikey: SB_KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(args)}, 20000); }
  catch(e) { throw Object.assign(new Error('网络不太稳定，没连上，请稍后再试'), {net: true}); }
  if (!r.ok) throw Object.assign(new Error(human(r.j && r.j.message) || '没有成功，请刷新页面后再试'), {net: r.status >= 500});
  return r.j;
}

/* ───────── 查院校库：多一排页签，脚本用到时才加载 ───────── */
const tabKey = 'kan_tab_' + TOK, onLib = () => !!(G.d && G.d.lib && G.tab === 'lib');
const LIBP = {};   // 每个脚本只加载一次：等太久先说一声，它后来自己到了也接着用，不重复加载
function libLoad(){   // G.lib：''＝还没加载；on＝加载好了；wait＝正在加载；bad＝没加载成、或者等了 20 秒还没到
  if (G.lib) return; G.lib = 'wait';
  const v = (((document.querySelector('script[src*="guest.js"]') || {}).src || '').split('?')[1]) || 'v=x';
  const one = f => LIBP[f] || (LIBP[f] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = `${f}?${v}`; s.onload = res; s.onerror = () => { s.remove(); delete LIBP[f]; rej(new Error(f)); }; document.body.appendChild(s); }));
  const late = setTimeout(() => { if (G.lib === 'wait') { G.lib = 'bad'; draw(); } }, window.LIB_WAIT_TEST || 20000);
  Promise.all([one('search.js'), one('school_fields.js'), one('profs.js')]).then(() => one('guest_lib.js')).then(() => { clearTimeout(late); G.lib = 'on'; draw(); }, () => { clearTimeout(late); G.lib = 'bad'; draw(); });
}
function libCss(){ if (document.getElementById('lib-css')) return; const l = document.createElement('link'); l.id = 'lib-css'; l.rel = 'stylesheet'; l.href = 'guest_lib.css?' + ((((document.querySelector('script[src*="guest.js"]') || {}).src || '').split('?')[1]) || 'v=x'); document.head.appendChild(l); document.title = 'AI 看画 · 查院校库'; }
function libPage(){
  if (G.d.expired) return `<h1>查院校库</h1><section class="card g-card"><p class="g-note">这个链接已经过期了，请联系发给你链接的人。</p></section>`;
  if (G.lib === 'on') return libView();
  if (G.lib === 'bad') return '<h1>查院校库</h1><section class="card g-card"><p class="g-note">网络不太稳定，这一页没打开。再试一次还不行的话，请刷新页面。</p><p><button type="button" class="btn" data-g="lib-again">再试一次</button></p></section>';
  libLoad(); return '<h1>查院校库</h1><p class="g-sub">正在打开…</p>';
}

/* ───────── 画面 ───────── */
function view(){
  if (!G.err && G.d && G.d.lib) {
    libCss();
    if (!G.tab) { let t = ''; try { t = localStorage.getItem(tabKey) || ''; } catch(e) {} G.tab = t === 'art' ? 'art' : 'lib'; }
    return `<div class="g-tabs" role="tablist" aria-label="要用哪一个">${[['lib', '查院校库'], ['art', 'AI 看画']].map(([k, l]) => `<button type="button" role="tab" class="${G.tab === k ? 'on' : ''}" aria-selected="${G.tab === k}" data-g="tab" data-v="${k}">${l}</button>`).join('')}</div>` + (G.tab === 'lib' ? libPage() : artView());
  }
  return artView();
}
function artView(){
  const head = `<h1>AI 看画</h1><p class="g-sub">传一张自己的画，看看哪里画得好、下一步怎么练。<br>目前是测试版，AI 的点评只作参考。</p>`, d = G.d;
  if (G.err) return `<div class="center"><h2>${esc(G.err)}</h2>${G.net ? '<p><button class="btn" data-g="reload">再试一次</button></p>' : ''}</div>`;
  if (!d) return '<div class="center"><h2>AI 看画</h2><p>加载中…</p></div>';
  if (!d.joined) return head + (d.stop ? `<section class="card g-card"><p class="g-note">${esc(d.stop)}。</p></section>` : `<section class="card g-card">
      <label class="g-f">怎么称呼你（可以不写真名）<input type="text" id="g-name" maxlength="40" autocomplete="off" value="${esc(G.name)}"></label>
      <ul class="g-ul"><li>你传的画会发送给 AI 服务来看。</li><li>负责这个链接的老师们也看得到你传的画和 AI 的点评。</li><li>请只传自己的画，画上不要有不想给别人看的个人信息。</li></ul>
      <button class="btn pri g-big ${G.busy ? 'off' : ''}" data-g="join">${esc(G.busy || '同意，开始')}</button></section>`);
  const foot = '<p class="g-foot">请用自己的手机或电脑打开。换一台设备、换一个浏览器，看不到在这里传过的画。</p>';
  // 刚看完的那一张排在最前面，传画的框收成一行「再传一张」（和学生那边一样，2026-12-13）
  const sh = !G.busy && G.show ? d.items.find(q => q.id === G.show && q.status === 'ok') : null;
  if (sh) { const rest = d.items.filter(q => q !== sh);
    return `<div class="art-bar"><h2>AI 看画</h2><span class="muted small">${d.stop ? esc(d.stop) + '。' : `还能看 ${d.left} 张`}</span>${d.stop ? '' : '<button type="button" class="v2-link r" data-g="more">再传一张 ›</button>'}</div>${item(sh, true)}<p class="muted small art-tip">目前是测试版，AI 的点评只作参考。</p>`
      + (rest.length ? `<h2 class="g-h">以前传的</h2>${rest.map(q => item(q)).join('')}` : '') + foot; }
  return head + (d.stop && !G.busy ? `<section class="card g-card"><p class="g-note">${esc(d.stop)}。</p></section>` : `<section class="card g-card" id="g-zone">
      <div class="g-f"><span>画的种类</span><div class="art-kinds" role="group" aria-label="画的种类">${KINDS.map(k => `<button type="button" class="${G.kind === k ? 'on' : ''}" aria-pressed="${G.kind === k}" data-g="kind" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div></div>
      <label class="g-f">有特别想问的吗？（可以不写）<input type="text" id="g-ask" maxlength="500" autocomplete="off" value="${esc(G.ask)}" placeholder="例：手的比例对不对？"></label>
      <div class="g-pick"><input type="file" id="g-file" class="g-file" accept="image/*" ${G.busy ? 'disabled' : ''}><label class="btn pri g-big ${G.busy ? 'off' : ''}" for="g-file" aria-live="polite">${esc(G.busy || '选一张画')}</label></div>
      <p class="g-left">这个链接还能看 ${d.left} 张，用到 ${dayCn(d.until)}</p></section>`)
    + (d.items.length ? `<h2 class="g-h">看过的画</h2>${d.items.map(q => item(q)).join('')}` : '') + foot;
}
const strs = (v, n) => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && x.trim()).slice(0, n);
function item(q, big){
  const o = q.out && typeof q.out === 'object' && !Array.isArray(q.out) ? q.out : {}, sure = q.id === G.hold && ['ready', 'failed'].includes(q.status), can = G.d.look && !G.busy && !sure, run = q.status === 'running' || (q.id === G.wait && q.status !== 'ok');
  const ul = (t, xs) => xs.length ? `<h4>${t}</h4><ul class="art-ul">${xs.map(x => `<li>${para(x)}</li>`).join('')}</ul>` : '';
  const pr = (Array.isArray(o.problems) ? o.problems : []).filter(x => x && typeof x === 'object' && x.what).slice(0, 12);
  return `<article class="card art-q ${big ? 'big' : ''}"><button type="button" class="art-qimg g-img" data-g="big" data-v="${esc(fileUrl(q.path))}" aria-label="看大图"><img src="${esc(fileUrl(q.path))}" alt="传的画" loading="lazy"></button>
    <div class="art-qbody"><div class="row">${q.kind ? `<span class="art-chip">${esc(q.kind)}</span>` : ''}<span class="muted xs">${timeCn(q.created_at)}</span>
        ${run ? '' : `<button class="btn sm" style="margin-left:auto" data-g="del" data-v="${esc(q.id)}">删除</button>`}</div>
      ${q.ask ? `<p class="art-ask"><span class="muted">想问</span>${para(q.ask)}</p>` : ''}
      ${sure ? '<p class="art-wait">刚才网络断了一下，正在确认有没有交给 AI，请稍等…</p>' : run ? '<p class="art-wait">AI 正在看这张画，大约半分钟到一分钟。看好了会自己出来，可以先不管它。</p>'
        : q.status === 'ready' ? `<p class="art-warn">图已经传好了，还没让 AI 看。</p>${can ? `<button class="btn sm pri" data-g="look" data-v="${esc(q.id)}">让 AI 看</button>` : ''}`
        : q.status === 'failed' ? `<p class="art-warn">${esc(q.error || 'AI 这次没有看成')}（不占张数）</p>${can ? `<button class="btn sm pri" data-g="look" data-v="${esc(q.id)}">再试一次</button>` : ''}`
        : `${typeof o.overall === 'string' && o.overall ? `<p>${para(o.overall)}</p>` : ''}${ul('做得好的地方', strs(o.good, 8))}
            ${pr.length ? `<h4>可以改的地方</h4><div class="art-items">${pr.map(x => `<div class="art-it">${x.where ? `<b>${esc(x.where)}</b>` : ''}<p>${para(x.what)}</p>${x.fix ? `<p class="art-fix"><b>怎么改</b>${para(x.fix)}</p>` : ''}</div>`).join('')}</div>` : ''}
            ${ul('接下来可以练', strs(o.next, 8))}${typeof o.unsure === 'string' && o.unsure ? `<p class="muted small">${para(o.unsure)}</p>` : ''}`}</div></article>`;
}
let drawn = '';
function draw(){
  if (G.comp) { G.late = true; return; }   // 正在用输入法选字：先不动，选完再画
  // 刚交的那一张看好了：直接跳到画和点评。正在写下一张想问的话，就不打断
  let jump = false; const wq = G.want && !G.busy && G.d ? find(G.want) : null;
  if (wq && wq.status === 'ok') { const lib = onLib(); if (!G.ask.trim() || G.d.stop) { G.show = G.want; jump = !lib; } if (lib) toast('画看好了，点「AI 看画」看点评', false, 7000); G.want = ''; }   // 张数用完、写了也传不了的时候照样显示
  const html = `<main class="g-page">${view()}</main>`; if (html === drawn) return; drawn = html;   // 没有变化就不动，免得打断正在打的字、正在看的图
  const a = document.activeElement, id = a && a.id && app.contains(a) && a.type === 'text' ? a.id : '', at = id ? [a.selectionStart, a.selectionEnd] : null;
  app.innerHTML = html; if (jump) window.scrollTo(0, 0);
  if (id) { const el = document.getElementById(id); if (el) { el.focus({preventScroll: true}); try { el.setSelectionRange(at[0], at[1]); } catch(e) {} } }   // 正在打字的时候重画：光标还在原来的地方
}

/* ───────── 读、等 AI ───────── */
// 回来的是「读到了没有」。已经打开着、只是一时断网：留着原来的画面，回 false
// 同一时间只读一次；正在读的时候又来要，就等它读完再读一次（大家合用这一次），所以等到的一定是最新的
let reading = Promise.resolve(), queued = null;
function load(){ if (queued) return queued; const p = queued = reading.then(() => { queued = null; return read(); }); reading = p.catch(() => {}); return p; }
async function read(){
  try { const d = await rpc('guest_open', {tok: TOK, sec: SEC}); G.d = d; G.err = ''; G.net = false; G.unsure = false; if (SEC && !d.joined) SEC = ''; }
  catch(e) { if (G.d && e.net) return false; G.err = e.message; G.net = !!e.net; G.d = null; }
  return true;
}
const find = id => G.d ? G.d.items.find(q => q.id === id) : null;
// 还有在看的、或者刚才断网了：隔几秒自己再读一次
function watch(){
  clearTimeout(G.timer); G.timer = 0;
  if (G.hold) { const q = find(G.hold); if (Date.now() > G.holdTo || (!G.unsure && (!q || !['ready', 'failed'].includes(q.status)))) { G.hold = ''; draw(); } }   // 还断着网的时候，手上的是旧名单，不拿它下结论
  if (!G.d || G.busy || !(G.unsure || G.hold || G.d.items.some(q => q.status === 'running'))) return;
  G.timer = setTimeout(async () => { if (document.visibilityState === 'visible' && !G.busy) { if (!await load()) G.unsure = true; if (!G.busy) draw(); } watch(); }, G.hold ? 4000 : 6000);
}
async function refresh(){ const ok = await load(); if (!ok) G.unsure = true; draw(); watch(); return ok; }
const back = () => { if (document.visibilityState !== 'visible' || !G.d) return; if (G.wait) { if (G.peek) G.peek(); } else if (!G.busy) refresh(); };
document.addEventListener('visibilitychange', back); window.addEventListener('online', back);

/* ───────── 传画 ───────── */
// 先用新的读图办法，不行再用老的（有的手机微信只认老的）
async function decode(file){
  try { const b = await createImageBitmap(file); return {src: b, w: b.width, h: b.height, end: () => { if (b.close) b.close(); }}; } catch(e) {}
  const url = URL.createObjectURL(file), im = new Image();
  try { await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = url; }); if (!im.naturalWidth) throw 0; }
  catch(e) { URL.revokeObjectURL(url); throw new Error('这个浏览器读不了这个文件。请选 JPG 或 PNG 的图片；iPhone 的照片读不了的话，截一张图再传也可以'); }
  return {src: im, w: im.naturalWidth, h: im.naturalHeight, end: () => URL.revokeObjectURL(url)};
}
async function shrink(file){
  const m = await decode(file);
  try {
    const k = Math.min(1, EDGE / Math.max(m.w, m.h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(m.w * k)); c.height = Math.max(1, Math.round(m.h * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m.src, 0, 0, c.width, c.height);
    const blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('这张图转不了格式，请换一张')), 'image/jpeg', 0.86));
    return {blob, w: c.width, h: c.height};
  } finally { m.end(); }
}
async function look(qid, w, h){
  G.want = G.wait = qid; G.show = ''; G.hold = ''; G.busy = 'AI 正在看…大约半分钟到一分钟'; clearTimeout(G.timer); G.timer = 0; hush(); draw();
  const mark = q => q ? `${q.status} ${q.done_at || ''}` : '', was = mark(find(qid));   // 交之前是什么样：再试的时候，上一次的「没看成」不能当成这一次的
  const ac = new AbortController(); let over = false, ran = false, t = 0, r = null, peeking = false;
  // 一边等回话，一边隔几秒去数据库看一眼：连接断了、切出去再回来，也能知道看好了没有
  const peek = G.peek = async () => { if (over || peeking) return; peeking = true; clearTimeout(t);
    if (await load() && !over) { const q = find(qid); if (q && q.status === 'running') ran = true; if (!G.d || (q && ['ok', 'failed'].includes(q.status) && (ran || mark(q) !== was))) { ran = true; ac.abort(); return; } draw(); }
    peeking = false; if (!over) { clearTimeout(t); t = setTimeout(peek, 8000); } };
  t = setTimeout(peek, 1500);
  try { r = await ask(`${SB_URL}/functions/v1/art-review`, {method: 'POST', headers: {'Content-Type': 'application/json', apikey: SB_KEY}, body: JSON.stringify({kind: 'guest', k: key(), qid, w, h})}, 140000, ac); }
  catch(e) {}   // 断网、等太久：不急着报错，下面看数据库里是什么样
  over = true; clearTimeout(t); G.peek = null; G.busy = ''; G.wait = '';
  const lost = !r || r.status >= 500;   // 没有回话，或者半路上的服务器出错：都不知道交到没有
  if (lost && !ran) { G.hold = qid; G.holdTo = Date.now() + 25000; }   // 没等到回话、也没看到它开始：可能刚交过去，先确认一会儿再让人重新点
  const ok = await refresh(), q = find(qid);
  if (!ok) toast('网络断了。连上以后，结果会自己显示出来', true, 8000);
  else if (!G.d || (q && q.status === 'ok')) return;
  else if (!lost && !r.ok) toast(human(r.j && r.j.error) || 'AI 暂时用不了，请稍后再试', true, 7000);
  else if (q && q.status === 'failed' && !G.hold) toast(q.error || 'AI 这次没有看成，请过一会儿再试', true, 7000);
}
async function send(file){
  if (G.busy || !file) return;
  // 这一张的种类和问题在选好画的这一刻定下来，输入框马上空出来：等的时候写的是下一张的
  const kind = G.kind, asked = G.ask.trim(), box = document.getElementById('g-ask'); G.ask = ''; G.show = ''; if (box) box.value = '';
  G.busy = '正在上传…'; hush(); draw();
  let t = null, img = null;
  try {
    img = await shrink(file);
    t = await rpc('guest_new', {k: key(), kind, ask: asked, ext: 'jpg'});
    let r; try { r = await ask(`${SB_URL}/storage/v1/object/files/${t.path}`, {method: 'POST', headers: {apikey: SB_KEY, 'Content-Type': 'image/jpeg', 'x-upsert': 'false'}, body: img.blob}, 90000); } catch(e) { throw new Error('没传上去，网络不太稳定，请再试一次'); }
    if (!r.ok) throw new Error('上传没成功，请再试一次');
  } catch(e) { if (!G.ask.trim()) G.ask = asked; G.busy = ''; await refresh(); toast(e.message, true, 8000); return; }   // 没传上去：写的问题放回来
  await look(t.id, img.w, img.h);
}

/* ───────── 点击、输入、拖进来 ───────── */
app.addEventListener('input', e => { const t = e.target; if (t.id === 'g-name') G.name = t.value; else if (t.id === 'g-ask') G.ask = t.value; });
app.addEventListener('compositionstart', () => { G.comp = true; }); app.addEventListener('compositionend', () => { G.comp = false; if (G.late) { G.late = false; draw(); } });
app.addEventListener('change', e => { const t = e.target;
  if (t.id === 'g-file' && t.files.length) { const f = t.files[0]; t.value = ''; send(f); } });
function big(url){   // 在这一页里看大图（微信里打开新页会把这一页顶掉）
  const el = document.createElement('div'); el.className = 'g-light'; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '大图，点一下关掉'); el.innerHTML = `<img src="${esc(url)}" alt="传的画">`;
  const off = () => { el.remove(); document.removeEventListener('keydown', esck); }, esck = e => { if (e.key === 'Escape') off(); };
  el.addEventListener('click', off); document.addEventListener('keydown', esck); document.body.appendChild(el); el.focus();
}
app.addEventListener('click', async e => {
  const a = e.target.closest('[data-g]'); if (!a) return;
  const k = a.dataset.g, v = a.dataset.v;
  if (k === 'reload') { G.err = ''; draw(); await refresh(); }
  else if (k === 'tab') { if (G.tab === v) return; G.tab = v; try { localStorage.setItem(tabKey, v); } catch(err) {} hush(); draw(); window.scrollTo(0, 0); }
  else if (k === 'lib-again') { G.lib = ''; draw(); }
  else if (k === 'kind') { G.kind = v; app.querySelectorAll('[data-g="kind"]').forEach(b => { b.classList.toggle('on', b === a); b.setAttribute('aria-pressed', b === a); }); }
  else if (k === 'more') { G.show = ''; draw(); window.scrollTo(0, 0); }
  else if (k === 'big') big(v);
  else if (k === 'join') {
    if (G.busy) return;
    if (!G.name.trim()) { toast('请写一下怎么称呼你（可以不写真名）', true); document.getElementById('g-name').focus(); return; }
    G.busy = '请稍等…'; hush(); draw();
    try { keep(await rpc('guest_join', {tok: TOK, nm: G.name})); G.busy = ''; await refresh(); window.scrollTo(0, 0); }
    catch(err) { G.busy = ''; draw(); toast(err.message, true); }
  }
  else if (k === 'look') { if (!G.busy) await look(v, 0, 0); }
  else if (k === 'del') {
    const q = find(v); if (G.busy || !q) return;
    if (!confirm(q.status === 'ok' ? '删掉这张画和它的点评吗？已经用掉的张数不会退回来。' : '删掉这张画吗？')) return;
    try { await rpc('guest_del', {k: key(), qid: v}); await refresh(); ask(`${SB_URL}/functions/v1/art-review`, {method: 'POST', headers: {'Content-Type': 'application/json', apikey: SB_KEY}, body: JSON.stringify({kind: 'gclean', k: key()})}, 30000).catch(() => {}); }   // 顺手让小程序把图片文件也删掉
    catch(err) { toast(err.message, true); }
  }
});
const hasFiles = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
window.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); const z = document.getElementById('g-zone'), on = !!(z && !G.busy); e.dataTransfer.dropEffect = on ? 'copy' : 'none'; if (on) { document.body.classList.add('dragging-files'); z.setAttribute('data-drop-on', ''); z.setAttribute('data-drop-for', 'g-file'); } });
const dragOff = () => { document.body.classList.remove('dragging-files'); const z = document.getElementById('g-zone'); if (z) z.removeAttribute('data-drop-on'); };
window.addEventListener('dragleave', e => { if (!e.relatedTarget) dragOff(); });
window.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); dragOff(); const f = e.dataTransfer.files[0]; if (f && document.getElementById('g-zone') && !G.busy) send(f); });   // 这一页只有一个地方能放，放在哪儿都算

if (!/^[0-9a-f]{32}$/.test(TOK)) { G.err = '这个链接不完整，请重新点开别人发给你的链接'; draw(); } else refresh();
