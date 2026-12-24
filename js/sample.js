/* =====================================================================
   sample.js
   Example data for "Look around with sample data". It's kept in memory
   only and is never saved. Dates are counted back from today.
   ===================================================================== */

function sampleItems() {
  const now = today();
  const list = {};
  let count = 0;
  const add = (kind, fields) => {
    const id = fields.id || `${kind}-s${String(count++).padStart(3, '0')}`;
    list[id] = { id, k: kind, ...fields };
    return id;
  };

  add('set', { id: 'set', salary: 12000, sch: 'semi', d1: 15, d2: 30, pp: 'month', rd: 1 });

  const budgets = { food: 5000, ride: 1500, shop: 2500, care: 1000, fun: 800, other: 600 };
  DEFAULT_POCKETS.forEach(([id, name, color], order) => add('pocket', { id, name, color, ord: order, budget: budgets[id] || 0 }));

  // [days ago, pocket, amount, note]
  const expenses = [
    [0, 'food', 95, 'Milk tea'], [0, 'ride', 26, 'Jeep'], [1, 'food', 185, 'Lunch with officemates'],
    [1, 'care', 249, 'Sunscreen'], [2, 'ride', 140, 'Grab home'], [2, 'food', 320, 'Groceries'],
    [3, 'shop', 399, 'Hair clips and a tote'], [3, 'food', 120, ''], [5, 'fun', 350, 'Movie night'],
    [6, 'food', 610, 'Groceries'], [8, 'ride', 180, ''], [9, 'shop', 799, 'Blouse'],
    [11, 'food', 245, 'Samgyup share'], [13, 'care', 450, 'Nail salon'], [17, 'food', 580, 'Groceries'],
    [20, 'other', 300, 'Gift'], [22, 'fun', 149, 'Streaming'], [25, 'shop', 1250, 'Shoes'],
    [28, 'food', 720, 'Groceries'], [32, 'ride', 260, ''], [35, 'food', 540, 'Groceries'],
    [38, 'care', 380, 'Haircut'], [41, 'shop', 650, 'Makeup'], [48, 'food', 830, 'Groceries'],
  ];
  for (const [daysAgo, cat, amt, note] of expenses) add('exp', { date: addDays(now, -daysAgo), cat, amt, note });

  add('bill', { name: 'Internet', amt: 1499, freq: 'month', first: addDays(now, 4) });
  add('bill', { name: 'Phone load plan', amt: 399, freq: 'month', first: addDays(now, 7) });
  add('bill', { name: 'Rent share', amt: 3500, freq: 'month', first: addDays(now, 18) });
  // The next 15th or 30th (or last day of a short month), for the every-payday bill.
  let nextPay = addDays(now, 1);
  while (![15, Math.min(30, daysInMonth(fromISO(nextPay).getFullYear(), fromISO(nextPay).getMonth()))].includes(fromISO(nextPay).getDate())) {
    nextPay = addDays(nextPay, 1);
  }
  add('bill', { name: 'Ambag sa bahay', amt: 1000, freq: 'pay', first: nextPay });
  add('up', { name: 'Birthday gift for Mama', amt: 800, date: addDays(now, 1) });
  add('up', { name: 'Beach trip', amt: 2500, date: addDays(now, 34) });

  const sneakers = add('want', { name: 'White sneakers', price: 4500, per: 1000, had: 1500, top: true });
  add('want', { name: 'Instant camera', price: 5200, per: 500, had: 700 });
  add('save', { want: sneakers, amt: 1000, date: addDays(now, -18) });
  return list;
}
