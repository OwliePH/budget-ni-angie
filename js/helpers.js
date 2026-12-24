/* =====================================================================
   helpers.js
   Small tools used everywhere: finding elements, safe text, money and dates.
   ===================================================================== */

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

/** Makes text safe to put inside HTML. Use it for anything she typed. */
function esc(text) {
  const swaps = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(text ?? '').replace(/[&<>"']/g, ch => swaps[ch]);
}

/** Formats pesos: 1234 → "₱1,234", 99.5 → "₱99.50", -20 → "−₱20". */
function money(amount) {
  const n = Math.round((Number(amount) || 0) * 100) / 100;
  const digits = Math.abs(n).toLocaleString('en-PH', {
    minimumFractionDigits: n % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return (n < 0 ? '−' : '') + '₱' + digits;
}

/** Pesos without cents, rounded toward zero. Used for the big numbers. */
function wholeMoney(amount) {
  return money(amount < 0 ? Math.ceil(amount) : Math.floor(amount));
}

/** Turns what she typed ("1,500", "₱250.50") into a number, or NaN. */
function parseAmount(text) {
  const raw = String(text ?? '').trim();
  if (raw === '') return NaN;
  const n = Number(raw.replace(/[₱,\s]/g, ''));
  return Math.round(n * 100) / 100;
}

/** Adds up one value from every entry in a list. */
function sum(list, getValue) {
  return list.reduce((total, entry) => total + (Number(getValue(entry)) || 0), 0);
}

/** A new unique id, like "exp-mxu2hs8k7qloy". */
function newId(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------------------------------------------------------------------
   Dates
   Dates are kept as text, "YYYY-MM-DD", in her own time zone.
   Text in that form sorts in date order, so "2026-12-30" > "2026-12-19".
   --------------------------------------------------------------------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function toISO(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function fromISO(text) {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function today() {
  return toISO(new Date());
}

function addDays(text, days) {
  const date = fromISO(text);
  date.setDate(date.getDate() + days);
  return toISO(date);
}

/** Number of days from one date to another. */
function daysBetween(from, to) {
  return Math.round((fromISO(to) - fromISO(from)) / 86400000);
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** Same day, some months later. Short months are handled: Jan 31 + 1 month = Feb 28. */
function addMonths(text, months) {
  const date = fromISO(text);
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const day = Math.min(date.getDate(), daysInMonth(year, month));
  return toISO(new Date(year, month, day));
}

/** "Dec 30" */
function shortDate(text) {
  const date = fromISO(text);
  return MONTHS[date.getMonth()] + ' ' + date.getDate();
}

/** "Dec 30", or "Jan 15, 2027" when it isn't this year. */
function shortDateWithYear(text) {
  const year = fromISO(text).getFullYear();
  return shortDate(text) + (year !== new Date().getFullYear() ? ', ' + year : '');
}

/** "Today", "Tomorrow", "In 5 days" or "Past due". */
function whenDue(date) {
  const now = today();
  if (date < now) return 'Past due';
  if (date === now) return 'Today';
  if (date === addDays(now, 1)) return 'Tomorrow';
  return 'In ' + daysBetween(now, date) + ' days';
}

/** An outline icon. `paths` is the SVG drawing inside a 24×24 box. */
function icon(paths) {
  return `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
}

const ICONS = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>',
  bills: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  wants: '<path d="M12 20S4 15 4 9.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5C20 15 12 20 12 20z"/>',
  insights: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M16 3.5A9 9 0 0 1 20.5 8H16z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
};
