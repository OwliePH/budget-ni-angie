# Budget ni Angie! — V2 prototype

A soft pink payday budget app. Plain HTML, CSS and JavaScript: no build step, no libraries.

## Open it in VS Code

1. **File > Open Folder…** and pick this `budget-ni-angie` folder.
2. Install the **Live Server** extension (VS Code will suggest it).
3. Right-click `index.html` and choose **Open with Live Server**.

You can also double-click `index.html` to open it in Chrome. Everything works that way
except offline mode and notifications, which need the page served from an address
(Live Server or GitHub Pages).

Tip: tap **Look around with sample data** to test without touching your saved budget.

## What's new in V2

| Feature | Where |
|---|---|
| **Pockets**: split money into parts like Food and Transport, each with a budget. Every expense comes out of one pocket. | Home, Insights > Pockets, Add expense |
| **Pockets report**: what's left or over in each pocket, this month and last, plus whether the plan fits her pay. | Insights > Pockets |
| **Bills every payday**, for things paid each time she gets paid. | Add bill > How often? |
| **Bill reminders**: a "due soon" note, phone notifications, and Add to Google Calendar. | Home, Settings, tap a bill |
| **Can I afford this?**: type a price, see what it does to today, payday and the pocket. | Home, under the purse |
| Pocket budgets can reset **every month** or **every payday**. | Settings |

Her V1 data carries over: V2 uses the same storage key and adds the starting pockets.

## Files

```
index.html             The page layout. Loads the CSS and scripts in order.
css/style.css          All styles, in sections (header, home, lists, pockets, forms…).
js/helpers.js          Money, dates and small tools.
js/storage.js          Saving and loading her data. Read the top comment for the data format.
js/budget.js           All the budget maths: paydays, bills, safe to spend, pockets, "afford".
js/reminders.js        Due-soon list, notifications, Google Calendar links.
js/screens.js          Draws Home, Bills, Wants and Insights.
js/forms.js            The pop-up forms and what happens when she saves.
js/sample.js           Sample data for "Look around".
js/app.js              Starts the app and handles button taps.
sw.js                  Service worker: offline copy and background reminders.
manifest.webmanifest   App name and icon for "Add to Home screen".
fonts/ images/ icons/  Fonts, the cat pattern and app icons.
```

### How a button works
Buttons have `data-a="something"`. When tapped, `app.js` runs `ACTIONS.something`, or,
if there's no action with that name, opens the form `FORMS.something` from `forms.js`.
Buttons with `data-v="bills"` switch screens.

### Common changes
- **Colors**: the variables at the top of `css/style.css`.
- **Starting pockets**: `DEFAULT_POCKETS` in `js/budget.js`.
- **Wording**: search for the sentence in `js/screens.js` or `js/forms.js`.
- **Link preview text**: the `description` lines in `index.html`. If you already changed
  it on GitHub, copy your text in here too, or this upload will overwrite it.

## About reminders

- The **due-soon note** on Home always works.
- **Notifications** (Settings > Turn on notifications) show when she opens the app. If the app
  is installed on her Android home screen, Chrome may also check in the background, about
  once or twice a day; Chrome decides when, so it can be late or skipped.
- **Add to Google Calendar** (tap a bill) is the dependable option: her calendar reminds
  her even when the app is closed, and it repeats with the bill.

## Before uploading to GitHub

If you add, rename or remove a file, update the `APP_FILES` list in `sw.js` and change
`APP_CACHE` (for example to `budget-v2.1`), so phones pick up the new version offline.
