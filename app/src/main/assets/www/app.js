/* 🌱 غرس — UI. Native bridge = window.Gr (Kotlin). Falls back to localStorage in a normal browser. */
(function () {
  'use strict';
  const L = window.GL, Q = window.QD;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = window.Gr || {
    load: () => localStorage.getItem('ghars') || '', save: s => localStorage.setItem('ghars', s),
    version: () => '1.0.dev', versionCode: () => 0, checkUpdate: () => App.onUpdate(''), installUpdate: () => {},
    getPref: (k, d) => localStorage.getItem('p_' + k) ?? d, setPref: (k, v) => localStorage.setItem('p_' + k, v),
    share: t => (navigator.share ? navigator.share({ text: t }) : alert(t)), openUrl: u => window.open(u),
    shareFile: (n, c) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([c])); a.download = n; a.click(); },
    importBackup: () => {}, keepOn: () => {}, setReminder: () => {}, theme: () => {}
  };
  const AVATARS = ['🌱', '🌿', '🌳', '🌸', '⭐', '🌙', '🦁', '🦅', '🐎', '🐬', '🚀', '⚽', '📖', '👑'];
  const PALE = ['#e5f3ea', '#fff3d6', '#e3edfd', '#f3e6fd', '#fde6e7', '#dff6f6'];

  let S, kid = null, cur = 'today', timerH = null;
  const today = () => L.dayStr();
  const K = () => kid;
  function load() { let raw = ''; try { raw = N.load(); } catch (e) {} try { S = L.migrate(raw ? JSON.parse(raw) : null); } catch (e) { S = L.newState(); } }
  function save() { try { N.save(JSON.stringify(S)); } catch (e) { toast('⚠️ تعذّر الحفظ'); } }
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), 2300); }
  function sheet(title, html) { $('sheet').innerHTML = `<div class="grab"></div><h3><span>${title}</span><button class="x" onclick="App.close()">✕</button></h3>${html}`; $('sheetBg').classList.add('show'); $('sheet').scrollTop = 0; }
  function close() { $('sheetBg').classList.remove('show'); }
  function pop(html) { $('pop').innerHTML = html; $('popBg').classList.add('show'); }
  function unpop() { $('popBg').classList.remove('show'); }
  const val = id => ($(id) || {}).value;
  const fmtMin = m => { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + ' س' + (m % 60 ? ' ' + (m % 60) + ' د' : '') : m + ' د'; };
  const clock = sec => { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60; return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); };
  const quranUrl = (s, a, b) => `https://quran.com/${s}/${a}-${b}`;
  function ring(pct, txt, c) {
    const r = 24, C = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct));
    return `<div class="ring"><svg viewBox="0 0 58 58"><circle cx="29" cy="29" r="${r}" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="29" cy="29" r="${r}" fill="none" stroke="${c || 'var(--g2)'}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p)}"/></svg><i>${txt}</i></div>`;
  }

  // ---------- 👨‍👧‍👦 kids ----------
  function renderWho() {
    $('kids').innerHTML = S.kids.map((k, i) => {
      const m = liveMin(k), st = L.streak(k, today());
      return `<button class="card kid" onclick="App.openKid('${k.id}')"><div class="av" style="background:${PALE[i % PALE.length]}">${k.av}</div>
        <div><b>${esc(k.name)}</b><span>🔥 ${st} يوم • 📖 ${L.totals(k).surahs} سورة • 🎯 ${k.target} د</span></div>${ring(m / k.target, Math.round(m) + 'د', m >= k.target ? 'var(--gold)' : '')}</button>`;
    }).join('') || '<div class="empty">ضيف كل طفل عشان يبقى ليه بروفايل خاص بيه 👇</div>';
  }
  function kidForm(id) {
    const k = S.kids.find(x => x.id === id) || { name: '', av: AVATARS[S.kids.length % AVATARS.length] }; App._av = k.av;
    sheet(id ? '✏️ تعديل البروفايل' : '➕ طفل جديد', `
      <div class="field"><label>الاسم</label><input id="kName" maxlength="16" value="${esc(k.name)}" placeholder="اسم الطفل"></div>
      <div class="field"><label>الصورة</label><div class="avs">${AVATARS.map(a => `<button class="${a === k.av ? 'on' : ''}" onclick="App._av='${a}';this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this))">${a}</button>`).join('')}</div></div>
      <button class="btn" onclick="App.saveKid('${id || ''}')">💾 حفظ</button>`);
    setTimeout(() => { const i = $('kName'); if (i && !id) i.focus(); }, 250);
  }
  function saveKid(id) {
    const name = val('kName').trim(); if (!name) return toast('✍️ اكتب الاسم');
    let k = S.kids.find(x => x.id === id);
    if (!k) { k = L.newKid(name, App._av); S.kids.push(k); save(); close(); openKid(k.id); return firstRun(); }
    k.name = name; k.av = App._av || k.av; save(); close(); toast('✅ اتحفظ'); render();
  }
  function openKid(id) { kid = S.kids.find(x => x.id === id); S.current = id; save(); $('nav').classList.remove('hide'); tab('today'); }
  function home() { stopTick(); kid = null; $('nav').classList.add('hide'); for (const v of ['who', 'today', 'hifz', 'stats', 'kset']) $('v-' + v).classList.toggle('on', v === 'who'); renderWho(); window.scrollTo(0, 0); }
  function tab(t) {
    cur = t; for (const v of ['who', 'today', 'hifz', 'stats', 'kset']) $('v-' + v).classList.toggle('on', v === t);
    for (const v of ['today', 'hifz', 'stats', 'kset']) $('n-' + v).classList.toggle('on', v === t);
    render(); window.scrollTo(0, 0);
  }
  function head() {
    const k = K(), h = `<button class="ib" onclick="App.home()">➜</button><div class="av" style="background:${PALE[S.kids.indexOf(k) % PALE.length]}">${k.av}</div>
      <b>${esc(k.name)}<small>🔥 ${L.streak(k, today())} يوم ورا بعض</small></b><button class="ib" onclick="App.kidForm('${k.id}')">✏️</button>`;
    ['hd1', 'hd2', 'hd3', 'hd4'].forEach(x => { $(x).innerHTML = h; });
  }
  function render() {
    if (!kid) return renderWho();
    head();
    if (cur === 'today') renderToday(); if (cur === 'hifz') renderHifz(); if (cur === 'stats') renderStats(); if (cur === 'kset') renderKset();
  }
  function firstRun() {
    pop(`<div class="big">🌱</div><h3>أهلاً ${esc(K().name)}!</h3><p class="muted" style="font-weight:700">ابدأ بالمحفوظ القديم، وبعدين كل حصة في الدار سجّل الجديد.</p>
      <button class="btn" onclick="App.unpop();App.oldForm()">📚 أضف السور المحفوظة قبل كده</button>
      <button class="btn ghost" style="margin-top:10px" onclick="App.unpop();App.portionForm()">➕ أضف من آية لآية</button>
      <button class="btn ghost" style="margin-top:10px" onclick="App.unpop();App.tab('kset')">⚙️ أيام الدار ووقت المراجعة</button>`);
  }

  // ---------- ⏱️ timer ----------
  const liveMin = k => ((k.log[today()] || {}).min || 0) + (k.timer && k.timer.day === today() ? (Date.now() - k.timer.start) / 60000 : 0);
  function startTimer() { const k = K(); if (k.timer) return; k.timer = { start: Date.now(), day: today() }; save(); N.keepOn(true); tick(); renderToday(); toast('▶️ بدأت المراجعة… بالتوفيق 🤲'); }
  function pauseTimer(silent) {
    const k = K(); if (!k || !k.timer) return;
    const m = Math.min(180, (Date.now() - k.timer.start) / 60000); L.addMinutes(k, k.timer.day, m); k.timer = null; save(); N.keepOn(false); stopTick();
    if (!silent) { renderToday(); const done = (k.log[today()] || {}).min >= k.target; if (done && !celebrated.has(k.id + today())) { celebrated.add(k.id + today()); celebrate(); } else toast('⏸️ اتسجّل ' + Math.round(m) + ' دقيقة'); }
  }
  function tick() {
    stopTick();
    timerH = setInterval(() => {
      const k = K(); if (!k || !k.timer) return stopTick();
      const m = liveMin(k), el = $('tClock'); if (el) { el.textContent = clock(m * 60); $('tBar').style.width = Math.min(100, m / k.target * 100) + '%'; }
      if (!celebrated.has(k.id + today()) && m >= k.target && (m - (Date.now() - k.timer.start) / 60000) < k.target) { celebrated.add(k.id + today()); celebrate(); }
    }, 1000);
  }
  const celebrated = new Set();
  function stopTick() { clearInterval(timerH); timerH = null; }
  function addManual() {
    pop(`<div class="big">✍️</div><h3>سجّل وقت مراجعة</h3><p class="muted" style="font-weight:700">لو راجعتوا من غير المؤقت</p>
      <div class="chips" style="justify-content:center;margin:12px 0">${[15, 30, 45, 60, 90, 120].map(m => `<button onclick="App.doManual(${m})">${fmtMin(m)}</button>`).join('')}</div>
      <button class="btn ghost" onclick="App.unpop()">إلغاء</button>`);
  }
  function doManual(m) { L.addMinutes(K(), today(), m); save(); unpop(); renderToday(); if (liveMin(K()) >= K().target) celebrate(); else toast('✅ +' + m + ' دقيقة'); }
  function celebrate() {
    const k = K(); tone();
    pop(`<div class="big">🏆</div><h3>ما شاء الله يا ${esc(k.name)}!</h3><p style="font-weight:700">وصلت لهدف النهارده: ${fmtMin(k.target)} مراجعة</p>
      <p style="font-weight:800;color:var(--gold);font-size:20px">🔥 ${L.streak(k, today())} يوم ورا بعض</p><p class="amiri" style="font-size:22px;color:var(--g)">«خيركم من تعلّم القرآن وعلّمه»</p>
      <button class="btn gold" onclick="App.unpop()">الحمد لله 🤲</button>`);
  }
  let ac;
  function tone() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); [523, 659, 784, 1047].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.13; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.55); }); } catch (e) {} }

  // ---------- 📋 today ----------
  function renderToday() {
    const k = K(), d = today(), p = L.todayPlan(k, d), log = L.logOf(k, d), m = liveMin(k), run = !!k.timer; save();
    const by = { new: [], near: [], far: [], prep: [] }; p.items.forEach(x => by[x.kind].push(x));
    const doneN = p.items.filter(x => log.done[x.key]).length, dn = new Date();
    const lessonCard = p.lesson ? (p.lessonAdded ? `<div class="lesson"><i>✅</i><span><b>اتسجّل جديد النهارده</b><small>يوم الدار • بارك الله فيه</small></span></div>`
      : `<button class="lesson" onclick="App.portionForm('lesson')"><i>🕌</i><span><b>النهارده يوم الدار — سجّل الجديد</b><small>دوس هنا لما يرجع: السورة ومن آية لآية</small></span></button>`) : '';
    const sec = (kind, list, extra) => list.length ? `<div class="sec" style="color:${L.KINDS[kind].c}">${L.KINDS[kind].icon} ${L.KINDS[kind].name}<span>${fmtMin(list.reduce((x, y) => x + y.min, 0))}${extra || ''}</span><i></i></div>` + list.map(itemRow).join('') : '';
    $('todayBody').innerHTML = `
      <div class="dayhead"><span>📅 ${L.DAYS[dn.getDay()]} ${dn.getDate()}/${dn.getMonth() + 1}</span>${p.lesson ? '<span class="badge">🕌 يوم الدار</span>' : ''}</div>
      <div class="timer"><div class="sub">⏱️ مراجعة النهارده</div><div class="t" id="tClock">${clock(m * 60)}</div>
        <div class="sub">الهدف ${fmtMin(k.target)} • خلّصتوا ${doneN} من ${p.items.length}</div>
        <div class="bar"><i id="tBar" style="width:${Math.min(100, m / k.target * 100)}%"></i></div>
        <div class="btns"><button onclick="App.${run ? 'pauseTimer()' : 'startTimer()'}">${run ? '⏸️ وقفة' : (m > 0 ? '▶️ كمّل' : '▶️ ابدأ المراجعة')}</button><button class="alt" onclick="App.addManual()">✍️ سجّل وقت</button></div></div>
      ${lessonCard}
      ${p.items.length ? '' : `<div class="card empty">لسه مفيش محفوظ مسجّل 🌱<br><br><button class="btn" onclick="App.oldForm()">📚 أضف المحفوظ القديم</button><br><button class="btn ghost" onclick="App.portionForm()">➕ أضف من آية لآية</button></div>`}
      ${sec('new', by.new, ' • ×2')}${sec('near', by.near, p.nearTurns > 1 ? ` • على ${p.nearTurns} أيام` : '')}${sec('far', by.far, p.farCycle ? ` • دورة كاملة كل ${p.farCycle} يوم` : '')}${sec('prep', by.prep)}
      ${p.items.length ? `<p class="muted" style="text-align:center;font-weight:700;font-size:13px">⏱️ الأوقات تقريبية: ${k.minPage} دقايق للصفحة (تتغير من الإعدادات)</p>` : ''}`;
    if (run) tick();
  }
  function itemRow(x) {
    const k = K(), r = L.logOf(k, today()).done[x.key], sur = Q.surah(x.s), full = x.a === 1 && x.b === sur.ayahs;
    if (x.s2) return `<button class="item${r ? ' done' : ''}" style="--k:${L.KINDS[x.kind].c}" onclick="App.itemTap('${x.key}')"><span class="ck">${r ? ['', '⚠️', '👍', '⭐'][r] : ''}</span>
      <span><b class="amiri">${sur.name} ← ${Q.surah(x.s2).name}</b><small>${x.parts.length} سور: ${x.parts.map(v => Q.surah(v.s).name).join('، ')}</small></span><span class="m">${fmtMin(x.min)}</span></button>`;
    const tag = x.tag === ':weak' ? '<span class="weak"> • ⚠️ محتاج تثبيت</span>' : x.round ? ` • 🔁 جولة ${x.round}` : x.kind === 'prep' ? ' • استماع + قراية' : '';
    return `<button class="item${r ? ' done' : ''}" style="--k:${L.KINDS[x.kind].c}" onclick="App.itemTap('${x.key}')"><span class="ck">${r ? ['', '⚠️', '👍', '⭐'][r] : ''}</span>
      <span><b class="amiri">${sur.name}</b><small>${full ? 'كاملة' : 'من آية ' + x.a + ' إلى ' + x.b}${tag}</small></span><span class="m">${fmtMin(x.min)}</span></button>`;
  }
  function itemTap(key) {
    const k = K(), p = L.todayPlan(k, today()), x = p.items.find(i => i.key === key); if (!x) return;
    const r = L.logOf(k, today()).done[key], sur = Q.surah(x.s);
    App._item = x;
    pop(`<h3 class="amiri" style="font-size:28px">${sur.name}${x.s2 ? ' ← ' + Q.surah(x.s2).name : ''}</h3><p class="muted" style="font-weight:700;margin:0">${x.s2 ? x.parts.length + ' سور كاملة' : x.a === 1 && x.b === sur.ayahs ? 'السورة كاملة' : 'من آية ' + x.a + ' إلى ' + x.b} • ${L.KINDS[x.kind].icon} ${L.KINDS[x.kind].name}</p>
      <p style="font-weight:800;margin:14px 0 0">${x.kind === 'prep' ? 'سمعتوا وقريتوا الدرس الجاي؟' : 'التسميع كان إزاي؟'}</p>
      <div class="rates"><button class="r3" onclick="App.doRate(3)">⭐ ممتاز</button><button class="r2" onclick="App.doRate(2)">👍 كويس</button>${x.kind === 'prep' ? '' : '<button class="r1" onclick="App.doRate(1)">⚠️ محتاج مراجعة</button>'}</div>
      <button class="ayah-link" onclick="Gr.openUrl('${quranUrl(x.s, x.a, x.b)}')">📖 افتح الآيات (quran.com)</button>
      ${r ? '<br><br><button class="muted" style="font-weight:800" onclick="App.doRate(0)">↩️ شيل العلامة</button>' : ''}
      <button class="btn ghost" style="margin-top:14px" onclick="App.unpop()">رجوع</button>`);
  }
  function doRate(r) {
    const k = K(), x = App._item; if (r) L.rate(k, today(), x, r); else L.unrate(k, today(), x);
    save(); unpop(); renderToday();
    if (r === 1) toast('⚠️ هترجعلكم بكرة للتثبيت'); else if (r) toast(r === 3 ? 'ما شاء الله ⭐' : 'تمام 👍');
  }

  // ---------- 📖 portions ----------
  let pf = {};
  function portionForm(mode, pid) {
    const k = K(), p = pid ? k.portions.find(x => x.id === pid) : null;
    const lastNew = L.nextLesson(k, today());
    pf = p ? { s: p.s, a: p.a, b: p.b, kind: p.kind, src: p.src, date: p.date, id: p.id }
      : { s: lastNew ? lastNew.s : 114, a: lastNew ? lastNew.a : 1, b: lastNew ? lastNew.b : Q.AYAHS[113], kind: 'auto', src: mode === 'old' ? 'old' : 'dar', date: today(), id: '' };
    sheet(p ? '✏️ تعديل' : mode === 'lesson' ? '🕌 جديد الدار النهارده' : '➕ حفظ جديد', `
      <div class="field"><label>السورة</label><div class="picked" onclick="App.toggleList()"><b id="pfName"></b><small class="muted" id="pfInfo"></small><span>▾</span></div>
        <div id="pfList" hidden><input id="pfSearch" placeholder="🔍 دوّر باسم السورة أو رقمها" oninput="App.filterS(this.value)" style="margin-top:8px"><div class="slist" id="pfS"></div></div></div>
      <div class="field"><label>الآيات</label><div class="range">
        <div class="stepper"><button onclick="App.step('a',-1)">−</button><input id="pfA" type="number" inputmode="numeric" oninput="App.pfIn()"><button onclick="App.step('a',1)">+</button></div>
        <span style="font-weight:800">إلى</span>
        <div class="stepper"><button onclick="App.step('b',-1)">−</button><input id="pfB" type="number" inputmode="numeric" oninput="App.pfIn()"><button onclick="App.step('b',1)">+</button></div></div>
        <div class="chips" style="margin-top:8px"><button onclick="App.wholeS()">📗 السورة كاملة</button><button onclick="App.openPf()">📖 افتح الآيات</button></div></div>
      <div class="field"><label>النوع</label><div class="chips k" id="pfKind">${[['auto', '🤖 تلقائي'], ['new', '🟢 جديد'], ['near', '🟡 ماضي قريب'], ['far', '🔵 ماضي بعيد']].map(([v, n]) => `<button data-k="${v}" onclick="App.pfSet('kind','${v}')">${n}</button>`).join('')}</div>
        <p class="muted" style="font-size:13px;font-weight:700;margin:6px 4px 0" id="pfHint"></p></div>
      <div class="field"><label>منين؟</label><div class="chips" id="pfSrc"><button data-v="dar" onclick="App.pfSet('src','dar')">🕌 درس من الدار</button><button data-v="old" onclick="App.pfSet('src','old')">📚 محفوظ قبل كده</button></div></div>
      <div class="field"><label>التاريخ</label><input id="pfDate" type="date" value="${pf.date}" onchange="App.pfSet('date',this.value)"></div>
      <button class="btn" onclick="App.savePortion()">💾 حفظ</button>
      ${p ? `<button class="btn ghost" style="margin-top:10px;color:var(--red)" onclick="App.delPortion('${p.id}')">🗑️ مسح</button>` : ''}`);
    pfDraw();
  }
  function pfDraw() {
    const sur = Q.surah(pf.s);
    $('pfName').textContent = sur.name; $('pfInfo').textContent = `${sur.n} • ${sur.ayahs} آية`;
    $('pfA').value = pf.a; $('pfB').value = pf.b; $('pfA').max = $('pfB').max = sur.ayahs;
    $('pfKind').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === pf.kind));
    $('pfSrc').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === pf.src));
    $('pfHint').textContent = pf.kind === 'auto' ? `🤖 آخر درس من الدار = جديد • لحد ${K().nearDays} يوم = قريب • أقدم = بعيد` : 'النوع ده ثابت ومش هيتغير لوحده';
  }
  function toggleList() { const l = $('pfList'); l.hidden = !l.hidden; if (!l.hidden) { filterS(''); $('pfSearch').value = ''; } }
  function filterS(q) {
    q = String(q || '').trim(); const m = L.memorized(K());
    const list = Q.SURAHS.slice().reverse().filter(s => !q || s.name.includes(q.replace(/^سورة\s*/, '')) || String(s.n) === q);
    $('pfS').innerHTML = list.map(s => { const got = m[s.n] ? m[s.n].size : 0;
      return `<button class="${s.n === pf.s ? 'on' : ''}" onclick="App.pickS(${s.n})"><span style="display:flex;align-items:center"><span class="n">${s.n}</span><b>${s.name}</b></span><small>${s.ayahs} آية${got ? ' • ✅ ' + (got === s.ayahs ? 'محفوظة' : got) : ''}</small></button>`; }).join('');
  }
  function pickS(n) { pf.s = n; const m = L.memorized(K())[n]; let a = 1; while (m && m.has(a) && a < Q.AYAHS[n - 1]) a++; pf.a = a; pf.b = Math.min(Q.AYAHS[n - 1], a + 4); $('pfList').hidden = true; pfDraw(); }
  function pfIn() { pf.a = Number(val('pfA')) || 1; pf.b = Number(val('pfB')) || pf.a; }
  function step(w, d) { const max = Q.AYAHS[pf.s - 1]; pfIn(); pf[w] = Math.min(max, Math.max(1, pf[w] + d)); if (pf.a > pf.b) { if (w === 'a') pf.b = pf.a; else pf.a = pf.b; } pfDraw(); }
  function wholeS() { pf.a = 1; pf.b = Q.AYAHS[pf.s - 1]; pfDraw(); }
  function openPf() { pfIn(); N.openUrl(quranUrl(pf.s, pf.a, Math.max(pf.a, pf.b))); }
  function pfSet(k, v) { pf[k] = v; pfDraw(); }
  function savePortion() {
    pfIn(); const k = K(), max = Q.AYAHS[pf.s - 1];
    if (!L.validRange(pf.s, pf.a, pf.b)) return toast(`⚠️ الآيات لازم تكون من 1 لـ ${max}، والبداية قبل النهاية`);
    if (pf.id) Object.assign(k.portions.find(x => x.id === pf.id), { s: pf.s, a: pf.a, b: pf.b, kind: pf.kind, src: pf.src, date: pf.date || today() });
    else L.addPortion(k, pf.s, pf.a, pf.b, { kind: pf.kind, src: pf.src, date: pf.date || today() });
    k.farDay = null; save(); close(); toast('✅ ' + Q.surah(pf.s).name + ' ' + pf.a + '–' + pf.b); render();
  }
  function delPortion(id) {
    pop(`<div class="big">🗑️</div><p style="font-weight:800">تمسح الجزء ده من المحفوظ؟</p><div class="row2"><button class="btn red" onclick="App.doDel('${id}')">مسح</button><button class="btn ghost" onclick="App.unpop()">لا</button></div>`);
  }
  function doDel(id) { const k = K(); k.portions = k.portions.filter(p => p.id !== id); delete k.weak[id]; k.farDay = null; save(); unpop(); close(); render(); }
  /** 📚 many whole surahs at once (what he memorized before) */
  let picked = new Set();
  function oldForm() {
    picked = new Set(); const m = L.memorized(K());
    sheet('📚 السور المحفوظة قبل كده', `<p class="muted" style="font-weight:700;margin-top:-6px">دوس على كل سورة محفوظة كاملة. هتتسجّل 🔵 ماضي بعيد (وتقدر تغيّرها بعدين).</p>
      <div class="chips" style="margin-bottom:10px"><button onclick="App.pickRange(78,114)">جزء عمّ كله</button><button onclick="App.pickRange(67,77)">جزء تبارك</button><button onclick="App.pickRange(0,0)">مسح الاختيار</button></div>
      <div class="grid-s" id="oldGrid">${Q.SURAHS.slice().reverse().map(s => `<button id="og${s.n}" class="${m[s.n] && m[s.n].size === s.ayahs ? 'had' : ''}" onclick="App.pickOld(${s.n})">${s.name}</button>`).join('')}</div>
      <div class="field" style="margin-top:12px"><label>النوع</label><div class="chips k" id="oldKind">${[['far', '🔵 ماضي بعيد'], ['near', '🟡 ماضي قريب'], ['auto', '🤖 تلقائي']].map(([v, n]) => `<button data-k="${v}" class="${v === 'far' ? 'on' : ''}" onclick="App._ok='${v}';this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this))">${n}</button>`).join('')}</div></div>
      <button class="btn" id="oldSave" onclick="App.saveOld()">💾 حفظ (0)</button>`);
    App._ok = 'far';
  }
  function pickOld(n) { picked.has(n) ? picked.delete(n) : picked.add(n); $('og' + n).classList.toggle('on', picked.has(n)); $('oldSave').textContent = `💾 حفظ (${picked.size})`; }
  function pickRange(a, b) { if (!a) { picked.forEach(n => $('og' + n).classList.remove('on')); picked.clear(); } else for (let n = a; n <= b; n++) { picked.add(n); $('og' + n).classList.add('on'); } $('oldSave').textContent = `💾 حفظ (${picked.size})`; }
  function saveOld() {
    if (!picked.size) return toast('👆 اختار سورة واحدة على الأقل');
    const k = K(), m = L.memorized(k); let n = 0;
    [...picked].sort((x, y) => y - x).forEach(s => { if (m[s] && m[s].size === Q.AYAHS[s - 1]) return; L.addPortion(k, s, 1, Q.AYAHS[s - 1], { src: 'old', kind: App._ok, date: L.addDays(today(), -60) }); n++; });
    k.farDay = null; save(); close(); toast(`✅ اتضاف ${n} سورة`); render();
  }

  function renderHifz() {
    const k = K(), g = L.groups(k, today());
    const row = p => { const kd = L.kindOf(k, p, today()); return `<button class="por" onclick="App.portionForm(null,'${p.id}')"><span class="dot" style="background:${L.KINDS[kd].c}"></span>
      <span><b class="amiri">${Q.surah(p.s).name}</b><small>${p.a === 1 && p.b === Q.AYAHS[p.s - 1] ? 'كاملة' : 'آية ' + p.a + ' – ' + p.b} • ${p.src === 'dar' ? '🕌' : '📚'} ${p.date}${k.weak[p.id] ? ' • ⚠️' : ''}</small></span>
      <span class="k" style="background:${L.KINDS[kd].c}">${p.kind === 'auto' ? '🤖 ' : '📌 '}${L.KINDS[kd].name.replace('الماضي ', '')}</span></button>`; };
    const block = kd => `<div class="sec" style="color:${L.KINDS[kd].c}">${L.KINDS[kd].icon} ${L.KINDS[kd].name}<span>${g[kd].length} • ${g[kd].reduce((x, p) => x + L.pagesP(p), 0).toFixed(1)} صفحة</span><i></i></div>
      <div class="card" style="padding:6px 12px">${g[kd].map(row).join('') || '<div class="empty" style="padding:10px">—</div>'}</div>`;
    $('hifzBody').innerHTML = `<div class="row2" style="margin-bottom:12px"><button class="btn" onclick="App.portionForm()">➕ من آية لآية</button><button class="btn ghost" onclick="App.oldForm()">📚 سور كاملة</button></div>
      <div class="legend"><span>🤖 تلقائي</span><span>📌 ثابت (انت اخترته)</span><span>🕌 من الدار</span><span>📚 قديم</span></div>
      ${block('new')}${block('near')}${block('far')}
      <p class="muted" style="text-align:center;font-weight:700;font-size:13px">دوس على أي جزء عشان تغيّر نوعه (جديد / قريب / بعيد) أو تعدّله</p>`;
  }

  // ---------- 📊 stats ----------
  function renderStats() {
    const k = K(), t = L.totals(k), w = L.week(k, today()), mx = Math.max(k.target * 1.2, ...w.map(x => x.min)), st = L.streak(k, today());
    const tot = w.reduce((x, y) => x + y.min, 0);
    $('statsBody').innerHTML = `
      <div class="big3"><div><b>${t.ayahs}</b><small>آية محفوظة</small></div><div><b>${t.surahs}</b><small>سورة كاملة</small></div><div><b>${t.pct.toFixed(1)}%</b><small>من القرآن</small></div></div>
      <div class="big3"><div><b>🔥 ${st}</b><small>يوم ورا بعض</small></div><div><b>${fmtMin(tot)}</b><small>آخر 7 أيام</small></div><div><b>${t.pages.toFixed(1)}</b><small>صفحة</small></div></div>
      <div class="card"><b>⏱️ دقايق المراجعة — آخر 7 أيام</b> <span class="muted" style="font-size:13px;font-weight:700">(الخط الدهبي = الهدف)</span>
        <div style="position:relative"><div class="week">${w.map(x => `<div><b>${x.min || ''}</b><i class="${x.min >= k.target ? 'ok' : ''}" style="height:${x.min / mx * 100}%"></i>${x.day.replace('ال', '').slice(0, 4)}</div>`).join('')}</div>
        <div class="goal" style="position:absolute;left:0;right:0;bottom:calc(${k.target / mx * 128}px + 18px)"></div></div></div>
      <div class="card"><b>📗 الأجزاء</b><div class="juz" style="margin-top:10px">${t.juz.map((f, i) => `<div class="${f > 0.99 ? 'full' : ''}"><i style="height:${f * 100}%"></i><span>${i + 1}</span></div>`).join('')}</div></div>
      <button class="btn" onclick="App.shareReport()">📤 ابعت تقرير الأسبوع (واتساب)</button>`;
  }
  function shareReport() { N.share(L.report(K(), today())); }

  // ---------- ⚙️ kid settings ----------
  function renderKset() {
    const k = K(), dn = [6, 0, 1, 2, 3, 4, 5];
    $('ksetBody').innerHTML = `
      <div class="card"><b>🕌 أيام دار التحفيظ</b><p class="muted" style="font-size:13px;font-weight:700;margin:4px 0 10px">في الأيام دي هيفكّرك تسجّل الجديد (${k.days.length} أيام في الأسبوع)</p>
        <div class="chips">${dn.map(d => `<button class="${k.days.includes(d) ? 'on' : ''}" onclick="App.toggleDay(${d})">${L.DAYS[d]}</button>`).join('')}</div></div>
      <div class="card"><b>🎯 وقت المراجعة كل يوم</b><div class="chips" style="margin-top:10px">${[60, 90, 120, 150, 180].map(m => `<button class="${k.target === m ? 'on' : ''}" onclick="App.kset('target',${m})">${fmtMin(m)}</button>`).join('')}</div></div>
      <div class="card"><b>🟡 الماضي القريب لحد كام يوم؟</b><p class="muted" style="font-size:13px;font-weight:700;margin:4px 0 10px">اللي اتحفظ من الدار من أقل من كده = قريب (بيتراجع كل يوم). الأقدم = بعيد (بيتراجع بالدور).</p>
        <div class="chips">${[7, 14, 21, 30, 45, 60, 90].map(m => `<button class="${k.nearDays === m ? 'on' : ''}" onclick="App.kset('nearDays',${m})">${m} يوم</button>`).join('')}</div></div>
      <div class="card"><b>📄 الصفحة بتاخد كام دقيقة؟</b><p class="muted" style="font-size:13px;font-weight:700;margin:4px 0 10px">عشان نحسب وقت كل جزء في الخطة</p>
        <div class="chips">${[3, 4, 5, 6, 8, 10].map(m => `<button class="${k.minPage === m ? 'on' : ''}" onclick="App.kset('minPage',${m})">${m} د</button>`).join('')}</div></div>
      <div class="card"><b>⏰ تذكير المراجعة</b><div style="display:flex;gap:10px;align-items:center;margin-top:10px"><input type="time" id="remT" value="${k.remind}" style="flex:1"><button class="btn sm" onclick="App.saveRemind()">حفظ</button></div>
        <p class="muted" style="font-size:13px;font-weight:700;margin:8px 4px 0">إشعار كل يوم لو لسه موصلش للهدف</p></div>
      <button class="btn ghost" onclick="App.kidForm('${k.id}')">✏️ الاسم والصورة</button>
      <button class="btn ghost" style="margin-top:10px;color:var(--red)" onclick="App.delKid('${k.id}')">🗑️ مسح بروفايل ${esc(k.name)}</button>`;
  }
  function toggleDay(d) { const k = K(); k.days = k.days.includes(d) ? k.days.filter(x => x !== d) : k.days.concat(d); save(); renderKset(); }
  function kset(key, v) { K()[key] = v; K().farDay = null; save(); renderKset(); toast('✅ اتحفظ'); }
  function saveRemind() { K().remind = val('remT') || '17:00'; save(); syncRemind(); toast('⏰ التذكير الساعة ' + K().remind); }
  function syncRemind() { const t = S.kids.map(k => k.remind).filter(Boolean).sort()[0]; try { N.setReminder(t || ''); } catch (e) {} }
  function delKid(id) {
    const k = S.kids.find(x => x.id === id);
    pop(`<div class="big">⚠️</div><h3>مسح ${esc(k.name)}؟</h3><p class="muted" style="font-weight:700">كل المحفوظ والمراجعات بتاعته هتتمسح. اعمل نسخة احتياطية الأول.</p>
      <div class="row2"><button class="btn red" onclick="App.doDelKid('${id}')">مسح</button><button class="btn ghost" onclick="App.unpop()">لا</button></div>`);
  }
  function doDelKid(id) { S.kids = S.kids.filter(k => k.id !== id); save(); unpop(); home(); syncRemind(); }

  // ---------- ⚙️ app settings, backup, 🎁 updates ----------
  const prefOn = (k, d) => String(N.getPref(k, d)) === 'true';
  function appSettings() {
    sheet('⚙️ الإعدادات', `<div class="card">
      <div class="set"><span>🌙 الوضع الليلي</span><label class="switch"><input type="checkbox" ${prefOn('dark', 'false') ? 'checked' : ''} onchange="App.setDark(this.checked)"><span></span></label></div>
      <div class="set"><span>🤫 تحديث تلقائي صامت (مرة يومياً)</span><label class="switch"><input type="checkbox" ${prefOn('auto', 'true') ? 'checked' : ''} onchange="App.pref('auto',this.checked)"><span></span></label></div>
      <div class="set"><span>📶 التحديث على الواي فاي فقط</span><label class="switch"><input type="checkbox" ${prefOn('wifi', 'true') ? 'checked' : ''} onchange="App.pref('wifi',this.checked)"><span></span></label></div>
      <div class="set"><span>🔍 البحث عن تحديث</span><button class="btn ghost sm" onclick="App.checkNow()">افحص الآن</button></div>
      <div class="set"><span>ℹ️ الإصدار</span><b style="direction:ltr">${esc(N.version())}</b></div></div>
      <div class="card"><b>💾 نسخة احتياطية</b><p class="muted" style="font-size:14px;font-weight:700;margin:6px 0 10px">كل البيانات على الموبايل. احفظ نسخة على Drive أو واتساب.</p>
        <div class="row2"><button class="btn" onclick="App.backup()">📤 حفظ نسخة</button><button class="btn ghost" onclick="App.restore()">📥 استرجاع</button></div></div>
      <div class="credit">Designed by Muhammad Toffaha</div>`);
  }
  function setDark(on) { N.setPref('dark', String(on)); document.documentElement.dataset.theme = on ? 'dark' : 'light'; try { N.theme(on); } catch (e) {} }
  function pref(k, v) { N.setPref(k, String(v)); }
  function backup() { N.shareFile('ghars-backup-' + today() + '.json', JSON.stringify(S), 'application/json'); }
  function restore() { N.importBackup(); }
  function onImport(text) {
    try { const s = JSON.parse(text); if (!s || !Array.isArray(s.kids)) throw 0; App._imp = s;
      pop(`<div class="big">📥</div><h3>استرجاع النسخة؟</h3><p class="muted" style="font-weight:700">${s.kids.length} بروفايل. البيانات الحالية هتتبدل.</p><div class="row2"><button class="btn" onclick="App.doImport()">استرجاع</button><button class="btn ghost" onclick="App.unpop()">لا</button></div>`);
    } catch (e) { toast('⚠️ الملف مش نسخة غرس'); }
  }
  function doImport() { S = L.migrate(App._imp); save(); unpop(); close(); home(); syncRemind(); toast('✅ تم الاسترجاع'); }
  function checkNow() { App._manual = true; toast('🔍 بندوّر…'); N.checkUpdate(); }
  function onUpdate(json) {
    let u = null; try { u = json ? JSON.parse(json) : null; } catch (e) {}
    App._upd = u && u.code > Number(N.versionCode()) ? u : null;
    if (App._upd) { if (App._manual || String(N.getPref('seen', '')) !== String(App._upd.code)) showUpdate(); }
    else if (App._manual) toast('✅ عندك أحدث نسخة ' + N.version());
    App._manual = false;
  }
  function showUpdate() {
    const u = App._upd; if (!u) return; N.setPref('seen', String(u.code)); close();
    pop(`<div class="big">🎁</div><h3>تحديث جديد!</h3><p class="muted" dir="ltr" style="font-weight:700">${esc(N.version())} → <b>1.0.${u.code}</b></p>
      <div class="prog" id="uProg" hidden><i></i></div>
      <div class="row2" id="uBtns"><button class="btn" onclick="App.doUpdate()">⬇️ حدّث</button><button class="btn ghost" onclick="App.unpop()">بعدين</button></div>`);
  }
  function doUpdate() { $('uProg').hidden = false; $('uBtns').innerHTML = '<span class="muted" style="grid-column:1/-1;font-weight:800">⏳ بينزّل…</span>'; N.installUpdate(App._upd.url); }
  function onProgress(p) { const i = document.querySelector('#uProg i'); if (i) i.style.width = Math.round(p * 100) + '%'; }
  function onInstallMsg(m) { toast(m); if (/فشل|⚠️|🔐/.test(m)) unpop(); }

  window.App = {
    home, tab, openKid, kidForm, saveKid, startTimer, pauseTimer, addManual, doManual, itemTap, doRate, portionForm, toggleList, filterS, pickS, pfIn, step,
    wholeS, openPf, pfSet, savePortion, delPortion, doDel, oldForm, pickOld, pickRange, saveOld, shareReport, toggleDay, kset, saveRemind, delKid, doDelKid,
    appSettings, setDark, pref, backup, restore, onImport, doImport, checkNow, onUpdate, showUpdate, doUpdate, onProgress, onInstallMsg, close, unpop, render,
    /** the app went to the background: keep the timer running (time is counted from the start), just stop drawing */
    pause() { stopTick(); }, resume() { if (kid && kid.timer) tick(); if (kid) render(); },
    back() {
      if ($('popBg').classList.contains('show')) { unpop(); return true; }
      if ($('sheetBg').classList.contains('show')) { close(); return true; }
      if (kid) { home(); return true; }
      return false;
    }
  };
  if (!window.Gr) window.Gr = N;

  load();
  if (String(N.getPref('dark', 'false')) === 'true') setDark(true); else document.documentElement.dataset.theme = 'light';
  // a timer left running yesterday: count it for yesterday, up to 3 hours
  for (const k of S.kids) if (k.timer && k.timer.day !== today()) { L.addMinutes(k, k.timer.day, Math.min(180, (Date.now() - k.timer.start) / 60000)); k.timer = null; }
  save();
  if (S.kids.length === 1) openKid(S.kids[0].id); else home();
  setInterval(() => { if (L.dayStr() !== App._d) { App._d = L.dayStr(); if (kid) render(); } }, 60000); App._d = L.dayStr();
  setTimeout(() => { try { N.checkUpdate(); } catch (e) {} syncRemind(); }, 1500);
})();
