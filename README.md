# <img src="icons/icon-192.png" alt="" width="40" height="40" align="center"> Check Printer

A free, single-file web page for filling out **pre-printed checks** on your own printer. No app to buy, no install, no account.

**Live:** https://nhustak.github.io/check-printer/

**Current version:** `v2026.12.02.3`. The version is shown in the page header (and browser tab). It is date-based, `vYYYY.MM.DD.N`, where `N` counts builds on the same day, so if the header shows a newer date than you remember, the site has been updated. In the code it lives in the `APP_VERSION` constant.

## What it does

- Fills in today's date automatically (you can change it)
- Prints the date either with the **year split off** into its own independently positioned field (the default: month/day on the date line, and the year after a pre-printed "20") or as a **single field** holding the whole date. Under **Advanced → Date printing** pick the layout, the month/day format (`11/30` or `Nov 30`), and the year digits (2-digit `26`, for checks with a pre-printed "20", or 4-digit `2026`). In split mode the year gets its own row in the Fields table (nudge / X / Y / width / font); in single mode that row is hidden
- Saves **named setups** (Advanced → Saved setups) so you can switch between printers or check stocks. Type a name and click **Save current as new setup**; from then on every change you make (moving fields, the whole-check offset, check size, date layout, font…) is saved into that **active setup** automatically. Pick a setup from the list to switch to it; **Rename active** and **Delete** act on the active one. A setup holds the check size, print page and mode, whole-check offset, every field's position/size/font, the date options, font, bold, and line fill. It does **not** include the payee, amount, memo, or date, which are per-check. Setups are stored in your browser, and **Export all setups / Import setups** back them up to a JSON file or move them to another browser (importing adds them next to your existing ones and switches to the first one; name clashes get a "(2)" suffix)
- **Nudge all text** (the panel above the preview): move every printed field together over the check with the arrow buttons, pick the step (1/64, 1/32, 1/16 or 1/8 in, with mm shown), type an exact X/Y in inches, or reset to 0. The arrow keys do the same when you are not typing in a box (Shift = 4 steps). The preview shows the text moving over the check picture and printing uses exactly the same offset. It is saved in the active setup (and in exported setups). To move just one field, open Advanced and click it (or use its row in the Fields table)
- The **printer feed offset** under Advanced is a separate, print-only calibration for printers that place everything off by a fixed amount; it is not shown in the preview, so use *Nudge all text* when you are lining text up with the check
- You enter the **payee**, **amount**, and an optional **memo**
- Writes the amount out in words, e.g. `One Thousand Two Hundred Thirty-Four and 56/100`, with a fill line after it
- Prints only the text, positioned to land on the lines of your check stock
- Remembers your last payee, amount, and memo between visits (the date always starts as today); **Clear** wipes them

## Privacy

Everything runs in your browser. Payee names, amounts, and alignment settings are stored only in your browser's `localStorage` and are **never sent anywhere**. There is no server, no analytics, and no tracking. It works offline too: save `index.html` and open it from your computer.

Saved settings belong to the address you open it from, so a local copy and the hosted copy each keep their own calibration. Use **Export / Import** in Setup to move settings between them.

## How to use

1. Open the page (live link above, or a downloaded `index.html`).
2. Check size is 8.5" × 3" (single check); page size, print mode, and alignment live under **Advanced**.
3. Enter the payee, amount, and memo.
4. Click **Test print** and print on **plain paper**.
5. Hold the test print over a real check against a window. Use the nudge arrows on each field (1/32" steps, or 1/8" with the big-step option), click a field in the preview and use the arrow keys, or shift the whole check. Repeat until it lines up. Settings save automatically.
6. Load a check into your printer's **check feed** and click **Print**.

**Calibrated for the author's printer.** The defaults compensate for a printer that places everything about 1.44" too far left in its check feed: the text is shifted +1.44" right when printing, and the print page is 10" × 3" (wider than the 8.5" check) so the shifted dollar amount is not cut off. The on-screen preview shows where the text lands on the check, without the shift.

**Using a different printer?** Open **Advanced** (collapsed by default). If everything prints shifted the same direction, fix it with the whole-check offset (type X / Y in inches; +X moves right, +Y moves down), and set the offset to 0 if your printer has no shift. Nudge single fields only if one is off by itself. The page warns you if any text would fall off the print page and be cut off.

In the print dialog, set **Scale to 100%** (not "fit to page"), **Margins to None**, and pick the right paper size / feed tray.

## Icons

The app icon (a cream bank check with a bold green tick on blue, drawn flat so it stays readable at 16 px) lives in `icons/` as PNGs at 16, 32, 180, 192, 512 and 1024 px. `index.html` references them for the apple-touch-icon (180), the web manifest (`manifest.webmanifest`, 192/512/1024), the header logo (192), and the social preview (`og:image`, 512). The browser-tab favicon (32 and 16 px) is **inlined in `index.html` as a data URI**, and the header logo falls back to it too, so a copy of `index.html` saved on its own still shows the icon and works fully offline. The `icons/` folder and manifest are optional extras for the hosted site.

## Tests

`tests/nudge-all-text.js` checks that every field moves together in the preview, in print and test-print output, with each step size, the keyboard, typed values, and that per-field arrow nudging still works. `tests/setups-roundtrip.js` drives the page in Chrome through the real controls (clicking fields and using arrow keys, nudge buttons, the Fields table, offset, check size, date options) and checks that every setting comes back after switching setups, reloading, and exporting then importing into a fresh browser profile:

```
npm i --no-save playwright-core
CHROME=/path/to/chrome node tests/setups-roundtrip.js
CHROME=/path/to/chrome node tests/nudge-all-text.js
```

## License

[MIT](LICENSE) © 2026 Nick Hustak
