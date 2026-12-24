/* =====================================================================
   app.js
   Starts the app, draws the current screen, and handles button taps.
   ===================================================================== */

const NAV_ITEMS = [
  ['home', 'Home', ICONS.home],
  ['bills', 'Bills', ICONS.bills],
  ['add'],                       // the round + button in the middle
  ['wants', 'Wants', ICONS.wants],
  ['insights', 'Insights', ICONS.insights],
];

let lastDrawnDay = today();

/** Draws the whole page again from `items`. */
function render() {
  const s = settings();
  $('#demo-bar').hidden = !demoMode;
  $('#nav').hidden = !s;
  $('#gear').hidden = !s;

  if (!s) {
    $('#main').innerHTML = welcomeScreen();
    updateVisibility($('#setup'));
    showSaveStatus();
    return;
  }

  $('#nav').innerHTML = NAV_ITEMS.map(([id, label, paths]) => id === 'add'
    ? `<button class="add" data-a="expense">${icon(ICONS.plus)}<span>Add expense</span></button>`
    : `<button data-v="${id}" ${view === id ? 'aria-current="page"' : ''}>${icon(paths)}${label}</button>`).join('');
  $('#main').innerHTML = SCREENS[view]();
  showSaveStatus();
  lastDrawnDay = today();
}

function goTo(screen) {
  if (!SCREENS[screen]) return;
  view = screen;
  render();
  scrollTo(0, 0);
  if (location.hash.slice(1) !== screen) location.hash = screen;
}

/** Fills every "where is my data saved" line. */
function showSaveStatus() {
  const text = demoMode ? 'Sample data. Nothing is saved.'
    : canSave ? 'Saved on this device only. Make a backup in Settings now and then.'
    : 'This browser isn’t saving your budget. Copy a backup in Settings before you close it.';
  $$('.where').forEach(el => (el.textContent = text));
}

/* ---------------------------------------------------------------------
   Toast message and purse animation
   --------------------------------------------------------------------- */
let toastTimer = null;

function showToast(message, undo) {
  const toast = $('#toast');
  toast.innerHTML = '<span></span>' + (undo ? '<button>Undo</button>' : '');
  toast.firstChild.textContent = message;
  toast.classList.toggle('plain', !undo);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 6000);
  if (undo) {
    toast.lastChild.onclick = () => {
      toast.hidden = true;
      undo();
    };
  }
}

/** A coin flies out of (or into) the purse. */
function animateCoin(direction) {
  const purse = $('#purse');
  if (!purse) return;
  purse.classList.remove('in', 'out');
  purse.getBoundingClientRect();   // restarts the animation
  purse.classList.add(direction);
}

/* ---------------------------------------------------------------------
   Button actions. A button with data-a="name" runs ACTIONS[name],
   or opens FORMS[name] if there's no action with that name.
   --------------------------------------------------------------------- */
const ACTIONS = {
  closeSheet,

  removeItem() {
    const remove = sheet.spec.remove;
    closeSheet();
    remove();
  },

  tab({ v }) { insightsTab = v; render(); },
  range({ v }) { spendingRange = v; render(); },
  pocketPeriod({ v }) { pocketOffset = Number(v); render(); },

  openPockets() {
    insightsTab = 'pockets';
    pocketOffset = 0;
    goTo('insights');
  },

  pick({ v }) {
    pickedPocket = pickedPocket === v ? '' : v;
    const y = scrollY;
    render();
    scrollTo(0, y);
  },

  bought({ id }) {
    const want = items[id];
    commit('Enjoy your ' + want.name + '!', [
      { ...want, bought: today() },
      { id: newId('exp'), k: 'exp', cat: 'shop', note: want.name, amt: want.price, date: today(), saved: true, want: want.id },
    ]);
  },

  carry({ v, d }) {
    commit(money(v) + ' added', [{ id: 'inc-carry-' + d, k: 'inc', amt: Number(v), note: 'Left from last payday', date: today() }], 'in');
  },

  noCarry({ d }) {
    commit('Okay, left out', [{ id: 'inc-carry-' + d, k: 'inc', amt: 0, date: today() }]);
  },

  saveInstead() {
    const form = $('#sheet form');
    const name = form.elements.note.value.trim();
    const price = parseAmount(form.elements.amt.value);
    closeSheet();
    openSheet('want', '', '', [['name', name], ['price', price > 0 ? price : '']]);
  },

  startOver(_, button) {
    if (button.dataset.sure) {
      closeSheet();
      commit('Everything cleared', Object.values(items).map(removal));
    } else {
      button.dataset.sure = '1';
      button.textContent = 'Tap again to erase everything';
    }
  },

  async copyBackup(_, button) {
    const box = $('#f-out');
    try {
      await navigator.clipboard.writeText(box.value);
      button.textContent = 'Copied';
    } catch {
      box.focus();
      box.select();
      button.textContent = 'Selected. Now copy it.';
    }
  },

  async notifyOn() {
    await turnOnNotifications();
    if (sheet?.name === 'settings') openSheet('settings');
  },

  notifyOff() {
    turnOffNotifications();
    if (sheet?.name === 'settings') openSheet('settings');
  },

  demo() {
    realItems = items;
    demoMode = true;
    items = sampleItems();
    view = 'home';
    render();
    scrollTo(0, 0);
  },

  leaveDemo() {
    demoMode = false;
    items = realItems || {};
    realItems = null;
    view = 'home';
    pickedPocket = '';
    searchText = '';
    render();
    scrollTo(0, 0);
  },
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-a],[data-v]');
  if (!button) return;
  const { a: action, v, id, d } = button.dataset;
  if (!action) return goTo(v);
  if (ACTIONS[action]) ACTIONS[action]({ v, id, d }, button);
  else if (FORMS[action]) openSheet(action, id, d);
});

// Typing in the search box filters the history without redrawing the page.
document.addEventListener('input', event => {
  if (event.target.id !== 'find') return;
  searchText = event.target.value;
  $('#log').innerHTML = historyList();
});

addEventListener('hashchange', () => {
  const screen = location.hash.slice(1);
  if (SCREENS[screen] && screen !== view && settings()) goTo(screen);
});

// Redraw after midnight, so "left for today" starts fresh.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !settings()) return;
  if (lastDrawnDay !== today()) render();
  sendDueNotifications();
});
setInterval(() => {
  if (lastDrawnDay !== today() && settings() && !sheet) render();
}, 60000);

/* ---------------------------------------------------------------------
   Start
   --------------------------------------------------------------------- */
function start() {
  items = loadItems();
  if (settings()) ensurePockets();   // Budgets from V1 get the starting pockets.
  const screen = location.hash.slice(1);
  view = SCREENS[screen] ? screen : 'home';
  render();

  // Offline support and notifications need the page served from a web address,
  // not opened as a file. On GitHub Pages (or VS Code Live Server) this works.
  if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.storage?.persist?.().catch(() => {});   // Asks Chrome not to clear her data.
  }
  if (settings()?.notify) registerBackgroundCheck();
  scheduleReminderRefresh();
}

start();
