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
const ui = { tab: 'month', month: nowKey(), year: new Date().getFullYear(), spWho: localStorage.getItem('fb_me') || 'r0', spCur: 'UZS' };
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const CAT_COLORS = ['#24388f', '#c2453b', '#2e7d4f', '#b7791f', '#6b46c1', '#0f7c8c', '#a23b72', '#5a6473', '#8a6d3b', '#3b6ea5'];

function seed() {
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
      spends: [],
      note: i === 6 ? 'Остаток — на Казахстан' : '',
    };
  });
  return { v: 1, settings: { names: ['Руслан', 'Она'], rate: 12500, display: 'UZS', lifeCat: cat('Жизнь'), lifeSplit: { r0: 25, r1: 25, both: 50 } }, categories: cats, goals: [gSave, gKz], months, deleted: [] };
}

function migrate(s) {
  if (!s || typeof s !== 'object') return seed();
  s.settings ||= { names: ['Руслан', 'Она'], rate: 12500, display: 'UZS' };
  s.categories ||= []; s.goals ||= []; s.months ||= {};
  s.deleted ||= [];
  s.settings.lifeSplit ||= { r0: 25, r1: 25, both: 50 };
  if (!s.settings.lifeCat || !s.categories.some((c) => c.id === s.settings.lifeCat)) {
    s.settings.lifeCat = (s.categories.find((c) => c.name === 'Жизнь') || s.categories[0] || {}).id || null;
  }
  Object.values(s.months).forEach((m) => { m.spends ||= []; });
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
  if (!m && create) m = state.months[k] = { incomes: [], expenses: [], savings: [], spends: [], note: '' };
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
  const cur = await store.client.from('budget').select('data, updated_at').eq('id', 'main').maybeSingle();
  if (!cur.error && cur.data && cur.data.updated_at !== store.lastRemote) {
    state = mergeRemote(state, migrate(cur.data.data)); saveLocal(); safeRender();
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
// траты двух телефонов не должны перетирать друг друга: объединяем по id, удалённые — по списку deleted
function mergeRemote(local, remote) {
  const del = new Set([...(local.deleted || []), ...(remote.deleted || [])]);
  for (const [k, rm] of Object.entries(remote.months)) {
    const lm = local.months[k];
    if (!lm) { local.months[k] = rm; continue; }
    const ids = new Set(lm.spends.map((x) => x.id));
    for (const sp of rm.spends || []) if (!ids.has(sp.id)) lm.spends.push(sp);
  }
  for (const m of Object.values(local.months)) m.spends = (m.spends || []).filter((x) => !del.has(x.id));
  local.deleted = [...del].slice(-1000);
  return local;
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
  ['year', 'Год', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ['month', 'Месяц', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ['life', 'Жизнь', '<path d="M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7l12-4v4M16 14h1"/>'],
  ['goals', 'Цели', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'],
  ['settings', 'Настройки', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'],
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
  v.innerHTML = ({ year: viewYear, month: viewMonth, life: viewLife, goals: viewGoals, settings: viewSettings })[ui.tab]();
  if (ui.tab === 'month') updateMonthComputed();
}

/* ───────── year view ───────── */
function viewYear() {
  const y = ui.year;
  const keys = MONTHS.map((_, i) => mkey(y, i));
  const t = keys.map(monthTotals);
  const sum = (f) => t.reduce((s, x) => s + x[f], 0);
  const max = Math.max(1, ...t.map((x) => Math.max(x.income, x.expenses)));
  let cum = 0;
  const totalGoals = state.goals.reduce((s, g) => s + goalStats(g).planned, 0);
  const bars = t.map((x, i) => {
    const h = 150, eh = (x.expenses / max) * h, rh = Math.max(0, (x.rest / max) * h);
    const over = x.rest < 0;
    return `<button class="bar" data-goto="${keys[i]}" aria-label="${MONTHS[i]}: доход ${fmt(x.income)}, остаток ${fmt(x.rest)}">
      <span class="bar-val ${over ? 'neg' : ''}">${x.empty ? '' : fmt(x.rest, true)}</span>
      <span class="bar-stack" style="height:${h}px">
        <span class="bar-rest" style="height:${rh}px"></span>
        <span class="bar-exp ${over ? 'over' : ''}" style="height:${Math.min(h, eh)}px"></span>
      </span>
      <span class="bar-label ${keys[i] === nowKey() ? 'now' : ''}">${MONTHS_SHORT[i]}</span></button>`;
  }).join('');
  const rows = t.map((x, i) => {
    cum += x.rest;
    return `<tr data-goto="${keys[i]}" class="${keys[i] === nowKey() ? 'now' : ''}">
      <th scope="row" class="hand">${MONTHS[i]}</th>
      <td>${x.empty ? '—' : fmt(x.income, true)}</td>
      <td>${x.empty ? '—' : fmt(x.expenses, true)}</td>
      <td>${x.empty ? "—" : `<mark class="${x.rest < 0 ? "neg" : ""}">${fmt(x.rest, true)}</mark>`}</td>
      <td class="cum">${x.empty ? '' : fmt(cum, true)}</td></tr>`;
  }).join('');
  return `
    <section class="year-head">
      <button class="icon-btn" data-act="year-prev" aria-label="Предыдущий год">‹</button>
      <h1 class="hand">${y}</h1>
      <button class="icon-btn" data-act="year-next" aria-label="Следующий год">›</button>
    </section>
    <section class="totals">
      <div><span>Доход за год</span><b>${fmt(sum('income'))}</b></div>
      <div><span>Расходы</span><b>${fmt(sum('expenses'))}</b></div>
      <div class="hl"><span>Остаётся</span><b><mark>${fmt(sum('rest'))}</mark></b></div>
      <div><span>Во всех целях по плану</span><b>${fmt(totalGoals)}</b></div>
    </section>
    <section class="sheet chart-sheet">
      <div class="legend"><span><i class="sw exp"></i>расходы</span><span><i class="sw rest"></i>остаток</span><span class="muted">нажмите на месяц, чтобы открыть</span></div>
      <div class="chart">${bars}</div>
    </section>
    <section class="sheet">
      <table class="ledger">
        <thead><tr><th>Месяц</th><th>Доход</th><th>Расходы</th><th>Остаток</th><th class="cum">Итого</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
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
      <input class="num" data-f="plan" inputmode="decimal" value="${fmtInput(e.plan)}" placeholder="0" aria-label="План">
      <input class="num fact" data-f="fact" inputmode="decimal" value="${e.fact != null ? fmtInput(e.fact, true) : ''}" placeholder="факт" aria-label="Факт">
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

/* ───────── life: личные и общие деньги на жизнь ───────── */
const POTS = () => [['r0', state.settings.names[0]], ['r1', state.settings.names[1]], ['both', 'Общее']];
function lifeData(k) {
  const m = state.months[k]; if (!m) return null;
  const total = m.expenses.filter((e) => e.cat === state.settings.lifeCat).reduce((s, e) => s + toBase(e.plan, e.currency), 0);
  const split = state.settings.lifeSplit;
  const pots = POTS().map(([id, name]) => {
    const limit = total * (split[id] || 0) / 100;
    const spent = m.spends.filter((x) => x.who === id).reduce((s, x) => s + toBase(x.amount, x.currency), 0);
    return { id, name, limit, spent, left: limit - spent };
  });
  return { m, total, pots, spent: pots.reduce((s, p) => s + p.spent, 0) };
}
function daysLeft(k) {
  if (k !== nowKey()) return null;
  const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1;
}
function viewLife() {
  const k = ui.month, L = lifeData(k);
  const head = `<section class="month-head">
      <button class="icon-btn" data-act="m-prev" aria-label="Предыдущий месяц">‹</button>
      <h1 class="hand">${keyLabel(k)}</h1>
      <button class="icon-btn" data-act="m-next" aria-label="Следующий месяц">›</button></section>`;
  if (!L) return head + `<section class="sheet empty"><p>Месяц ещё не заполнен. Сначала задайте расходы во вкладке «Месяц».</p>
    <button class="btn primary" data-tab="month">Открыть месяц</button></section>`;
  const lifeCatName = state.categories.find((c) => c.id === state.settings.lifeCat)?.name || '—';
  const dl = daysLeft(k);
  const split = state.settings.lifeSplit, sum = (split.r0 || 0) + (split.r1 || 0) + (split.both || 0);
  const pots = L.pots.map((p) => {
    const pct = p.limit ? Math.min(100, (p.spent / p.limit) * 100) : (p.spent ? 100 : 0);
    const over = p.left < 0;
    return `<article class="pot ${p.id === ui.spWho ? 'me' : ''} ${over ? 'over' : ''}">
      <h3 class="hand">${esc(p.name)}</h3>
      <p class="pot-left"><b>${fmt(Math.abs(p.left))}</b> ${over ? 'перерасход' : 'осталось'}</p>
      <div class="progress small"><span class="p-now" style="width:${pct}%"></span></div>
      <p class="pot-sub">потрачено ${fmt(p.spent, true)} из ${fmt(p.limit, true)}${dl && !over && p.left > 0 ? ` · ${fmt(p.left / dl, true)} в день` : ''}</p>
    </article>`;
  }).join('');
  const whoSeg = POTS().map(([id, n]) => `<button type="button" data-act="sp-who" data-v="${id}" aria-pressed="${ui.spWho === id}">${esc(n)}</button>`).join('');
  const defDate = todayISO().startsWith(k) ? todayISO() : `${k}-01`;
  const sorted = [...L.m.spends].sort((a, b) => (b.date + b.ts).localeCompare(a.date + a.ts));
  let lastDate = '';
  const list = sorted.map((x) => {
    const pot = POTS().find(([id]) => id === x.who);
    const dh = x.date !== lastDate ? `<div class="sp-date">${new Date(x.date + 'T00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' })}</div>` : '';
    lastDate = x.date;
    return `${dh}<div class="sp" data-spend="${x.id}">
      <span class="chip chip-${x.who}">${esc(pot ? pot[1] : '?')}</span>
      <span class="sp-note">${esc(x.note) || '<span class="muted">без описания</span>'}</span>
      <b>${fmt(toBase(x.amount, x.currency))}</b>
      <button class="icon-btn del" data-act="sp-del" aria-label="Удалить трату">×</button></div>`;
  }).join('');
  return head + `
    <p class="life-total muted">На жизнь в этом месяце: <b>${fmt(L.total)}</b> — сумма расходов категории «${esc(lifeCatName)}» во вкладке «Месяц». Потрачено всего ${fmt(L.spent)}.</p>
    ${L.total ? '' : '<p class="hint">Добавьте в «Месяц» расход с категорией «' + esc(lifeCatName) + '», чтобы появились лимиты.</p>'}
    <section class="pots">${pots}</section>
    <form id="spend-form" class="sheet spend-form">
      <div class="sheet-head"><h2>Новая трата</h2></div>
      <div class="seg who" role="group" aria-label="Чьи деньги">${whoSeg}</div>
      <div class="sp-fields">
        <span class="inline amt"><input id="sp-amt" class="num" inputmode="decimal" placeholder="Сумма" aria-label="Сумма" autocomplete="off">
          <button type="button" class="cur" data-act="sp-cur">${ui.spCur === 'USD' ? '$' : 'сум'}</button></span>
        <input id="sp-note" placeholder="На что: продукты, такси, кофе…" aria-label="Описание" autocomplete="off">
        <input id="sp-date" type="date" value="${defDate}" min="${k}-01" max="${k}-31" aria-label="Дата">
      </div>
      <button class="btn primary" type="submit">Добавить трату</button>
    </form>
    <section class="sheet">
      <div class="sheet-head"><h2>Траты</h2><b>${fmt(L.spent)}</b></div>
      <div class="sp-list">${list || '<p class="muted">Пока ничего. Записывайте траты сразу — так видно, сколько осталось.</p>'}</div>
    </section>
    <section class="sheet">
      <div class="sheet-head"><h2>Как делим</h2></div>
      <div class="fields three">
        ${POTS().map(([id, n]) => `<label>${esc(n)}, %<input class="num" data-split="${id}" inputmode="numeric" value="${split[id] || 0}"></label>`).join('')}
      </div>
      <p class="hint ${sum !== 100 ? 'error' : ''}">${sum !== 100 ? `Сейчас в сумме ${sum}% — должно быть 100%.` : 'Доли действуют для всех месяцев. «Общее» — продукты, дом, совместные траты.'}</p>
    </section>`;
}

/* ───────── goals ───────── */
function viewGoals() {
  const now = nowKey();
  const cards = state.goals.map((g) => {
    const s = goalStats(g);
    const p1 = s.target ? Math.min(100, (s.toDate / s.target) * 100) : 0;
    const p2 = s.target ? Math.min(100, (s.planned / s.target) * 100) : 0;
    const done = s.toDate >= s.target && s.target > 0;
    let note;
    if (done) note = 'Цель достигнута.';
    else if (s.overdue) note = `Срок прошёл, осталось ${fmt(s.left)}.`;
    else if (s.perMonth != null) note = `Нужно откладывать ${fmt(s.perMonth)} в месяц, чтобы успеть к сроку (${keyLabel(g.deadline).toLowerCase()}).`;
    else note = 'Без срока.';
    const planNote = s.planned >= s.target ? 'По плану набирается полностью.' : `По плану в месяцах набирается ${fmt(s.planned)} из ${fmt(s.target)}.`;
    return `<article class="sheet goal" data-list="goals" data-id="${g.id}">
      <div class="goal-top">
        <input class="goal-name hand" data-f="name" value="${esc(g.name)}" aria-label="Название цели">
        ${delBtn}
      </div>
      <div class="progress" aria-label="Накоплено ${Math.round(p1)}%">
        <span class="p-plan" style="width:${p2}%"></span><span class="p-now" style="width:${p1}%"></span>
      </div>
      <p class="goal-nums"><b>${fmt(s.toDate)}</b> из ${fmt(s.target)} <span class="muted">· ${Math.round(p1)}% на сегодня</span></p>
      <p class="goal-note">${note} ${planNote}</p>
      <div class="goal-fields">
        <label>Сумма цели<span class="inline"><input class="num" data-f="target" inputmode="decimal" value="${fmtInput(g.target)}">${curBtn(g.currency)}</span></label>
        <label>Уже есть<input class="num" data-f="initial" inputmode="decimal" value="${fmtInput(g.initial)}" placeholder="0"></label>
        <label>К сроку<input type="month" data-f="deadline" value="${esc(g.deadline || '')}" min="${now}"></label>
      </div>
    </article>`;
  }).join('');
  return `<section class="page-head"><h1 class="hand">На что копим</h1>
      <p class="muted">Деньги в цель попадают из вкладки «Месяц» → «Откладываем». Жёлтым — уже накоплено, штриховкой — запланировано.</p></section>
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
          <label class="life-cat">Какая категория — «деньги на жизнь»
            <select data-set="lifeCat">${state.categories.map((c) => `<option value="${c.id}" ${c.id === s.lifeCat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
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
  if (el.dataset.split) {
    state.settings.lifeSplit[el.dataset.split] = Math.max(0, Math.min(100, Math.round(parseNum(el.value))));
    save(); return renderView();
  }
  if (el.matches('[data-note]')) { state.months[ui.month].note = el.value; return save(); }
  if (el.dataset.set) {
    const s = state.settings;
    if (el.dataset.set === 'rate') { s.rate = parseNum(el.value) || 1; el.value = fmtInput(s.rate); }
    else if (el.dataset.set === 'lifeCat') s.lifeCat = el.value;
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
  if (ui.tab === 'month') updateMonthComputed();
  else if (listName === 'goals' && f !== 'name') renderView();
});

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'spend-form') return;
  e.preventDefault();
  const amount = parseNum($('#sp-amt').value);
  if (amount <= 0) { $('#sp-amt').focus(); return toast('Введите сумму'); }
  const m = getMonth(ui.month, true);
  m.spends.push({ id: uid(), who: ui.spWho, amount, currency: ui.spCur, note: $('#sp-note').value.trim(), date: $('#sp-date').value || `${ui.month}-01`, ts: Date.now() });
  save(); renderView(); toast('Трата записана');
});

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-act],[data-goto]');
  if (!t || t.tagName === 'INPUT') return;
  if (t.dataset.tab) { ui.tab = t.dataset.tab; renderView(); window.scrollTo(0, 0); return; }
  if (t.dataset.goto) { ui.month = t.dataset.goto; ui.tab = 'month'; renderView(); window.scrollTo(0, 0); return; }
  const act = t.dataset.act, row = t.closest('[data-list]');
  const k = ui.month;
  switch (act) {
    case 'm-prev': ui.month = shiftKey(k, -1); ui.year = parseKey(ui.month).y; return renderView();
    case 'm-next': ui.month = shiftKey(k, 1); ui.year = parseKey(ui.month).y; return renderView();
    case 'year-prev': ui.year--; return renderView();
    case 'year-next': ui.year++; return renderView();
    case 'start-empty': getMonth(k, true); save(); return renderView();
    case 'copy-prev': {
      const src = state.months[shiftKey(k, -1)];
      const clone = JSON.parse(JSON.stringify(src));
      ['incomes', 'expenses', 'savings'].forEach((l) => clone[l].forEach((x) => { x.id = uid(); if (l === 'expenses') x.fact = null; }));
      clone.note = ''; clone.spends = []; state.months[k] = clone; save(); toast('Скопировано, факт очищен'); return renderView();
    }
    case 'clear-month':
      if (confirmTwice(t, 'Точно очистить?')) { delete state.months[k]; save(); renderView(); }
      return;
    case 'add': {
      const m = getMonth(k, true), l = t.dataset.list;
      const item = l === 'incomes' ? { id: uid(), name: '', who: 'r0', amount: 0, currency: 'UZS' }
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
      state.goals.push({ id: uid(), name: 'Новая цель', target: 0, currency: 'UZS', deadline: '', initial: 0 });
      save(); renderView(); document.querySelector('.goal:last-child .goal-name')?.select(); return;
    case 'add-cat':
      state.categories.push({ id: uid(), name: 'Новая категория', color: CAT_COLORS[state.categories.length % CAT_COLORS.length] });
      save(); return renderView();
    case 'sp-who': ui.spWho = t.dataset.v; localStorage.setItem('fb_me', ui.spWho);
      document.querySelectorAll('[data-act="sp-who"]').forEach((b) => b.setAttribute('aria-pressed', b === t));
      document.querySelectorAll('.pot').forEach((p, i) => p.classList.toggle('me', POTS()[i][0] === ui.spWho)); return;
    case 'sp-cur': ui.spCur = ui.spCur === 'USD' ? 'UZS' : 'USD'; t.textContent = ui.spCur === 'USD' ? '$' : 'сум'; return;
    case 'sp-del': {
      const id = t.closest('[data-spend]').dataset.spend;
      if (!confirmTwice(t, 'Удалить?')) return;
      const m = state.months[k]; m.spends = m.spends.filter((x) => x.id !== id);
      state.deleted.push(id); save(); return renderView();
    }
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
