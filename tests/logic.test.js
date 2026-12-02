// 🧪 node tests/logic.test.js
const assert = require('assert');
const Q = require('../app/src/main/assets/www/quran.js');
const L = require('../app/src/main/assets/www/logic.js');
let n = 0; const t = (name, f) => { f(); n++; console.log('✅', name); };

t('📖 Quran index is complete', () => {
  assert.strictEqual(Q.NAMES.length, 114); assert.strictEqual(Q.AYAHS.length, 114); assert.strictEqual(Q.START.length, 114);
  assert.strictEqual(Q.TOTAL_AYAHS, 6236);
  assert.deepStrictEqual([Q.surah(1).name, Q.surah(2).ayahs, Q.surah(3).name, Q.surah(36).name, Q.surah(67).name, Q.surah(114).name], ['الفاتحة', 286, 'آل عمران', 'يس', 'الملك', 'الناس']);
  for (let i = 1; i < 114; i++) assert.ok(Q.START[i] >= Q.START[i - 1], 'pages go up');
  const pages = Q.PAGES.reduce((x, y) => x + y, 0); assert.ok(Math.abs(pages - 604) < 1e-6, 'exactly 604 pages: ' + pages);
  assert.ok(Q.PAGES.every(p => p > 0));
  assert.strictEqual(Q.juzOf(1, 1), 1); assert.strictEqual(Q.juzOf(2, 141), 1); assert.strictEqual(Q.juzOf(2, 142), 2); assert.strictEqual(Q.juzOf(67, 1), 29); assert.strictEqual(Q.juzOf(114, 6), 30);
  const amma = Q.SURAHS.filter(s => s.n >= 78).reduce((x, s) => x + s.pages, 0); assert.ok(amma > 20 && amma < 25, 'juz amma ≈ 23 pages: ' + amma);
});

const T = '2026-12-02';   // Wednesday
function kid() {
  const k = L.newKid('علي');
  L.addPortion(k, 114, 1, 6, { src: 'old', date: '2026-06-01' }); L.addPortion(k, 113, 1, 5, { src: 'old', date: '2026-06-01' });
  L.addPortion(k, 112, 1, 4, { src: 'old', date: '2026-06-01' }); L.addPortion(k, 78, 1, 40, { src: 'old', date: '2026-06-01' });
  L.addPortion(k, 77, 1, 50, { date: '2026-11-10' }); L.addPortion(k, 76, 1, 18, { date: '2026-11-25' });
  L.addPortion(k, 76, 19, 31, { date: '2026-11-30' });                       // last lesson
  return k;
}

t('🟢🟡🔵 new / near / far are decided by date, and can be fixed by hand', () => {
  const k = kid(), g = L.groups(k, T);
  assert.deepStrictEqual(g.new.map(L.label), ['الإنسان 19–31']);
  assert.deepStrictEqual(g.near.map(L.label), ['الإنسان 1–18', 'المرسلات كاملة']);
  assert.deepStrictEqual(g.far.map(L.label), ['الناس كاملة', 'الفلق كاملة', 'الإخلاص كاملة', 'النبأ كاملة']);
  assert.strictEqual(L.kindOf(k, k.portions[4], '2027-01-20'), 'far', 'near becomes far after nearDays');
  assert.strictEqual(L.kindOf(k, k.portions[6], '2026-12-09'), 'near', 'new lesson older than a week becomes near');
  k.portions[0].kind = 'near'; assert.strictEqual(L.kindOf(k, k.portions[0], T), 'near', 'hand choice wins');
  k.nearDays = 5; assert.strictEqual(L.kindOf(k, k.portions[5], T), 'far', 'the parent sets how long "near" lasts');
});

t('🚫 ayah ranges are checked', () => {
  const k = L.newKid();
  assert.throws(() => L.addPortion(k, 114, 1, 7)); assert.throws(() => L.addPortion(k, 115, 1, 1)); assert.throws(() => L.addPortion(k, 2, 10, 5));
  assert.ok(L.addPortion(k, '2', '1', '286'));
});

t('📊 memorized totals merge overlaps', () => {
  const k = L.newKid(); L.addPortion(k, 112, 1, 4); L.addPortion(k, 112, 2, 4); L.addPortion(k, 113, 1, 3);
  const tot = L.totals(k); assert.strictEqual(tot.ayahs, 7); assert.strictEqual(tot.surahs, 1); assert.ok(tot.juz[29] > 0 && tot.juz[0] === 0);
  const all = L.newKid(); for (let s = 1; s <= 114; s++) L.addPortion(all, s, 1, Q.AYAHS[s - 1]);
  const ta = L.totals(all); assert.strictEqual(ta.ayahs, 6236); assert.strictEqual(ta.surahs, 114); assert.ok(Math.abs(ta.pct - 100) < 1e-9); assert.ok(ta.juz.every(x => Math.abs(x - 1) < 1e-6));
});

t('⏱️ daily plan reaches the target time, new first, far rotates', () => {
  const k = kid(); k.target = 60;
  const p = L.plan(k, T, 0);
  assert.ok(p.total >= 60, 'reaches 60 min: ' + p.total); assert.strictEqual(p.items[0].kind, 'new');
  assert.ok(p.items.some(x => x.kind === 'near') && p.items.some(x => x.kind === 'far'));
  assert.ok(!p.lesson, 'Wednesday is not a default lesson day (Sat Mon Tue Thu)'); assert.ok(L.plan(k, L.addDays(T, 1), 0).lesson, 'Thursday is');
  for (const tgt of [60, 90, 120]) { k.target = tgt; assert.ok(L.plan(k, T, 0).total >= tgt, 'target ' + tgt); }
  // the far rotation moves on, day by day, and covers everything
  k.target = 20; const seen = new Set(); let d = T;
  for (let i = 0; i < 20; i++) { L.todayPlan(k, d).items.filter(x => x.kind === 'far').forEach(x => (x.parts || [x]).forEach(v => seen.add(v.s + ':' + v.a))); d = L.addDays(d, 1); }
  const farAll = L.groups(k, T).far.flatMap(p => L.units(p, 2)).map(u => u.s + ':' + u.a);
  assert.ok(farAll.every(u => seen.has(u)), 'all far parts come back in turn');
  const a = L.todayPlan(k, '2027-02-01'), b = L.todayPlan(k, '2027-02-01');
  assert.deepStrictEqual(a.items.map(x => x.key), b.items.map(x => x.key), 'same plan all day');
});

t('📦 short surahs are reviewed together (about a page)', () => {
  const k = L.newKid(); for (let s = 93; s <= 114; s++) L.addPortion(k, s, 1, Q.AYAHS[s - 1], { src: 'old', date: '2026-01-01' });
  const p = L.plan(k, T, 0), far = p.items.filter(x => x.kind === 'far');
  assert.ok(far.some(x => x.s2), 'some grouped items'); assert.ok(far.length < 22, 'fewer items than surahs: ' + far.length);
  const covered = new Set(); L.groups(k, T).far.length; for (let d = 0; d < 10; d++) L.plan(k, L.addDays(T, d), d * 50).items.filter(x => x.kind === 'far').forEach(x => (x.parts || [x]).forEach(v => covered.add(v.s)));
  const g = far.find(x => x.s2); L.rate(k, T, g, 1); assert.strictEqual(Object.keys(k.weak).length, g.parts.length, 'rating a group marks each surah');
  assert.ok(far.every(x => !x.parts || x.parts.every((v, i) => i === 0 || v.s === x.parts[i - 1].s - 1)), 'groups are neighbours');
});

t('🔁 little memorized → extra rounds; lots → near in turns', () => {
  const small = L.newKid(); small.target = 60; L.addPortion(small, 114, 1, 6, { date: T });
  const p = L.plan(small, T, 0); assert.ok(p.total >= 60 && p.items.some(x => x.round >= 2));
  const prep = p.items.find(x => x.kind === 'prep'); assert.ok(prep && prep.s === 113 && prep.a === 1, 'after An-Nas comes Al-Falaq: ' + JSON.stringify(prep));
  const k2 = L.newKid(); L.addPortion(k2, 78, 1, 20, { date: T }); assert.deepStrictEqual([L.nextLesson(k2, T).s, L.nextLesson(k2, T).a], [78, 21], 'continue the same surah');
  const k3 = L.newKid(); L.addPortion(k3, 1, 1, 7, { date: T }); assert.strictEqual(L.nextLesson(k3, T), null, 'nothing before Al-Fatiha');
  const big = L.newKid(); big.target = 60;
  for (let s = 67; s <= 77; s++) L.addPortion(big, s, 1, Q.AYAHS[s - 1], { date: L.addDays(T, -(s - 60)) });
  const pb = L.plan(big, T, 0); assert.ok(pb.nearTurns >= 2, 'near split over days: ' + pb.nearTurns);
  assert.ok(pb.total < 60 * 2.2, 'a plan never explodes: ' + pb.total);
});

t('⚠️ weak spots come back first, ✅ log + 🔥 streak', () => {
  const k = kid(); const p = L.plan(k, T, 0), far = p.items.find(x => x.kind === 'far');
  L.rate(k, T, far, 1); assert.ok(k.weak[far.pid] > 0);
  const next = L.plan(k, L.addDays(T, 1), 3); assert.ok(next.items.some(x => x.pid === far.pid && x.tag === ':weak'), 'weak part is added tomorrow');
  L.rate(k, T, far, 3); L.rate(k, T, far, 3); assert.ok(!k.weak[far.pid], 'two ممتاز clear it');
  k.target = 60; L.addMinutes(k, '2026-11-30', 60); L.addMinutes(k, '2026-12-01', 75); assert.strictEqual(L.streak(k, T), 2);
  L.addMinutes(k, T, 30); assert.strictEqual(L.streak(k, T), 2); L.addMinutes(k, T, 30); assert.strictEqual(L.streak(k, T), 3);
  assert.strictEqual(L.week(k, T).length, 7); assert.strictEqual(L.week(k, T)[6].min, 60);
  assert.ok(L.report(k, T).includes('علي') && L.report(k, T).includes('الإنسان'));
});

t('🗓️ lesson days + migrate', () => {
  const k = L.newKid(); k.days = [3]; assert.ok(L.isLessonDay(k, T)); assert.ok(!L.isLessonDay(k, L.addDays(T, 1)));
  const s = L.migrate({ kids: [{ id: 'x', name: 'a', portions: [{ s: 1, a: 1, b: 9 }, { s: 1, a: 1, b: 7, date: T, kind: 'auto', src: 'dar' }] }] });
  assert.strictEqual(s.kids[0].portions.length, 1, 'bad ranges dropped'); assert.strictEqual(s.kids[0].target, 60); assert.deepStrictEqual(L.migrate(null).kids, []);
});

console.log(`\n🎉 ${n} test groups passed`);
