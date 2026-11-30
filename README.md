# Check Printer

A free, single-file web page for filling out **pre-printed checks** on your own printer. No app to buy, no install, no account.

**Live:** https://nhustak.github.io/check-printer/

**Current version:** `v2026.11.30.1`. The version is shown in the page header (and browser tab). It is date-based, `vYYYY.MM.DD.N`, where `N` counts builds on the same day, so if the header shows a newer date than you remember, the site has been updated. In the code it lives in the `APP_VERSION` constant.

## What it does

- Fills in today's date automatically (you can change it)
- You enter the **payee**, **amount**, and an optional **memo**
- Writes the amount out in words, e.g. `One Thousand Two Hundred Thirty-Four and 56/100`, with a fill line after it
- Prints only the text, positioned to land on the lines of your check stock
- Remembers your last payee, amount, and memo between visits (the date always starts as today); **Clear** wipes them

## Privacy

Everything runs in your browser. Payee names, amounts, and alignment settings are stored only in your browser's `localStorage` and are **never sent anywhere**. There is no server, no analytics, and no tracking. It works offline too: save `index.html` and open it from your computer.

Saved settings belong to the address you open it from, so a local copy and the hosted copy each keep their own calibration. Use **Export / Import** in Setup to move settings between them.

## How to use

1. Open the page (live link above, or a downloaded `index.html`).
2. Under **Setup**, set your check size (default 8.5" × 3", single check). A letter-paper mode is available as a backup.
3. Enter the payee, amount, and memo.
4. Click **Test print** and print on **plain paper**.
5. Hold the test print over a real check against a window. Use the nudge arrows on each field (1/32" steps, or 1/8" with the big-step option), click a field in the preview and use the arrow keys, or shift the whole check. Repeat until it lines up. Settings save automatically.
6. Load a check into your printer's **check feed** and click **Print**.

**If everything prints shifted the same direction, fix it with the whole-check offset.** Type the X / Y shift in inches under Setup → *Whole check offset* (+X moves right, +Y moves down) instead of moving each field. If the shift is large (an inch or more), it usually means the printer driver is using a different paper size than the page; set a custom paper size matching your check in the printer properties first. The page warns you if any text would fall off the edge and be cut off.

In the print dialog, set **Scale to 100%** (not "fit to page"), **Margins to None**, and pick the right paper size / feed tray.

## License

[MIT](LICENSE) © 2026 Nick Hustak
