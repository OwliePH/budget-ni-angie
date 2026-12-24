/* =====================================================================
   forms.js
   The pop-up forms: add expense, add bill, settings and so on.

   Each form in FORMS returns:
     title, button        text at the top and on the save button
     fields               a list made with amountField(), textField()…
     save(values)         runs when she saves; return { field: 'error' } to show errors
     remove()             optional, adds a Delete button
     live(form)           optional, runs as she types (used by "Can I afford this?")
     buttonsHTML, extraHTML   optional extra buttons and content
   ===================================================================== */

/* ---------------------------------------------------------------------
   Field makers
   --------------------------------------------------------------------- */
function amountField(key, label, value, options = {}) {
  return { key, label, value: value ?? '', type: 'amount', ...options };
}
function textField(key, label, value, options = {}) {
  return { key, label, value: value ?? '', type: 'text', ...options };
}
function dateField(key, label, value, options = {}) {
  return { key, label, value, type: 'date', ...options };
}
/** Round buttons to pick one. options: [value, label, color?, small note?] */
function chipsField(key, label, value, choices, options = {}) {
  return { key, label, value, choices, type: 'chips', ...options };
}
function selectField(key, label, value, choices, options = {}) {
  return { key, label, value, choices, type: 'select', ...options };
}

/* Other field options:
     hint          small text under the field
     placeholder   example text inside an empty box
     required      must be filled in
     zeroOk        an amount may be 0 (or empty, meaning 0)
     max           latest allowed date
     showFor       only show for these payday schedules, e.g. ['semi'] */

function fieldHTML(field) {
  const id = 'f-' + field.key;
  const hint = (field.hint ? `<small id="${id}-h">${esc(field.hint)}</small>` : '')
    + `<small class="err" id="${id}-e" role="alert"></small>`;
  const describedBy = `aria-describedby="${field.hint ? id + '-h ' : ''}${id}-e"`;
  const showFor = field.showFor ? ` data-show-for="${field.showFor.join(' ')}"` : '';

  if (field.type === 'chips') {
    const chips = field.choices.map(([value, label, color, note], i) => `<label>
      <input type="radio" name="${field.key}" id="${id}-${i}" value="${esc(value)}" ${String(field.value) === String(value) ? 'checked' : ''}>
      <span>${color ? `<i class="dot" style="background:${color}"></i>` : ''}${esc(label)}${note ? ` <small>${esc(note)}</small>` : ''}</span>
    </label>`).join('');
    return `<fieldset class="f"${showFor}><legend>${esc(field.label)}</legend><div class="chips">${chips}</div>${hint}</fieldset>`;
  }

  let control;
  if (field.type === 'select') {
    control = `<select id="${id}" name="${field.key}">${field.choices.map(([value, label]) =>
      `<option value="${value}" ${Number(field.value) === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
  } else if (field.type === 'area') {
    control = `<textarea id="${id}" name="${field.key}" ${field.readOnly ? 'readonly' : ''} placeholder="${esc(field.placeholder)}" ${describedBy}>${esc(field.value)}</textarea>`;
  } else if (field.type === 'amount') {
    control = `<input id="${id}" name="${field.key}" type="text" class="amt" inputmode="decimal" placeholder="₱0" value="${esc(field.value)}" autocomplete="off" ${describedBy}>`;
  } else if (field.type === 'date') {
    control = `<input id="${id}" name="${field.key}" type="date" ${field.max ? `max="${field.max}"` : ''} value="${esc(field.value)}" ${describedBy}>`;
  } else {
    control = `<input id="${id}" name="${field.key}" type="text" placeholder="${esc(field.placeholder)}" maxlength="80" value="${esc(field.value)}" autocomplete="off" ${describedBy}>`;
  }
  return `<div class="f"${showFor}><label for="${id}">${esc(field.label)}</label>${control}${hint}</div>`;
}

/** Reads and checks every field. Returns { values, errors }. */
function readForm(form, fields) {
  const values = {};
  const errors = {};
  for (const field of fields) {
    const raw = field.type === 'chips'
      ? form.querySelector(`[name="${field.key}"]:checked`)?.value ?? ''
      : form.elements[field.key].value.trim();

    if (field.type === 'amount') {
      const n = parseAmount(raw);
      if (raw === '' && field.zeroOk && !field.required) values[field.key] = 0;
      else if (!Number.isFinite(n) || n < 0 || (n === 0 && !field.zeroOk) || n > 1e9) errors[field.key] = 'Enter an amount, like 250.';
      else values[field.key] = n;
    } else if (field.type === 'select') {
      values[field.key] = Number(raw);
    } else if (field.type === 'date') {
      if (!/^\d{4}-\d\d-\d\d$/.test(raw) || raw < '2000') errors[field.key] = 'Pick a date.';
      else if (field.max && raw > today()) errors[field.key] = 'Pick today or earlier. For later dates, use Upcoming.';
      else values[field.key] = raw;
    } else {
      if (field.required && !raw) errors[field.key] = 'Give it a name.';
      values[field.key] = raw;
    }
  }
  return { values, errors };
}

function showErrors(form, errors) {
  form.querySelectorAll('.err').forEach(el => (el.textContent = ''));
  let first = null;
  for (const key in errors) {
    const el = form.querySelector(`#f-${key}-e`);
    if (el) el.textContent = errors[key];
    first ??= form.elements[key];
  }
  if (first?.focus) first.focus();
  else if (first?.[0]) first[0].focus();
}

/** Shows or hides fields that depend on other answers, like the second payday. */
function updateVisibility(form) {
  const schedule = form.querySelector('[name=sch]:checked')?.value;
  if (schedule) {
    form.querySelectorAll('[data-show-for]').forEach(el => (el.hidden = !el.dataset.showFor.split(' ').includes(schedule)));
    const firstPayday = form.querySelector('[for=f-d1]');
    if (firstPayday) firstPayday.textContent = schedule === 'month' ? 'Payday each month' : 'First payday of the month';
  }
  const vary = form.querySelector('[name=vary]:checked');
  if (vary) {
    const [label, hint] = vary.value ? PAY_LABELS.changes : PAY_LABELS.same;
    form.querySelector('[for=f-salary]').textContent = label;
    form.querySelector('#f-salary-h').textContent = hint + recentPayNote();
  }
}

/* ---------------------------------------------------------------------
   Opening and closing the pop-up
   --------------------------------------------------------------------- */
let sheet = null;   // The open form: { name, id, extra, spec }

function openSheet(name, id = '', extra = '', prefill = null) {
  const item = id ? items[id] : null;
  if (id && !item) return;
  const spec = FORMS[name](item, extra);
  sheet = { name, id, extra, spec };

  const dialog = $('#sheet');
  dialog.innerHTML = `<form novalidate>
    <div class="top"><h2 id="sheet-title">${esc(spec.title)}</h2>
      <button type="button" class="round" data-a="closeSheet" aria-label="Close">${icon(ICONS.close)}</button></div>
    ${spec.fields.map(fieldHTML).join('')}
    ${spec.live ? '<div class="live" aria-live="polite"></div>' : ''}
    <div class="btns"><button class="btn">${esc(spec.button)}</button>
      ${spec.buttonsHTML || ''}${spec.remove ? '<button type="button" class="link" data-a="removeItem">Delete</button>' : ''}</div>
    ${spec.extraHTML || ''}
  </form>`;

  const form = dialog.firstElementChild;
  if (prefill) {
    for (const [key, value] of prefill) if (form.elements[key]) form.elements[key].value = value;
  }
  updateVisibility(form);
  spec.live?.(form);
  showSaveStatus();
  if (!dialog.open) dialog.showModal();

  const firstBox = form.querySelector('input:not([type=radio])');
  if (firstBox && (!item || name === 'putIn' || name === 'paid') && name !== 'settings') firstBox.focus();
  else form.querySelector('.top button').focus();
}

function closeSheet() {
  sheet = null;
  $('#sheet').close();
}

/* ---------------------------------------------------------------------
   Pay and schedule fields (used by setup and Settings)
   --------------------------------------------------------------------- */
const PAY_LABELS = {
  same: ['Salary each payday', 'What you take home each time you’re paid.'],
  changes: ['Lowest amount you usually get',
    'Each payday, you’ll be asked how much you really got. Until then, the budget counts this amount so you don’t overspend.'],
};

/** "Your last 4 paydays: lowest ₱8,000, average ₱9,250." */
function recentPayNote() {
  if (!settings()) return '';
  const amounts = allOf('pay').filter(p => p.from === p.id.slice(4))
    .sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, 6).map(p => p.amt);
  if (amounts.length < 2) return '';
  return ` Your last ${amounts.length} paydays: lowest ${money(Math.min(...amounts))}, average ${money(sum(amounts, x => x) / amounts.length)}.`;
}

function dayChoices() {
  return Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? 'Last day of the month' : 'Day ' + (i + 1)]);
}

function payFields(s) {
  const [label, hint] = s.vary ? PAY_LABELS.changes : PAY_LABELS.same;
  return [
    chipsField('vary', 'Is your pay the same each time?', s.vary ? '1' : '', [['', 'Same amount'], ['1', 'It changes']]),
    amountField('salary', label, s.salary, { hint: hint + recentPayNote() }),
    chipsField('sch', 'When do you get paid?', s.sch || 'semi', [['semi', 'Twice a month'], ['month', 'Once a month'], ['week', 'Every week']]),
    selectField('d1', 'First payday of the month', s.d1 || 15, dayChoices(), { showFor: ['semi', 'month'] }),
    selectField('d2', 'Second payday of the month', s.d2 || 30, dayChoices(),
      { showFor: ['semi'], hint: 'Pick the days you usually get paid, like 15 and 30. Short months use their last day.' }),
    selectField('wd', 'Payday each week', s.wd ?? 5, WEEKDAYS.map((d, i) => [i, d]), { showFor: ['week'] }),
  ];
}

function setupFields() {
  return [
    ...payFields({}),
    amountField('have', 'How much do you have right now?', '', {
      zeroOk: true, required: true,
      hint: 'What you can spend until your next payday. Leave out money already saved for something.',
    }),
  ];
}

/* ---------------------------------------------------------------------
   Which pocket?
   --------------------------------------------------------------------- */
function pocketChoices() {
  const span = pocketSpan(0);
  return pocketList().map(p => [p.id, p.name, p.color, p.budget ? pocketLeftLabel(p, span) : '']);
}

function defaultPocket() {
  return items.food?.k === 'pocket' ? 'food' : pocketList().find(p => p.id !== 'bills')?.id || 'other';
}

function pocketOrDefault(id) {
  return items[id]?.k === 'pocket' ? id : 'other';
}

/* ---------------------------------------------------------------------
   The forms
   --------------------------------------------------------------------- */
const FORMS = {

  expense(item) {
    return {
      title: item ? 'Edit expense' : 'Add expense',
      button: 'Save expense',
      fields: [
        amountField('amt', 'How much?', item?.amt),
        chipsField('cat', 'Which pocket?', item ? pocketOrDefault(item.cat) : defaultPocket(), pocketChoices()),
        textField('note', 'Note (optional)', item?.note, { placeholder: 'Milk tea with friends' }),
        dateField('date', 'Date', item?.date || today(), { max: today() }),
      ],
      save: values => commit('Expense saved', [{ ...(item || { id: newId('exp'), k: 'exp' }), ...values }], item ? '' : 'out'),
      remove: item && (() => {
        const changes = [removal(item)];
        const want = item.saved && items[item.want];
        if (want) changes.push({ ...want, bought: '' });   // Undo "I bought it"
        commit('Expense deleted', changes);
      }),
    };
  },

  income(item) {
    return {
      title: item ? 'Edit extra money' : 'Add extra money',
      button: 'Save',
      fields: [
        amountField('amt', 'How much?', item?.amt),
        textField('note', 'Where from?', item?.note, { placeholder: '13th month pay' }),
        dateField('date', 'Date', item?.date || today(), { max: today(), hint: 'For money on top of your salary: a bonus, a gift, a side job.' }),
      ],
      save: values => commit('Money added', [{ ...(item || { id: newId('inc'), k: 'inc' }), ...values }], item ? '' : 'in'),
      remove: item && (() => commit('Deleted', [removal(item)])),
    };
  },

  bill(item) {
    const due = item ? nextUnpaidDate(item) : today();
    return {
      title: item ? 'Edit bill' : 'Add bill',
      button: 'Save bill',
      fields: [
        textField('name', 'What’s the bill?', item?.name, { placeholder: 'Internet', required: true }),
        amountField('amt', 'How much?', item?.amt),
        chipsField('freq', 'How often?', item?.freq || 'month',
          [['pay', 'Every payday'], ['week', 'Every week'], ['month', 'Every month'], ['year', 'Every year']],
          { hint: 'Every payday is for things like your share at home, paid each time you get paid.' }),
        dateField('first', 'Next due date', due, { hint: 'For every payday, pick your next payday.' }),
      ],
      save: values => {
        // Keep past payments linked: the bill restarts from the new due date.
        commit('Bill saved', [{ ...(item || { id: newId('bill'), k: 'bill' }), ...values }]);
      },
      remove: item && (() => commit('Bill deleted', [removal(item)])),
      extraHTML: item ? calendarButton({ ...item, k: 'bill', date: due }) : '',
    };
  },

  upcoming(item) {
    return {
      title: item ? 'Edit upcoming expense' : 'Add upcoming expense',
      button: 'Save',
      fields: [
        textField('name', 'What’s coming up?', item?.name, { placeholder: 'Birthday gift for Mama', required: true }),
        amountField('amt', 'How much?', item?.amt),
        dateField('date', 'When?', item?.date || today()),
      ],
      save: values => commit('Upcoming expense saved', [{ ...(item || { id: newId('up'), k: 'up' }), ...values }]),
      remove: item && (() => commit('Deleted', [removal(item)])),
      extraHTML: item ? calendarButton(item) : '',
    };
  },

  want(item) {
    return {
      title: item ? 'Edit want' : 'Add a want',
      button: 'Save want',
      fields: [
        textField('name', 'What do you want?', item?.name, { placeholder: 'White sneakers', required: true }),
        amountField('price', 'Price', item?.price),
        amountField('per', 'How much can you put in each payday?', item?.per, { zeroOk: true }),
        ...(item ? [] : [amountField('had', 'Already saved (optional)', '', { zeroOk: true })]),
        chipsField('top', 'How much do you want it?', item?.top ? '1' : '', [['1', 'Want it most'], ['', 'Can wait']]),
      ],
      save: values => commit('Want saved', [{ ...(item || { id: newId('want'), k: 'want' }), ...values, top: !!values.top }]),
      remove: item && (() => {
        // Money saved before this payday goes back into the purse as extra money.
        const c = summary();
        const saves = allOf('save').filter(s => s.want === item.id);
        const savedEarlier = item.bought ? 0 : (item.had || 0) + sum(saves.filter(s => s.date < c.from), s => s.amt);
        const changes = [removal(item), ...(item.bought ? [] : saves.filter(s => s.date >= c.from).map(removal))];
        if (savedEarlier > 0) changes.push({ id: newId('inc'), k: 'inc', amt: savedEarlier, note: 'Savings from ' + item.name, date: c.today });
        commit(savedEarlier > 0 ? `Deleted. ${money(savedEarlier)} is back in your purse.` : 'Want deleted', changes);
      }),
    };
  },

  putIn(want) {
    const suggested = plannedSaving(want, summary().saves);
    return {
      title: 'Put money toward ' + want.name,
      button: 'Put it in',
      fields: [amountField('amt', 'How much?', suggested || '', { hint: money(Math.max(0, want.price - savedFor(want))) + ' to go' })],
      save: values => commit(
        savedFor(want) + values.amt >= want.price ? `You did it! You have enough for ${want.name}.` : `${money(values.amt)} saved for ${want.name}`,
        [{ id: newId('save'), k: 'save', want: want.id, amt: values.amt, date: today() }], 'in'),
    };
  },

  editSaving(item) {
    return {
      title: 'Edit savings',
      button: 'Save',
      fields: [amountField('amt', 'Amount put in', item.amt), dateField('date', 'Date', item.date, { max: today() })],
      save: values => commit('Saved', [{ ...item, ...values }]),
      remove: () => commit('Deleted', [removal(item)]),
    };
  },

  /** Marks a bill or upcoming expense as paid. `date` is which due date. */
  paid(item, date) {
    const isUpcoming = item.k === 'up';
    return {
      title: 'Paid ' + item.name + '?',
      button: 'Mark as paid',
      fields: [
        amountField('amt', 'How much did you pay?', item.amt),
        dateField('date', 'Date paid', today(), { max: today() }),
        ...(isUpcoming ? [chipsField('cat', 'From which pocket?', 'other', pocketChoices())] : []),
      ],
      save: values => commit(item.name + ' is paid', [{
        id: newId('exp'), k: 'exp', cat: 'bills', note: item.name, ...values,
        ...(isUpcoming ? { up: item.id } : { bill: item.id, occ: date }),
      }], 'out'),
    };
  },

  payAmount() {
    const c = summary();
    const record = payRecord(c.start);
    const vary = settings().vary;
    return {
      title: 'Money this payday',
      button: 'Save',
      fields: [amountField('amt', vary ? 'How much did you get?' : 'How much did you start with?',
        record ? record.amt : vary ? '' : settings().salary, {
          zeroOk: true, required: true,
          hint: (vary ? 'Put in what you actually received.' : 'Change this if this payday was more or less than usual.')
            + ' Extra money you added is counted separately.',
        })],
      save: values => commit('Updated', [{ id: 'pay-' + c.start, k: 'pay', amt: values.amt, from: (record && record.from) || c.start }]),
    };
  },

  pocket(item) {
    const monthly = pocketsResetMonthly();
    const used = new Set(pocketList().map(p => p.color));
    const freeColor = POCKET_COLORS.find(([color]) => !used.has(color))?.[0] || POCKET_COLORS[0][0];
    return {
      title: item ? 'Edit pocket' : 'Add a pocket',
      button: 'Save pocket',
      fields: [
        textField('name', 'Pocket name', item?.name, { placeholder: 'Milk tea', required: true }),
        ...(item?.id === 'bills' ? [] : [amountField('budget', monthly ? 'Budget each month' : 'Budget each payday', item?.budget || '', {
          zeroOk: true, hint: 'Leave it empty for no budget.',
        })]),
        chipsField('color', 'Color', item?.color || freeColor, POCKET_COLORS.map(([color, name]) => [color, name, color])),
      ],
      save: values => {
        const order = item ? item.ord : Math.max(0, ...pocketList().map(p => p.ord ?? 0)) + 1;
        commit('Pocket saved', [{ ...(item || { id: newId('pocket'), k: 'pocket' }), ...values, ord: order }]);
      },
      remove: item && !FIXED_POCKETS.includes(item.id) && (() =>
        commit(`${item.name} deleted. Its expenses moved to ${items.other?.name || 'Others'}.`, [removal(item)])),
    };
  },

  afford() {
    return {
      title: 'Can I afford this?',
      button: 'Buy it now',
      fields: [
        amountField('amt', 'Price', ''),
        chipsField('cat', 'From which pocket?', defaultPocket(), pocketChoices()),
        textField('note', 'What is it? (optional)', '', { placeholder: 'New lip tint' }),
      ],
      live: form => {
        const price = parseAmount(form.elements.amt.value);
        const pocket = form.querySelector('[name=cat]:checked')?.value;
        const box = form.querySelector('.live');
        if (!(price > 0)) {
          box.innerHTML = '<p class="muted">Type a price to see how it fits.</p>';
          return;
        }
        const result = checkPurchase(price, pocket);
        box.innerHTML = `<div class="verdict ${result.kind}"><h3>${result.title}</h3>${result.lines.map(line => `<p>${esc(line)}</p>`).join('')}</div>`;
      },
      buttonsHTML: '<button type="button" class="link" data-a="saveInstead">Save for it instead</button>',
      save: values => commit((values.note || 'Purchase') + ' added', [{ id: newId('exp'), k: 'exp', date: today(), ...values }], 'out'),
    };
  },

  settings() {
    const s = settings();
    return {
      title: 'Settings',
      button: 'Save settings',
      fields: [
        ...payFields(s),
        chipsField('pp', 'Pocket budgets reset', s.pp || 'month', [['month', 'Every month'], ['pay', 'Every payday']]),
        chipsField('rd', 'Remind me about bills', String(s.rd ?? 1),
          [['-1', 'Off'], ['0', 'On the day'], ['1', '1 day before'], ['3', '3 days before']]),
      ],
      save: values => {
        values.vary = !!values.vary;
        values.rd = Number(values.rd);
        const now = today();
        const oldPeriod = payPeriod(now);
        const oldRecord = payRecord(oldPeriod.start);
        const oldMoney = periodMoney(oldPeriod);
        const before = settings();
        storeItems([{ ...before, ...values }]);

        // If the new schedule moves today into a different payday, carry her starting money over.
        const newPeriod = payPeriod(now);
        const changes = [];
        if (newPeriod.start !== oldPeriod.start && !(values.vary && oldMoney.guess) && !payRecord(newPeriod.start)) {
          changes.push({
            id: 'pay-' + newPeriod.start, k: 'pay',
            amt: oldRecord ? oldRecord.amt : before.salary,
            from: oldMoney.from > newPeriod.start ? oldMoney.from : newPeriod.start,
          });
        }
        commit('', changes);
        showToast('Settings saved');
      },
      extraHTML: `<hr>
        <div class="f"><b>Phone notifications</b><small id="notify-status">${notificationStatus()}</small>
          <div class="btns">${notificationsOn()
            ? '<button type="button" class="link" data-a="notifyOff">Turn off notifications</button>'
            : '<button type="button" class="btn alt" data-a="notifyOn">Turn on notifications</button>'}</div></div>
        <hr>
        <p class="small muted where"></p>
        <div class="btns"><button type="button" class="link" data-a="backup">Back up or restore</button>
          <button type="button" class="link" data-a="startOver">Start over</button></div>`,
    };
  },

  backup() {
    return {
      title: 'Back up or restore',
      button: 'Restore',
      fields: [
        { key: 'out', label: 'Your backup', type: 'area', value: JSON.stringify(Object.values(items)), readOnly: true,
          hint: 'Copy this and keep it somewhere safe, like your notes.' },
        { key: 'in', label: 'Restore from a backup', type: 'area', value: '', placeholder: 'Paste a backup here' },
      ],
      extraHTML: '<button type="button" class="btn alt" data-a="copyBackup">Copy my backup</button>',
      save: values => {
        let restored = null;
        try { restored = JSON.parse(values.in).map(cleanItem).filter(Boolean); } catch { /* not a backup */ }
        if (!restored?.some(x => x.k === 'set')) return { in: 'That doesn’t look like a full backup. Copy all of it and try again.' };
        const ids = new Set(restored.map(x => x.id));
        commit('Backup restored', [...Object.values(items).filter(x => !ids.has(x.id)).map(removal), ...restored]);
        ensurePockets();
        render();
      },
    };
  },
};

function calendarButton(entry) {
  return `<a class="btn alt cal" href="${esc(calendarLink(entry))}" target="_blank" rel="noopener">${icon(ICONS.bell)}Add to Google Calendar</a>
    <p class="small muted">Your calendar app will remind you${entry.k === 'bill' ? ' every time it’s due' : ''}.</p>`;
}

/* ---------------------------------------------------------------------
   Form events
   --------------------------------------------------------------------- */
const sheetDialog = $('#sheet');

sheetDialog.addEventListener('close', () => {
  if (!sheetDialog.open) sheet = null;
});

// Tapping the dark area around the pop-up closes it.
sheetDialog.addEventListener('click', event => {
  if (event.target === sheetDialog) closeSheet();
});

sheetDialog.addEventListener('submit', event => {
  event.preventDefault();
  if (!sheet) return;
  const form = event.target;
  const { values, errors } = readForm(form, sheet.spec.fields);
  if (Object.keys(errors).length) return showErrors(form, errors);
  const problems = sheet.spec.save(values);
  if (problems) showErrors(form, problems);
  else sheetDialog.close();
});

sheetDialog.addEventListener('input', event => sheet?.spec.live?.(event.target.form));
sheetDialog.addEventListener('change', event => sheet?.spec.live?.(event.target.form));

// The setup form on the welcome screen.
document.addEventListener('submit', event => {
  if (event.target.id !== 'setup') return;
  event.preventDefault();
  const form = event.target;
  const { values, errors } = readForm(form, setupFields());
  if (Object.keys(errors).length) return showErrors(form, errors);

  const { have, ...schedule } = values;
  const now = today();
  storeItems([{ id: 'set', k: 'set', ...schedule, vary: !!schedule.vary, pp: 'month', rd: 1 }]);
  storeItems([{ id: 'pay-' + payPeriod(now).start, k: 'pay', amt: have, from: now }]);
  ensurePockets();
  view = 'home';
  render();
  scrollTo(0, 0);
  showToast('Your budget is ready. Add your bills and pockets next.');
});

document.addEventListener('change', event => {
  if (['sch', 'vary'].includes(event.target.name)) updateVisibility(event.target.form);
});
