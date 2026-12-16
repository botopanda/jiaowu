/* ══════════════════════════════════════════════════════════════
   登录名（2026-12-17，数据库第 87 步）
   · 打开网站、这台设备又没记住是谁：输登录名就进（没有密码）。原来的专属链接照样能用
   · 老师、教务打开时弹框问要不要设：可以设、可以先不设、也可以点「不再显示此窗口」；没设也没点的，下次打开再问
   · 学生和家长系统先配好，在「我的」里看得到、能换；教务在「链接与备份」里能复制、能改
   · 总管理的链接没有登录名，这里什么都不显示
   ══════════════════════════════════════════════════════════════ */
const SGN = {me: null, at: 0, edit: '', was: '', win: 0, fresh: false};
let SIGN = {};   // 教务·管理：钥匙 → {login, on, hot}（app.js 读短链接时一起带回来）
const sgnHost = () => (location.host + location.pathname).replace(/\/(index\.html)?$/, '');
const sgnSite = () => `${location.protocol}//${sgnHost()}`;
const sgnCopyTxt = login => `学生教务管理系统\n网址：${sgnSite()}\n登录名：${login}\n打开网址，输入登录名就能进。请不要转发给别人。`;
const sgnNet = m => /[一-鿿]/.test(String(m || '')) ? String(m) : '网络不太稳定，没连上，请再试一次';

/* ───────── 打开网站：输登录名 ───────── */
function loginPage(note){
  document.body.classList.add('v2'); document.body.dataset.theme = 'notion';
  app.innerHTML = `<div class="sgn"><form class="sgn-box" id="sgn-f" novalidate autocomplete="off">
    <span class="sgn-logo" aria-hidden="true">教</span><h1>学生教务管理系统</h1>${note ? `<p class="sgn-note">${esc(note)}</p>` : ''}
    <label for="sgn-i">登录名</label>
    <input id="sgn-i" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="200" placeholder="例：知夏4827" aria-describedby="sgn-e">
    <p class="sgn-err" id="sgn-e" role="alert" hidden></p>
    <button class="btn pri" type="submit">进入</button>
    <p class="sgn-tip">这台设备会记住，下次打开直接进。<br>没有登录名，或者忘了，问教务老师。</p></form></div>`;
  if (matchMedia('(hover:hover) and (pointer:fine)').matches) document.getElementById('sgn-i').focus();   // 手机上不自动弹键盘
}
const sgnErr = (id, msg) => { const e = document.getElementById(id); if (!e) return; e.textContent = msg || ''; e.hidden = !msg; const i = e.parentElement.querySelector('input'); if (i) i.classList.toggle('bad', !!msg); };
async function sgnEnter(){
  const i = document.getElementById('sgn-i'), b = document.querySelector('#sgn-f button'); if (!i || b.disabled) return;
  const s = i.value.trim(); if (!s) { sgnErr('sgn-e', '请先输入登录名'); i.focus(); return; }
  // 把整条专属链接粘进来的：直接按链接打开
  const m = /[?&]([sk])=([0-9A-Za-z-]{10,64})/.exec(s); if (m) { location.href = `${location.pathname}?${m[1]}=${m[2]}`; return; }
  sgnErr('sgn-e', ''); b.disabled = true; b.textContent = '正在进入…';
  const back = msg => { b.disabled = false; b.textContent = '进入'; sgnErr('sgn-e', msg); };
  let r, j = null;
  try { r = await fetch(`${SB_URL}/rest/v1/rpc/login_enter`, {method: 'POST', headers: {apikey: SB_KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({s})}); j = await r.json().catch(() => null); }
  catch(e) { back('网络不太稳定，没连上，请再点一次'); return; }
  if (r.status === 404) { back('登录名暂时用不了，请先用专属链接打开'); return; }
  if (!r.ok || !j) { back(sgnNet(j && j.message)); return; }
  if (!j.ok) { back(j.msg); return; }
  KEY = j.key; KEY_NEW = j.key; SGN.fresh = true;   // 打开成功了才记住、才收拾网址（app.js 的 openSite）；中途断网，重试的还是这一位
  await openSite();
}
document.addEventListener('submit', e => { if (e.target.id === 'sgn-f') { e.preventDefault(); sgnEnter(); } else if (e.target.id === 'sgn-mf') { e.preventDefault(); sgnSave(); } });
// 把教务发的那一整段话粘进来：只取登录名那一截
document.addEventListener('paste', e => { if (e.target.id !== 'sgn-i') return; const t = (e.clipboardData && e.clipboardData.getData('text')) || '', m = /登录名\s*[:：]\s*(\S+)/.exec(t);
  if (m) { e.preventDefault(); e.target.value = m[1]; sgnErr('sgn-e', ''); } });
document.addEventListener('input', e => { if (e.target.id === 'sgn-i') sgnErr('sgn-e', ''); else if (e.target.id === 'sgn-n') sgnErr('sgn-me', ''); });

/* ───────── 打开以后：读自己的登录名，要不要问 ───────── */
const sgnCan = () => !PEEK && !KEY_DEAD && !!DB && !ME().owner;
async function sgnLoad(){
  if (!sgnCan()) return false;
  try { SGN.me = await rpc('login_me'); } catch(e) { return false; }   // 数据库还没加第 87 步、网络不稳：不显示，也不提示
  SGN.at = Date.now(); sgnFill(); return true;
}
async function sgnStart(){ if (await sgnLoad() && SGN.me.tip) setTimeout(sgnAsk, 1500); }
const sgnReload = (() => { try { return performance.getEntriesByType('navigation')[0].type === 'reload'; } catch(e) { return false; } })();
const sgnBusy = () => !!mroot.innerHTML || S.dirtyMain || document.visibilityState !== 'visible' || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
// 一次打开只问一次（刷新不重复问，重新打开才再问）；手上正在打字、开着别的弹窗，就等忙完再问
async function sgnAsk(n = 0){
  if (sgnAsk.done || !sgnCan()) return;
  const k = 'jw_sgn:' + ME().id; try { if (sgnReload && sessionStorage.getItem(k)) return; } catch(e) {}
  const wait = () => { if (n < 400) setTimeout(() => sgnAsk(n + 1), 3000); };
  if (sgnBusy()) return wait();
  if (!(await sgnLoad())) return wait();   // 弹之前再读一次：可能已经在别的页面设好、或者点了不再显示
  if (!SGN.me.tip || sgnAsk.done || !sgnCan()) return;
  if (sgnBusy()) return wait();
  sgnAsk.done = true; try { sessionStorage.setItem(k, '1'); } catch(e) {}
  sgnModal(true);
}
const sgnWarn = () => '知道它的人就能打开你的页面，别告诉别人，也别发到群里。';
// 弹框开着、切到别的页面设好了再回来：这边的框自己收掉，免得又设一次
document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible' || !document.querySelector('#sgn-mf[data-ask]') || mroot.dataset.dirty || sgnSave.busy) return;
  if (await sgnLoad() && !SGN.me.tip && !sgnSave.busy && document.querySelector('#sgn-mf[data-ask]')) closeModal(); });
const sgnRule = n => `至少 ${n || 6} 个字；用了自己名字的，后面再加 4 个以上的数字或字母。`;
const sgnWho = p => p.role === 'parent' ? `${stu(p.student_id).name}的家长` : p.name;
function sgnModal(ask){
  const m = SGN.me || {}, cur = m.login || '';
  SGN.edit = ''; SGN.win++; sgnAsk.done = true;   // 自己点开过的，也不再自动弹
  openModal(`${mHead(ask ? '要不要设一个登录名？' : cur ? '换一个登录名' : '设一个登录名')}<form id="sgn-mf" class="sgn-m" ${ask ? 'data-ask' : ''} novalidate autocomplete="off">
    <p>${ask || !cur ? `设好以后，打开 <b>${esc(sgnHost())}</b> 输入它就能进，不用再找链接。原来的链接照样能用。` : `现在是 <b>${esc(cur)}</b>。换了以后，旧的马上打不开；已经打开过的手机、电脑不受影响。`}</p>
    <label class="field" for="sgn-n"><span>${cur ? '新的登录名' : '登录名'}</span><input id="sgn-n" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40" value="${cur ? '' : esc(m.sug || '')}" aria-describedby="sgn-me sgn-rule"></label>
    <p class="sgn-err" id="sgn-me" role="alert" hidden></p>
    <p class="muted xs" id="sgn-rule">${!cur && m.sug ? '先替你想好了一个，可以改成自己好记的。' : ''}${sgnRule(m.min)}<br>${sgnWarn()}</p>
    <div class="sgn-acts">${ask ? '<button type="button" class="sgn-never" data-act="sgn-never">不再显示此窗口</button>' : ''}<button type="button" class="btn" data-act="sgn-close">${ask ? '这次先不设' : '取消'}</button><button type="submit" class="btn pri">${cur ? '换好' : '设好'}</button></div></form>`);
}
// 教务改学生、家长的
function sgnAdmModal(pid){
  const p = (DB.people || []).find(x => x.id === pid), g = p && SIGN[p.key]; if (!p || !g) return;
  SGN.edit = pid; SGN.was = g.login || ''; SGN.win++;
  openModal(`${mHead(`${esc(sgnWho(p))} · 登录名`)}<form id="sgn-mf" class="sgn-m" novalidate autocomplete="off">
    <p>现在是 <b>${esc(g.login || '')}</b>。换了以后，旧的马上打不开；已经打开过的手机、电脑不受影响。</p>
    <label class="field" for="sgn-n"><span>新的登录名</span><input id="sgn-n" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40" aria-describedby="sgn-me sgn-rule"></label>
    <p class="sgn-err" id="sgn-me" role="alert" hidden></p>
    <p class="muted xs" id="sgn-rule">${sgnRule(6)}</p>
    <div class="sgn-acts"><button type="button" class="btn" data-act="sgn-auto">系统重新配一个</button><button type="submit" class="btn pri">换好</button></div></form>`);
}
async function sgnSave(auto){
  const i = document.getElementById('sgn-n'); if (!i) return; if (sgnSave.busy) { toast('上一个还在保存，请稍等一下再点', true); return; }
  const s = i.value.trim(), pid = SGN.edit, win = SGN.win, p = pid && (DB.people || []).find(x => x.id === pid), who = p ? sgnWho(p) : ''; if (!s && !auto) { sgnErr('sgn-me', '请先写一个登录名'); i.focus(); return; }
  sgnSave.busy = true; const bs = [...document.querySelectorAll('#sgn-mf button')]; bs.forEach(b => { b.disabled = true; });
  let r, lost = false; try { r = await (pid ? rpc('admin_login_set', {pid, s: auto ? '' : s, was: SGN.was}) : rpc('login_set', {s})); } catch(e) { lost = true; r = {ok: false, msg: sgnNet(e && e.message)}; }
  sgnSave.busy = false; bs.forEach(b => { b.disabled = false; });
  const open = SGN.win === win && bs[0] && document.contains(bs[0]);   // 等结果的时候窗口关掉了、换成别人的了：只在下面提示一句，不动现在开着的窗口
  if (p && SIGN[p.key] && (lost || (r && r.state === 'old'))) {   // 没收到回话（其实可能存上了）、或者别处刚换过：先不让复制，重新读一遍
    SIGN[p.key] = {...SIGN[p.key], login: lost ? null : r.login, lost}; if (open && !lost) SGN.was = r.login;
    load().then(() => { if (DB && !S.dirtyMain) render(); if (SGN.win === win && SIGN[p.key]) SGN.was = SIGN[p.key].login || ''; }, () => { if (DB && !S.dirtyMain) render(); });
  }
  if (!r || !r.ok) { const m = (r && r.msg) || '没存上，请再试一次'; if (open) sgnErr('sgn-me', m); else toast(`${who ? who + '的' : ''}登录名没换成：${m}`, true, 6000); return; }
  if (!pid && SGN.me) { SGN.me.login = r.login; SGN.me.tip = false; }
  if (p && SIGN[p.key]) SIGN[p.key] = {...SIGN[p.key], login: r.login, hot: false};   // 名单没刷新出来时，也不会再复制到旧的
  if (open) sgnDone(r.login, p); else toast(`${who ? who + '的' : ''}登录名已经换成 ${r.login}`, false, 6000);
  sgnFill();
  if (isTop()) { try { await load(); } catch(e) {} if (DB && !S.dirtyMain) render(); }   // 「链接与备份」页上的也换成新的
}
function sgnDone(login, p){
  openModal(`${mHead(p ? `${esc(sgnWho(p))} · 登录名` : '登录名')}<div class="sgn-m"><p class="sgn-big">${esc(login)}</p>
    <p>${p ? `这是${esc(sgnWho(p))}的新登录名，复制好发过去就行。` : `下次打开 <b>${esc(sgnHost())}</b>，输入它就能进。这台设备已经记住你了，平时不用输。`}</p>
    <div class="sgn-acts"><button type="button" class="btn" data-act="sgn-copy" data-v="${esc(login)}" ${p ? '' : 'data-self="1"'}>复制网址和登录名</button><button type="button" class="btn pri" data-act="sgn-close">好了</button></div></div>`);
}

/* ───────── 「我的」里的卡片、教务左下角的入口 ───────── */
const sgnCardIn = () => { const m = SGN.me; return !m || !m.can ? '' : `<b>我的登录名</b>${m.login ? `<div class="sgn-big">${esc(m.login)}</div>` : '<div class="muted small">还没设</div>'}
  <div class="muted xs">${m.login ? `换手机、换电脑时，打开 ${esc(sgnHost())} 输入它就能进。` : `设好以后，打开 ${esc(sgnHost())} 输入它就能进，不用再找链接。`}<br>${sgnWarn()}</div>
  <div class="row"><button type="button" class="btn sm" data-act="sgn-open">${m.login ? '换一个' : '设一个'}</button></div>`; };
const sgnShow = () => !!(SGN.me && SGN.me.can);
const sgnCard = () => { if (PEEK || ME().owner) return '';
  if (SGN.at && Date.now() - SGN.at > 30000) { SGN.at = Date.now(); setTimeout(sgnLoad); }   // 教务可能刚给换过：重新看到这张卡时读一次新的
  return `<section class="card sgn-card" ${sgnShow() ? '' : 'hidden'}>${sgnCardIn()}</section>`; };
const sgnFill = () => { document.querySelectorAll('.sgn-card').forEach(c => { const h = sgnCardIn(); c.innerHTML = h; c.hidden = !h; }); document.querySelectorAll('.sgn-lk').forEach(b => { b.hidden = !sgnShow(); }); };
const sgnLink = cls => PEEK || ME().owner ? '' : `<button type="button" class="${cls} sgn-lk" data-act="sgn-open" ${sgnShow() ? '' : 'hidden'}>登录名</button>`;

/* ───────── 「链接与备份」：一条链接上面的登录名那一行 ───────── */
function sgnRow(p){
  const g = SIGN[p.key]; if (!g || !('on' in g) || !p.active) return '';   // 数据库还没加第 87 步：不显示
  const L = '<span class="muted xs">登录名</span>';
  if (g.lost) return `<div class="sgn-r">${L}<span class="small">没读出来，刷新一下页面再看</span></div>`;
  if (['student', 'parent'].includes(p.role)) return g.login ? `<div class="sgn-r">${L}<b>${esc(g.login)}</b><button type="button" class="btn sm" data-act="sgn-copy" data-v="${esc(g.login)}">复制</button>${PEEK ? '' : `<button type="button" class="btn sm" data-act="sgn-adm" data-v="${p.id}">改</button>`}</div>${g.hot ? '<div class="xs"><span class="tag warn">输错太多次，先用链接，或者点「改」换一个</span></div>' : ''}` : '';
  if (p.id === ME().id && !PEEK) return ME().owner ? '' : `<div class="sgn-r">${L}${g.login ? `<b>${esc(g.login)}</b>` : '<span class="small">还没设</span>'}<button type="button" class="btn sm" data-act="sgn-open">${g.login ? '换一个' : '设一个'}</button></div>`;
  if (p.owner) return '';
  return `<div class="sgn-r">${L}${ownerUI() && g.login ? `<b>${esc(g.login)}</b>` : `<span class="small">${g.on ? '本人设好了' : '还没设'}</span>`}</div>`;
}

document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a || !a.dataset.act.startsWith('sgn-')) return;
  const v = a.dataset.v || '';
  switch (a.dataset.act) {
    case 'sgn-page': location.href = location.pathname + '?login'; break;
    case 'sgn-close': closeModal(); break;
    case 'sgn-copy': copyText(sgnCopyTxt(v), a.dataset.self ? '复制好了，自己存着就行，别发给别人' : '网址和登录名都复制好了，粘到微信里发给本人就行'); break;
    case 'sgn-open': if (!(await sgnLoad())) { toast('网络不太稳定，没读出来，请稍后再试', true); break; } if (SGN.me.can) sgnModal(false); break;
    case 'sgn-adm': sgnAdmModal(v); break;
    case 'sgn-auto': sgnSave(true); break;
    case 'sgn-never': { a.disabled = true; const w = SGN.win;
      try { await rpc('login_tip_off'); if (SGN.me) SGN.me.tip = false; if (SGN.win === w) closeModal(); toast(`以后不弹了。想设的话，在${ME().role === 'admin' ? (document.body.classList.contains('v2') ? '左下角「登录名」（手机在「更多」）' : '最上面「登录名」') : ME().role === 'grader' ? '最上面「登录名」' : '「我的」'}里`, false, 5000); }
      catch(err) { a.disabled = false; toast(sgnNet(err && err.message), true); } break; }
  }
});
