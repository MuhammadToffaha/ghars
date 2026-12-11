// 🧪 Headless-browser walk-through: profiles, adding memorization, daily plan, timer, rating, stats, settings.
//    npm i playwright && npx playwright install chromium && node tests/ui.test.js
const path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('playwright-core')); }
const url = 'file://' + path.resolve(__dirname, '../app/src/main/assets/www/index.html');
let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.log('❌', m); } else console.log('✅', m); };

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/fonts.g*/**', r => r.abort());
  await p.goto(url); await p.waitForTimeout(300);
  const st = () => p.evaluate(() => JSON.parse(localStorage.ghars));
  const pop = () => p.evaluate(() => document.getElementById('popBg').classList.contains('show'));

  // 👨‍👧‍👦 profiles
  ok((await p.textContent('#kids')).includes('ضيف كل طفل'), 'empty start asks to add a child');
  for (const name of ['أحمد', 'يوسف']) {
    await p.evaluate(() => App.home()); await p.click('.add'); await p.fill('#kName', name); await p.click('#sheet .btn');
    await p.evaluate(() => App.unpop());
  }
  ok((await st()).kids.length === 2, 'two profiles');
  await p.evaluate(() => App.home());
  ok(await p.locator('.kid').count() === 2, 'each child has his own card');
  await p.locator('.kid').first().click();
  ok((await p.textContent('#hd1')).includes('أحمد'), 'opened أحمد');

  // 📚 old memorization: whole Juz Amma
  await p.evaluate(() => App.oldForm()); await p.click('text=جزء عمّ كله'); await p.click('#oldSave');
  ok((await st()).kids[0].portions.length === 37, 'juz amma added as 37 surahs');
  ok((await st()).kids[1].portions.length === 0, 'the other child is untouched');

  // ➕ new lesson: Al-Mulk 1-10 from the dar
  await p.evaluate(() => App.portionForm('lesson'));
  await p.click('.picked'); await p.fill('#pfSearch', 'الملك'); await p.locator('#pfS button').first().click();
  await p.fill('#pfA', '1'); await p.fill('#pfB', '10'); await p.click('#sheet >> text=💾 حفظ');
  let k = (await st()).kids[0]; const last = k.portions[k.portions.length - 1];
  ok(last.s === 67 && last.a === 1 && last.b === 10 && last.src === 'dar', 'lesson saved: الملك 1–10');
  // ❌ a wrong range is refused
  await p.evaluate(() => App.portionForm()); await p.click('.picked'); await p.fill('#pfSearch', 'الناس'); await p.locator('#pfS button').first().click();
  await p.fill('#pfA', '3'); await p.fill('#pfB', '9'); await p.click('#sheet >> text=💾 حفظ');
  ok((await st()).kids[0].portions.length === 38 && await p.evaluate(() => document.getElementById('sheetBg').classList.contains('show')), 'An-Nas 3–9 is refused (only 6 ayat)');
  await p.evaluate(() => App.close());

  // 🌴 the test must not depend on the weekday: no rest days for now
  await p.evaluate(() => { const s = JSON.parse(localStorage.ghars); s.kids.forEach(k => { k.off = []; k.home = { new: true, near: [0, 1, 2, 3, 4, 5, 6], far: [0, 1, 2, 3, 4, 5, 6] }; }); localStorage.ghars = JSON.stringify(s); });
  await p.reload(); await p.waitForTimeout(300); await p.locator('.kid').first().click();

  // 📋 today's plan
  await p.evaluate(() => App.tab('today'));
  const secs = await p.locator('#todayBody .sec').allTextContents();
  ok(secs.some(s => s.includes('الجديد')) && secs.some(s => s.includes('البعيد')), 'plan has 🟢 new and 🔵 far: ' + secs.join(' | '));
  ok((await p.locator('#todayBody .item').first().textContent()).includes('الملك'), 'new lesson comes first');
  const planMin = await p.evaluate(() => [...document.querySelectorAll('#todayBody .item .m')].reduce((x, e) => { const t = e.textContent; const h = /(\d+) س/.exec(t), m = /(\d+) د/.exec(t); return x + (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0); }, 0));
  ok(planMin >= 60, 'plan fills at least 60 minutes: ' + planMin);

  // 📖 ayahs open inside the app (Gr.openQuran), never the browser
  await p.evaluate(() => { window.open = u => { window._opened = 'browser:' + u; }; Gr.openQuran = (u, t) => { window._opened = 'inapp:' + u + '|' + t; }; });
  await p.locator('#todayBody .item').first().click(); await p.click('.ayah-link');
  ok(await p.evaluate(() => /^inapp:https:\/\/quran\.com\/67\/1-10\|الملك 1–10$/.test(window._opened)), 'ayahs open in the in-app reader: ' + await p.evaluate(() => window._opened));
  await p.evaluate(() => App.unpop());

  // ✅ rate an item, ⚠️ weak
  await p.locator('#todayBody .item').nth(1).click(); await p.click('.rates .r1');
  k = (await st()).kids[0]; ok(Object.keys(k.weak).length >= 1, 'محتاج مراجعة marks a weak spot');
  ok(await p.locator('#todayBody .item.done').count() === 1, 'item shows as done');

  // ⏱️ timer + manual time + celebration
  await p.click('.timer .btns button'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => !!JSON.parse(localStorage.ghars).kids[0].timer), 'timer running');
  await p.evaluate(() => App.pauseTimer()); ok(!(await st()).kids[0].timer, 'timer paused and saved');
  await p.evaluate(() => App.addManual()); await p.click('.pop >> text=1 س');
  ok((await p.textContent('#pop')).includes('وصلت لهدف النهارده'), '🏆 reaching 60 minutes celebrates');
  await p.evaluate(() => App.unpop());

  // 📖 hifz list: change a kind by hand
  await p.evaluate(() => App.tab('hifz'));
  ok(await p.locator('#hifzBody .por').count() === 38, 'all portions listed');
  await p.locator('#hifzBody .por').first().click(); await p.click('#pfKind button[data-k="near"]'); await p.click('#sheet >> text=💾 حفظ');
  ok((await st()).kids[0].portions.some(x => x.kind === 'near'), 'kind fixed by hand (📌 قريب)');

  // 🕌 a dar session: write the next task, then ✅ it
  await p.evaluate(() => App.sessionForm());
  ok(await p.locator('#sheet .nblock').count() === 3, 'next time: حفظ جديد + ماضي قريب + ماضي بعيد');
  await p.locator('#sheet .picked').first().click(); await p.fill('#nwSearch', 'القلم'); await p.locator('#nwS button').first().click();
  await p.fill('#nwA', '1'); await p.fill('#nwB', '8'); await p.fill('#nwNote', 'مع التجويد'); await p.fill('#sNote', 'شاطر ما شاء الله');
  await p.locator('#sheet .picked').nth(2).click(); await p.fill('#frSearch', 'الإخلاص'); await p.locator('#frS button').first().click();
  await p.click('#sheet >> text=💾 حفظ الحصة');
  k = (await st()).kids[0];
  const nw = k.tasks.find(t => t.type === 'new'), fr = k.tasks.find(t => t.type === 'far');
  ok(k.sessions.length === 1 && k.tasks.length === 3 && nw.s === 68 && nw.b === 8 && nw.status === 'todo', 'session saved: new task القلم 1–8 + near + far');
  ok(fr && fr.s === 112 && fr.a === 1 && fr.b === 4, 'far review = الإخلاص كاملة');
  await p.evaluate(() => App.tab('today'));
  ok(await p.locator('.task').count() === 1 && (await p.textContent('.task')).includes('القلم'), '🎯 task card on today');
  ok((await p.textContent('#todayBody')).includes('مطلوب للدار') && (await p.textContent('#todayBody')).includes('مراجعة البيت'), '🕌 dar list and 🏠 home review are separate');
  const homeHas112 = await p.evaluate(() => { const secs = [...document.querySelectorAll('#todayBody .sec')]; const h = secs.findIndex(x => x.textContent.includes('مراجعة البيت'));
    let el = secs[h].nextElementSibling, txt = ''; while (el) { txt += el.textContent; el = el.nextElementSibling; } return txt.includes('الإخلاص'); });
  ok(!homeHas112, 'what the sheikh asked (الإخلاص) is not in home review');
  await p.click('.treps .plus'); await p.click('.treps .plus');
  ok((await st()).kids[0].tasks[0].reps === 2, '🔁 counter +1');
  await p.click('.task >> text=✅ خلص حفظه'); await p.click('.rates .r3');
  k = (await st()).kids[0];
  ok(k.tasks[0].status === 'done' && k.portions.some(x => x.s === 68 && x.a === 1 && x.b === 8 && x.src === 'dar'), '✅ done → it is memorized');
  ok(await p.locator('.task').count() === 0 && (await p.textContent('#todayBody')).includes('القلم'), 'it is now الجديد in home review');
  await p.locator('#todayBody .item', { hasText: 'الإخلاص' }).first().click(); await p.click('#pop >> text=✅ راجعه وسمّعه'); await p.click('.rates .r3');
  ok((await st()).kids[0].tasks.find(t => t.type === 'far').status === 'done', '✅ far review from the sheikh ticked');
  await p.evaluate(() => App.tab('hifz'));
  ok((await p.textContent('#hifzBody')).includes('سجل الحصص') && await p.locator('#hifzBody .por').count() >= 40, 'sessions log in المحفوظ');

  // 🏠 home plan days
  await p.evaluate(() => App.tab('kset'));
  await p.locator('#ksetBody .card', { hasText: 'خطة مراجعة البيت' }).locator('.chips').nth(1).locator('button').first().click();
  ok(!(await st()).kids[0].home.far.includes(6), 'far days editable (السبت off)');

  // 🌴 Friday
  await p.evaluate(() => App.tab('kset')); await p.click('#ksetBody >> .card:has-text("أيام الإجازة") >> text=الجمعة');
  ok(JSON.stringify((await st()).kids[0].off) === '[5]', 'rest day set to Friday');

  // 📊 stats + report
  await p.evaluate(() => App.tab('stats'));
  ok((await p.textContent('#statsBody')).includes('سورة كاملة') && await p.locator('.juz div').count() === 30, 'stats + 30 juz');
  await p.evaluate(() => App.tab('kset'));
  ok(await p.evaluate(() => document.querySelectorAll('.juz div')[29].classList.contains('full')), 'juz 30 is full');

  // ⚙️ settings
  await p.evaluate(() => App.tab('kset'));
  await p.click('#ksetBody >> text=1 س 30 د'); ok((await st()).kids[0].target === 90, 'target 90 min');
  await p.click('#ksetBody >> text=14 يوم'); ok((await st()).kids[0].nearDays === 14, 'near = 14 days');
  await p.locator('#ksetBody .chips').first().locator('button').nth(1).click();
  ok((await st()).kids[0].days.length === 5, 'lesson days editable');
  await p.evaluate(() => App.home()); await p.click('.gear');
  ok((await p.textContent('#sheet')).includes('Designed by Muhammad Toffaha'), 'credit line');
  await p.evaluate(() => { App.unpop && App.unpop(); App.onUpdate(JSON.stringify({ code: 7, name: 'x', notes: '', url: 'u' })); });
  ok(!(await p.textContent('#pop')).includes('1.0.7'), 'silent update: no pop-up on its own');
  await p.evaluate(() => { App._manual = true; App.onUpdate(JSON.stringify({ code: 7, name: 'x', notes: '', url: 'u' })); });
  ok((await p.textContent('#pop')).includes('1.0.7'), 'update shown when you check yourself');

  ok(!errs.length, 'no JS errors ' + errs.join(' | '));
  await b.close();
  console.log(failed ? `\n❌ ${failed} failed` : '\n🎉 all UI checks passed');
  process.exit(failed ? 1 : 0);
})();
