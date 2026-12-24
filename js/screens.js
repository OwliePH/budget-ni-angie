/* =====================================================================
   screens.js
   Draws each screen as HTML: Home, Bills, Wants and Insights.
   Buttons carry data-a="action" (see ACTIONS in app.js, or a form name in
   forms.js) and data-v="screen" to switch screens.
   ===================================================================== */

let view = 'home';             // The screen on show.
let insightsTab = 'spending';  // 'spending' or 'pockets'
let spendingRange = 'pay';     // 'pay', 'month', 'last' or 'all'
let pickedPocket = '';         // Pocket picked on the pie chart ('' = all)
let searchText = '';
let pocketOffset = 0;          // 0 = this month (or payday), -1 = the one before

/* ---------------------------------------------------------------------
   The purse drawing. It gets a bit fuller when more money is left.
   --------------------------------------------------------------------- */
function purseDrawing(c) {
  const amount = c ? wholeMoney(Math.abs(c.safe)) : '';
  const fullness = c ? 0.88 + 0.12 * Math.max(0, Math.min(1, (c.safe / (c.got || 1)) * 1.6)) : 1;
  const fontSize = Math.min(74, 430 / Math.max(5, amount.length));
  const label = c ? (c.safe < 0 ? `Short by ${amount}` : `${amount} safe to spend`) : 'A pink coin purse';

  const words = c
    ? `<text x="200" y="192" text-anchor="middle" font-size="19" font-weight="800" fill="#4d1230">${c.safe < 0 ? 'Short by' : 'Safe to spend'}</text>
       <text x="200" y="${222 + fontSize * 0.45}" text-anchor="middle" font-family="Grandstander, sans-serif" font-size="${fontSize}" font-weight="800" fill="#4d1230">${amount}</text>`
    : '<path d="M200 268s-44-25-44-55a24 24 0 0 1 44-13 24 24 0 0 1 44 13c0 30-44 55-44 55z" fill="#fff"/>';

  return `<svg id="purse" viewBox="0 0 400 336" role="img" aria-label="${label}">
    <ellipse cx="200" cy="322" rx="${150 * fullness}" ry="11" fill="#f39db9"/>
    <g class="coin"><circle cx="200" cy="58" r="24" fill="#f2c14e"/><circle cx="200" cy="58" r="17" fill="none" stroke="#c98f16" stroke-width="3"/></g>
    <g class="body" style="transform:scaleX(${fullness})">
      <path d="M92 104C40 140 14 196 22 250c7 50 60 70 178 70s171-20 178-70c8-54-18-110-70-146z" fill="#ff9dbd"/>
      <path d="M308 104c52 36 78 92 70 146-7 50-60 70-178 70-60 0-104-5-134-16 60 2 160 2 214-24 60-28 60-110 28-176z" fill="#f780a7"/>
      <path d="M52 170c-12 24-17 48-14 70" fill="none" stroke="#ffd3e0" stroke-width="9" stroke-linecap="round"/>
      <path d="M122 112c-10 10-18 22-23 34M161 114c-4 10-7 18-8 27M239 114c4 10 7 18 8 27M278 112c10 10 18 22 23 34" fill="none" stroke="#e0668f" stroke-width="4" stroke-linecap="round"/>
      <path d="M84 112C92 70 140 54 200 54s108 16 116 58c-70-16-162-16-232 0z" fill="#f2c14e"/>
      <path d="M101 99c14-24 52-33 99-33s85 9 99 33" fill="none" stroke="#fbe3a1" stroke-width="5" stroke-linecap="round"/>
      <path d="M84 112c70-16 162-16 232 0" fill="none" stroke="#c98f16" stroke-width="4"/>
      <circle cx="184" cy="42" r="17" fill="#f2c14e"/><circle cx="216" cy="42" r="17" fill="#e3ab2e"/>
      <circle cx="179" cy="36" r="5" fill="#fff0c4"/><circle cx="211" cy="36" r="5" fill="#fbe3a1"/>
      <g transform="translate(318 122) rotate(14)">
        <path d="M0 0c-16-20-38-18-36 0s22 18 36 0zM0 0c16-20 38-18 36 0S14 18 0 0z" fill="#fff"/>
        <path d="M-3 5l-13 30 11-5 5 9 4-32zM3 5l13 28-10-3-4 8-3-30z" fill="#ffe0ea"/>
        <circle r="8" fill="#c2255f"/>
      </g>
    </g>
    ${words}
  </svg>`;
}

/* ---------------------------------------------------------------------
   Pieces used on more than one screen
   --------------------------------------------------------------------- */

/** One bill or upcoming expense, with a calendar-style date and a Paid button. */
function dueRow(entry, soonUntil = '') {
  const date = fromISO(entry.date);
  const late = entry.date < today();
  const soon = !late && soonUntil && entry.date < soonUntil;
  const repeat = entry.k === 'bill' ? ', ' + (REPEAT_LABELS[entry.freq] || REPEAT_LABELS.month) : ', one time';
  return `<div class="row ${late ? 'late' : ''}">
    <div class="day"><span>${MONTHS[date.getMonth()]}</span><b>${date.getDate()}</b></div>
    <button class="t" data-a="${entry.k === 'bill' ? 'bill' : 'upcoming'}" data-id="${entry.id}">
      <b>${esc(entry.name)}</b>
      <span class="small muted">${soon ? `<strong class="soon">${icon(ICONS.bell)}${whenDue(entry.date)}</strong>` : whenDue(entry.date)}${repeat}</span>
    </button>
    <span class="m">${money(entry.amt)}</span>
    <button class="pill" data-a="paid" data-id="${entry.id}" data-d="${entry.date}" aria-label="Mark ${esc(entry.name)} as paid">Paid</button>
  </div>`;
}

/** A pocket's name, what's left and a bar. */
function pocketRow(pocket, span, { editable = false, past = false } = {}) {
  const spent = pocketSpent(pocket.id, span);
  const name = `<span class="pname"><i class="dot" style="background:${pocket.color}"></i>${esc(pocket.name)}</span>`;
  const title = editable ? `<button class="t" data-a="pocket" data-id="${pocket.id}">${name}</button>` : name;

  if (!pocket.budget) {
    return `<div class="pocket">
      <div class="ptop">${title}<span><b>${money(spent)}</b> spent</span></div>
      <p class="small muted">${pocket.id === 'bills' ? 'Bills are set aside for you, so this pocket has no budget.' : 'No budget yet.'}</p>
    </div>`;
  }

  const left = pocket.budget - spent;
  const over = left < 0;
  const status = over
    ? `<strong class="over">${icon(ICONS.alert)}${money(-left)} over</strong>`
    : `<b>${money(left)}</b> ${past ? 'under' : 'left'}`;
  return `<div class="pocket">
    <div class="ptop">${title}<span>${status}</span></div>
    <div class="bar ${over ? 'over' : ''}" role="img" aria-label="${money(spent)} of ${money(pocket.budget)} used">
      <i style="width:${Math.min(100, (spent / pocket.budget) * 100)}%;background:${over ? '' : pocket.color}"></i>
    </div>
    <p class="small muted">${money(spent)} of ${money(pocket.budget)} used</p>
  </div>`;
}

function wantsInOrder() {
  return allOf('want').sort((a, b) => (b.top ? 1 : 0) - (a.top ? 1 : 0) || (a.id < b.id ? -1 : 1));
}

/* ---------------------------------------------------------------------
   The screens
   --------------------------------------------------------------------- */
const SCREENS = {

  home() {
    const c = summary();

    // Money left over from the payday before, offered once.
    const lastPeriod = payPeriod(addDays(c.start, -1));
    const hasLastPeriod = payRecord(lastPeriod.start) || allOf('exp').some(x => x.date < c.start);
    const last = hasLastPeriod ? periodMoney(lastPeriod) : null;
    const leftOver = last ? last.got - last.spent - last.put : 0;
    const offerCarry = leftOver > 0 && !c.guess && !last.guess && !items['inc-carry-' + c.start]
      && allOf('pay').some(x => x.id <= 'pay-' + lastPeriod.start);

    // The headline under the purse.
    let headline;
    let explain;
    if (c.safe < 0) {
      headline = 'Let’s move some things around';
      explain = `What’s coming up before ${shortDate(c.end)} is more than what you have. Try putting less toward a want, or moving an upcoming expense.`;
    } else if (c.todayLeft >= 0) {
      headline = `${wholeMoney(c.todayLeft)} left for today`;
      explain = `${c.days === 1 ? 'Payday is tomorrow' : `${c.days} days until payday on ${shortDate(c.end)}`}. Your bills and savings are already set aside.`;
    } else {
      headline = `That’s today’s ${wholeMoney(c.daily)} used up`;
      explain = c.days > 1
        ? `No problem. Go easy and you’ll still have ${wholeMoney(c.safe / (c.days - 1))} a day until ${shortDate(c.end)}.`
        : 'Payday is tomorrow, kaya yan angie :>.';
    }

    const heroText = c.guess
      ? `<p class="today">How much did you get this payday?</p>
         <p>Until you add it, this plays it safe and counts ${money(settings().salary)}, the lowest you usually get.</p>
         <div class="btns"><button class="btn" data-a="payAmount">Add my pay</button><button class="link" data-a="income">Add extra money</button></div>`
      : `<p class="today">${headline}</p><p>${explain}</p>
         <div class="btns">
           <button class="btn dup" data-a="expense">Add expense</button>
           <button class="btn alt" data-a="afford">Can I afford this?</button>
           <button class="link" data-a="income">Add extra money</button>
         </div>`;

    // Where this payday's money goes.
    const parts = [
      ['Spent', c.spent, '#c2255f'],
      ['Bills and upcoming', c.owed, '#f2c14e'],
      ['For wants', c.wants, '#b79be6'],
      ['Safe to spend', Math.max(0, c.safe), '#ffb3cb'],
    ];
    const partsTotal = sum(parts, p => p[1]) || 1;

    // Reminder note for bills due soon.
    const soon = dueSoon();
    const soonUntil = addDays(c.today, remindDaysBefore() + 1);
    const reminder = soon.length
      ? `<div class="note">${icon(ICONS.bell)}<p><b>${soon.length === 1 ? 'Due soon:' : soon.length + ' due soon:'}</b>
           ${soon.slice(0, 3).map(x => `${esc(x.name)} ${whenDue(x.date).toLowerCase()}`).join(', ')}${soon.length > 3 ? ', and more' : ''}.</p></div>`
      : '';

    const span = pocketSpan(0);
    const budgeted = pocketList().filter(p => p.budget);
    const wants = wantsInOrder().filter(w => !w.bought).slice(0, 3);

    return `
    <div class="hero"><div class="wrap">${purseDrawing(c)}<div class="say">${heroText}</div></div></div>
    <div class="wrap">
      ${reminder}
      ${offerCarry ? `<div class="note"><div><h3>You had ${money(leftOver)} left from last payday</h3>
        <div class="btns"><button class="link" data-a="carry" data-v="${leftOver}" data-d="${c.start}">Add it to this payday</button>
        <button class="link" data-a="noCarry" data-d="${c.start}">No, it’s already counted</button></div></div></div>` : ''}

      <section>
        <div class="head"><h2>${c.guess ? 'At least' : 'Your'} ${money(c.got)} this payday</h2>
          <button class="link" data-a="payAmount">${c.guess ? 'Add my pay' : 'Change amount'}</button></div>
        <div class="split" aria-hidden="true">${parts.filter(p => p[1] > 0).map(p => `<i style="width:${(p[1] / partsTotal) * 100}%;background:${p[2]}"></i>`).join('')}</div>
        <div class="parts">${parts.map(p => `<div><b>${money(p[1])}</b><span><i class="dot" style="background:${p[2]}"></i>${p[0]}</span></div>`).join('')}</div>
      </section>

      <section>
        <div class="head"><h2>Pockets for ${pocketsResetMonthly() ? span.label : 'this payday'}</h2>
          <button class="link" data-a="openPockets">${budgeted.length ? 'See all' : 'Set up pockets'}</button></div>
        ${budgeted.length
          ? `<div class="pockets">${budgeted.slice(0, 4).map(p => pocketRow(p, span)).join('')}</div>`
          : `<div class="empty"><p>Split your money into pockets, like Food and Transport, and see what’s left in each.</p>
             <button class="btn alt" data-a="openPockets">Set up pockets</button></div>`}
      </section>

      <div class="two">
        <section><div class="head"><h2>Before payday</h2><button class="link" data-v="bills">See all</button></div>
          ${c.due.length
            ? c.due.slice(0, 4).map(x => dueRow(x, soonUntil)).join('') + (c.due.length > 4 ? `<p class="muted small">And ${c.due.length - 4} more</p>` : '')
            : `<div class="empty"><p>Nothing due before ${shortDate(c.end)}.</p><button class="btn alt" data-a="bill">Add a bill</button></div>`}
        </section>
        <section><div class="head"><h2>Saving for</h2><button class="link" data-v="wants">See all</button></div>
          ${wants.length
            ? wants.map(w => {
                const saved = savedFor(w);
                return `<div class="mini"><div><span>${esc(w.name)}</span><span>${money(saved)} of ${money(w.price)}</span></div>
                  <div class="bar"><i style="width:${Math.min(100, (saved / w.price) * 100)}%"></i></div>
                  <p class="small muted">${wantETA(w, c)}</p></div>`;
              }).join('')
            : '<div class="empty"><p>What have you been wanting to buy?</p><button class="btn alt" data-a="want">Add a want</button></div>'}
        </section>
      </div>
      <p class="small muted where"></p>
    </div>`;
  },

  bills() {
    const c = summary();
    const soonUntil = addDays(c.today, remindDaysBefore() + 1);
    const afterPayday = unpaidBefore(addMonths(c.today, 2)).filter(x => x.date >= c.end);
    const listed = new Set([...c.due, ...afterPayday].map(x => x.id));
    const paidUpcoming = new Set(allOf('exp').map(x => x.up));

    // Anything not listed yet: upcoming expenses far away, and each bill's next due date.
    const rest = [
      ...allOf('up').filter(up => !paidUpcoming.has(up.id) && !listed.has(up.id)),
      ...allOf('bill').filter(bill => !listed.has(bill.id)).map(bill => ({ ...bill, date: nextUnpaidDate(bill) })),
    ].sort((a, b) => (a.date < b.date ? -1 : 1));
    const later = [...afterPayday, ...rest];

    return `<div class="wrap">
      <section>
        <div class="head"><h2>Bills and upcoming</h2>
          <div class="btns"><button class="btn" data-a="bill">Add bill</button><button class="btn alt" data-a="upcoming">Add upcoming</button></div></div>
        <p class="muted">Bills repeat every week, month, year or payday. Upcoming is for one-time things like a gift, BP or etc. Tap one to add it to Google Calendar ( prototype ).</p>
      </section>
      <div class="two">
        <section><div class="head"><h2>Before ${shortDate(c.end)}</h2><b>${money(c.owed)} set aside</b></div>
          ${c.due.map(x => dueRow(x, soonUntil)).join('') || '<div class="empty"><p>All clear until payday.</p></div>'}</section>
        <section><div class="head"><h2>Later</h2></div>
          ${later.map(x => dueRow(x)).join('') || '<div class="empty"><p>Nothing after payday yet.</p></div>'}</section>
      </div>
    </div>`;
  },

  wants() {
    const c = summary();
    const all = wantsInOrder();
    const saving = all.filter(w => !w.bought);
    const bought = all.filter(w => w.bought);

    const card = want => {
      const saved = savedFor(want);
      const toPutIn = plannedSaving(want, c.saves);
      const done = saved >= want.price;
      return `<article class="want">
        <div class="head"><h3>${esc(want.name)}</h3><span class="m">${money(want.price)}</span></div>
        <div class="bar"><i style="width:${Math.min(100, (saved / want.price) * 100)}%"></i></div>
        <p><b>${money(saved)} saved</b>${done ? '' : `, ${money(want.price - saved)} to go`}</p>
        <p class="muted">${wantETA(want, c)}</p>
        <div class="btns">
          ${done
            ? `<button class="btn" data-a="bought" data-id="${want.id}">I bought it</button>`
            : `<button class="btn ${toPutIn ? '' : 'alt'}" data-a="putIn" data-id="${want.id}">${toPutIn ? 'Put in ' + money(toPutIn) : 'Put in more'}</button>`}
          <button class="link" data-a="want" data-id="${want.id}">Edit</button>
        </div>
      </article>`;
    };

    return `<div class="wrap">
      <section>
        <div class="head"><h2>Things you want</h2><button class="btn" data-a="want">Add a want</button></div>
        ${saving.length
          ? `<div class="wants">${saving.map(card).join('')}</div>`
          : '<div class="empty"><p>Add something you’d love to buy and how much you can put in each payday. You’ll see when you can get it.</p></div>'}
      </section>
      ${bought.length ? `<section><h2>Yours now</h2>${bought.map(w => `<div class="row">
        <button class="t" data-a="want" data-id="${w.id}"><b>${esc(w.name)}</b><span class="small muted">Bought ${shortDate(w.bought)}</span></button>
        <span class="m">${money(w.price)}</span></div>`).join('')}</section>` : ''}
    </div>`;
  },

  insights() {
    const tabs = [['spending', 'Spending'], ['pockets', 'Pockets']];
    return `<div class="wrap">
      <div class="tabs" role="tablist">${tabs.map(([id, label]) =>
        `<button role="tab" data-a="tab" data-v="${id}" aria-selected="${insightsTab === id}">${label}</button>`).join('')}</div>
      ${insightsTab === 'pockets' ? pocketsInsights() : spendingInsights()}
    </div>`;
  },
};

/* ---------------------------------------------------------------------
   Insights: Spending tab (pie chart and history)
   --------------------------------------------------------------------- */

function spendingSpan() {
  const now = today();
  const monthStart = now.slice(0, 8) + '01';
  if (spendingRange === 'pay') return payPeriod(now);
  if (spendingRange === 'month') return { start: monthStart, end: addMonths(monthStart, 1) };
  if (spendingRange === 'last') return { start: addMonths(monthStart, -1), end: monthStart };
  return { start: '0000-00-00', end: '9999' };
}

function spendingInsights() {
  const span = spendingSpan();
  const expenses = allOf('exp').filter(x => x.date >= span.start && x.date < span.end);
  const total = sum(expenses, x => x.amt);
  const byPocket = pocketList()
    .map(pocket => ({ pocket, value: sum(expenses.filter(x => pocketOf(x).id === pocket.id), x => x.amt) }))
    .filter(entry => entry.value > 0);
  const biggestFirst = [...byPocket].sort((a, b) => b.value - a.value);
  if (pickedPocket && !byPocket.some(b => b.pocket.id === pickedPocket)) pickedPocket = '';

  // Compared with the same point last month.
  let comparison = '';
  if (spendingRange === 'month') {
    const lastStart = addMonths(span.start, -1);
    const sameDayLastMonth = addDays(addMonths(today(), -1), 1);
    const lastTotal = sum(allOf('exp').filter(x => x.date >= lastStart && x.date < sameDayLastMonth), x => x.amt);
    if (lastTotal && total) {
      comparison = Math.abs(lastTotal - total) < 1 ? 'About the same as this point last month.'
        : `${money(Math.abs(total - lastTotal))} ${total < lastTotal ? 'less' : 'more'} than at this point last month.`;
    }
  }

  const ranges = [['pay', 'This payday'], ['month', 'This month'], ['last', 'Last month'], ['all', 'All time']];
  const rangeButtons = `<div class="seg" role="group" aria-label="Time range">${ranges.map(([id, label]) =>
    `<button data-a="range" data-v="${id}" aria-pressed="${spendingRange === id}">${label}</button>`).join('')}</div>`;

  if (!total) {
    return `<section>${rangeButtons}<div class="empty" style="margin-top:20px">
      <p>No expenses here yet. Add a few and you’ll see where your money goes.</p>
      <button class="btn" data-a="expense">Add expense</button></div></section>
      <section><div class="head"><h2>Everything</h2></div><div id="log">${historyList()}</div></section>`;
  }

  const picked = byPocket.find(b => b.pocket.id === pickedPocket);
  const middle = picked ? picked.value : total;

  return `<section>${rangeButtons}
    <div class="pie">
      ${donutChart(byPocket, total)}
      <div>
        <h2 class="finding">Most went to ${esc(biggestFirst[0].pocket.name.toLowerCase())}</h2>
        ${comparison ? `<p class="compare">${comparison}</p>` : ''}
        ${biggestFirst.map(({ pocket, value }) => `<button class="cat" data-a="pick" data-v="${pocket.id}" aria-pressed="${pickedPocket === pocket.id}">
          <i class="dot" style="background:${pocket.color}"></i><span>${esc(pocket.name)}</span><b>${money(value)}</b>
          <span class="muted">${Math.round((value / total) * 100) || '<1'}%</span></button>`).join('')}
      </div>
    </div>
  </section>
  <section>
    <div class="head"><h2>${picked ? esc(picked.pocket.name) : 'Everything'}</h2>
      <input class="find" id="find" type="search" placeholder="Search" aria-label="Search your history" value="${esc(searchText)}"></div>
    <div id="log">${historyList()}</div>
  </section>`;

  function donutChart(slices, sumAll) {
    const outer = 150;
    const inner = 92;
    const point = (r, angle) => (170 + r * Math.cos(angle)).toFixed(2) + ' ' + (170 + r * Math.sin(angle)).toFixed(2);
    let angle = -Math.PI / 2;

    const arcs = slices.map(({ pocket, value }) => {
      const percent = Math.round((value / sumAll) * 100);
      const shared = `data-a="pick" data-v="${pocket.id}" opacity="${pickedPocket && pickedPocket !== pocket.id ? 0.28 : 1}"`;
      const tooltip = `<title>${esc(pocket.name)}: ${money(value)}, ${percent}%</title>`;
      if (slices.length === 1) {
        return `<circle class="s" ${shared} fill="none" stroke="${pocket.color}" stroke-width="${outer - inner}" cx="170" cy="170" r="${(outer + inner) / 2}">${tooltip}</circle>`;
      }
      const next = angle + (value / sumAll) * 2 * Math.PI;
      const large = next - angle > Math.PI ? 1 : 0;
      const path = `<path ${shared} fill="${pocket.color}" stroke="#fff3f7" stroke-width="3"
        d="M${point(outer, angle)}A${outer} ${outer} 0 ${large} 1 ${point(outer, next)}L${point(inner, next)}A${inner} ${inner} 0 ${large} 0 ${point(inner, angle)}Z">${tooltip}</path>`;
      angle = next;
      return path;
    }).join('');

    const label = picked ? esc(picked.pocket.name) : 'Spent';
    const summaryText = biggestFirst.map(b => `${b.pocket.name} ${Math.round((b.value / sumAll) * 100)}%`).join(', ');
    return `<svg viewBox="0 0 340 340" role="img" aria-label="${esc('Spending by pocket. ' + summaryText)}">${arcs}
      <text x="170" y="158" text-anchor="middle" font-size="16" font-weight="700" fill="#85415f">${label}</text>
      <text x="170" y="192" text-anchor="middle" font-family="Grandstander, sans-serif" font-weight="800"
        font-size="${Math.min(34, 250 / money(middle).length)}" fill="#4d1230">${money(middle)}</text></svg>`;
  }
}

/** The history list under the chart, newest first, grouped by day. */
function historyList() {
  const span = spendingSpan();
  const query = searchText.trim().toLowerCase();
  const describe = x => x.k === 'exp' ? x.note || pocketOf(x).name
    : x.k === 'inc' ? x.note || 'Extra money'
    : 'Saved for ' + (items[x.want]?.name || 'a want');

  const entries = [
    ...allOf('exp'),
    ...(pickedPocket ? [] : [...allOf('inc').filter(x => x.amt), ...allOf('save')]),
  ].filter(x => x.date >= span.start && x.date < span.end)
    .filter(x => !pickedPocket || pocketOf(x).id === pickedPocket)
    .filter(x => !query || `${describe(x)} ${x.k === 'exp' ? pocketOf(x).name : ''} ${x.amt}`.toLowerCase().includes(query))
    .sort((a, b) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1));

  let lastDate = '';
  return entries.map(x => {
    const dayHeading = x.date !== lastDate
      ? `<p class="date">${x.date === today() ? 'Today' : x.date === addDays(today(), -1) ? 'Yesterday' : shortDate(x.date)}</p>` : '';
    lastDate = x.date;
    const color = x.k === 'exp' ? pocketOf(x).color : x.k === 'inc' ? '#f2c14e' : '#b79be6';
    const form = x.k === 'exp' ? 'expense' : x.k === 'inc' ? 'income' : 'editSaving';
    const kindLabel = x.k === 'exp' ? esc(pocketOf(x).name) + (x.saved ? ', from savings' : '') : x.k === 'inc' ? 'Money in' : 'Savings';
    return dayHeading + `<div class="row"><i class="dot" style="background:${color}"></i>
      <button class="t" data-a="${form}" data-id="${x.id}"><b>${esc(describe(x))}</b><span class="small muted">${kindLabel}</span></button>
      <span class="m">${x.k === 'inc' ? '+' : ''}${money(x.amt)}</span></div>`;
  }).join('') || '<p class="muted">Nothing to show.</p>';
}

/* ---------------------------------------------------------------------
   Insights: Pockets tab (budget vs what was spent)
   --------------------------------------------------------------------- */
function pocketsInsights() {
  const monthly = pocketsResetMonthly();
  const span = pocketSpan(pocketOffset);
  const past = pocketOffset < 0;
  const pockets = pocketList();
  const budgeted = pockets.filter(p => p.budget);

  const periods = monthly ? [[0, 'This month'], [-1, 'Last month']] : [[0, 'This payday'], [-1, 'Last payday']];
  const periodButtons = `<div class="seg" role="group" aria-label="Which ${monthly ? 'month' : 'payday'}">${periods.map(([offset, label]) =>
    `<button data-a="pocketPeriod" data-v="${offset}" aria-pressed="${pocketOffset === offset}">${label}</button>`).join('')}</div>`;

  // How the pockets did overall.
  const overCount = budgeted.filter(p => pocketSpent(p.id, span) > p.budget).length;
  const totalBudget = sum(budgeted, p => p.budget);
  const totalSpent = sum(budgeted, p => pocketSpent(p.id, span));
  let finding = 'Give your pockets a budget';
  if (budgeted.length) {
    finding = overCount ? `${overCount} pocket${overCount > 1 ? 's' : ''} went over`
      : past ? 'Every pocket stayed on budget' : 'Every pocket is on budget so far';
  }

  // Does the plan fit what she'll get?
  let planCard = '';
  if (!past) {
    const plan = pocketPlan(span);
    const message = plan.free >= 0
      ? `${money(plan.free)} isn’t in a pocket yet. It stays as extra in your safe to spend.`
      : `Your pockets add up to ${money(-plan.free)} more than you’ll have. Try lowering a pocket or a want.`;
    planCard = `<div class="plan">
      <h3>${monthly ? span.label + ' plan' : 'This payday’s plan'}</h3>
      <div class="figures">
        <div><b>${money(plan.income)}</b><span>${plan.guess ? 'At least coming in' : 'Coming in'}</span></div>
        <div><b>${money(plan.bills + plan.wants)}</b><span>Bills and wants</span></div>
        <div><b>${money(plan.inPockets)}</b><span>In pockets</span></div>
      </div>
      <p class="${plan.free < 0 ? 'over' : ''}">${plan.free < 0 ? icon(ICONS.alert) : ''}${message}</p>
    </div>`;
  }

  return `<section>${periodButtons}
    <div class="head" style="margin-top:22px"><h2 class="finding">${finding}</h2>
      ${budgeted.length ? `<b>${money(totalSpent)} of ${money(totalBudget)}</b>` : ''}</div>
    <p class="muted" style="margin-bottom:6px">${esc(span.label)}. Pocket budgets reset ${monthly ? 'every month' : 'every payday'}, which you can change in Settings.</p>
    ${planCard}
    <div class="pockets">${pockets.map(p => pocketRow(p, span, { editable: true, past })).join('')}</div>
    <div class="btns" style="margin-top:16px"><button class="btn" data-a="pocket">Add a pocket</button></div>
  </section>`;
}

/* ---------------------------------------------------------------------
   Welcome screen (before setup)
   --------------------------------------------------------------------- */
function welcomeScreen() {
  return `<div class="hero"><div class="wrap">${purseDrawing()}<div class="say">
      <p class="today">Hi Angie! Let’s see what’s safe to spend.</p>
      <p>Tell it about your salary, bills and the things you want. It sets that money aside, then shows what’s left for today.</p>
      <button class="btn alt" data-a="demo">Look around with sample data</button>
    </div></div></div>
    <div class="wrap setup-wrap">
      <form class="setup" id="setup" novalidate>
        <h2>Set up your budget</h2>
        ${setupFields().map(fieldHTML).join('')}
        <button class="btn">Start my budget</button>
        <p class="small muted where"></p>
      </form>
    </div>`;
}
