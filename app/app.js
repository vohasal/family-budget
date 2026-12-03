import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

/* ───────── helpers ───────── */
const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MONTHS_SHORT = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const LS_KEY = 'fb_state_v1';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, el = document) => el.querySelector(sel);
const mkey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const parseKey = (k) => { const [y, m] = k.split('-').map(Number); return { y, m: m - 1 }; };
const shiftKey = (k, d) => { const { y, m } = parseKey(k); const t = y * 12 + m + d; return mkey(Math.floor(t / 12), t % 12); };
const nowKey = () => { const d = new Date(); return mkey(d.getFullYear(), d.getMonth()); };
const keyLabel = (k) => { const { y, m } = parseKey(k); return `${MONTHS[m]} ${y}`; };
const monthsBetween = (a, b) => { const A = parseKey(a), B = parseKey(b); return (B.y * 12 + B.m) - (A.y * 12 + A.m); };

function parseNum(s) {
  if (s == null) return 0;
  const n = parseFloat(String(s).replace(/[\s  ]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
const fmtInput = (n, keepZero = false) => (n || (keepZero && n === 0)) ? Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : '';

/* ───────── state ───────── */
let state = null;
const ui = { tab: 'month', editing: false, month: nowKey(), year: new Date().getFullYear(), calc: {}, whatIf: 0 };
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const CAT_COLORS = ['#24388f', '#c2453b', '#2e7d4f', '#b7791f', '#6b46c1', '#0f7c8c', '#a23b72', '#5a6473', '#8a6d3b', '#3b6ea5'];

function seed() { return migrate(seedV1()); }
function seedV1() {
  const cats = [
    ['Жильё', '#24388f'], ['Китай', '#c2453b'], ['Долги', '#a23b72'], ['Техника', '#6b46c1'],
    ['Жизнь', '#2e7d4f'], ['Продукты', '#0f7c8c'], ['Транспорт', '#b7791f'], ['Связь и подписки', '#3b6ea5'],
    ['Кафе и развлечения', '#8a6d3b'], ['Здоровье', '#c2453b'], ['Подарки', '#a23b72'], ['Прочее', '#5a6473'],
  ].map(([name, color]) => ({ id: uid(), name, color }));
  const cat = (n) => cats.find((c) => c.name === n).id;
  const gSave = { id: uid(), name: 'Общие накопления', target: 50_000_000, currency: 'UZS', deadline: '2027-12', initial: 0 };
  const gKz = { id: uid(), name: 'Казахстан', target: 6_000_000, currency: 'UZS', deadline: '2027-07', initial: 0 };
  const M = 1_000_000;
  // доход, аренда, китай, долг, телефон, комп, на жизнь, остаток — как на листке
  const rows = [
    [19, 3, 1, 2, 1, 1, 5, 6], [19, 3, 1, 2, 1.5, 1.5, 5, 5], [20, 4, 2, 3, 1, 1, 5, 4], [20, 7, 1, 0, 1, 1, 6, 4],
    [22, 7, 2, 0, 2, 2, 5, 4], [21, 7, 2, 0, 2, 2, 5, 3], [21, 7, 2, 0, 0, 1, 5, 6], [21, 7, 3, 0, 0, 0, 5, 6],
    [22, 7, 4, 0, 0, 0, 5, 6], [21, 7, 9, 0, 0, 0, 5, 0], [21, 7, 10, 0, 0, 0, 4, 0], [20, 7, 0, 0, 0, 0, 5, 8],
  ];
  const months = {};
  rows.forEach((r, i) => {
    const e = (name, c, v) => (v ? [{ id: uid(), name, cat: cat(c), plan: v * M, fact: null, currency: 'UZS' }] : []);
    months[mkey(2027, i)] = {
      incomes: [{ id: uid(), name: 'Общий бюджет', who: 'both', amount: r[0] * M, currency: 'UZS' }],
      expenses: [
        ...e('Аренда', 'Жильё', r[1]), ...e('Китай', 'Китай', r[2]), ...e('Долг', 'Долги', r[3]),
        ...e('Телефон', 'Техника', r[4]), ...e('Комп', 'Техника', r[5]), ...e('Деньги на жизнь', 'Жизнь', r[6]),
      ],
      savings: r[7] ? [{ id: uid(), goal: i === 6 ? gKz.id : gSave.id, amount: r[7] * M, currency: 'UZS' }] : [],
      note: i === 6 ? 'Остаток — на Казахстан' : '',
    };
  });
  return { v: 1, settings: { names: ['Руслан', 'Аля'], rate: 12500, display: 'UZS' }, categories: cats, goals: [gSave, gKz], months };
}

function migrate(s) {
  if (!s || typeof s !== 'object') return seed();
  s.settings ||= { names: ['Руслан', 'Аля'], rate: 12500, display: 'UZS' };
  s.categories ||= []; s.goals ||= []; s.months ||= {};
  Object.values(s.months).forEach((m) => { delete m.spends; m.personal ||= []; });
  delete s.settings.lifeCat; delete s.settings.lifeSplit; delete s.deleted;
  if ((s.v || 1) < 2) {
    // v2: тип категории (обязательное / жизнь / личное), личное делится пропорционально доходу
    if (s.settings.names[1] === 'Она') s.settings.names[1] = 'Аля';
    const KIND = { 'Жизнь': 'life', 'Продукты': 'life', 'Кафе и развлечения': 'personal' };
    s.categories.forEach((c) => { c.kind ||= KIND[c.name] || 'must'; });
    let pc = s.categories.find((c) => c.kind === 'personal' && c.name === 'Личное');
    if (!pc) { pc = { id: uid(), name: 'Личное', color: '#c04a86', kind: 'personal' }; s.categories.splice(5, 0, pc); }
    const life = s.categories.find((c) => c.name === 'Жизнь');
    for (const [k, m] of Object.entries(s.months)) {
      if (!k.startsWith('2027-')) continue;
      const lifeItems = m.expenses.filter((e) => life && e.cat === life.id && /на жизнь/i.test(e.name));
      if (k < '2027-04') lifeItems.forEach((e) => { e.cat = pc.id; e.name = 'Деньги на жизнь (раздельно)'; });
      else {
        lifeItems.forEach((e) => { e.name = 'Деньги на жизнь (общие)'; });
        if (!m.expenses.some((e) => e.cat === pc.id)) m.expenses.push({ id: uid(), name: 'Личное: гулянки, одежда', cat: pc.id, plan: 0, fact: null, currency: 'UZS' });
      }
    }
    s.v = 2;
  }
  s.categories.forEach((c) => { c.kind ||= 'must'; });
  return s;
}

/* ───────── money ───────── */
const toBase = (amt, cur) => (cur === 'USD' ? (amt || 0) * (state.settings.rate || 1) : (amt || 0));
function fmt(uzs, short = false) {
  const usd = state.settings.display === 'USD';
  let v = usd ? uzs / (state.settings.rate || 1) : uzs;
  const neg = v < 0; v = Math.abs(v);
  let out;
  if (usd) {
    out = short && v >= 10_000 ? `$${(v / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}k` : `$${Math.round(v).toLocaleString('ru-RU')}`;
  } else if (short && v >= 1_000_000) {
    out = `${(v / 1_000_000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`;
  } else if (short && v >= 1000) {
    out = `${Math.round(v / 1000).toLocaleString('ru-RU')} тыс`;
  } else {
    out = `${Math.round(v).toLocaleString('ru-RU')}${short ? '' : ' сум'}`;
  }
  return (neg ? '−' : '') + out;
}

function getMonth(k, create = false) {
  let m = state.months[k];
  if (!m && create) m = state.months[k] = { incomes: [], expenses: [], savings: [], personal: [], note: '' };
  return m;
}
const expVal = (e) => toBase(e.fact != null ? e.fact : e.plan, e.currency);
function monthTotals(k) {
  const m = state.months[k];
  if (!m) return { income: 0, expenses: 0, planned: 0, hasFact: false, rest: 0, saved: 0, free: 0, empty: true };
  const income = m.incomes.reduce((s, i) => s + toBase(i.amount, i.currency), 0);
  const expenses = m.expenses.reduce((s, e) => s + expVal(e), 0);
  const planned = m.expenses.reduce((s, e) => s + toBase(e.plan, e.currency), 0);
  const hasFact = m.expenses.some((e) => e.fact != null);
  const saved = m.savings.reduce((s, x) => s + toBase(x.amount, x.currency), 0);
  const rest = income - expenses;
  return { income, expenses, planned, hasFact, rest, saved, free: rest - saved, empty: false };
}
function goalStats(g) {
  const target = toBase(g.target, g.currency);
  const initial = toBase(g.initial, g.currency);
  const now = nowKey();
  let toDate = initial, planned = initial;
  for (const [k, m] of Object.entries(state.months)) {
    for (const s of m.savings) if (s.goal === g.id) {
      const v = toBase(s.amount, s.currency);
      planned += v; if (k <= now) toDate += v;
    }
  }
  const left = Math.max(0, target - toDate);
  const monthsLeft = g.deadline ? Math.max(1, monthsBetween(now, g.deadline) + 1) : null;
  return { target, toDate, planned, left, monthsLeft, perMonth: monthsLeft ? left / monthsLeft : null, overdue: g.deadline && g.deadline < now && left > 0 };
}

/* ───────── storage / sync ───────── */
const store = { mode: 'local', client: null, timer: null, pending: false, lastRemote: null, clientId: sessionStorage.getItem('fb_cid') || uid(), deferred: false };
sessionStorage.setItem('fb_cid', store.clientId);

const loadLocal = () => { try { const s = localStorage.getItem(LS_KEY); return s ? migrate(JSON.parse(s)) : null; } catch { return null; } };
const saveLocal = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch { /* quota / private mode */ } };

function save() {
  saveLocal();
  if (store.mode !== 'cloud') return;
  store.pending = true; setSync('saving');
  clearTimeout(store.timer);
  store.timer = setTimeout(pushRemote, 700);
}
async function pushRemote() {
  if (!store.loaded) {
    // первая загрузка с сервера не удалась — сначала забираем серверные данные, чтобы не затереть их
    store.pending = false;
    const r = await pullRemote();
    if (r === false) { store.pending = true; setSync('error'); store.timer = setTimeout(pushRemote, 5000); return; }
    if (r === true) { renderView(); toast('Загружены данные с сервера'); return; }
  }
  const updated_at = new Date().toISOString();
  const { error } = await store.client.from('budget').upsert({ id: 'main', data: state, updated_at, updated_by: store.clientId });
  if (error) { setSync('error', error.message); return; }
  store.pending = false; store.lastRemote = updated_at; setSync('ok');
}
async function pullRemote(silent = false) {
  const { data, error } = await store.client.from('budget').select('data, updated_at').eq('id', 'main').maybeSingle();
  if (error) { setSync('error', error.message); return false; }
  store.loaded = true;
  if (!data) return null;
  if (!store.pending && data.updated_at !== store.lastRemote) {
    state = migrate(data.data); store.lastRemote = data.updated_at; saveLocal();
    if (silent) safeRender();
  }
  setSync('ok');
  return true;
}
function setSync(st, msg) {
  store.sync = st;
  const el = $('#sync'); if (!el) return;
  const map = { ok: 'Синхронизировано', saving: 'Сохраняю…', error: 'Нет связи — сохранено на телефоне', local: 'Локальный режим' };
  el.dataset.state = st; el.title = msg || map[st]; el.querySelector('span').textContent = map[st];
}
const isEditing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest('#view'); };
function safeRender() { if (isEditing()) store.deferred = true; else renderView(); }
document.addEventListener('focusout', () => setTimeout(() => { if (store.deferred && !isEditing()) { store.deferred = false; renderView(); } }, 50));

async function boot() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    store.mode = 'local'; state = loadLocal() || seed(); saveLocal(); renderApp(); setSync('local'); return;
  }
  store.mode = 'cloud';
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    store.client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch {
    state = loadLocal() || seed(); renderApp(); setSync('error', 'Не загрузилась библиотека Supabase'); return;
  }
  const { data: { session } } = await store.client.auth.getSession();
  if (!session) return renderLogin();
  afterLogin();
}
async function afterLogin() {
  state = loadLocal();
  if (state) renderApp();
  const r = await pullRemote();
  if (r === null) { state ||= seed(); await pushRemote(); }
  if (!state) state = seed();
  renderApp(); setSync(store.sync === 'error' ? 'error' : 'ok');
  store.client.channel('budget-main')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'budget', filter: 'id=eq.main' }, (p) => {
      const row = p.new; if (!row?.data || row.updated_by === store.clientId || store.pending) return;
      state = migrate(row.data); store.lastRemote = row.updated_at; saveLocal(); safeRender();
      toast('Обновлено с другого устройства');
    }).subscribe();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pullRemote(true); });
}

function renderLogin(err = '') {
  $('#root').innerHTML = `
    <main class="login">
      <form id="login" class="sheet login-card">
        <h1 class="hand">Наш бюджет</h1>
        <p class="muted">Войдите общим аккаунтом — данные увидите вы оба.</p>
        <label>Email<input name="email" type="email" autocomplete="username" required></label>
        <label>Пароль<input name="password" type="password" autocomplete="current-password" required></label>
        ${err ? `<p class="error">${esc(err)}</p>` : ''}
        <button class="btn primary" type="submit">Войти</button>
      </form>
    </main>`;
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    e.target.querySelector('button').disabled = true;
    const { error } = await store.client.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    if (error) return renderLogin(error.message.includes('Invalid') ? 'Неверный email или пароль' : error.message);
    afterLogin();
  });
}

/* ───────── shell ───────── */
const TABS = [
  ['month', 'Месяц', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ['year', 'Год', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ['personal', 'Личное', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>'],
  ['goals', 'Цели', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'],
  ['settings', 'Ещё', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'],
];
function renderApp() {
  pickStartOnce();
  $('#root').innerHTML = `
    <header class="top">
      <div class="brand hand">Наш бюджет</div>
      <nav class="tabs" aria-label="Разделы">
        ${TABS.map(([id, label, ic]) => `<button class="tab" data-tab="${id}" aria-current="${ui.tab === id ? 'page' : 'false'}">
          <svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg><span>${label}</span></button>`).join('')}
      </nav>
      <div id="sync" class="sync" data-state="ok"><i></i><span></span></div>
    </header>
    <main id="view"></main>`;
  setSync(store.mode === 'local' ? 'local' : (store.sync || 'ok'));
  renderView();
}
function renderView() {
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === ui.tab ? 'page' : 'false'));
  const v = $('#view'); if (!v) return;
  // запоминаем, в каком поле был фокус, чтобы после перерисовки вернуть его
  const a = document.activeElement, row = a?.closest?.('[data-id]');
  const keep = a && v.contains(a) && a.matches('input,select,textarea')
    ? (row && a.dataset.f ? `[data-id="${row.dataset.id}"] [data-f="${a.dataset.f}"]` : a.id ? `#${a.id}` : [...a.attributes].filter((x) => x.name.startsWith('data-')).map((x) => `[${x.name}${x.value ? `="${CSS.escape(x.value)}"` : ''}]`).join('')) : null;
  const views = { month: ui.editing ? viewMonth : viewMonthSummary, year: viewYearPlan, personal: viewPersonal, goals: viewGoals, settings: viewSettings };
  v.innerHTML = views[ui.tab]();
  if (ui.tab === 'month' && ui.editing) updateMonthComputed();
  if (ui.tab === 'year') drawCharts();
  if (keep) { const el = v.querySelector(keep); if (el) { el.focus({ preventScroll: true }); } }
}

/* ───────── month view ───────── */
const curBtn = (c) => `<button class="cur" data-act="cur" title="Сменить валюту">${c === 'USD' ? '$' : 'сум'}</button>`;
const delBtn = `<button class="icon-btn del" data-act="del" aria-label="Удалить">×</button>`;
const whoOpts = (v) => [['r0', state.settings.names[0]], ['r1', state.settings.names[1]], ['both', 'Общее']]
  .map(([id, n]) => `<option value="${id}" ${v === id ? 'selected' : ''}>${esc(n)}</option>`).join('');

function viewMonth() {
  const k = ui.month, m = getMonth(k);
  const prev = shiftKey(k, -1);
  const head = `
    <button class="linklike back" data-act="back-month">← Готово, к итогам месяца</button>
    <section class="month-head">
      <button class="icon-btn" data-act="m-prev" aria-label="Предыдущий месяц">‹</button>
      <h1 class="hand">${keyLabel(k)}</h1>
      <button class="icon-btn" data-act="m-next" aria-label="Следующий месяц">›</button>
    </section>`;
  if (!m) {
    return head + `<section class="sheet empty">
      <p>В этом месяце пока пусто.</p>
      <div class="row-actions">
        ${state.months[prev] ? `<button class="btn primary" data-act="copy-prev">Скопировать из «${keyLabel(prev)}»</button>` : ''}
        <button class="btn" data-act="start-empty">Начать с нуля</button>
      </div></section>`;
  }
  const inc = m.incomes.map((i) => `
    <div class="row inc" data-list="incomes" data-id="${i.id}">
      <input class="name" data-f="name" value="${esc(i.name)}" placeholder="Зарплата, фриланс…" aria-label="Название">
      <select data-f="who" aria-label="Чей доход">${whoOpts(i.who)}</select>
      <input class="num" data-f="amount" inputmode="decimal" value="${fmtInput(i.amount)}" placeholder="0" aria-label="Сумма">
      ${curBtn(i.currency)}${delBtn}
    </div>`).join('');
  const catOpts = (v) => (state.categories.some((c) => c.id === v) ? '' : '<option value="" selected>Без категории</option>') + state.categories.map((c) => `<option value="${c.id}" ${v === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const exp = m.expenses.map((e) => {
    const c = state.categories.find((x) => x.id === e.cat);
    return `<div class="row exp" data-list="expenses" data-id="${e.id}" style="--cat:${c?.color || '#5a6473'}">
      <input class="name" data-f="name" value="${esc(e.name)}" placeholder="Например, продукты" aria-label="Название">
      <select data-f="cat" aria-label="Категория">${catOpts(e.cat)}</select>
      <label class="mini"><span>План</span><input class="num" data-f="plan" inputmode="decimal" value="${fmtInput(e.plan)}" placeholder="0" aria-label="План"></label>
      <label class="mini"><span>Факт</span><input class="num fact" data-f="fact" inputmode="decimal" value="${e.fact != null ? fmtInput(e.fact, true) : ''}" placeholder="факт" aria-label="Факт"></label>
      ${curBtn(e.currency)}
      <button class="icon-btn" data-act="spread" title="Повторить в следующих месяцах года" aria-label="Повторить до конца года">⟳</button>
      ${delBtn}
    </div>`;
  }).join('');
  const goalOpts = (v) => state.goals.map((g) => `<option value="${g.id}" ${v === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
  const sav = m.savings.map((s) => `
    <div class="row sav" data-list="savings" data-id="${s.id}">
      <select data-f="goal" class="name" aria-label="Цель">${goalOpts(s.goal)}</select>
      <input class="num" data-f="amount" inputmode="decimal" value="${fmtInput(s.amount)}" placeholder="0" aria-label="Сумма">
      ${curBtn(s.currency)}${delBtn}
    </div>`).join('');
  return head + `
    <section id="summary" class="summary"></section>
    <p id="pers" class="pers"></p>
    <div class="month-grid">
      <div>
        <section class="sheet">
          <div class="sheet-head"><h2>Доходы</h2><b id="sum-inc"></b></div>
          <div class="rows">${inc || '<p class="muted">Добавьте зарплаты и другие поступления.</p>'}</div>
          <button class="btn ghost" data-act="add" data-list="incomes">+ Доход</button>
        </section>
        <section class="sheet">
          <div class="sheet-head"><h2>Расходы</h2><b id="sum-exp"></b></div>
          <p class="hint">«План» — сколько закладываете. «Факт» заполняйте, когда потратили: считается он.</p>
          <div class="rows">${exp || '<p class="muted">Добавьте аренду, продукты, связь — всё, что уходит за месяц.</p>'}</div>
          <button class="btn ghost" data-act="add" data-list="expenses">+ Расход</button>
        </section>
      </div>
      <div>
        <section class="sheet">
          <div class="sheet-head"><h2>Откладываем</h2><b id="sum-sav"></b></div>
          <div class="rows">${state.goals.length ? (sav || '<p class="muted">Распределите остаток по целям.</p>') : '<p class="muted">Сначала создайте цель во вкладке «Цели».</p>'}</div>
          ${state.goals.length ? '<button class="btn ghost" data-act="add" data-list="savings">+ В цель</button>' : '<button class="btn ghost" data-tab="goals">Создать цель</button>'}
        </section>
        <section class="sheet">
          <div class="sheet-head"><h2>По категориям</h2></div>
          <div id="cats"></div>
        </section>
        <section class="sheet">
          <div class="sheet-head"><h2>Заметка</h2></div>
          <textarea data-note rows="3" placeholder="Например: в июле поездка, отложить на подарки…">${esc(m.note)}</textarea>
        </section>
        <button class="btn ghost danger" data-act="clear-month">Очистить месяц</button>
      </div>
    </div>`;
}
function updateMonthComputed() {
  const k = ui.month, m = state.months[k];
  if (!m || !$('#summary')) return;
  const t = monthTotals(k);
  $('#summary').innerHTML = `
    <div><span>Доход</span><b>${fmt(t.income)}</b></div>
    <div><span>Расходы${t.hasFact ? ` <small>план ${fmt(t.planned, true)}</small>` : ''}</span><b>${fmt(t.expenses)}</b></div>
    <div class="hl"><span>Остаток</span><b><mark class="${t.rest < 0 ? 'neg' : ''}">${fmt(t.rest)}</mark></b></div>
    <div class="${t.free < 0 ? 'warn' : ''}"><span>${t.free < 0 ? 'Не хватает' : 'Не распределено'}</span><b>${fmt(Math.abs(t.free))}</b></div>`;
  const b = breakdown(k), sh = shares(k), nm = state.settings.names;
  $('#pers').innerHTML = b.personal
    ? `Личное ${fmt(b.personal)}: ${esc(nm[0])} <b>${fmt(b.personal * sh.r0)}</b> (${pctStr(sh.r0)}), ${esc(nm[1])} <b>${fmt(b.personal * sh.r1)}</b> (${pctStr(sh.r1)})${sh.known ? ' — по доходу' : ' — поровну: доход не разделён по людям'}.`
    : 'Личных денег в этом месяце нет. Добавьте расход с категорией «Личное».';
  $('#sum-inc').textContent = fmt(t.income);
  $('#sum-exp').textContent = fmt(t.expenses);
  $('#sum-sav').textContent = fmt(t.saved);
  const by = {};
  m.expenses.forEach((e) => { by[e.cat] = (by[e.cat] || 0) + expVal(e); });
  const list = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...list.map((x) => x[1]));
  $('#cats').innerHTML = list.length ? list.map(([id, v]) => {
    const c = state.categories.find((x) => x.id === id) || { name: 'Без категории', color: '#5a6473' };
    const pct = t.expenses ? Math.round((v / t.expenses) * 100) : 0;
    return `<div class="catbar"><span class="cn">${esc(c.name)}</span><span class="track"><i style="width:${(v / max) * 100}%;background:${c.color}"></i></span><span class="cv">${fmt(v, true)} <small>${pct}%</small></span></div>`;
  }).join('') : '<p class="muted">Нет расходов.</p>';
}

/* ───────── аналитика ───────── */
const KINDS = [['must', 'Обязательное'], ['life', 'На жизнь'], ['personal', 'Личное'], ['save', 'Откладываем']];
const catOf = (id) => state.categories.find((c) => c.id === id);
function breakdown(k) {
  const r = { must: 0, life: 0, personal: 0 };
  const m = state.months[k]; if (!m) return r;
  m.expenses.forEach((e) => { r[catOf(e.cat)?.kind || 'must'] += expVal(e); });
  return r;
}
function shares(k) {
  const m = state.months[k]; let a = 0, b = 0;
  m?.incomes.forEach((i) => { const v = toBase(i.amount, i.currency); if (i.who === 'r0') a += v; if (i.who === 'r1') b += v; });
  return a + b ? { r0: a / (a + b), r1: b / (a + b), known: true } : { r0: 0.5, r1: 0.5, known: false };
}
const MONTHS_IN = ['январе','феврале','марте','апреле','мае','июне','июле','августе','сентябре','октябре','ноябре','декабре'];
const lowerMonth = (k) => { const { y, m } = parseKey(k); return `${MONTHS[m].toLowerCase()} ${y}`; };
const inMonth = (k) => { const { y, m } = parseKey(k); return `в ${MONTHS_IN[m]} ${y}`; };
// прогноз цели: план по месяцам, после последнего месяца плана — средним темпом
function goalForecast(g, perMonth = null) {
  const target = toBase(g.target, g.currency); if (!target) return null;
  const now = nowKey(), keys = Object.keys(state.months).sort();
  const contrib = {};
  keys.forEach((k) => { contrib[k] = state.months[k].savings.filter((x) => x.goal === g.id).reduce((a, x) => a + toBase(x.amount, x.currency), 0); });
  const withMoney = keys.filter((k) => contrib[k] > 0);
  const pace = withMoney.length ? withMoney.reduce((a, k) => a + contrib[k], 0) / withMoney.length : 0;
  const last = keys[keys.length - 1] || now;
  let savedNow = toBase(g.initial, g.currency);
  keys.forEach((k) => { if (k <= now) savedNow += contrib[k]; });
  // симуляция
  let cum = perMonth != null ? savedNow : toBase(g.initial, g.currency);
  let k = perMonth != null ? shiftKey(now, 1) : (keys[0] && keys[0] < now ? keys[0] : (keys[0] || now));
  if (perMonth == null && savedNow >= target) return { target, savedNow, status: 'done', pace, last };
  let reachedAt = null, atDeadline = null;
  for (let i = 0; i < 240; i++, k = shiftKey(k, 1)) {
    cum += perMonth != null ? perMonth : (k <= last ? (contrib[k] || 0) : pace);
    if (g.deadline && k === g.deadline) atDeadline = cum;
    if (!reachedAt && cum >= target) reachedAt = k;
    if (reachedAt && (!g.deadline || k >= g.deadline)) break;
  }
  if (g.deadline && atDeadline == null) atDeadline = g.deadline < (keys[0] || now) ? savedNow : cum;
  const monthsLeft = g.deadline ? Math.max(1, monthsBetween(now, g.deadline) + (now <= g.deadline ? 0 : 1)) : null;
  const need = monthsLeft ? Math.max(0, target - savedNow) / monthsLeft : null;
  let status = 'none';
  if (savedNow >= target) status = 'done';
  else if (g.deadline) status = reachedAt && reachedAt <= g.deadline ? 'ok' : 'late';
  else if (reachedAt) status = 'eta';
  return { target, savedNow, reachedAt, atDeadline, need, pace, status, shortfall: g.deadline ? Math.max(0, target - (atDeadline || 0)) : 0, monthsLeft, last };
}
function goalStatusText(g, f) {
  if (!f) return { cls: 'none', text: 'Укажите сумму цели.' };
  if (f.status === 'done') return { cls: 'ok', text: 'Цель уже набрана.' };
  if (f.status === 'ok') return { cls: 'ok', text: `Успеваете: по плану наберёте ${inMonth(f.reachedAt)}${f.reachedAt < g.deadline ? ', раньше срока' : ''}.` };
  if (f.status === 'late') {
    const extra = f.monthsLeft ? f.shortfall / f.monthsLeft : f.shortfall;
    return { cls: 'late', text: `К сроку (${lowerMonth(g.deadline)}) не хватит ${fmt(f.shortfall)}. Откладывайте на ${fmt(extra)} в месяц больше${f.reachedAt ? ` — или при нынешнем плане наберёте только ${inMonth(f.reachedAt)}` : ''}.` };
  }
  if (f.status === 'eta') return { cls: 'ok', text: `По плану наберёте ${inMonth(f.reachedAt)}.` };
  return { cls: 'none', text: 'Пока в эту цель ничего не откладываете — добавьте её в план месяца.' };
}
const pctStr = (x) => `${Math.round(x * 100)}%`;
const toDisp = (v) => (state.settings.display === 'USD' ? Math.round(v / (state.settings.rate || 1)) : Math.round(v));

/* ───────── обзор ───────── */
function viewYearPlan() {
  const y = ui.year, keys = MONTHS.map((_, i) => mkey(y, i)).filter((k) => state.months[k]);
  const head = `<section class="year-head">
      <button class="icon-btn" data-act="year-prev" aria-label="Предыдущий год">‹</button>
      <h1 class="hand">${y}</h1>
      <button class="icon-btn" data-act="year-next" aria-label="Следующий год">›</button></section>`;
  if (!keys.length) return head + `<section class="sheet empty"><p>На ${y} год плана нет. Заполните месяцы во вкладке «Месяц».</p><button class="btn primary" data-tab="month">Открыть месяц</button></section>`;
  const T = keys.map((k) => ({ k, ...monthTotals(k), ...breakdown(k), sh: shares(k) }));
  const sum = (f) => T.reduce((a, x) => a + x[f], 0);
  const rest = sum('rest'), avg = rest / keys.length, income = sum('income');
  const nk = nowKey();
  const doneSoFar = T.filter((x) => x.k <= nk).reduce((a, x) => a + x.rest, 0);
  const best = T.reduce((a, x) => (x.rest > a.rest ? x : a), T[0]);

  // цели
  const goals = state.goals.map((g) => {
    const f = goalForecast(g), st = goalStatusText(g, f);
    const p = f ? Math.min(100, ((g.deadline ? f.atDeadline : f.target) / f.target) * 100) : 0;
    return `<div class="ov-goal ${st.cls}">
      <div class="ov-goal-top"><span class="hand">${esc(g.name)}</span><b>${fmt(f?.target || 0)}</b></div>
      <div class="progress small"><span class="p-now" style="width:${p}%"></span></div>
      <p><span class="st-icon" aria-hidden="true">${st.cls === 'ok' ? '✓' : st.cls === 'late' ? '!' : '·'}</span>${st.text}${f && f.need && f.status !== 'done' ? ` Чтобы успеть, нужно в среднем ${fmt(f.need)} в месяц.` : ''}</p>
    </div>`;
  }).join('') || '<p class="muted">Целей пока нет. <button class="linklike" data-tab="goals">Добавить цель</button></p>';

  const persMonths = T.filter((x) => x.personal > 0);
  const anyUnknown = persMonths.some((x) => !x.sh.known);
  const zeroFrom = T.filter((x) => !x.personal).map((x) => MONTHS[parseKey(x.k).m].toLowerCase());
  let cum = 0;
  const rows = T.map((x) => { cum += x.rest; return `<tr data-goto="${x.k}" class="${x.k === nk ? 'now' : ''}">
      <th scope="row" class="hand">${MONTHS[parseKey(x.k).m]}</th>
      <td>${fmt(x.income, true)}</td><td>${fmt(x.expenses, true)}</td>
      <td><mark class="${x.rest < 0 ? 'neg' : ''}">${fmt(x.rest, true)}</mark></td><td class="cum">${fmt(cum, true)}</td></tr>`; }).join('');

  // куда уходят деньги
  const parts = { must: sum('must'), life: sum('life'), personal: sum('personal'), save: Math.max(0, rest) };
  const totalOut = parts.must + parts.life + parts.personal + parts.save || 1;
  const stack = KINDS.filter(([id]) => parts[id] > 0).map(([id, n]) => `<span class="seg-${id}" style="flex-grow:${parts[id]}" title="${n}: ${fmt(parts[id])}"></span>`).join('');
  const legend = KINDS.map(([id, n]) => `<li><i class="sw-${id}"></i><span>${n}</span><b>${fmt(parts[id], true)}</b><small>${pctStr(parts[id] / totalOut)}</small></li>`).join('');

  // подсказки
  const tips = [];
  T.filter((x) => x.rest <= 0).forEach((x) => {
    const big = [...state.months[x.k].expenses].sort((a, b) => expVal(b) - expVal(a))[0];
    tips.push(`<b>${MONTHS[parseKey(x.k).m]}</b>: ${x.rest < 0 ? `не хватает ${fmt(-x.rest)}` : 'ничего не откладываете'}${big ? ` — самая большая статья «${esc(big.name)}» ${fmt(expVal(big), true)}` : ''}.`);
  });
  if (best && best.rest > 0) tips.push(`Больше всего откладываете в ${MONTHS_IN[parseKey(best.k).m]}: ${fmt(best.rest)}.`);
  if (zeroFrom.length && persMonths.length) tips.push(`Личные деньги не заложены: ${zeroFrom.join(', ')}. Задайте их во вкладке «Личное».`);
  if (anyUnknown) tips.push(`Доход записан общим числом — личное делится 50/50. Разделите доход на ${esc(state.settings.names[0])} и ${esc(state.settings.names[1])} в плане месяца — тогда поделится пропорционально.`);
  const hasUnalloc = T.filter((x) => x.free > 1).reduce((a, x) => a + x.free, 0);
  if (hasUnalloc > 0) tips.push(`${fmt(hasUnalloc)} остатка не привязаны к целям — их можно направить в цель.`);

  return head + `
    <section class="hero">
      <p class="muted">За ${y} год отложите</p>
      <p class="hero-num hand">${fmt(rest)}</p>
      <p>Это ${pctStr(income ? rest / income : 0)} дохода — в среднем <b>${fmt(avg)}</b> в месяц.${doneSoFar > 0 && keys[0] <= nk ? ` На сегодня уже ${fmt(doneSoFar)}.` : ''}</p>
    </section>
    <div class="ov-grid">
      <section class="sheet">
        <div class="sheet-head"><h2>Цели</h2><button class="linklike" data-tab="goals">Подробнее</button></div>
        <div class="ov-goals">${goals}</div>
      </section>
      <section class="sheet">
        <div class="sheet-head"><h2>Как растут накопления</h2></div>
        <div id="growth" class="linechart" data-year="${y}"></div>
      </section>
      <section class="sheet">
        <div class="sheet-head"><h2>Куда уходят деньги за год</h2><b>${fmt(income)}</b></div>
        <div class="stackbar" role="img" aria-label="${KINDS.map(([id, n]) => `${n} ${pctStr(parts[id] / totalOut)}`).join(', ')}">${stack}</div>
        <ul class="stack-legend">${legend}</ul>
      </section>
    </div>
    ${tips.length ? `<section class="sheet"><div class="sheet-head"><h2>На что обратить внимание</h2></div><ul class="tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ul></section>` : ''}
    <section class="sheet">
      <div class="sheet-head"><h2>По месяцам</h2><span class="muted small-note">нажмите на месяц, чтобы открыть</span></div>
      <table class="ledger"><thead><tr><th>Месяц</th><th>Доход</th><th>Расходы</th><th>Отложим</th><th class="cum">Всего</th></tr></thead><tbody>${rows}</tbody></table>
    </section>`;
}

// линейный график накоплений (одна серия, подсказка при наведении)
function drawCharts() {
  const el = $('#growth'); if (!el) return;
  const y = Number(el.dataset.year);
  const pts = []; let cum = 0;
  MONTHS.forEach((_, i) => { const k = mkey(y, i); if (!state.months[k]) return; const t = monthTotals(k); cum += t.rest; pts.push({ k, i, add: t.rest, cum }); });
  if (!pts.length) { el.innerHTML = ''; return; }
  const W = Math.max(280, el.clientWidth), H = 200, pl = 44, pr = 10, pt = 12, pb = 24;
  const maxV = Math.max(1, ...pts.map((p) => p.cum)), minV = Math.min(0, ...pts.map((p) => p.cum));
  const X = (i) => pl + (i / 11) * (W - pl - pr), Yv = (v) => pt + (1 - (v - minV) / (maxV - minV)) * (H - pt - pb);
  const line = pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.i).toFixed(1)},${Yv(p.cum).toFixed(1)}`).join('');
  const area = `${line}L${X(pts[pts.length - 1].i).toFixed(1)},${Yv(0)}L${X(pts[0].i).toFixed(1)},${Yv(0)}Z`;
  const ticks = [0, maxV / 2, maxV].map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${Yv(v)}" y2="${Yv(v)}" class="gridline"/><text x="${pl - 6}" y="${Yv(v) + 4}" text-anchor="end" class="axis">${fmt(v, true)}</text>`).join('');
  const xl = MONTHS_SHORT.map((m, i) => (i % (W < 420 ? 2 : 1) === 0 ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" class="axis">${m}</text>` : '')).join('');
  const goalLines = state.goals.filter((g) => g.deadline?.startsWith(`${y}-`)).map((g, n) => {
    const i = parseKey(g.deadline).m;
    return `<line x1="${X(i)}" x2="${X(i)}" y1="${pt}" y2="${H - pb}" class="deadline"/>`;
  }).join('');
  const dls = state.goals.filter((g) => g.deadline?.startsWith(`${y}-`)).map((g) => `${esc(g.name)} — ${MONTHS[parseKey(g.deadline).m].toLowerCase()}`);
  const hits = pts.map((p) => `<rect x="${X(p.i) - (W - pl - pr) / 22}" y="0" width="${(W - pl - pr) / 11}" height="${H}" fill="transparent" data-pt="${p.i}"/>`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Накопления по месяцам, к концу года ${fmt(cum)}">
    ${ticks}${goalLines}<path d="${area}" class="area"/><path d="${line}" class="line"/>
    <line class="cross" x1="0" x2="0" y1="${pt}" y2="${H - pb}" visibility="hidden"/>
    <circle class="dot" r="5" visibility="hidden"/>
    <circle class="dot end" r="5" cx="${X(pts[pts.length - 1].i)}" cy="${Yv(cum)}"/>
    ${xl}${hits}</svg><div class="tip" hidden></div>
    ${dls.length ? `<p class="chart-note"><i class="dash"></i>сроки целей: ${dls.join(', ')}</p>` : ''}`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), dot = svg.querySelector('.dot'), cross = svg.querySelector('.cross');
  const show = (r) => {
    const p = pts.find((q) => q.i === Number(r.dataset.pt));
    dot.setAttribute('cx', X(p.i)); dot.setAttribute('cy', Yv(p.cum)); dot.setAttribute('visibility', 'visible');
    cross.setAttribute('x1', X(p.i)); cross.setAttribute('x2', X(p.i)); cross.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<b>${MONTHS[p.i]}</b><span>${p.add >= 0 ? '+' : ''}${fmt(p.add)} за месяц</span><span>всего ${fmt(p.cum)}</span>`;
    const left = Math.min(Math.max(0, X(p.i) * (el.clientWidth / W) - 70), el.clientWidth - 150);
    tip.style.left = `${left}px`;
  };
  svg.querySelectorAll('[data-pt]').forEach((r) => { r.addEventListener('pointerenter', () => show(r)); r.addEventListener('click', () => show(r)); });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; dot.setAttribute('visibility', 'hidden'); cross.setAttribute('visibility', 'hidden'); });
}
let rsz; window.addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (ui.tab === 'year') drawCharts(); }, 150); });

/* ───────── месяц: итоги ───────── */
const monthHead = (k) => `<section class="month-head">
      <button class="icon-btn" data-act="m-prev" aria-label="Предыдущий месяц">‹</button>
      <h1 class="hand">${keyLabel(k)}</h1>
      <button class="icon-btn" data-act="m-next" aria-label="Следующий месяц">›</button></section>`;
function emptyMonth(k) {
  const prev = shiftKey(k, -1);
  return `<section class="sheet empty"><p>На этот месяц плана нет.</p><div class="row-actions">
    ${state.months[prev] ? `<button class="btn primary" data-act="copy-prev">Скопировать из «${keyLabel(prev)}»</button>` : ''}
    <button class="btn" data-act="start-empty">Заполнить с нуля</button></div></section>`;
}
function viewMonthSummary() {
  const k = ui.month, m = state.months[k];
  if (!m) return monthHead(k) + emptyMonth(k);
  const t = monthTotals(k), b = breakdown(k), sh = shares(k), nm = state.settings.names;
  const free = t.free;
  const parts = [['must', 'Обязательное', b.must], ['life', 'На жизнь', b.life], ['personal', 'Личное', b.personal], ['save', 'Откладываем', t.saved], ['free', free < 0 ? 'Не хватает' : 'Свободно', Math.abs(free)]];
  const base = t.income || 1;
  const stack = parts.filter((p) => p[2] > 0 && !(p[0] === 'free' && free < 0)).map(([id, n, v]) => `<span class="seg-${id}" style="flex-grow:${v}" title="${n}: ${fmt(v)}"></span>`).join('');
  const legend = parts.filter((p) => p[2] > 0).map(([id, n, v]) => `<li class="${id === 'free' && free < 0 ? 'neg' : ''}"><i class="sw-${id}"></i><span>${n}</span><b>${fmt(v, true)}</b><small>${pctStr(v / base)}</small></li>`).join('');
  const list = (kind) => m.expenses.filter((e) => (catOf(e.cat)?.kind || 'must') === kind)
    .map((e) => `<li><span>${esc(e.name) || '<span class="muted">без названия</span>'}</span><b>${fmt(expVal(e))}</b></li>`).join('') || '<li class="muted">ничего</li>';
  const sav = m.savings.map((x) => `<li><span>${esc(state.goals.find((g) => g.id === x.goal)?.name || 'Цель')}</span><b>${fmt(toBase(x.amount, x.currency))}</b></li>`).join('');
  const inc = m.incomes.map((i) => `<li><span>${esc(i.name) || 'Доход'} <small>${i.who === 'r0' ? esc(nm[0]) : i.who === 'r1' ? esc(nm[1]) : 'общее'}</small></span><b>${fmt(toBase(i.amount, i.currency))}</b></li>`).join('') || '<li class="muted">не указан</li>';
  return monthHead(k) + `
    <section class="hero">
      <p class="muted">Бюджет на ${MONTHS[parseKey(k).m].toLowerCase()}</p>
      <p class="hero-num hand">${fmt(t.income)}</p>
      <p>${t.saved > 0 ? `Отложите <b>${fmt(t.saved)}</b> (${pctStr(t.saved / base)}).` : 'В этом месяце ничего не откладываете.'} ${free > 0 ? `Ещё ${fmt(free)} не распределено.` : free < 0 ? `<span class="neg-text">Запланировано больше дохода на ${fmt(-free)} — уменьшите «Откладываем», личное или расходы.</span>` : ''}</p>
    </section>
    <section class="sheet">
      <div class="sheet-head"><h2>Куда уйдут деньги</h2></div>
      <div class="stackbar">${stack}</div>
      <ul class="stack-legend">${legend}</ul>
    </section>
    <div class="ov-grid">
      <section class="sheet"><div class="sheet-head"><h2>Доход</h2><b>${fmt(t.income)}</b></div><ul class="plain">${inc}</ul></section>
      <section class="sheet"><div class="sheet-head"><h2><i class="sw-must dot"></i>Обязательное</h2><b>${fmt(b.must)}</b></div><ul class="plain">${list('must')}</ul></section>
      <section class="sheet"><div class="sheet-head"><h2><i class="sw-life dot"></i>На жизнь</h2><b>${fmt(b.life)}</b></div><ul class="plain">${list('life')}</ul></section>
      <section class="sheet"><div class="sheet-head"><h2><i class="sw-personal dot"></i>Личное</h2><b>${fmt(b.personal)}</b></div>
        <ul class="plain"><li><span>${esc(nm[0])} <small>${pctStr(sh.r0)}</small></span><b>${fmt(b.personal * sh.r0)}</b></li><li><span>${esc(nm[1])} <small>${pctStr(sh.r1)}</small></span><b>${fmt(b.personal * sh.r1)}</b></li></ul>
        <button class="linklike" data-tab="personal">Что каждый планирует купить →</button></section>
      <section class="sheet"><div class="sheet-head"><h2><i class="sw-save dot"></i>Откладываем</h2><b>${fmt(t.saved)}</b></div><ul class="plain">${sav || '<li class="muted">ничего</li>'}</ul></section>
      ${m.note ? `<section class="sheet"><div class="sheet-head"><h2>Заметка</h2></div><p class="note-text">${esc(m.note)}</p></section>` : ''}
    </div>
    <button class="btn primary big" data-act="edit-month">Изменить план месяца</button>`;
}

/* ───────── личное ───────── */
function personalLines(m) { return m.expenses.filter((e) => catOf(e.cat)?.kind === 'personal'); }
function viewPersonal() {
  const k = ui.month, m = state.months[k];
  if (!m) return monthHead(k) + emptyMonth(k);
  const b = breakdown(k), sh = shares(k), nm = state.settings.names, pot = b.personal;
  const lines = personalLines(m);
  const cards = [['r0', nm[0]], ['r1', nm[1]]].map(([id, name]) => {
    const limit = pot * sh[id];
    const items = m.personal.filter((x) => x.who === id);
    const planned = items.reduce((a, x) => a + toBase(x.amount, x.currency), 0);
    const left = limit - planned;
    const rows = items.map((x) => `<div class="row pi" data-list="personal" data-id="${x.id}">
        <input class="name" data-f="name" value="${esc(x.name)}" placeholder="Одежда, кафе, подарок…" aria-label="На что">
        <input class="num" data-f="amount" inputmode="decimal" value="${fmtInput(x.amount)}" placeholder="0" aria-label="Сумма">
        ${curBtn(x.currency)}${delBtn}</div>`).join('');
    return `<section class="sheet person ${left < 0 ? 'over' : ''}">
      <div class="person-head"><h2 class="hand">${esc(name)}</h2><span class="muted">${pctStr(sh[id])} от личного</span></div>
      <p class="person-num"><b>${fmt(limit)}</b> на себя в этом месяце</p>
      <div class="progress small"><span class="p-now" style="width:${limit ? Math.min(100, (planned / limit) * 100) : (planned ? 100 : 0)}%"></span></div>
      <p class="person-left">${left < 0 ? `<span class="neg-text">Запланировано больше лимита на ${fmt(-left)}</span>` : `Распланировано ${fmt(planned, true)}, свободно <b>${fmt(left)}</b>`}</p>
      <div class="rows">${rows}</div>
      <button class="btn ghost" data-act="add" data-list="personal" data-who="${id}">+ На что потратить</button>
    </section>`;
  }).join('');
  // таблица по году
  const y = parseKey(k).y;
  const yr = MONTHS.map((_, i) => mkey(y, i)).filter((x) => state.months[x]).map((x) => {
    const bb = breakdown(x), s2 = shares(x);
    return `<tr data-pgoto="${x}" class="${x === k ? 'now' : ''}${bb.personal ? '' : ' zero'}"><th scope="row">${MONTHS[parseKey(x).m]}</th>
      <td>${bb.personal ? fmt(bb.personal * s2.r0, true) : '—'}</td><td>${bb.personal ? fmt(bb.personal * s2.r1, true) : '—'}</td><td class="muted">${fmt(bb.personal, true)}</td></tr>`;
  }).join('');
  const t = monthTotals(k);
  return monthHead(k) + `
    <section class="sheet pot-sheet">
      <label>Всего на личное в этом месяце
        <span class="inline"><input class="num big-input" data-pot inputmode="decimal" value="${fmtInput(toDisp(pot))}" placeholder="0" ${lines.length > 1 ? 'disabled' : ''}><span class="unit">${state.settings.display === 'USD' ? '$' : 'сум'}</span></span></label>
      <p class="hint">${lines.length > 1 ? 'Личное складывается из нескольких строк плана — меняйте их в плане месяца.' : 'Эта сумма идёт из общего бюджета месяца. Больше на личное — меньше отложите.'}
      Делится ${sh.known ? `пропорционально доходу: ${esc(nm[0])} ${pctStr(sh.r0)}, ${esc(nm[1])} ${pctStr(sh.r1)}` : `поровну — доход в плане не разделён на ${esc(nm[0])} и ${esc(nm[1])}`}. ${t.free >= 0 ? `После всех расходов, включая личное, остаётся ${fmt(t.rest)} — это и откладываете.` : `<span class="neg-text">Сейчас запланировано больше дохода на ${fmt(-t.free)}: в план месяца стоит отложить на эту сумму меньше.</span>`}</p>
    </section>
    <div class="ov-grid">${cards}</div>
    <section class="sheet">
      <div class="sheet-head"><h2>Личное по месяцам ${y}</h2></div>
      <table class="ledger small"><thead><tr><th>Месяц</th><th>${esc(nm[0])}</th><th>${esc(nm[1])}</th><th>Всего</th></tr></thead><tbody>${yr}</tbody></table>
    </section>`;
}

/* ───────── goals ───────── */
function viewGoals() {
  const now = nowKey();
  const fcs = state.goals.map((g) => ({ g, f: goalForecast(g), s: goalStats(g) }));
  const needSum = fcs.reduce((a, x) => a + (x.f && x.f.status !== 'done' && x.f.need ? x.f.need : 0), 0);
  const cards = fcs.map(({ g, f, s }) => {
    const p1 = s.target ? Math.min(100, (s.toDate / s.target) * 100) : 0;
    const p2 = s.target ? Math.min(100, (s.planned / s.target) * 100) : 0;
    const st = goalStatusText(g, f);
    const calcV = ui.calc[g.id] ?? (f?.need ? Math.ceil(f.need / 100000) * 100000 : 0);
    const cf = calcV > 0 ? goalForecast(g, calcV) : null;
    const calcText = calcV > 0
      ? (cf?.reachedAt ? `накопите <b>${inMonth(cf.reachedAt)}</b>${g.deadline ? (cf.reachedAt <= g.deadline ? ' — успеваете к сроку' : ' — позже срока') : ''}.` : 'не накопите и за 20 лет.')
      : 'введите сумму.';
    const contrib = Object.keys(state.months).sort().map((k) => [k, state.months[k].savings.filter((x) => x.goal === g.id).reduce((a, x) => a + toBase(x.amount, x.currency), 0)]).filter((x) => x[1] > 0);
    // средний взнос по плану: всё, что запланировано до срока, делим на число месяцев до срока (включая месяцы без взносов)
    let avg = 0;
    if (contrib.length) {
      const from = contrib[0][0] > now ? contrib[0][0] : now;
      const to = g.deadline || contrib[contrib.length - 1][0];
      const inRange = contrib.filter(([k]) => k >= from && k <= to).reduce((a, x) => a + x[1], 0);
      avg = to >= from ? inRange / (monthsBetween(from, to) + 1) : 0;
    }
    return `<article class="sheet goal" data-list="goals" data-id="${g.id}">
      <div class="goal-top"><h2 class="hand">${esc(g.name) || 'Без названия'}</h2>
        <span class="goal-target">${fmt(s.target)}${g.deadline ? ` · срок: ${lowerMonth(g.deadline)}` : ' · без срока'}</span></div>
      <div class="progress" aria-label="Накоплено ${Math.round(p1)}%"><span class="p-plan" style="width:${p2}%"></span><span class="p-now" style="width:${p1}%"></span></div>
      <p class="goal-nums">Накоплено <b>${fmt(s.toDate)}</b> · ${Math.round(p1)}% <span class="muted">· по плану будет ${fmt(s.planned)}</span></p>
      <p class="goal-status st-${st.cls}"><span class="st-icon" aria-hidden="true">${st.cls === 'ok' ? '✓' : st.cls === 'late' ? '!' : '·'}</span>${st.text}</p>
      ${s.target ? `<dl class="facts">
        <div><dt>Нужно откладывать</dt><dd>${f && f.status !== 'done' && f.need ? `${fmt(f.need)}<small>/мес</small>` : f?.status === 'done' ? 'уже набрано' : '—'}</dd></div>
        <div><dt>По плану в среднем</dt><dd>${avg ? `${fmt(avg)}<small>/мес</small>` : 'ничего'}</dd></div>
      </dl>` : ''}
      ${contrib.length ? `<div class="chips">${contrib.map(([k, v]) => `<button class="chip" data-goto="${k}">${MONTHS_SHORT[parseKey(k).m]} ${parseKey(k).y % 100} · ${fmt(v, true)}</button>`).join('')}</div>` : '<p class="hint">В план ещё не добавлено ни одного взноса. Откройте месяц → «Изменить» → «Откладываем».</p>'}
      ${s.target && s.toDate < s.target ? `<div class="calc"><label>Если откладывать в месяц<span class="inline"><input class="num" data-calc="${g.id}" inputmode="decimal" value="${fmtInput(toDisp(calcV))}" placeholder="0"><span class="unit">${state.settings.display === 'USD' ? '$' : 'сум'}</span></span></label><p>…${calcText}</p></div>` : ''}
      <details class="goal-edit" ${ui.openGoal === g.id ? 'open' : ''}><summary>Изменить цель</summary>
        <div class="goal-fields">
          <label class="wide">Название<input data-f="name" value="${esc(g.name)}"></label>
          <label>Сумма цели<span class="inline"><input class="num" data-f="target" inputmode="decimal" value="${fmtInput(g.target)}">${curBtn(g.currency)}</span></label>
          <label>Уже есть<input class="num" data-f="initial" inputmode="decimal" value="${fmtInput(g.initial)}" placeholder="0"></label>
          <label>К сроку<input type="month" data-f="deadline" value="${esc(g.deadline || '')}" min="${now}"></label>
        </div>
        <button class="btn danger" data-act="del">Удалить цель</button>
      </details>
    </article>`;
  }).join('');
  return `<section class="page-head"><h1 class="hand">На что копим</h1>
      ${state.goals.length ? `<p>${state.goals.length === 1 ? 'Одна цель' : `${state.goals.length} ${state.goals.length < 5 ? 'цели' : 'целей'}`} на ${fmt(fcs.reduce((a, x) => a + x.s.target, 0))}. Чтобы успеть ко всем срокам, откладывайте около <b>${fmt(needSum)}</b> в месяц.</p>` : ''}
      <p class="muted">Жёлтым — уже накоплено, штриховкой — сколько будет по плану. Деньги в цель попадают из плана месяца → «Откладываем».</p></section>
    <div class="goals">${cards || '<section class="sheet empty"><p>Целей пока нет. Добавьте первую: отпуск, подушка безопасности, машина.</p></section>'}</div>
    <button class="btn primary" data-act="add-goal">+ Новая цель</button>`;
}

/* ───────── settings ───────── */
function viewSettings() {
  const s = state.settings;
  const cats = state.categories.map((c) => `
    <div class="row cat" data-list="categories" data-id="${c.id}">
      <input type="color" data-f="color" value="${c.color}" aria-label="Цвет">
      <input class="name" data-f="name" value="${esc(c.name)}" aria-label="Название категории">
      <select data-f="kind" aria-label="Тип">${KINDS.slice(0, 3).map(([id, n]) => `<option value="${id}" ${c.kind === id ? 'selected' : ''}>${n}</option>`).join('')}</select>
      ${delBtn}
    </div>`).join('');
  return `<section class="page-head"><h1 class="hand">Настройки</h1></section>
    <div class="month-grid">
      <div>
        <section class="sheet">
          <div class="sheet-head"><h2>Мы</h2></div>
          <div class="fields">
            <label>Первый<input data-set="name0" value="${esc(s.names[0])}"></label>
            <label>Вторая<input data-set="name1" value="${esc(s.names[1])}"></label>
          </div>
        </section>
        <section class="sheet">
          <div class="sheet-head"><h2>Валюта</h2></div>
          <div class="fields">
            <label>Курс: 1 $ =<span class="inline"><input class="num" data-set="rate" inputmode="decimal" value="${fmtInput(s.rate)}"><span class="unit">сум</span></span></label>
            <div class="label">Показывать суммы в
              <div class="seg" role="group">
                <button data-act="display" data-v="UZS" aria-pressed="${s.display === 'UZS'}">сумах</button>
                <button data-act="display" data-v="USD" aria-pressed="${s.display === 'USD'}">долларах</button>
              </div>
            </div>
          </div>
          <p class="hint">Каждую сумму можно вводить в сумах или долларах — кнопка рядом с полем. Итоги пересчитываются по этому курсу.</p>
        </section>
        <section class="sheet">
          <div class="sheet-head"><h2>Данные</h2></div>
          <p class="hint">${store.mode === 'cloud' ? 'Данные хранятся в Supabase и синхронизируются между вашими устройствами.' : 'Локальный режим: данные хранятся только в этом браузере. Чтобы видеть их вдвоём, подключите Supabase (см. README).'}</p>
          <div class="row-actions">
            <button class="btn" data-act="export">Скачать копию (JSON)</button>
            <label class="btn">Загрузить копию<input type="file" accept="application/json" data-act="import" hidden></label>
            <button class="btn danger" data-act="reset">Вернуть пример с листка</button>
            ${store.mode === 'cloud' ? '<button class="btn" data-act="logout">Выйти</button>' : ''}
          </div>
        </section>
      </div>
      <div>
        <section class="sheet">
          <div class="sheet-head"><h2>Категории расходов</h2></div>
          <p class="hint">Тип нужен для обзора: «Личное» делится между вами по доходу, «На жизнь» — общие траты на еду и быт.</p>
          <div class="rows">${cats}</div>
          <button class="btn ghost" data-act="add-cat">+ Категория</button>
        </section>
      </div>
    </div>`;
}

/* ───────── events ───────── */
function findItem(row) {
  const listName = row.dataset.list, id = row.dataset.id;
  const arr = ['goals', 'categories'].includes(listName) ? state[listName] : state.months[ui.month]?.[listName];
  return { arr, item: arr?.find((x) => x.id === id), listName };
}
const NUM_FIELDS = ['amount', 'plan', 'fact', 'target', 'initial'];

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.matches('[data-act="import"]')) return importFile(el.files[0]);
  if (el.dataset.calc != null || el.matches('[data-whatif]')) {
    const v = toBase(parseNum(el.value), state.settings.display === 'USD' ? 'USD' : 'UZS');
    if (el.dataset.calc) ui.calc[el.dataset.calc] = v; else ui.whatIf = v;
    return renderView();
  }
  if (el.matches('[data-pot]')) {
    const m = getMonth(ui.month, true), v = toBase(parseNum(el.value), state.settings.display === 'USD' ? 'USD' : 'UZS');
    let line = personalLines(m)[0];
    if (!line) {
      let pc = state.categories.find((c) => c.kind === 'personal');
      if (!pc) { pc = { id: uid(), name: 'Личное', color: '#c04a86', kind: 'personal' }; state.categories.push(pc); }
      line = { id: uid(), name: 'Личное: гулянки, одежда', cat: pc.id, plan: 0, fact: null, currency: 'UZS' }; m.expenses.push(line);
    }
    line.plan = line.currency === 'USD' ? v / (state.settings.rate || 1) : v; line.fact = null;
    save(); return renderView();
  }
  if (el.matches('[data-note]')) { state.months[ui.month].note = el.value; return save(); }
  if (el.dataset.set) {
    const s = state.settings;
    if (el.dataset.set === 'rate') { s.rate = parseNum(el.value) || 1; el.value = fmtInput(s.rate); }
    else s.names[el.dataset.set === 'name0' ? 0 : 1] = el.value.trim() || (el.dataset.set === 'name0' ? 'Руслан' : 'Она');
    return save();
  }
  const row = el.closest('[data-list]'); const f = el.dataset.f;
  if (!row || !f) return;
  const { item, listName } = findItem(row); if (!item) return;
  if (NUM_FIELDS.includes(f)) {
    if (f === 'fact' && el.value.trim() === '') item.fact = null;
    else { item[f] = parseNum(el.value); el.value = fmtInput(item[f], f === 'fact'); }
  } else item[f] = el.value;
  if (f === 'cat') row.style.setProperty('--cat', state.categories.find((c) => c.id === el.value)?.color);
  save();
  if (ui.tab === 'month' && ui.editing) updateMonthComputed();
  else if (ui.tab === 'personal' || (listName === 'goals')) { if (listName === 'goals') ui.openGoal = row.dataset.id; renderView(); }
});

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-act],[data-goto],[data-pgoto]');
  if (!t || t.tagName === 'INPUT') return;
  if (t.dataset.tab) { ui.tab = t.dataset.tab; ui.editing = false; renderView(); window.scrollTo(0, 0); return; }
  if (t.dataset.goto) { ui.month = t.dataset.goto; ui.year = parseKey(ui.month).y; ui.tab = 'month'; ui.editing = false; renderView(); window.scrollTo(0, 0); return; }
  if (t.dataset.pgoto) { ui.month = t.dataset.pgoto; renderView(); return; }
  const act = t.dataset.act, row = t.closest('[data-list]');
  const k = ui.month;
  switch (act) {
    case 'm-prev': ui.month = shiftKey(k, -1); ui.year = parseKey(ui.month).y; return renderView();
    case 'm-next': ui.month = shiftKey(k, 1); ui.year = parseKey(ui.month).y; return renderView();
    case 'back-month': ui.editing = false; renderView(); window.scrollTo(0, 0); return;
    case 'edit-month': ui.editing = true; renderView(); window.scrollTo(0, 0); return;
    case 'year-prev': ui.year--; return renderView();
    case 'year-next': ui.year++; return renderView();
    case 'start-empty': getMonth(k, true); ui.editing = ui.tab === 'month'; save(); return renderView();
    case 'copy-prev': {
      const src = state.months[shiftKey(k, -1)];
      const clone = JSON.parse(JSON.stringify(src));
      clone.personal ||= [];
      ['incomes', 'expenses', 'savings', 'personal'].forEach((l) => clone[l].forEach((x) => { x.id = uid(); if (l === 'expenses') x.fact = null; }));
      clone.note = ''; state.months[k] = clone; save(); toast('Скопировано, факт очищен'); return renderView();
    }
    case 'clear-month':
      if (confirmTwice(t, 'Точно очистить?')) { delete state.months[k]; save(); renderView(); }
      return;
    case 'add': {
      const m = getMonth(k, true), l = t.dataset.list;
      const item = l === 'personal' ? { id: uid(), who: t.dataset.who, name: '', amount: 0, currency: 'UZS' }
        : l === 'incomes' ? { id: uid(), name: '', who: 'r0', amount: 0, currency: 'UZS' }
        : l === 'expenses' ? { id: uid(), name: '', cat: state.categories[0]?.id, plan: 0, fact: null, currency: 'UZS' }
        : { id: uid(), goal: state.goals[0]?.id, amount: Math.max(0, Math.round(monthTotals(k).free)), currency: 'UZS' };
      m[l].push(item); save(); renderView();
      const r = document.querySelector(`[data-id="${item.id}"] .name`); r?.focus();
      return;
    }
    case 'cur': {
      const { item } = findItem(row); if (!item) return;
      const rate = state.settings.rate || 1, toUsd = item.currency !== 'USD';
      const conv = (v) => (v == null ? v : toUsd ? Math.round((v / rate) * 100) / 100 : Math.round(v * rate));
      ['amount', 'plan', 'fact', 'target', 'initial'].forEach((f) => { if (f in item) item[f] = conv(item[f]); });
      item.currency = toUsd ? 'USD' : 'UZS'; save(); return renderView();
    }
    case 'del': {
      const { arr, item, listName } = findItem(row); if (!item) return;
      if (listName === 'goals' || listName === 'categories') { if (!confirmTwice(t, 'Удалить?')) return; }
      arr.splice(arr.indexOf(item), 1);
      if (listName === 'goals') Object.values(state.months).forEach((m) => { m.savings = m.savings.filter((s) => s.goal !== item.id); });
      save(); return renderView();
    }
    case 'spread': {
      const { item } = findItem(row); if (!item) return;
      const { y, m } = parseKey(k); let n = 0;
      for (let i = m + 1; i < 12; i++) {
        const mm = getMonth(mkey(y, i), true);
        const ex = mm.expenses.find((x) => x.name.trim().toLowerCase() === item.name.trim().toLowerCase() && item.name.trim());
        if (ex) Object.assign(ex, { plan: item.plan, cat: item.cat, currency: item.currency });
        else mm.expenses.push({ ...item, id: uid(), fact: null });
        n++;
      }
      save(); toast(n ? `«${item.name || 'Расход'}» добавлен до конца года (${n} мес.)` : 'Это последний месяц года'); return;
    }
    case 'add-goal':
      { const g = { id: uid(), name: 'Новая цель', target: 0, currency: 'UZS', deadline: '', initial: 0 }; state.goals.push(g); ui.openGoal = g.id;
        save(); renderView(); document.querySelector(`[data-id="${g.id}"] [data-f="name"]`)?.select(); } return;
    case 'add-cat':
      state.categories.push({ id: uid(), name: 'Новая категория', kind: 'must', color: CAT_COLORS[state.categories.length % CAT_COLORS.length] });
      save(); return renderView();
    case 'display': state.settings.display = t.dataset.v; save(); return renderView();
    case 'export': return exportFile();
    case 'reset': if (confirmTwice(t, 'Заменить все данные?')) { state = seed(); save(); ui.tab = 'year'; ui.year = 2027; renderView(); } return;
    case 'logout': store.client.auth.signOut().then(() => { localStorage.removeItem(LS_KEY); location.reload(); }); return;
  }
});

function confirmTwice(btn, text) {
  if (btn.dataset.armed) return true;
  const old = btn.textContent; btn.dataset.armed = '1'; btn.textContent = text; btn.classList.add('armed');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old; btn.classList.remove('armed'); } }, 3000);
  return false;
}
function exportFile() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `budget-${new Date().toISOString().slice(0, 10)}.json` });
  a.click(); URL.revokeObjectURL(a.href);
}
async function importFile(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data.months || !data.settings) throw new Error();
    state = migrate(data); save(); toast('Копия загружена'); renderView();
  } catch { toast('Файл не похож на копию бюджета'); }
}
let toastTimer;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// стартовый месяц: если есть данные с листка на будущее и текущий месяц пуст — открыть первый заполненный
function pickStart() {
  if (state && !state.months[ui.month]) {
    const keys = Object.keys(state.months).sort();
    const next = keys.find((k) => k >= ui.month) || keys[keys.length - 1];
    if (next) { ui.month = next; ui.year = parseKey(next).y; }
  }
}
let picked = false;
function pickStartOnce() { if (!picked && state) { picked = true; pickStart(); } }

boot();
