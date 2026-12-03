/* 🌱 غرس — memorization tracking + daily review plan (no DOM). Tested by tests/logic.test.js with node. */
(function (root) {
  'use strict';
  const Q = root.QD || (typeof require !== 'undefined' ? require('./quran.js') : null);

  const pad = n => String(n).padStart(2, '0');
  const dayStr = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, k) => { const d = parse(s); d.setDate(d.getDate() + k); return dayStr(d); };
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const KINDS = { task: { name: 'المطلوب حفظه', icon: '🎯', c: '#e0681f' }, prep: { name: 'تحضير الجديد', icon: '🎧', c: '#8e5cd9' }, new: { name: 'الجديد', icon: '🟢', c: '#22a55b' }, near: { name: 'الماضي القريب', icon: '🟡', c: '#e6a100' }, far: { name: 'الماضي البعيد', icon: '🔵', c: '#2f80ed' } };

  function newKid(name, av) {
    return { id: uid(), name: name || 'بطل القرآن', av: av || '🌱', days: [6, 1, 2, 4], off: [5], home: { new: true, near: [0, 3], far: [0, 3] }, target: 60, minPage: 5, nearDays: 30, remind: '17:00',
      portions: [], tasks: [], sessions: [], log: {}, weak: {}, farNext: 0, farDay: null };
  }
  function newState() { return { v: 1, current: '', kids: [] }; }
  function migrate(s) {
    if (!s || !Array.isArray(s.kids)) return newState();
    for (const k of s.kids) {
      const d = newKid(); for (const key in d) if (k[key] === undefined) k[key] = d[key];
      k.target = Math.max(15, Number(k.target) || 60); k.minPage = Math.max(1, Number(k.minPage) || 5); k.nearDays = Math.max(1, Number(k.nearDays) || 30);
      k.portions = k.portions.filter(p => validRange(p.s, p.a, p.b));
      if (!Array.isArray(k.off)) k.off = [5];
      if (!k.home || typeof k.home !== 'object') k.home = { new: true, near: [0, 3], far: [0, 3] };
      if (k.home.new === undefined) k.home.new = true; for (const x of ['near', 'far']) if (!Array.isArray(k.home[x])) k.home[x] = [0, 3];
      k.tasks = (Array.isArray(k.tasks) ? k.tasks : []).filter(t => validRange(t.s, t.a, t.b)); if (!Array.isArray(k.sessions)) k.sessions = [];
    }
    return s;
  }

  // ---------- 📖 portions ----------
  function validRange(s, a, b) { s = Number(s); a = Number(a); b = Number(b); return s >= 1 && s <= 114 && a >= 1 && b >= a && b <= Q.AYAHS[s - 1]; }
  /** kind: 'auto' (app decides), or fixed 'new' | 'near' | 'far'. src: 'dar' (new lesson) | 'old' (memorized before) */
  function addPortion(kid, s, a, b, opt) {
    s = Number(s); a = Number(a); b = Number(b); if (!validRange(s, a, b)) throw new Error('range');
    const o = opt || {}, p = { id: uid(), s, a, b, date: o.date || dayStr(), kind: o.kind || 'auto', src: o.src || 'dar' };
    kid.portions.push(p); return p;
  }
  const label = p => `${Q.surah(p.s).name} ${p.a === 1 && p.b === Q.AYAHS[p.s - 1] ? 'كاملة' : p.a + '–' + p.b}`;
  const pagesP = p => Q.pagesOf(p.s, p.a, p.b);
  /** the last lesson day = the newest date a 'dar' portion was added (the new lesson) */
  function lastLesson(kid) { let d = ''; for (const p of kid.portions) if (p.src === 'dar' && p.kind === 'auto' && p.date > d) d = p.date; return d; }
  /** 🟢 new = the last lesson (if it is at most 7 days old) • 🟡 near = up to nearDays old • 🔵 far = older. A fixed kind always wins. */
  function kindOf(kid, p, today) {
    if (p.kind !== 'auto') return p.kind;
    const t = today || dayStr(), last = lastLesson(kid), age = daysBetween(p.date, t);
    if (p.src === 'dar' && p.date === last && daysBetween(last, t) <= 7) return 'new';
    if (p.src === 'dar' && age <= kid.nearDays) return 'near';
    return 'far';
  }
  /** mushaf order from the end (An-Nas first): how most kids memorize */
  const byMushaf = (x, y) => y.s - x.s || x.a - y.a;
  function groups(kid, today) {
    const g = { new: [], near: [], far: [] };
    for (const p of kid.portions) g[kindOf(kid, p, today)].push(p);
    g.new.sort(byMushaf); g.near.sort((x, y) => (y.date > x.date ? 1 : y.date < x.date ? -1 : byMushaf(x, y))); g.far.sort(byMushaf);
    return g;
  }

  // ---------- 📊 what is memorized ----------
  /** union of ayahs per surah: { s: Set(ayah) } */
  function memorized(kid) {
    const m = {};
    for (const p of kid.portions) { const set = m[p.s] || (m[p.s] = new Set()); for (let a = p.a; a <= p.b; a++) set.add(a); }
    return m;
  }
  function totals(kid) {
    const m = memorized(kid); let ayahs = 0, pages = 0, full = 0;
    const juz = Array(30).fill(0), juzAll = Array(30).fill(0);
    for (let s = 1; s <= 114; s++) for (let a = 1; a <= Q.AYAHS[s - 1]; a++) {
      const j = Q.juzOf(s, a) - 1, w = Q.PAGES[s - 1] / Q.AYAHS[s - 1]; juzAll[j] += w;
      if (m[s] && m[s].has(a)) { ayahs++; pages += w; juz[j] += w; }
    }
    for (const s in m) if (m[s].size === Q.AYAHS[s - 1]) full++;
    return { ayahs, pages, surahs: full, pct: ayahs / Q.TOTAL_AYAHS * 100, juz: juz.map((v, i) => Math.min(1, v / juzAll[i])) };
  }

  // ---------- ⏱️ daily plan ----------
  /** split a long portion into review units of at most `max` pages */
  function units(p, max) {
    const pg = pagesP(p); if (pg <= max) return [{ s: p.s, a: p.a, b: p.b, pid: p.id }];
    const n = Math.ceil(pg / max), len = p.b - p.a + 1, out = [];
    for (let i = 0; i < n; i++) { const a = p.a + Math.floor(i * len / n), b = p.a + Math.floor((i + 1) * len / n) - 1; if (b >= a) out.push({ s: p.s, a, b, pid: p.id }); }
    return out;
  }
  const uPages = u => (u.parts ? u.parts.reduce((x, v) => x + Q.pagesOf(v.s, v.a, v.b), 0) : Q.pagesOf(u.s, u.a, u.b));
  const mins = (kid, u, k) => Math.max(2, Math.round(uPages(u) * kid.minPage * (k || 1)));
  /** short whole surahs next to each other become one review unit of about a page (An-Nas … Al-Kawthar) */
  function packShort(list) {
    const out = []; let grp = null;
    const whole = u => u.a === 1 && u.b === Q.AYAHS[u.s - 1] && Q.PAGES[u.s - 1] < 0.9;
    for (const u of list) {
      if (whole(u) && grp && uPages(grp) + Q.PAGES[u.s - 1] <= 1.3 && grp.parts[grp.parts.length - 1].s === u.s + 1) { grp.parts.push(u); continue; }
      if (grp) out.push(grp.parts.length > 1 ? grp : grp.parts[0]);
      grp = whole(u) ? { s: u.s, a: u.a, b: u.b, pid: u.pid, parts: [u] } : null;
      if (!grp) out.push(u);
    }
    if (grp) out.push(grp.parts.length > 1 ? grp : grp.parts[0]);
    return out.map(u => (u.parts ? Object.assign(u, { s2: u.parts[u.parts.length - 1].s, pids: u.parts.map(v => v.pid) }) : u));
  }
  const isLessonDay = (kid, date) => kid.days.includes(parse(date).getDay());
  /** 🌴 rest day (Friday by default): no review plan, and it never breaks the 🔥 streak */
  const isOffDay = (kid, date) => (kid.off || []).includes(parse(date).getDay());
  /** 🏠 home-plan preferences: الجديد every day (on/off), الماضي القريب / البعيد only on the chosen weekdays (2 a week by default) */
  const homeHas = (kid, part, date) => { const h = kid.home || {}; return part === 'new' ? h.new !== false : (h[part] || []).includes(parse(date).getDay()); };

  /** The plan for one day. Order: 🟢 new (×2, it must be solid) → ⚠️ weak spots → 🟡 near (all, or in turns if too long) → 🔵 far (rotation) →
      if time is left: 🔁 more rounds of new + near until the target minutes are reached. Pure: does not change the kid. */
  function plan(kid, date, farStart) {
    const day = date || dayStr(), g = groups(kid, day), items = [], B = kid.target;
    let used = 0;
    if (isOffDay(kid, day)) return { date: day, items, total: 0, target: B, off: true, home: {}, lesson: false, lessonAdded: false, nearTurns: 1, farTaken: 0, farUnits: 0, farCycle: 0 };
    const push = (kind, u, k, tag) => {
      const m = mins(kid, u, k), it = { key: kind + ':' + u.s + ':' + u.a + ':' + u.b + (u.s2 ? '-' + u.s2 : '') + (tag || ''), kind, s: u.s, a: u.a, b: u.b, pid: u.pid, min: m, tag: tag || '' };
      if (u.parts) Object.assign(it, { s2: u.s2, pids: u.pids, parts: u.parts }); items.push(it); used += m;
    };
    // 🏠 home review is its own plan: the sheikh's list (🕌 مطلوب الدار) is shown apart, and the parts he asked for are left out here
    const darParts = (kid.tasks || []).filter(t => t.status === 'todo' && ttype(t) !== 'new');
    const isDar = u => darParts.some(t => t.s === u.s && t.a <= u.b && t.b >= u.a) || (u.parts || []).some(v => darParts.some(t => t.s === v.s));
    // 🟢 new: recite it twice
    const doNew = homeHas(kid, 'new', day), doNear = homeHas(kid, 'near', day), doFar = homeHas(kid, 'far', day);
    if (doNew) for (const p of g.new) for (const u of units(p, 2)) push('new', u, 2);
    // ⚠️ weak spots from earlier days
    const weak = kid.portions.filter(p => (kid.weak[p.id] || 0) > 0 && kindOf(kid, p, day) !== 'new').sort((x, y) => kid.weak[y.id] - kid.weak[x.id]).slice(0, 3);
    for (const p of weak) { const u = units(p, 2)[0]; if (!isDar(u)) push(kindOf(kid, p, day), u, 1, ':weak'); }
    // 🟡 near: every day; if it takes more than half the time, in turns
    const nearU = g.near.flatMap(p => units(p, 2)), nearMin = nearU.reduce((x, u) => x + mins(kid, u), 0);
    const turns = Math.max(1, Math.ceil(nearMin / (B * 0.5)));
    const turn = turns > 1 ? (((daysBetween('2026-01-01', day) % turns) + turns) % turns) : 0;
    if (doNear) nearU.forEach((u, i) => { if (i % turns === turn && !isDar(u)) push('near', u); });
    // 🔵 far: continue the rotation where yesterday stopped
    const farU = packShort(g.far.flatMap(p => units(p, 2)));
    let farTaken = 0;
    if (farU.length && doFar) {
      const start = (((farStart != null ? farStart : 0) % farU.length) + farU.length) % farU.length;
      do { const u = farU[(start + farTaken) % farU.length]; if (!isDar(u)) push('far', u); farTaken++; } while (used < B && farTaken < farU.length);
    }
    // 🔁 extra rounds when there is not much memorized yet
    const base = items.filter(x => x.kind === 'new' || x.kind === 'near');
    for (let r = 2; used < B && base.length && r <= 6; r++) for (const x of base) { if (used >= B) break; push(x.kind, x, 1, ':r' + r); items[items.length - 1].round = r; }
    // 🎧 still time left (little memorized): listen to + prepare the next lesson
    if (used < B && !pendingTasks(kid, 'new').length) {
      const nx = nextLesson(kid, day);
      if (nx) { const m = Math.round(B - used); items.push({ key: 'prep:' + nx.s + ':' + nx.a + ':' + nx.b, kind: 'prep', s: nx.s, a: nx.a, b: nx.b, pid: '', min: m, tag: '' }); used += m; }
    }
    const farMin = farU.reduce((x, u) => x + mins(kid, u), 0), farDaily = items.filter(x => x.kind === 'far').reduce((x, y) => x + y.min, 0);
    const dar = (kid.tasks || []).filter(t => t.status === 'todo' || t.done === day);
    const wk = part => ((kid.home || {})[part] || []).slice().sort((x, y) => ((x + 1) % 7) - ((y + 1) % 7)).map(d => DAYS[d]);
    return { date: day, items, dar, total: used, target: B, off: false, home: { new: doNew, near: doNear, far: doFar, nearDays: wk('near'), farDays: wk('far') }, lesson: isLessonDay(kid, day), lessonAdded: g.new.some(p => p.date === day) || kid.sessions.some(x => x.date === day),
      nearTurns: turns, farTaken, farUnits: farU.length, farCycle: farDaily ? Math.ceil(farMin / farDaily) : 0 };
  }
  /** what probably comes next: the rest of the newest lesson's surah, else the surah before it (kids go from An-Nas backwards) */
  function nextLesson(kid, day) {
    const open = pendingTasks(kid, 'new').map(t => ({ s: t.s, a: t.a, b: t.b, date: t.given }));
    const dar = kid.portions.filter(p => p.src === 'dar').concat(open).sort((x, y) => (y.date > x.date ? 1 : y.date < x.date ? -1 : y.b - x.b));
    const m = memorized(kid), free = (s, a) => !(m[s] && m[s].has(a)) && !open.some(t => t.s === s && a >= t.a && a <= t.b);
    let s = dar.length ? dar[0].s : 114, a = dar.length ? dar[0].b + 1 : 1;
    for (let guard = 0; guard < 120; guard++) {
      if (s < 1) return null;
      if (a > Q.AYAHS[s - 1] || !free(s, a)) { while (a <= Q.AYAHS[s - 1] && !free(s, a)) a++; if (a > Q.AYAHS[s - 1]) { s--; a = 1; continue; } }
      let b = a; while (b < Q.AYAHS[s - 1] && free(s, b + 1) && Q.pagesOf(s, a, b + 1) <= 0.5) b++;
      return { s, a, b };
    }
    return null;
  }
  // ---------- 🎯 tasks (المطلوب للحصة الجاية) + 📒 sessions ----------
  /** type: 'new' = حفظ جديد • 'near' = ماضي قريب • 'far' = ماضي بعيد (what the sheikh asks to recite next time) */
  const ttype = t => t.type || 'new';
  const pendingTasks = (kid, type) => (kid.tasks || []).filter(t => t.status === 'todo' && (!type || ttype(t) === type)).sort((x, y) => (x.given < y.given ? -1 : 1));
  function nextDarDay(kid, day) { for (let i = 1; i <= 7; i++) { const d = addDays(day, i); if (isLessonDay(kid, d)) return d; } return addDays(day, 1); }
  function addTask(kid, s, a, b, opt) {
    s = Number(s); a = Number(a); b = Number(b); if (!validRange(s, a, b)) throw new Error('range');
    const o = opt || {}, given = o.date || dayStr();
    const t = { id: uid(), type: ['near', 'far'].includes(o.type) ? o.type : 'new', s, a, b, note: o.note || '', given, due: o.due || nextDarDay(kid, given), status: 'todo', reps: 0 };
    kid.tasks.push(t); return t;
  }
  /** ✅ new: memorized → it becomes 🟢 الجديد (a lesson portion dated that day).
      ✅ near / far: recited → if it was not recorded as memorized yet, it is added (fixed 🟡 / 🔵); «محتاج إعادة» marks it weak. */
  function completeTask(kid, id, day, grade) {
    const t = kid.tasks.find(x => x.id === id); if (!t || t.status === 'done') return null;
    const d = day || dayStr(); let p = null;
    if (ttype(t) === 'new') p = addPortion(kid, t.s, t.a, t.b, { src: 'dar', date: d });
    else {
      const m = memorized(kid)[t.s]; let all = true; for (let a = t.a; a <= t.b; a++) if (!(m && m.has(a))) all = false;
      if (!all) p = addPortion(kid, t.s, t.a, t.b, { src: 'old', kind: ttype(t), date: d });
      if (grade === 1) for (const q of kid.portions) if (q.s === t.s && q.a <= t.b && q.b >= t.a) kid.weak[q.id] = (kid.weak[q.id] || 0) + 2;
    }
    Object.assign(t, { status: 'done', done: d, grade: grade || 0, pid: p ? p.id : '' }); kid.farDay = null; return p || t;
  }
  /** ↩️ undo a ✅ (removes the portion it made) */
  function reopenTask(kid, id) {
    const t = kid.tasks.find(x => x.id === id); if (!t || t.status !== 'done') return;
    if (t.pid) { kid.portions = kid.portions.filter(p => p.id !== t.pid); delete kid.weak[t.pid]; }
    Object.assign(t, { status: 'todo', done: '', grade: 0, pid: '' }); kid.farDay = null;
  }
  const GRADES = ['', 'محتاج إعادة', 'جيد', 'جيد جداً', 'ممتاز'];
  /** a day at the دار: what he recited (tasks + grade), what is due next time, the sheikh's note */
  function addSession(kid, o) {
    const day = o.date || dayStr(), done = [];
    for (const r of o.recited || []) { if (r.ok) { completeTask(kid, r.id, day, r.grade); done.push(r.id); } }
    const want = (o.nexts || []).concat(o.next ? [Object.assign({ type: 'new' }, o.next)] : []);
    const made = want.map(n => addTask(kid, n.s, n.a, n.b, { date: day, note: n.note || '', type: n.type || 'new' }));
    const nw = made.find(t => t.type === 'new');
    const ss = { id: uid(), date: day, grade: o.grade || 0, note: o.note || '', done, next: nw ? nw.id : '', nexts: made.map(t => t.id) };
    kid.sessions.push(ss); kid.sessions.sort((x, y) => (x.date < y.date ? -1 : 1)); return ss;
  }
  const taskLabel = t => label(t);
  const TTYPES = { new: { name: 'حفظ جديد', icon: '🎯', c: '#e0681f' }, near: { name: 'ماضي قريب', icon: '🟡', c: '#e6a100' }, far: { name: 'ماضي بعيد', icon: '🔵', c: '#2f80ed' } };

  /** today's plan, keeping the far rotation fixed for the whole day (and moving on tomorrow) */
  function todayPlan(kid, date) {
    const day = date || dayStr();
    if (!kid.farDay || kid.farDay.date !== day) {
      const start = kid.farNext || 0, p = plan(kid, day, start);
      kid.farDay = { date: day, start }; kid.farNext = p.farUnits ? (start + p.farTaken) % p.farUnits : 0;
      return p;
    }
    return plan(kid, day, kid.farDay.start);
  }

  // ---------- ✅ logging ----------
  const logOf = (kid, day) => kid.log[day] || (kid.log[day] = { min: 0, done: {} });
  /** rating: 3 ممتاز • 2 كويس • 1 محتاج مراجعة */
  function rate(kid, day, item, r) {
    const L = logOf(kid, day); L.done[item.key] = r;
    for (const pid of item.pids || (item.pid ? [item.pid] : [])) { const w = kid.weak[pid] || 0; kid.weak[pid] = r === 1 ? w + 2 : r === 3 ? Math.max(0, w - 1) : w; if (!kid.weak[pid]) delete kid.weak[pid]; }
  }
  function unrate(kid, day, item) { const L = logOf(kid, day); delete L.done[item.key]; }
  function addMinutes(kid, day, m) { const L = logOf(kid, day); L.min = Math.max(0, Math.round((L.min + m) * 100) / 100); return L.min; }
  /** days in a row (ending today or yesterday) where the target was reached */
  function streak(kid, today) {
    const t = today || dayStr(), ok = d => kid.log[d] && kid.log[d].min >= kid.target;
    let d = ok(t) ? t : addDays(t, -1), n = 0;
    for (let guard = 0; guard < 4000; guard++) {
      if (ok(d)) n++; else if (!isOffDay(kid, d)) break;          // 🌴 a rest day is skipped, not a break
      d = addDays(d, -1);
    }
    return n;
  }
  function week(kid, today) {
    const t = today || dayStr();
    return Array.from({ length: 7 }, (_, i) => { const d = addDays(t, i - 6); return { d, day: DAYS[parse(d).getDay()], min: Math.round((kid.log[d] || {}).min || 0), off: isOffDay(kid, d) }; });
  }
  function report(kid, today) {
    const t = today || dayStr(), w = week(kid, t), tot = totals(kid), g = groups(kid, t);
    const lessons = kid.portions.filter(p => p.src === 'dar' && daysBetween(p.date, t) < 7 && daysBetween(p.date, t) >= 0);
    return `🌱 تقرير غرس — ${kid.name}\n📅 آخر 7 أيام: ${w.reduce((x, y) => x + y.min, 0)} دقيقة مراجعة (${w.filter(x => x.min >= kid.target).length} من ${w.filter(x => !x.off).length} يوم وصل للهدف)\n` +
      `🔥 أيام ورا بعض: ${streak(kid, t)}\n🟢 الجديد: ${g.new.map(label).join('، ') || '—'}\n` +
      (lessons.length ? `🕌 حصص الدار: ${lessons.map(label).join('، ')}\n` : '') +
      (pendingTasks(kid).length ? `🎯 المطلوب للحصة الجاية:\n` + ['new', 'near', 'far'].map(ty => pendingTasks(kid, ty).length ? `  ${{ new: '🟢 حفظ', near: '🟡 ماضي قريب', far: '🔵 ماضي بعيد' }[ty]}: ${pendingTasks(kid, ty).map(label).join('، ')}\n` : '').join('') : '') +
      (kid.sessions.length && kid.sessions[kid.sessions.length - 1].note ? `💬 ملاحظة الشيخ: ${kid.sessions[kid.sessions.length - 1].note}\n` : '') +
      `📖 المحفوظ: ${tot.ayahs} آية • ${tot.surahs} سورة كاملة • ${tot.pct.toFixed(1)}% من القرآن\nبارك الله فيه 🤲`;
  }

  const api = { Q, pad, dayStr, addDays, daysBetween, DAYS, KINDS, newKid, newState, migrate, validRange, addPortion, label, pagesP, lastLesson, isOffDay, homeHas,
    kindOf, groups, packShort, nextLesson, pendingTasks, nextDarDay, addTask, completeTask, reopenTask, addSession, GRADES, taskLabel, TTYPES, ttype, memorized, totals, units, isLessonDay, plan, todayPlan, rate, unrate, addMinutes, streak, week, report, logOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GL = api;
})(this);
