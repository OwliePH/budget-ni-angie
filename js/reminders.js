/* =====================================================================
   reminders.js
   Bill reminders, three ways:
     1. A "due soon" note on the home screen (always works).
     2. Phone notifications (needs her OK). They show when she opens the app,
        and, if the app is installed on Android, Chrome may also check in the
        background about once or twice a day. Chrome decides when.
     3. "Add to Google Calendar" on each bill, for reminders that always arrive.
   ===================================================================== */

const REMINDER_CACHE = 'bna-reminders';

/** How many days before a due date to remind her. -1 = off. */
function remindDaysBefore() {
  return settings()?.rd ?? 1;
}

/** Unpaid bills and upcoming expenses within the reminder window (past due included). */
function dueSoon() {
  const days = remindDaysBefore();
  if (days < 0) return [];
  return unpaidBefore(addDays(today(), days + 1));
}

function notificationsOn() {
  return !!settings()?.notify && 'Notification' in window && Notification.permission === 'granted';
}

function notificationStatus() {
  if (!('Notification' in window)) return 'This browser can’t show notifications. Use Add to Google Calendar on a bill instead.';
  if (Notification.permission === 'denied') return 'Notifications are blocked. Allow them in Chrome’s site settings for this page.';
  if (notificationsOn()) return 'Notifications are on.';
  return 'Notifications are off.';
}

/* ---- Small JSON files shared with the service worker (sw.js) ---- */

async function readShared(name, fallback) {
  try {
    const cache = await caches.open(REMINDER_CACHE);
    const response = await cache.match('./' + name);
    return response ? await response.json() : fallback;
  } catch {
    try { return JSON.parse(localStorage.getItem('bna:' + name)) ?? fallback; } catch { return fallback; }
  }
}

async function writeShared(name, value) {
  const text = JSON.stringify(value);
  try {
    const cache = await caches.open(REMINDER_CACHE);
    await cache.put('./' + name, new Response(text, { headers: { 'Content-Type': 'application/json' } }));
  } catch {
    try { localStorage.setItem('bna:' + name, text); } catch { /* nothing else to try */ }
  }
}

async function showNotification(title, options) {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) return await registration.showNotification(title, options);
  } catch { /* fall through */ }
  try { new Notification(title, options); } catch { /* not supported here */ }
}

/** The notification's words, as read on `shownOn` (today, or the day a background reminder appears). */
function reminderText(entry, shownOn = today()) {
  const days = daysBetween(shownOn, entry.date);
  const when = days < 0 ? 'is past due' : days === 0 ? 'is due today' : days === 1 ? 'is due tomorrow' : `is due in ${days} days`;
  return {
    key: entry.id + '@' + entry.date,
    title: `${entry.name} ${when}`,
    body: `${money(entry.amt)}, ${shortDate(entry.date)}. Tap to open your budget.`,
  };
}

/** Shows a notification for each bill due soon, once per due date. */
async function sendDueNotifications() {
  if (demoMode || !settings() || !notificationsOn()) return;
  const shown = await readShared('reminder-shown.json', []);
  for (const entry of dueSoon()) {
    const note = reminderText(entry);
    if (shown.includes(note.key)) continue;
    await showNotification(note.title, { body: note.body, tag: note.key, icon: 'icons/icon-192.png' });
    shown.push(note.key);
  }
  await writeShared('reminder-shown.json', shown.slice(-200));
}

/** Writes the coming reminders where the service worker can read them in the background. */
async function saveRemindersForBackground() {
  if (demoMode || !settings()) return;
  const days = remindDaysBefore();
  const list = !notificationsOn() || days < 0 ? [] : unpaidBefore(addDays(today(), 60))
    .filter(entry => entry.date >= today())
    .map(entry => {
      const notifyOn = addDays(entry.date, -days);
      return { ...reminderText(entry, notifyOn), notifyOn, date: entry.date };
    });
  await writeShared('reminders.json', list);
}

let reminderTimer = null;

/** Called after every save. Waits a second so a burst of changes is written once. */
function scheduleReminderRefresh() {
  clearTimeout(reminderTimer);
  reminderTimer = setTimeout(() => {
    saveRemindersForBackground();
    sendDueNotifications();
  }, 1000);
}

/** Asks Chrome to wake the app now and then to check bills (installed app on Android only). */
async function registerBackgroundCheck() {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (!registration || !('periodicSync' in registration)) return false;
    const permission = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (permission.state !== 'granted') return false;
    await registration.periodicSync.register('bill-reminders', { minInterval: 12 * 60 * 60 * 1000 });
    return true;
  } catch {
    return false;
  }
}

/** Runs when she taps "Turn on notifications" in Settings. */
async function turnOnNotifications() {
  if (!('Notification' in window)) {
    showToast('This browser can’t show notifications.');
    return;
  }
  const answer = await Notification.requestPermission();
  if (answer !== 'granted') {
    showToast('Notifications weren’t allowed.');
    return;
  }
  storeItems([{ ...settings(), notify: true }]);
  await registerBackgroundCheck();
  await saveRemindersForBackground();
  await sendDueNotifications();
  showToast('Notifications are on');
}

function turnOffNotifications() {
  const s = { ...settings() };
  delete s.notify;
  storeItems([s]);
  saveRemindersForBackground();
  showToast('Notifications are off');
}

/* ---- Google Calendar ---- */

/** A repeat rule for Google Calendar, so the reminder comes back every time. */
function repeatRule(entry) {
  if (entry.k !== 'bill') return '';
  if (entry.freq === 'week') return 'FREQ=WEEKLY';
  if (entry.freq === 'year') return 'FREQ=YEARLY';
  if (entry.freq !== 'pay') return 'FREQ=MONTHLY';

  const s = settings();
  const dayOfMonth = day => (day >= 31 ? -1 : day);   // -1 = last day of the month
  if (s.sch === 'week') return 'FREQ=WEEKLY;BYDAY=' + ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][s.wd || 0];
  if (s.sch === 'month') return 'FREQ=MONTHLY;BYMONTHDAY=' + dayOfMonth(s.d1 || 15);
  return 'FREQ=MONTHLY;BYMONTHDAY=' + dayOfMonth(s.d1 || 15) + ',' + dayOfMonth(s.d2 || 30);
}

/** A link that opens Google Calendar with an all-day event for the bill. */
function calendarLink(entry) {
  const start = entry.date.replaceAll('-', '');
  const end = addDays(entry.date, 1).replaceAll('-', '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Pay ${entry.name} (${money(entry.amt)})`,
    dates: `${start}/${end}`,
    details: 'Reminder from Budget ni Angie!',
  });
  const rule = repeatRule(entry);
  if (rule) params.set('recur', 'RRULE:' + rule);
  return 'https://calendar.google.com/calendar/render?' + params;
}
