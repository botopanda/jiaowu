/* ══════════════════════════════════════════════════════════════
   院校库：按学生情况找（AI 帮你初筛）　2026-12-02　（数据库第 77 步 ＋ Supabase 小程序 plan-draft 的 match_parse / match_judge）
   · 教务把学生的情况写成一段话 → AI 整理成条件（不带任何院校资料）
   · 网页用院校库现成的筛选，在目录里挑出还有轮次没截止的候选专业（明说不要的方向去掉；点名的学校库里没录会写明）
   · 候选超过 40 个：先把全部候选（最多 400 个）的编号发给小程序「粗看」——AI 只看学历、日语、EJU、英语这几条硬性要求，
     挑出看起来够条件的、说不准的（2026-12-02 第二版加的，数据库第 78 步 match_ai_lite）；再从里面拿最多 40 个去细看（每所学校先拿 4 个）
   · 细看：把候选专业的编号发给小程序，数据库按编号取完整资料，AI 对着要求逐个分「能考 / 要确认 / 不符合」，写一句理由、摘一句原文
   学校、日期都来自院校库；AI 只负责理解和判断，不会自己报学校。只有教务能用；「打开看看」里不能用。
   ══════════════════════════════════════════════════════════════ */
const AIM = {draft: '', more: '', text: '', busy: '', on: false, cond: null, cand: [], candAt: '', loose: false, total: 0, dead: 0, yearMiss: '', schMiss: [], schIn: [], stop: '', scr: null, skipped: 0, res: null, tab: '', err: '', failAt: ''};
const AIM_MAX = 40, AIM_SCREEN = 400, AIM_PER = 4;   // 一次细看最多几个专业；候选超过 40 个时先粗看，最多粗看几个；细看的名额里每所学校先拿几个
const AIM_V = {ok: ['能考', 'aim-ok'], ask: ['要确认', 'aim-mid'], no: ['不符合', 'aim-no']};
const aimPeek = () => typeof PEEK !== 'undefined' && PEEK;
const aimAt = () => `${typeof PROG_GEN !== 'undefined' ? PROG_GEN : 0}|${TODAY}`;   // 手里的院校库是哪一版、今天是哪天：变了的话，上次挑的候选不再接着用

async function aimCall(body){
  let r; const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 170000);   // 最多等不到 3 分钟（小程序自己的时限也差不多）
  try { r = await fetch(`${SB_URL}/functions/v1/plan-draft`, {method: 'POST', headers: {'Content-Type': 'application/json', apikey: SB_KEY}, body: JSON.stringify({k: KEY, ...body}), signal: ac.signal}); }
  catch (e) { clearTimeout(timer); throw new Error(ac.signal.aborted ? 'AI 等了快 3 分钟还没回来，这次先停了。可以把条件写细一点（候选少一些）再试' : '网络不太稳定，没连上，请稍后再试'); }
  let j = null; try { j = await r.json(); } catch (e) { j = null; } finally { clearTimeout(timer); }   // 计时一直管到内容读完
  if (!r.ok) throw Object.assign(new Error((j && j.error) || 'AI 这会儿没连上，请稍后再试'), {status: r.status});
  const whole = j && (body.kind === 'match_parse' ? j.cond && typeof j.cond === 'object' : body.kind === 'match_screen' ? Array.isArray(j.good) && Array.isArray(j.maybe) && Array.isArray(j.no) : Array.isArray(j.results));
  if (!whole) throw new Error('AI 回来的内容不完整，请再试一次');   // 内容读坏了：不当成「没有条件」「没有结果」
  return j;
}

/* ───────── 按 AI 整理出来的条件，在院校库目录里挑候选 ───────── */
// 这位学生能考、而且还没截止的轮次里，出愿截止最近的那一天（没有这样的轮次＝''）
function aimDue(p, visa, intake){   // intake＝学生要的入学时期：明确写着别的月份入学的那一轮不算（哪边没写都先算上）
  const rs = (p.rounds || []).filter(r => visaOk(r, visa) && !roundOver(r) && (!intake || !roundIntake(p, r) || roundIntake(p, r) === intake));
  if (!rs.length) return '';
  return rs.map(r => r.apply_end || '9998-12-31').sort()[0];
}
// 2026-12-05 第三版：AI 理解时另外写出「要学的细分专业」（majors）、明说也可以的「相近的」（near）、拿去对名字的搜索词（major_words）。
//   有细分专业时不再按艺术大类挑（大类太粗：「影像电影」115 个专业里写真只有 7 个），而是：
//   对口＝「方向」里有要学的细分专业，或者学部学科名里有搜索词；相近＝「方向」里有相近的；
//   opt.wide（结果页上点「也看看同一大类的其他方向」）：再加上同一大类里的其他艺术专业。都不沾的不要
// 2026-12-06：文科、理科的专业也标了细分方向（法学、经营学、机械、看护……）：要学的专业也可以是这些，对口、相近一样按「方向」认；
//   放宽时的「同一大类」＝文理的 8 大类（经济学 → 社会科学）
const AIM_TIER = {1: '对口', 2: '相近', 3: '同一大类的其他方向'};
// 没标细分方向的专业按名字对的词：指定了想教哪一科时，那一科本身（数学）和「学校教育」都不拿去对——名字里有「数学」不等于培养数学老师，
//   名字里有「学校教育」也不知道教哪一科；要靠「数学教育」这种两样都说了的词（任务64 中、任务65 中、任务66 中）
const dirHayOf = p => p._xh || (p._xh = fz([p.faculty, p.dept, p.field].join(' ')));   // 学部、学科名和方向（「不要」按名字去掉时对它）
const AIM_WIDE = ['デザイン', 'メディア', '芸術', 'アート', 'art', 'design', 'media', '设计', '設計', '艺术', '藝術', '媒体', '情報', '信息', '映像', '影像'].map(fz);
const aimWordsOk = ws => [...new Set(ws)].filter(w => fz(w).length >= 2 && !AIM_WIDE.includes(fz(w)));
// 名字看起来是培养老师的（教育、教員、師範、養成……）：指定了想教哪一科时，名字里还得有那一科，才算对口（「教員養成・国語専修」不算数学老师的对口）（任务67 高 1）
const AIM_TEACH_RE = /教育|教員|教员|教職|教职|師範|师范|養成|养成/;
const AIM_TEACH_NO = /教員|教员|教職|教职|師範|师范|学校教育/;   // 「不要师范」时、没标细分方向的按名字去掉的（比上面窄：「教育学科」「人間教育」、单独的「養成」都不算）
const aimNameWords = (ws, teach) => teach.length ? ws.filter(w => fz(w) !== fz('学校教育') && !teach.some(t => fz(t) === fz(w)) && !AIM_TEACH_RE.test(w)) : ws;
const AIM_WL_ALIAS = Object.fromEntries([['师范', '学校教育'], ['師範', '学校教育'], ['教员养成', '学校教育'], ['教員養成', '学校教育'], ['教师培养', '学校教育']].map(([a, b]) => [fz(a), b]));   // 「不要师范」＝不要学校教育
// 要学的专业写成一句：想当老师、说了教哪一科的，写成「学校教育（想教：数学）」
const aimMajTxt = (c, k = 'majors') => { const a = v => (Array.isArray(v) ? v : []).map(String).filter(Boolean), t = a(c.teach), add = k === 'majors' && t.length && !a(c.majors).includes('学校教育') && !a(c.near).includes('学校教育');
  return [...a(c[k]), ...(add ? ['学校教育'] : [])].map(m => m === '学校教育' && t.length ? `学校教育（想教：${t.join('、')}）` : m).join('、'); };
function aimPick(c, opt = {}){
  const years = pfOpts('year').map(String), yr = c.year && years.includes(String(c.year)) ? String(c.year) : '';   // 院校库里没有这个年度的资料：不按年度卡（不然一个都出不来），结果页上会写明
  const arr = v => (Array.isArray(v) ? v : []).map(x => String(x || '').trim()).filter(Boolean);
  const majors = arr(c.majors).filter(x => MAJOR_SUBS.includes(x)), near = arr(c.near).filter(x => MAJOR_SUBS.includes(x) && !majors.includes(x));
  const mWords = aimWordsOk(arr(c.major_words).concat(majors));   // 宽泛的词统一写法以后再挡（任务54 高 2）
  // 有细分专业时：不按艺术大类筛；考的是艺术的也不先按「艺术」卡（明说要学 / 可以接受的方向，考文科的也该进来；对不对口看细分方向，能不能考留给细看）
  const f = {track: majors.length && c.track === '艺术' ? '' : c.track || '', art: c.track === '艺术' && !majors.length ? (c.art || '') : '', level: c.level || '', year: yr, visa: c.visa || '', school_type: c.school_type || ''};
  // 想当某一科老师：小程序另外写出「想教哪一科」（teach，2026-12-06）。这时「学校教育」要和那一科一起标了才算对口——只标学校教育的（教别的科）、只标数学的（不培养老师）都不算；
  //   别的要学的专业照旧标了任一个就算（「师范或心理学都想报」两边都要）（任务63 高 1、任务64 高 1）
  const teach = arr(c.teach).filter(x => WL_SUBS.includes(x)).slice(0, 3);
  if (teach.length && !majors.includes('学校教育') && !near.includes('学校教育')) majors.push('学校教育');   // 写了想教哪一科、两边都漏了学校教育：补进要学的；「也考虑当老师」（学校教育在相近里）就留在相近（任务65 高 2）
  const hitIn = (ws, sub) => ws.some(m => sub.includes(m) && (m !== '学校教育' || !teach.length || sub.some(x => teach.includes(x)))), hitMaj = sub => hitIn(majors, sub);
  const subOf = p => pfVals(p, 'field').filter(x => MAJOR_SUBS.includes(x)), mine = p => majors.length > 0 && hitMaj(subOf(p));
  const mineArt = p => isArt(p) && subOf(p).some(x => majors.includes(x) && ART_SUBS.includes(x));   // 艺术专业、命中的又是艺术的要学专业（写真、空间设计……）才豁免；信息技术、媒体传播、建筑两边都有，不是艺术专业的不豁免（任务66 高）
  const regs = arr(c.regions), kws = arr(c.keywords), schs = arr(c.schools), it = c.intake || '';
  const kwHit = p => kws.filter(w => fzHit(w, progHay(p))).length;
  let list = progMatch(f);
  // 地区按都道府县对（「京都」不能把「东京都」也算进来）：两边都认得出是哪个都道府县就比是不是同一个，认不出来才看字面
  const pref = typeof v2PrefNo === 'function' ? v2PrefNo : () => -1;
  const regHit = (p, w) => { const a = pref(p.region), b = pref(w); return a >= 0 && b >= 0 ? a === b : fz(p.region || '').includes(fz(w)); };
  if (regs.length) list = list.filter(p => regs.some(w => regHit(p, w)));
  const nameHay = p => p._nh || (p._nh = fz([p.school, pv(p, 'school_cn'), pv(p, 'school_en')].join(' ')) + ' ' + fzAliases(p.school));   // 点名的学校只对校名（中文名、英文名、简称），不对学部、备注
  // 点名的学校：先看院校库里找不找得到这所学校（对整个院校库看，不是对筛完剩下的看）。找得到的才拿来筛；找不到的记下来，结果页上写明
  const schIn = schs.filter(w => (PROG || []).some(p => fzHit(w, nameHay(p)))), schMiss = schs.filter(w => !schIn.includes(w));
  if (schIn.length) list = list.filter(p => schIn.some(w => fzHit(w, nameHay(p))));
  // 明说不要的。艺术里的某一类（音乐、表演……）整类去掉；写成词的：正好是某一类艺术方向的叫法（「音乐」「动漫」）也按整类去掉，
  // 像学校名字的（带「大学」「学院」……）只对校名，其余只对学部学科名和方向（不对校名——「不要建筑」不该把「某某建筑大学」的别的专业去掉）；一个字的词不用（太容易误伤）
  const artNo = arr(c.art_no).filter(k => ART_CATS.some(a => a[0] === k)), notSch = [], notDir = [], notSub = [], notWl = [], notWlName = []; let notTeach = false;
  // 不要的词（有没有指定细分专业都一样）：细分方向（含同义的叫法）按标签去掉；整个大类的说法才按大类去掉；更窄的词（油画、陶艺……）按学科名、方向去掉（任务56、58）
  // 文理的细分方向（学校教育、经济学……；师范＝学校教育）：标了它的专业一律去掉，要学的专业也沾了它的也去掉（「想学数学、不要师范」不要数学教育専修）；
  //   要先认出来，不然「学校教育」带「学校」两个字会被当成校名（任务64 高 2）
  arr(c.not_words).forEach(w => { const ww = AIM_WL_ALIAS[fz(w)] || w; if (WL_SUBS.includes(ww) && !ART_SUBS.includes(ww)) { notWl.push(ww); if (ww === '学校教育') notTeach = true; if (fz(w).length >= 2) notWlName.push(...artNarrowWords(w).map(fz).filter(x => x.length >= 2)); return; }
    const sw = artSubOfWord(w); if (sw) { notSub.push(sw); return; } const k = artCatOfLabel(w); if (k && ART_CATS.some(a => a[0] === k) && (ART_CAT_WORDS.some(x => fz(x) === fz(w)) || ART_CATS.some(a => fz(a[1]) === fz(w)))) { if (!artNo.includes(k)) artNo.push(k); } else if (fz(w).length >= 2) (/大学|大學|学院|學院|学園|学园|学校|短大/.test(w) ? notSch : notDir).push(...artNarrowWords(w).map(fz).filter(x => x.length >= 2)); });
  if (artNo.length) list = list.filter(p => mine(p) || !(isArt(p) && artCats(p).some(k => artNo.includes(k))));
  if (notSub.length) list = list.filter(p => mineArt(p) || !subOf(p).some(x => notSub.includes(x)));   // 「想学写真、不要电影」：标了写真、电影的照旧留着；文理的要学专业不这样豁免（任务65 高 1）
  // 标了细分方向的只看标签（「教育支援専門職養成課程」标了心理学的不算师范）；没标的（方向还是旧写法）才按名字：词本身、师范的说法（任务67 高 2、任务68 高）
  if (notWl.length) list = list.filter(p => { const sub = subOf(p); return sub.length ? !sub.some(x => notWl.includes(x)) : !notWlName.some(w => dirHayOf(p).includes(w)) && !(notTeach && AIM_TEACH_NO.test((p.faculty || '') + ' ' + (p.dept || ''))); });
  const dirHay = dirHayOf;
  if (notSch.length) list = list.filter(p => !notSch.some(w => nameHay(p).includes(w)));
  if (notDir.length) list = list.filter(p => !notDir.some(w => dirHay(p).includes(w)));
  if (kws.length && !f.art && !majors.length) list = list.filter(p => kwHit(p) > 0);   // 没分出大类的时候，方向的词当成必须沾一个；分了大类的只拿来排前后
  let tierOf = null, wideOk = false;
  if (majors.length) {
    const cats = new Set(majors.flatMap(artSubCats)), wcats = new Set(majors.flatMap(wlCatsOfWord)), deptHay = p => p._dh || (p._dh = fz(p.dept || p.faculty || ''));
    const wlM = majors.some(x => WL_SUBS.includes(x)), nWords = aimNameWords(mWords, teach);   // 没标细分方向的按名字对：想教的那一科本身（数学）不拿去对——名字里有「数学」不等于培养数学老师（任务64 中、任务65 中）   // 要学的里有文理的方向：没标细分方向的专业按名字对的时候，不只看艺术专业
    wideOk = cats.size > 0 || wcats.size > 0;
    const tierOne = p => { const sub = subOf(p);
      if (sub.length) { if (hitMaj(sub)) return 1; if (hitIn(near, sub)) return 2; }
      else if (wlM || isArt(p)) {   // 没标细分方向的按名字对
        if (teach.length && AIM_TEACH_RE.test(p.dept || p.faculty || '') && teach.some(t => deptHay(p).includes(fz(t)))) { if (majors.includes('学校教育')) return 1; if (near.includes('学校教育')) return 2; }   // 像培养老师的、名字里有想教的那一科：学校教育在哪一层就算哪一层
        if (nWords.some(w => deptHay(p).includes(fz(w)))) return 1; }   // 其他的按名字对（想教的那一科本身、学校教育不拿去对，见 aimNameWords）
      if (opt.wide && wideOk && ((isArt(p) && artCats(p).some(k => cats.has(k)) && pfVals(p, 'field').some(artTok)) || wlCats(p).some(k => wcats.has(k)))) return 3;
      return 0; };
    tierOf = new Map(); list = list.filter(p => { const v = tierOne(p); if (v) tierOf.set(p.id, v); return v > 0; });
  }
  const total = list.length, live = list.filter(p => aimDue(p, f.visa, it));
  live.sort((a, b) => (tierOf ? tierOf.get(a.id) - tierOf.get(b.id) : 0) || (kwHit(b) - kwHit(a)) || aimDue(a, f.visa, it).localeCompare(aimDue(b, f.visa, it)) || progCmpAll(a, b));
  const tierN = tierOf ? [1, 2, 3].map(t => live.filter(p => tierOf.get(p.id) === t).length) : null;
  return {f, total, dead: total - live.length, live, yearMiss: c.year && !yr ? String(c.year) : '', schMiss, schIn, tierOf, tierN, majors, near, wideOk};
}
// 从排好的一串里拿前 n 个：每所学校先最多拿 AIM_PER 个（不让专业多的两三所学校把名额占满），不够再按原来的先后补。
// cnt＝各学校已经拿了几个（「够条件」「说不准」两批接着数，同一所学校不会两批各占 4 个）
function aimSpreadT(groups, n, tier){   // groups：先后几组（够条件的、说不准的）；tier：专业编号 → 第几层（没分层就当一层）
  const cnt = new Map(), lv = tier ? [1, 2, 3] : [0], out = [];
  lv.forEach(t => groups.forEach(g => { out.push(...aimSpread(g.filter(p => !tier || tier[p.id] === t), n - out.length, cnt)); }));
  return out.slice(0, n);
}
function aimSpread(list, n, cnt = new Map()){
  const first = [], rest = [];
  list.forEach(p => { const k = cnt.get(p.school) || 0; cnt.set(p.school, k + 1); (k < AIM_PER ? first : rest).push(p); });
  return first.concat(rest).slice(0, Math.max(0, n));
}

/* ───────── 跑一次 ───────── */
// reuse＝条件已经整理好了，不再重做「理解」那一步（上一次是「细看」没成；或者点了「不限这所学校接着找」）；opt.loose＝点名的学校一所都没找到，不按学校筛了
async function aimRun(text, reuse, opt = {}){
  text = String(text || '').trim();
  if (AIM.busy) return;
  if (aimPeek()) { toast('现在是「打开看看」，只能看，不能用 AI 找学校', true); return; }
  if (text.length < 6) { toast('请把学生的情况写具体一点：想学什么、考学部还是大学院、哪年入学、有没有留学签证、日语成绩', true); return; }
  if (text.length > 3000) { toast(`这段话太长了（${text.length} 字，最多 3000 字）。请删掉和报考无关的内容再找`, true, 7000); return; }
  const keep = reuse && AIM.cond && AIM.text === text ? AIM.cond : null;
  const loose = !!keep && (!!opt.loose || AIM.loose);   // 这一次查找里点过「不限这所学校」：一直算数，到重新写一段话为止
  const wide = !!keep && (!!opt.wide || AIM.wide);   // 点过「也看看同一大类的其他方向」：同上
  // 细看那一步没成、再试：候选和粗看的结果都还在，不重做——前提是院校库还是那一版、还是同一天（不然重新挑）
  const kept = keep && !opt.loose && !opt.wide && AIM.cand.length && AIM.candAt === aimAt() ? {cand: AIM.cand, candAt: AIM.candAt, total: AIM.total, dead: AIM.dead, yearMiss: AIM.yearMiss, schMiss: AIM.schMiss, schIn: AIM.schIn, scr: AIM.scr, tier: AIM.tier, tierN: AIM.tierN, wideOk: AIM.wideOk} : null;
  Object.assign(AIM, {text, on: true, busy: keep ? (kept ? 'judge' : 'pick') : 'parse', err: '', failAt: '', cond: keep, cand: [], candAt: '', loose, wide, tier: null, tierN: null, wideOk: false, total: 0, dead: 0, yearMiss: '', schMiss: [], schIn: [], stop: '', scr: null, skipped: 0, res: null, tab: '', more: ''}, kept || {});
  render(); window.scrollTo(0, 0);
  try {
    if (!PROG) await progLoad();
    if (!keep) { AIM.failAt = 'parse'; const a = await aimCall({kind: 'match_parse', text}); AIM.cond = a.cond || {}; }
    if (!kept) {
      const at = aimAt(), pick = aimPick(AIM.cond, {wide: AIM.wide});
      Object.assign(AIM, {total: pick.live.length, dead: pick.dead, yearMiss: pick.yearMiss, schMiss: pick.schMiss, schIn: pick.schIn,
        tier: pick.tierOf ? Object.fromEntries(pick.tierOf) : null, tierN: pick.tierN, wideOk: pick.wideOk});
      // 点名的学校一所都没找到：先停下说清楚，不自己扩大到整个院校库去找（那样既花次数、又答非所问）；要接着找，点「不限这所学校」
      if (pick.schMiss.length && !pick.schIn.length && !loose) { AIM.stop = 'miss'; AIM.busy = ''; AIM.failAt = ''; if (S.page === 'schools') render(); return; }
      let cand = pick.live.slice(0, AIM_MAX);
      if (pick.live.length > AIM_MAX) {   // 候选多：先让 AI 粗看全部候选的硬性要求，把看起来够条件的、说不准的排到前面，再细看
        const pool = pick.live.slice(0, AIM_SCREEN);
        AIM.busy = 'screen'; AIM.failAt = 'screen'; AIM.scr = {n: pool.length, over: pick.live.length - pool.length}; if (S.page === 'schools') render();
        try {
          const s = await aimCall({kind: 'match_screen', cond: AIM.cond, ids: pool.map(p => p.id)});
          // 只有小程序明确说「明显不够」（带着卡在哪一条）的才放到后面；其余没提到的一律算「说不准」，不丢
          const good = new Set(s.good), why = new Map((s.no || []).filter(x => x && x.id && !good.has(x.id)).map(x => [x.id, String(x.why || '')]));
          const g = pool.filter(p => good.has(p.id)), out = pool.filter(p => !good.has(p.id) && why.has(p.id)), m = pool.filter(p => !good.has(p.id) && !why.has(p.id)), drop = new Map();
          Object.assign(AIM.scr, {good: g.length, maybe: m.length, no: out.length, unseen: +s.skipped || 0});
          cand = aimSpreadT([g, m], AIM_MAX, AIM.tier);   // 对口的先拿；同一层里够条件的在前
          if (!cand.length) { cand = aimSpreadT([pool], AIM_MAX, AIM.tier); AIM.scr.none = true; }   // 粗看下来一个够条件的都没有：还是细看前 40 个，看看是卡在哪一条
          // 「明显不够」里最后真的没去细看的那些：按学校合成一行（几个专业、卡在哪几条），结果页最下面可以点开看
          const sent = new Set(cand.map(p => p.id));
          out.filter(p => !sent.has(p.id)).forEach(p => { const d = drop.get(p.school) || {school: p.school, whys: [], n: 0}; d.n++; if (!d.whys.includes(why.get(p.id))) d.whys.push(why.get(p.id)); drop.set(p.school, d); });
          AIM.scr.drop = [...drop.values()]; AIM.scr.dropN = AIM.scr.drop.reduce((a, d) => a + d.n, 0);
        } catch (e) {
          if (e && (e.status === 403 || (e.status === 429 && /整个系统/.test(e.message || '')))) throw e;   // 没有权限、整个系统今天的次数用完了：后面的细看也做不了，直接停
          AIM.scr.fail = (e && e.message) || '没连上'; cand = aimSpreadT([pool], AIM_MAX, AIM.tier);   // 别的原因粗看没成：不停下，照原来的办法细看排在前面的 40 个，结果页上写明
        }
      }
      AIM.cand = cand; AIM.candAt = at;
    }
    if (AIM.cand.length) {
      AIM.busy = 'judge'; AIM.failAt = 'judge'; if (S.page === 'schools') render();
      const b = await aimCall({kind: 'match_judge', cond: AIM.cond, ids: AIM.cand.map(p => p.id)});   // 只发整理好的要点和专业编号，不再发原话
      const ids = new Set(AIM.cand.map(p => p.id));
      AIM.res = (b.results || []).filter(r => ids.has(r.id) && AIM_V[r.verdict]);   // 只认刚才发出去的那几个专业
      AIM.skipped = +b.skipped || 0;
      AIM.tab = ['ok', 'ask', 'no'].find(v => AIM.res.some(r => r.verdict === v)) || 'ok';
    }
    AIM.failAt = '';
  } catch (e) { AIM.err = (e && e.message) || '出错了，请再试一次'; }
  AIM.busy = '';
  if (S.page === 'schools') render();
}

/* ───────── 搜索首页上的那个框 ───────── */
function aimBox(){
  if (typeof ME !== 'function' || ME().role !== 'admin') return '';
  return `<div class="aim-box"><h3>按学生情况找 <span class="aim-badge">AI 帮你初筛</span></h3>
    <p>把学生的情况写成一段话：想学什么、考学部还是大学院、哪年入学、有没有留学签证、日语和英语成绩。AI 在院校库里挑出能考的、要确认的。<b>请先删掉姓名、电话、微信号</b>（这段话会发给 AI）。</p>
    <textarea id="aim-text" class="aim-ta" placeholder="例：艺术生，想考动画方向的学部，2027 年 4 月入学。人在国内，没有留学签证，也不打算专门来日本考。日语 N2，EJU 日语 280，没有英语成绩。">${esc(AIM.draft)}</textarea>
    <div class="aim-row"><button type="button" class="btn pri" data-act="aim-go" ${aimPeek() ? 'disabled' : ''}>帮我找</button><span class="muted">要等一会儿（候选多的时候分「理解、粗看、细看」三步，可能两三分钟）· 学校和日期只来自院校库 · AI 的判断可能有错，报名前要核对</span></div></div>`;
}

/* ───────── 结果页 ───────── */
function aimChips(c){
  const visa = Object.fromEntries(VISA_SIT), arr = v => (Array.isArray(v) ? v : []).filter(Boolean), out = [], add = (l, v, q) => out.push(`<span class="aim-chip${q ? ' q' : ''}">${l}：<b>${esc(v)}</b></span>`);
  if (arr(c.majors).length || arr(c.teach).length) add('要学的专业', aimMajTxt(c));
  if (arr(c.near).length) add('相近的也可以', aimMajTxt(c, 'near'));
  const nw = aimNameWords(aimWordsOk(arr(c.major_words).map(String)), arr(c.teach)); if (nw.length) add('拿去对专业名字的词', nw.join('、'));   // 只写真的拿去对的（任务66 低）
  if (c.track) add('文理艺', c.track + (c.track === '艺术' && c.art && !arr(c.majors).length ? ' · ' + artLabel(c.art) : ''));
  if (arr(c.keywords).length) add('方向的词', arr(c.keywords).join('、'));
  const notWant = arr(c.art_no).filter(k => ART_CATS.some(a => a[0] === k)).map(artLabel).concat(arr(c.not_words));
  if (notWant.length) add('不要的', notWant.join('、'));
  if (c.level) add('类别', c.level);
  if (c.year || c.intake) add('入学', [c.year ? c.year + ' 年度' : '', c.intake].filter(Boolean).join(' '));
  if (c.visa) add('学生情况', String(visa[c.visa] || '').replace(/^学生情况：/, ''));
  if (c.jlpt) add('日语', c.jlpt === '没有' ? '没有成绩' : c.jlpt);
  if (c.eju_jp) add('EJU 日语', c.eju_jp === '没有' ? '没有成绩' : c.eju_jp);
  if (c.en) add('英语', c.en);
  if (arr(c.regions).length) add('地区', arr(c.regions).join('、'));
  if (c.school_type) add('学校类型', c.school_type);
  if (arr(c.schools).length) add('点名的学校', arr(c.schools).join('、'));
  if (c.other) add('其他', c.other);
  if (!c.visa) add('学生情况', '没说有没有留学签证，不按这一条筛', true);
  arr(c.unclear).forEach(u => add('要确认', u, true));
  return out.join('');
}
function aimItem(r){
  const p = (PROG || []).find(x => x.id === r.id) || AIM.cand.find(x => x.id === r.id); if (!p) return '';
  const v = AIM_V[r.verdict], rd = r.round_id ? (p.rounds || []).find(x => x.id === r.round_id) : null;   // 只显示小程序核对过的那一轮（这位学生还能报的）；没有就不显示
  const tag = rd ? `<span class="tag ${r.verdict === 'no' ? 'mute' : 'warn'}">${esc(rd.name)}${rd.apply_end ? ` · ${dS(rd.apply_end)} 截止${rd.apply_end >= TODAY ? `（还有 ${dBetween(TODAY, rd.apply_end)} 天）` : ''}` : rd.apply_start ? ` · ${dS(rd.apply_start)} 开始出愿` : ''}</span>` : '';
  return `<div class="aim-item"><div class="aim-top"><span class="aim-st ${v[1]}">${v[0]}</span><b>${esc(p.school)}</b><span>${esc(progName(p))}</span><span class="tag mute">${p.year}</span><span class="aim-due">${tag}</span></div>
    <div class="aim-why">${esc(r.reason || '')}</div>
    <div class="aim-src">${r.quote ? `院校库里写的：「${esc(r.quote)}」　` : ''}<button type="button" class="ps-link" data-act="aim-open" data-v="${p.id}">看这个专业的全部资料 ›</button></div></div>`;
}
function aimView(){
  const back = '<div class="ps-res aim-wrap"><button type="button" class="ps-link" data-act="aim-back">‹ 回到搜索首页</button></div>';
  const c = AIM.cond, res = AIM.res || [], n = v => res.filter(r => r.verdict === v).length;
  let body = `<div class="aim-ask"><small>你写的</small>${esc(AIM.text).replace(/\n/g, '<br>')}</div>`;
  if (c) body += `<div class="aim-und"><div class="lab">AI 是这样理解的（不对的话，在最下面补一句再找一次）</div><div class="aim-chips">${aimChips(c)}</div></div>`;
  // 点名的学校院校库里没找到：明说（不然会以为是 AI 没找到）
  const miss = AIM.schMiss || [], sc = AIM.scr, missName = `「${esc(miss.join('」「'))}」`;
  const missWhy = '可能还没录进院校库，也可能是校名的写法对不上（可以回搜索首页搜一下校名确认）';
  if (c && AIM.stop === 'miss') body += `<div class="aim-warn aim-miss">院校库里没找到${missName}这${miss.length > 1 ? '几' : ''}所学校——${missWhy}。所以这次没有往下找。　<button type="button" class="ps-link" data-act="aim-loose">不限${miss.length > 1 ? '这几所' : '这所'}学校，按其他条件接着找 ›</button></div>`;
  else if (c && AIM.busy !== 'parse' && miss.length) body += `<div class="aim-warn aim-miss">院校库里没找到${missName}——${missWhy}，所以结果里不会有${miss.length > 1 ? '它们' : '它'}。${(AIM.schIn || []).length ? `下面只看了点名的学校里找得到的：${esc(AIM.schIn.join('、'))}。` : `下面是不限${miss.length > 1 ? '这几所' : '这所'}学校、按其他条件找的。`}</div>`;
  // 粗看了哪些：超过 400 个的只看了前面的；资料太长放不下的没看（算在「说不准」里）
  const scope = sc ? `${sc.over ? `排在前面的 ${sc.n} 个` : '这些专业'}的硬性要求（学历、日语、EJU、英语）${sc.unseen ? `（其中 ${sc.unseen} 个资料太长没放进去，算在「说不准」里）` : ''}` : '';
  if (AIM.busy === 'parse') body += '<div class="aim-wait">① 正在理解学生的情况……</div>';
  else if (AIM.busy === 'pick') body += '<div class="aim-wait">正在院校库里挑候选……</div>';
  else if (AIM.busy === 'screen') body += `<div class="aim-wait">② 院校库里条件对得上、还有轮次没截止的专业有 ${AIM.total} 个。AI 先把${sc && sc.over ? `排在前面的 ${sc.n} 个` : '每一个'}的硬性要求（学历、日语、EJU、英语）粗看一遍，挑出够条件的……（大约半分钟到一分钟，请不要关掉这一页）</div>`;
  else if (AIM.busy === 'judge') body += `<div class="aim-wait">${sc ? '③' : '②'} ${sc && !sc.fail && !sc.none ? `粗看下来，看起来够条件的 ${sc.good} 个、说不准的 ${sc.maybe} 个。AI 正在细看其中 ${AIM.cand.length} 个专业的全部要求和轮次` : `院校库里挑出 ${AIM.cand.length} 个候选专业，AI 正在对着每个专业的要求看`}……（要等一会儿，候选多的时候可能一两分钟，请不要关掉这一页）</div>`;
  else if (AIM.err) body += `<div class="aim-wait aim-err">没找成：${esc(AIM.err)}　<button type="button" class="ps-link" data-act="aim-again">再试一次</button></div>`;
  else if (c && AIM.stop === 'miss') body += '';
  else if (c && !AIM.cand.length) body += aimTierSum() + `<div class="aim-wait">按上面这些条件，在院校库现有的资料里没有挑出候选${AIM.dead ? `（条件对得上的有 ${AIM.dead} 个，但这位学生能考的轮次都已经截止、或者还没填轮次）` : ''}${(AIM.schIn || []).length ? `（点名的 ${esc(AIM.schIn.join('、'))} 院校库里有，但和上面别的条件对不上，或者轮次都截止了）` : ''}。这不等于没有学校可报——可能是院校库还没录、或者条件理解得太窄。可以在下面补一句放宽一点，或者回搜索首页自己筛。</div>`;
  else if (AIM.res) {
    const how = !sc ? (AIM.total > AIM.cand.length ? `，这次先看了其中 ${AIM.cand.length} 个` : '')
      : sc.fail ? `。粗看那一步这次没成（${esc(sc.fail)}），所以只细看了排在前面的 ${AIM.cand.length} 个（每所学校先看 ${AIM_PER} 个专业，出愿截止近的在前）——够条件的学校可能没排进来，可以再找一次`
      : sc.none ? `。AI 先粗看了${scope}：<b>没有一个看起来够条件</b>。下面细看了排在前面的 ${AIM.cand.length} 个，可以看看是卡在哪一条${sc.dropN ? `；其余 ${sc.dropN} 个和原因在最下面` : ''}`
      : `。AI 先粗看了${scope}：看起来够条件 <b>${sc.good}</b> 个、说不准 <b>${sc.maybe}</b> 个、明显不够 <b>${sc.no}</b> 个。下面细看了前两类里的 ${AIM.cand.length} 个（够条件的在前，每所学校先看 ${AIM_PER} 个专业）${sc.good + sc.maybe > AIM.cand.length ? `；还有 ${sc.good + sc.maybe - AIM.cand.length} 个没排进这次的 ${AIM_MAX} 个名额，可以在下面补一句把范围缩小再找` : ''}`;
    // 粗看筛掉的：列出是哪些学校、卡在哪一条（AI 的粗看可能有错，这里能看到它丢了什么）
    const dropN = sc && !sc.fail ? (sc.drop || []) : [];
    const drop = dropN.length ? `<details class="aim-drop"><summary>粗看时放到后面、没有细看的 ${sc.dropN} 个专业（${dropN.length} 所学校）和原因 ›</summary>
      <div class="aim-droplist">${dropN.map(d => `<div><b>${esc(d.school)}</b>${d.n > 1 ? `（${d.n} 个专业）` : ''}：${esc(d.whys.join('；'))}</div>`).join('')}</div>
      <p>粗看只看了几条硬性要求，可能有看错的。觉得哪所学校不该在这里，在下面补一句「××大学呢」，AI 会单独细看它。</p></details>` : '';
    body += `<div class="aim-sum">院校库里条件对得上、而且还有轮次没截止的专业有 <b>${AIM.total}</b> 个${how}。${sc ? '细看的结果' : 'AI 对着每个专业的要求看了一遍'}${AIM.skipped ? `（有 ${AIM.skipped} 个资料太长没来得及看，放在「要确认」里）` : ''}：</div>
      ${AIM.yearMiss ? `<div class="aim-warn">院校库里没有 ${esc(AIM.yearMiss)} 年度的资料，下面是库里现有年度的，只能参考——所以都放在「要确认」里，每一条的理由里写着是哪个年度。</div>` : ''}
      <div class="aim-tabs">${['ok', 'ask', 'no'].map(v => `<button type="button" class="aim-tab ${AIM.tab === v ? 'on' : ''}" data-act="aim-tab" data-v="${v}">${AIM_V[v][0]}<span class="n">${n(v)}</span></button>`).join('')}</div>
      ${aimTierSum()}
      <div id="aim-list">${aimTierList(res.filter(r => r.verdict === AIM.tab)) || '<div class="aim-wait">这一类没有。</div>'}</div>${drop}`;
  }
  if (!AIM.busy && c) body += `<div class="aim-more"><input type="text" id="aim-more" value="${esc(AIM.more)}" placeholder="再补充一句，比如：只看东京的 / 下次 EJU 能考到 300 的话呢？" aria-label="再补充一句"><button type="button" class="btn pri sm" data-act="aim-more">再找一次</button></div>`;
  body += '<div class="aim-foot">这是 AI 做的初筛，可能有看错的地方：学校和日期来自院校库，理由是 AI 对着院校库里写的要求判断的，引的原文核对过确实出自那个专业。报名前请点开看全部资料，并以学校的募集要项为准。</div>';
  return back + `<div class="aim-wrap">${body}</div>`;
}

// 第三版：按「对口 / 相近 / 同一大类」分块列出来（没分层的照旧一列）
function aimTierName(t){
  const c = AIM.cond || {}, a = v => (Array.isArray(v) ? v : []).filter(Boolean).join('、');
  return t === 1 ? `对口（${esc(aimMajTxt(c))}）` : t === 2 ? `相近（${esc(aimMajTxt(c, 'near'))}）` : '同一大类的其他方向（放宽找的，专业不一定对口）';
}
function aimTierList(list){
  if (!AIM.tier) return list.map(aimItem).join('');
  return [1, 2, 3].map(t => { const g = list.filter(r => (AIM.tier[r.id] || 3) === t);
    return g.length ? `<div class="aim-tier"><b>${aimTierName(t)}</b><span class="n">${g.length} 个</span></div>${g.map(aimItem).join('')}` : ''; }).join('');
}
function aimTierSum(){   // 有细分专业时：写明对口、相近各有几个；还没放宽的，给一个「也看看同一大类的其他方向」
  if (!AIM.tier || !AIM.tierN) return '';
  const [a, b, w] = AIM.tierN, c = AIM.cond || {};
  const btn = AIM.wide || !AIM.wideOk ? '' : `　<button type="button" class="ps-link" data-act="aim-wide">也看看同一大类的其他方向 ›</button>`;
  return `<div class="aim-tiersum">按细分专业找：对口的 <b>${a}</b> 个${(c.near || []).length ? `、相近的 <b>${b}</b> 个` : ''}${AIM.wide ? `、同一大类的其他方向 <b>${w}</b> 个` : ''}（都是还有轮次没截止的）。${btn}</div>`;
}

/* ───────── 按钮 ───────── */
document.addEventListener('click', async e => {
  const a = e.target.closest && e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
  if (k === 'aim-go') { const t = document.getElementById('aim-text'); AIM.draft = t ? t.value : AIM.draft; aimRun(AIM.draft); }
  if (k === 'aim-again') aimRun(AIM.text, AIM.failAt === 'judge' || AIM.failAt === 'screen');   // 细看、粗看没成：条件已经有了，不重新理解（粗看没成的重新挑候选再粗看）   // 细看那一步没成：条件已经有了，只重做细看
  if (k === 'aim-loose') aimRun(AIM.text, true, {loose: true});
  if (k === 'aim-wide') aimRun(AIM.text, true, {wide: true});   // 条件不重新理解，挑候选时把同一大类的其他艺术专业也算上   // 点名的学校没找到：条件不重新理解，不按学校筛，接着找
  if (k === 'aim-more') { const m = String((document.getElementById('aim-more') || {}).value || '').trim(); if (!m) { toast('先写一句要补充的', true); return; } AIM.draft = AIM.text + '\n补充：' + m; aimRun(AIM.draft); }
  if (k === 'aim-back') { if (AIM.busy) { toast('AI 还在找，等它找完再回去', true); return; } AIM.on = false; render(); window.scrollTo(0, 0); }
  if (k === 'aim-tab') { AIM.tab = a.dataset.v; render(); }
  if (k === 'aim-open') {   // 弹一个窗口看这个专业的全部资料（结果页留在下面）
    const id = a.dataset.v, p = (PROG || []).find(x => x.id === id); if (!p) return;
    document.body.classList.add('busy');
    try { await progNeed([id], true); } catch (err) { toast('这个专业的资料没读出来：' + err.message, true); return; } finally { document.body.classList.remove('busy'); }
    const full = PFULL.get(id); if (!full) { toast('这个专业刚刚被删掉了', true); return; }
    openModal(`${mHead(esc(`${p.school}　${progName(p)}`))}<div class="pg-card aim-modal">${progBody(full)}</div>`, 'xl'); if (typeof resFill === 'function') resFill();   // 标题里的校名、专业名当成文字（不当成网页代码） if (typeof labelTables === 'function') labelTables();
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target && e.target.id === 'aim-more') { e.preventDefault(); document.querySelector('[data-act="aim-more"]')?.click(); } });
document.addEventListener('input', e => { if (e.target && e.target.id === 'aim-text') { AIM.draft = e.target.value; S.dirtyMain = false; } if (e.target && e.target.id === 'aim-more') { AIM.more = e.target.value; S.dirtyMain = false; } });   // 写的这段话记着（页面重画了还在）；不算「填了一半没保存」
