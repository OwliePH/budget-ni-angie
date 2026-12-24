/* =====================================================================
   budget.js
   All the budget maths. Nothing here draws on screen; it only works out numbers.

   The main idea:
     safe to spend = money this payday
                   − already spent
                   − bills and upcoming expenses due before next payday
                   − what goes to her wants this payday
   ===================================================================== */

/* ---------------------------------------------------------------------
   Paydays
   --------------------------------------------------------------------- */

/** True if she gets paid on this date. Day 30 in February means the last day of February. */
function isPayday(date) {
  const s = settings();
  const d = fromISO(date);
  if (s.sch === 'week') return d.getDay() === (s.wd || 0);

  const lastDay = daysInMonth(d.getFullYear(), d.getMonth());
  const firstPayday = Math.min(s.d1 || 15, lastDay);
  const secondPayday = Math.min(s.d2 || 30, lastDay);
  return d.getDate() === firstPayday || (s.sch === 'semi' && d.getDate() === secondPayday);
}

function nextPayday(date) {
  do date = addDays(date, 1); while (!isPayday(date));
  return date;
}

/** The payday period a date is in: from the last payday (start) up to, but not including, the next one (end). */
function payPeriod(date) {
  let start = date;
  while (!isPayday(start)) start = addDays(start, -1);
  return { start, end: nextPayday(date) };
}

/** Every payday from start up to, but not including, end. */
function paydaysBetween(start, end) {
  const list = [];
  for (let date = start; date < end; date = addDays(date, 1)) {
    if (isPayday(date)) list.push(date);
  }
  return list;
}

/* ---------------------------------------------------------------------
   Bills and upcoming expenses
   --------------------------------------------------------------------- */

const REPEAT_LABELS = { week: 'every week', month: 'every month', year: 'every year', pay: 'every payday' };

/** The bill's due date number `i` (0 = first). `previous` is due date i − 1. */
function billDateAt(bill, i, previous) {
  if (bill.freq === 'week') return addDays(bill.first, 7 * i);
  if (bill.freq === 'year') return addMonths(bill.first, 12 * i);
  if (bill.freq === 'pay') return i === 0 ? bill.first : nextPayday(previous);
  return addMonths(bill.first, i);   // every month
}

/** All due dates of a bill before a date. */
function billDates(bill, until) {
  const dates = [];
  let date = null;
  for (let i = 0; i < 600; i++) {
    date = billDateAt(bill, i, date);
    if (date >= until) break;
    dates.push(date);
  }
  return dates;
}

/** Which bill due dates are paid, as "billId@date". */
function paidBillDates() {
  return new Set(allOf('exp').filter(x => x.bill).map(x => x.bill + '@' + x.occ));
}

/** Bills and upcoming expenses still unpaid, due before a date (past-due ones included), soonest first. */
function unpaidBefore(end) {
  const paid = paidBillDates();
  const list = [];

  for (const bill of allOf('bill')) {
    for (const date of billDates(bill, end)) {
      if (!paid.has(bill.id + '@' + date)) {
        list.push({ id: bill.id, k: 'bill', name: bill.name, amt: bill.amt, date, freq: bill.freq });
      }
    }
  }

  const paidUpcoming = new Set(allOf('exp').map(x => x.up).filter(Boolean));
  for (const up of allOf('up')) {
    if (!paidUpcoming.has(up.id) && up.date < end) {
      list.push({ id: up.id, k: 'up', name: up.name, amt: up.amt, date: up.date });
    }
  }
  return list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The first due date of a bill that isn't paid yet. */
function nextUnpaidDate(bill) {
  const paid = paidBillDates();
  let date = null;
  for (let i = 0; i < 600; i++) {
    date = billDateAt(bill, i, date);
    if (!paid.has(bill.id + '@' + date)) return date;
  }
  return date;
}

/* ---------------------------------------------------------------------
   Money in a payday period
   --------------------------------------------------------------------- */

/** What she said she had at the start of a payday, if she entered it. */
function payRecord(periodStart) {
  return items['pay-' + periodStart] || null;
}

/** Money in and out during one payday period. */
function periodMoney(period) {
  const record = payRecord(period.start);
  const from = (record && record.from) || period.start;   // Set up mid-period? Count from that day.
  const inPeriod = entry => entry.date >= from && entry.date < period.end;

  const startedWith = record ? record.amt : settings().salary;
  const extra = sum(allOf('inc').filter(inPeriod), x => x.amt);
  const spent = sum(allOf('exp').filter(x => inPeriod(x) && !x.saved), x => x.amt);   // "saved" = paid from a want's savings
  const saves = allOf('save').filter(inPeriod);

  return {
    got: startedWith + extra,
    spent,
    saves,
    put: sum(saves, x => x.amt),
    from,
    guess: !!settings().vary && !record,   // Pay changes and this payday's amount isn't in yet.
  };
}

/** Everything saved for a want so far. */
function savedFor(want) {
  return (want.had || 0) + sum(allOf('save').filter(s => s.want === want.id), s => s.amt);
}

/** How much more still goes to a want this payday. */
function plannedSaving(want, savesThisPeriod) {
  if (want.bought) return 0;
  const putIn = sum(savesThisPeriod.filter(s => s.want === want.id), s => s.amt);
  const neededAtStart = want.price - savedFor(want) + putIn;
  return Math.max(0, Math.min(want.per || 0, neededAtStart) - putIn);
}

/** The numbers for the home screen. */
function summary() {
  const now = today();
  const period = payPeriod(now);
  const m = periodMoney(period);

  const due = unpaidBefore(period.end);
  const owed = sum(due, x => x.amt);
  const wantsStillToSave = sum(allOf('want'), w => plannedSaving(w, m.saves));
  const safe = m.got - m.spent - m.put - owed - wantsStillToSave;
  const days = daysBetween(now, period.end);

  // Today's everyday spending, so "left for today" doesn't change through the day.
  const spentToday = sum(allOf('exp').filter(x =>
    x.date === now && now >= m.from && !x.bill && !x.up && !x.saved), x => x.amt);
  const daily = (safe + spentToday) / days;

  return {
    today: now,
    start: period.start,
    end: period.end,
    ...m,
    due,
    owed,
    wants: m.put + wantsStillToSave,
    safe,
    days,
    daily,
    spentToday,
    todayLeft: daily - spentToday,
  };
}

/** "3 more paydays to go, around Jan 30." */
function wantETA(want, c) {
  const left = want.price - savedFor(want);
  if (left <= 0) return 'You have enough for this one!';
  if (!want.per) return 'Add an amount per payday to see when you can get it.';

  const paydays = Math.ceil((left - plannedSaving(want, c.saves)) / want.per - 1e-9);
  if (paydays <= 0) return 'One more and it’s yours this payday.';
  if (paydays > 120) return 'More than 120 paydays at this amount.';

  let date = c.today;
  for (let i = 0; i < paydays; i++) date = nextPayday(date);
  return `${paydays} more payday${paydays > 1 ? 's' : ''} to go, around ${shortDateWithYear(date)}.`;
}

/* ---------------------------------------------------------------------
   Pockets: her money split into parts, like a wallet with sections.
   Each pocket has a budget for the month (or for each payday, in Settings).
   An expense comes out of one pocket.
   --------------------------------------------------------------------- */

const DEFAULT_POCKETS = [
  ['food', 'Food', '#e8467c'],
  ['ride', 'Transport', '#2f8fd8'],
  ['bills', 'Bills', '#e08a00'],
  ['shop', 'Shopping', '#7d55c7'],
  ['care', 'Self-care', '#159a86'],
  ['fun', 'Fun', '#c25a2c'],
  ['other', 'Others', '#a8929c'],
];

// These two can be renamed but not deleted: bill payments go to "bills",
// and expenses from a deleted pocket move to "other".
const FIXED_POCKETS = ['bills', 'other'];

const POCKET_COLORS = [
  ['#e8467c', 'Pink'], ['#2f8fd8', 'Blue'], ['#e08a00', 'Orange'], ['#7d55c7', 'Purple'],
  ['#159a86', 'Teal'], ['#c25a2c', 'Rust'], ['#b8488f', 'Plum'], ['#a8929c', 'Gray'],
];

function pocketList() {
  return allOf('pocket').sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0) || (a.id < b.id ? -1 : 1));
}

/** The pocket an expense came from. Unknown pockets count as Others. */
function pocketOf(expense) {
  return items[expense.cat]?.k === 'pocket' ? items[expense.cat]
    : items.other || { id: 'other', name: 'Others', color: '#a8929c' };
}

function pocketsResetMonthly() {
  return (settings().pp || 'month') === 'month';
}

/** The time a pocket budget covers. offset 0 = now, -1 = the one before. */
function pocketSpan(offset = 0) {
  const now = today();
  if (pocketsResetMonthly()) {
    const start = addMonths(now.slice(0, 8) + '01', offset);
    return { start, end: addMonths(start, 1), label: MONTH_NAMES[fromISO(start).getMonth()] };
  }
  let period = payPeriod(now);
  for (let i = 0; i > offset; i--) period = payPeriod(addDays(period.start, -1));
  return { ...period, label: `${shortDate(period.start)} to ${shortDate(addDays(period.end, -1))}` };
}

/** How much went out of a pocket in a span. */
function pocketSpent(pocketId, span) {
  return sum(allOf('exp').filter(x =>
    x.date >= span.start && x.date < span.end && !x.saved && pocketOf(x).id === pocketId), x => x.amt);
}

/** "₱1,200 left" or "₱200 over" */
function pocketLeftLabel(pocket, span) {
  const left = pocket.budget - pocketSpent(pocket.id, span);
  return left >= 0 ? money(left) + ' left' : money(-left) + ' over';
}

/** Does the plan fit? Money coming in, minus bills and wants, minus pocket budgets. */
function pocketPlan(span) {
  const s = settings();
  const paydays = paydaysBetween(span.start, span.end);

  // A payday counts as what she actually got, if entered, otherwise her usual (or lowest) salary.
  const income = sum(paydays, date => {
    const record = payRecord(date);
    return record && record.from === date ? record.amt : s.salary;
  }) + sum(allOf('inc').filter(x => x.date >= span.start && x.date < span.end), x => x.amt);

  const bills = sum(allOf('bill'), bill => billDates(bill, span.end).filter(d => d >= span.start).length * bill.amt)
    + sum(allOf('up').filter(x => x.date >= span.start && x.date < span.end), x => x.amt);

  const wants = sum(allOf('want').filter(w => !w.bought), want => {
    const savedBefore = (want.had || 0) + sum(allOf('save').filter(x => x.want === want.id && x.date < span.start), x => x.amt);
    return Math.max(0, Math.min((want.per || 0) * paydays.length, want.price - savedBefore));
  });

  const inPockets = sum(pocketList().filter(p => p.id !== 'bills'), p => p.budget);
  return { income, bills, wants, inPockets, free: income - bills - wants - inPockets, guess: !!s.vary };
}

/* ---------------------------------------------------------------------
   "Can I afford this?"
   --------------------------------------------------------------------- */

/** What buying something now would do. Returns a verdict and short lines to show. */
function checkPurchase(price, pocketId) {
  const c = summary();
  const safeAfter = c.safe - price;
  const todayAfter = c.todayLeft - price;
  const lines = [];
  let kind;
  let title;

  if (safeAfter >= 0 && todayAfter >= 0) {
    kind = 'yes';
    title = 'Yes, you can get it';
    lines.push(`You’d still have ${wholeMoney(todayAfter)} for today, and ${wholeMoney(safeAfter)} safe to spend until ${shortDate(c.end)}.`);
  } else if (safeAfter >= 0) {
    kind = 'tight';
    title = 'Yes, but go easy after';
    lines.push(c.days > 1
      ? `It’s more than today’s ${wholeMoney(Math.max(0, c.todayLeft))}. After this, you’d have ${wholeMoney(safeAfter / (c.days - 1))} a day until ${shortDate(c.end)}.`
      : `Payday is tomorrow, and you’d have ${wholeMoney(safeAfter)} left.`);
  } else if (c.wants > 0 && safeAfter + c.wants >= 0) {
    kind = 'tight';
    title = 'Only if you save less this payday';
    lines.push(`You’d need ${money(-safeAfter)} of the ${money(c.wants)} set aside for your wants.`);
  } else {
    kind = 'no';
    title = 'Not this payday';
    lines.push(`You’d be short by ${money(-safeAfter)} before ${shortDate(c.end)}. You could save for it instead.`);
  }

  const pocket = items[pocketId];
  if (pocket?.budget) {
    const leftAfter = pocket.budget - pocketSpent(pocket.id, pocketSpan(0)) - price;
    lines.push(leftAfter >= 0
      ? `Your ${pocket.name} pocket would have ${money(leftAfter)} left.`
      : `That’s ${money(-leftAfter)} over your ${pocket.name} pocket.`);
  }
  if (c.guess) lines.push('This uses your lowest usual pay, since this payday’s amount isn’t in yet.');

  return { kind, title, lines };
}
