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

  // 📋 today's plan
  await p.evaluate(() => App.tab('today'));
  const secs = await p.locator('#todayBody .sec').allTextContents();
  ok(secs.some(s => s.includes('الجديد')) && secs.some(s => s.includes('البعيد')), 'plan has 🟢 new and 🔵 far: ' + secs.join(' | '));
  ok((await p.locator('#todayBody .item').first().textContent()).includes('الملك'), 'new lesson comes first');
  const planMin = await p.evaluate(() => [...document.querySelectorAll('#todayBody .item .m')].reduce((x, e) => { const t = e.textContent; const h = /(\d+) س/.exec(t), m = /(\d+) د/.exec(t); return x + (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0); }, 0));
  ok(planMin >= 60, 'plan fills at least 60 minutes: ' + planMin);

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

  // 📊 stats + report
  await p.evaluate(() => App.tab('stats'));
  ok((await p.textContent('#statsBody')).includes('سورة كاملة') && await p.locator('.juz div').count() === 30, 'stats + 30 juz');
  ok(await p.evaluate(() => document.querySelectorAll('.juz div')[29].classList.contains('full')), 'juz 30 is full');

  // ⚙️ settings
  await p.evaluate(() => App.tab('kset'));
  await p.click('#ksetBody >> text=1 س 30 د'); ok((await st()).kids[0].target === 90, 'target 90 min');
  await p.click('#ksetBody >> text=14 يوم'); ok((await st()).kids[0].nearDays === 14, 'near = 14 days');
  await p.locator('#ksetBody .chips').first().locator('button').nth(1).click();
  ok((await st()).kids[0].days.length === 5, 'lesson days editable');
  await p.evaluate(() => App.home()); await p.click('.gear');
  ok((await p.textContent('#sheet')).includes('Designed by Muhammad Toffaha'), 'credit line');
  await p.evaluate(() => App.onUpdate(JSON.stringify({ code: 7, name: 'x', notes: '', url: 'u' })));
  ok((await p.textContent('#pop')).includes('1.0.7'), '🎁 update pop-up');

  ok(!errs.length, 'no JS errors ' + errs.join(' | '));
  await b.close();
  console.log(failed ? `\n❌ ${failed} failed` : '\n🎉 all UI checks passed');
  process.exit(failed ? 1 : 0);
})();
