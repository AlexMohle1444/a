# Accent quotes

A quoting tool for Accent Printing & Design. Enter a job, add the artwork, and download a customer PDF with mockups and pricing.

## Put it on GitHub

1. Create a new repository on GitHub.
2. Choose **uploading an existing file** and drag in every file from this folder.
3. Commit the files.
4. Go to **Settings > Pages**. Under **Branch**, pick `main` and `/ (root)`, then save.
5. GitHub shows the web address on that page after a minute or two.

On a free GitHub plan, Pages needs a public repository.

## Keep your prices private

**Don't upload your price file or backups.** This code contains no paper costs, click rates, labor rates or markup. They stay in the browser you load them into, and so do your quotes, customer names and artwork.

## First use

1. Open the site and choose **Load price file**.
2. Pick your `accent-prices.json`.

Do this once in each browser. Browsers don't share changes, so when prices change, download a new price file from **Prices** and load it on the other computers.

## Update prices

Open **Prices** and type over any number. Changes save as you go.

- **Click charges:** per side, for each press.
- **Paper:** cost per 1,000 sheets. The price date updates when you change a cost.
- **Paste from a spreadsheet:** copy rows from the paper price sheet to update many at once.

New prices apply to every quote you open. If a quote you already downloaded comes out different, the app shows both amounts.

## One page per quote

Mockups and pricing share one page, for up to 8 items. A quote with more than 8 continues on a second page. The app warns you if a note is too long to fit.

## Back up

Clearing browser data deletes the quotes and prices. Use **Prices > Back up everything** now and then, and load that file to restore.

## How a price is worked out

1. Press sheets = quantity / number up, plus spoilage.
2. Cost = paper + clicks + prepress and finishing time at the labor rate + other costs.
3. Boxes = stacks that fit in the box x (box height / paper thickness), rounded up. Items share boxes. Type a number to override it.
4. Price = cost + markup + packaging per box, less any discount. Packaging is part of the item price and has no line of its own.
5. Every quote lists tax and shipping as TBD, and the total says "+ tax + shipping".

## Files

| File | What it does |
|---|---|
| `index.html` | The page |
| `style.css` | How the app looks |
| `app.js` | Quotes, prices and the math |
| `pdf.js` | The customer PDF layout and artwork reading |
| `fonts.js` | Poppins |
| `libraries.js` | jsPDF, PDF.js and pdf-lib |
