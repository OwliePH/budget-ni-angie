/* =====================================================================
   storage.js
   Everything she enters is one list of "items", saved on her device.

   Each item has an `id` and a kind, `k`:
     set     her salary and payday schedule (there is only one, id "set")
     pay     the money she started a payday with (id "pay-YYYY-MM-DD")
     exp     an expense                 inc     extra money (bonus, gift…)
     bill    a repeating bill           up      a one-time upcoming expense
     want    something to save for      save    money put toward a want
     pocket  a part of her budget, like Food or Transport

   Short field names, so old backups keep working:
     amt amount · cat pocket id of an expense · note · date
     freq how often a bill repeats (week, month, year, pay = every payday)
     first a bill's first due date · occ which due date a payment was for
     bill / up / want  which bill, upcoming expense or want an item belongs to
     price · per (amount per payday) · had (already saved) · top (wants it most)
     salary · sch (semi, month, week) · d1 d2 (paydays) · wd (weekday)
     vary (pay changes) · pp (pockets reset: month or pay) · rd (remind days before)
     budget · color · ord (order) for pockets
   ===================================================================== */

const STORAGE_KEY = 'bna';   // Same key as V1, so her V1 budget carries over.

const KINDS = ['set', 'pay', 'exp', 'inc', 'bill', 'up', 'want', 'save', 'pocket'];
const NUMBER_FIELDS = ['amt', 'salary', 'd1', 'd2', 'wd', 'price', 'per', 'had', 'budget', 'ord', 'rd'];
const TEXT_FIELDS = ['id', 'k', 'name', 'date', 'cat', 'note', 'sch', 'from', 'freq', 'first',
  'want', 'bill', 'occ', 'up', 'bought', 'color', 'pp'];
const YES_NO_FIELDS = ['saved', 'top', 'vary', 'notify'];
const DATE_FIELDS = ['date', 'first', 'from'];

let items = {};          // Every item, by id.
let demoMode = false;    // True while she looks at the sample data.
let realItems = null;    // Her own items, kept aside during demo mode.
let canSave = true;      // False if this browser refuses to save.

/** Keeps only known fields with the right type. Returns null for anything broken. */
function cleanItem(raw) {
  if (!raw || !KINDS.includes(raw.k) || !/^[\w-]{1,80}$/.test(raw.id) || raw.del) return null;

  const item = {};
  for (const field of NUMBER_FIELDS) {
    const value = raw[field];
    if (value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value))) {
      item[field] = Number(value);
    }
  }
  for (const field of TEXT_FIELDS) {
    if (typeof raw[field] === 'string') item[field] = raw[field].slice(0, 200);
  }
  for (const field of YES_NO_FIELDS) {
    if (raw[field]) item[field] = true;
  }
  for (const field of DATE_FIELDS) {
    if (item[field] && !/^\d{4}-\d\d-\d\d$/.test(item[field])) delete item[field];
  }
  if (item.color && !/^#[0-9a-f]{6}$/i.test(item.color)) delete item.color;

  const needsDate = ['exp', 'inc', 'save', 'up'].includes(item.k);
  if ((needsDate && !item.date) || (item.k === 'bill' && !item.first)) return null;
  return item;
}

function loadItems() {
  let text = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    canSave = false;
  }
  const loaded = {};
  try {
    for (const raw of JSON.parse(text || '[]')) {
      const item = cleanItem(raw);
      if (item) loaded[item.id] = item;
    }
  } catch {
    // A broken save is ignored and she starts fresh.
  }
  return loaded;
}

function saveToDevice() {
  if (demoMode) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.values(items)));
  } catch {
    canSave = false;
  }
}

/** All items of one kind, e.g. allOf('exp'). */
function allOf(kind) {
  return Object.values(items).filter(item => item.k === kind);
}

/** Her salary and payday schedule, or null before setup. */
function settings() {
  return items.set || null;
}

/** Saves a list of changed items. A change of { id, remove: true } deletes that item. */
function storeItems(changes) {
  for (const change of changes) {
    if (change.remove) {
      delete items[change.id];
      continue;
    }
    const item = cleanItem(change);
    if (item) items[item.id] = item;
  }
  saveToDevice();
  scheduleReminderRefresh();
}

/** The change that deletes an item. */
function removal(item) {
  return { id: item.id, remove: true };
}

/**
 * Saves changes, redraws the screen and shows a message with an Undo button.
 * `coin` plays the purse animation: 'out' (money spent) or 'in' (money added).
 */
function commit(message, changes, coin) {
  const before = changes.map(change => items[change.id] ? { ...items[change.id] } : { id: change.id, remove: true });
  storeItems(changes);
  render();
  if (coin) animateCoin(coin);
  if (message) {
    showToast(message, () => {
      storeItems(before);
      render();
    });
  }
}

/** Adds the starting pockets the first time (and for budgets made in V1). */
function ensurePockets() {
  if (allOf('pocket').length) return;
  storeItems(DEFAULT_POCKETS.map(([id, name, color], order) => ({ id, k: 'pocket', name, color, ord: order })));
}
