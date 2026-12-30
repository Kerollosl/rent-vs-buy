# Rent vs Buy

Shows whether buying or renting a home leaves you with more money, for any stay from 1 to 40 years. Whoever pays less for housing in a year invests the difference, so the comparison is fair.

<img src="docs/desktop.jpg" alt="A house and an apartment block standing on stacks of money, with the verdict Buying wins, barely" width="760"> <img src="docs/phone.jpg" alt="The same page on a phone" width="220">

*Both screenshots use the default numbers.*

## What's on the page

| Part | What it does |
|---|---|
| **The answer** | Who wins, by how many dollars and what percent, and which length of stay would change it |
| **3D model** | A house and an apartment block, each standing on the money that choice leaves you with. Both share one scale, so the taller side has more. |
| **Length of stay** | A slider from 1 to 40 years. Its track is blue where buying wins and orange where renting wins. |
| **Your numbers** | Three tabs: Buy, Rent and Both. The settings that matter most are on top, the rest under Fine-tune. |
| **Each month: mortgage or rent** | Every bill on each side for a chosen year, who pays less, and how much of the difference goes into stocks |
| **What would change the answer** | Moves price, rent, mortgage rate, home growth, rent growth and stock return one at a time, and shows where the winner flips |
| **Look closer** | Charts over time, a grid of stock return against home growth, a monthly budget check, what's in each total, a year-by-year table and a short explanation |
| **Saved** | Name and save scenarios, compare them, open an example, or move one to another device |

It works from 360px wide, in light and dark. Without WebGL, two bars replace the 3D model.

## How the comparison works

```mermaid
flowchart LR
  A[Same cash on day one] --> B[Buyer: down payment and closing costs]
  A --> C[Renter: invests all of it]
  B --> D{Who pays less this year?}
  C --> D
  D -->|Buyer| E[Buyer invests the difference]
  D -->|Renter| F[Renter invests the difference]
  E --> G[Compare after your stay]
  F --> G
```

- **Buying ends with** the home's value, minus the loan, selling costs and any tax on the gain, plus the buyer's investments.
- **Renting ends with** the renter's investments.
- **The percent** is the lead divided by the other side's total.
- **"Barely"** means the lead is under 10%, or a stock return within 1 point of yours would flip the winner.

### Rules in the model

**Loan**
- Payments are worked out monthly. Principal counts as money you keep, interest as a cost.
- After the loan is paid off, the payment drops to zero. The buyer invests whatever they then save compared with rent.
- PMI is charged only in months when the loan is above 80% of the home's value.
- You can add extra payments, or one refinance onto the remaining term. Refinancing fees aren't included.

**Tax**
- The break on mortgage interest and property tax is a share you enter. It ends with the loan, because without interest the standard deduction is usually larger.
- Tax on home gains applies above the tax-free amount. Selling costs, renovation and improvements reduce the gain first.
- Tax on investments is taken off the return every year.

**Growth and timing**
- Home value, rent and investments grow at steady rates. There are no market swings.
- Home price growth and the invested difference are added at year end. Investments compound monthly.
- Rent from roommates lowers the buyer's cost and grows with rent. Enter it after tax and empty months.
- Today's money divides the lead by `(1 + inflation) ^ years`.

**Budget check**
- It uses average first-year costs before tax savings, and takes off planned investing. Renovation counts as cash needed to buy.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

## Check it

There are no automatic checks on GitHub, so run these before merging:

```bash
npm test           # the calculations
npm run build      # types and the production build, into dist/
node work/verify-app.cjs http://localhost:5173/   # clicks through the running page; needs Playwright
```

The last one covers five screen sizes and themes, saving, undo, pasted setups, broken links, the page without WebGL, and the page inside a sandboxed frame. Add a folder as a second argument to keep screenshots.

## Your data

- Your numbers and saved scenarios stay in this browser's local storage. Nothing is sent anywhere.
- What you type into the budget check is never stored, copied or put in a link.
- To move a scenario, use Copy setup and paste it on the other device, share a link, or open a JSON file with a copied setup in it. A link contains the numbers themselves.

## Your own setups

A copy of the page can open with your own setups as buttons, without them being in this public repository. Put a `presets.js` next to the built `index.html`:

```js
window.rentVsBuyPresets = [
  {
    name: 'Example',
    note: 'Where these numbers come from.',
    takeHome: 5000, // a month, fills the budget check
    inputs: { homePrice: 400000, downPayment: 80000, initialMonthlyRent: 2000, horizonYears: 10 },
  },
]
```

Then add `<script src="./presets.js"></script>` before the main script in `index.html`. Any setting you leave out uses its default. The setting names are in `CalculatorInputs` in `src/lib/calculator.ts`.

Git ignores `presets.js`. **Never commit it, because it can hold personal numbers.**

## Build a copy for a subfolder or a Claude artifact

```bash
npx vite build --base=./
```

This makes the main page's file paths relative. Inside a frame, such as an artifact, downloads and links to the page don't work, so those buttons are hidden and the copy buttons stay.

## Where things are

| Path | What it holds |
|---|---|
| `src/lib/calculator.ts` | The whole calculation, separate from the page, and the default numbers |
| `src/lib/fieldSpecs.ts` | Which settings show in each tab, with their limits and help text |
| `src/lib/insights.ts`, `tipping.ts`, `planning.ts` | The verdict, what flips it, and the monthly costs and budget |
| `src/lib/scenario.ts`, `presets.ts` | Saving, links, pasted setups and your own setups |
| `src/scene/moneyScene.ts` | The 3D model, in three.js. Loads after the text and draws only while something moves. |
| `src/components/`, `src/App.tsx`, `src/styles.css` | The page, in React |
| `work/` | The browser check and the design brief |
| `docs/` | The screenshots above |
| `public/dayroute/` | Dayroute, a separate tool, described below |
| `.openai/hosting.json` | Settings for hosting `dist/` as a ChatGPT Site |
| `src/ToolHub.tsx`, `src/hub.css` | An older start page for both tools. Not used now. |

## Dayroute

The build also includes Dayroute, a day planner for driving between stops. It puts stops on a schedule and a map, reorders the flexible ones for less driving without moving fixed appointments, and opens the route in Google Maps. It is plain JavaScript with no build step.

- **Open it** at `/dayroute/` in the built site, or `/dayroute/index.html` while running `npm run dev`. Nothing on the Rent vs Buy page links to it.
- **Its data** stays in the browser, but it uses public map services: addresses go to Photon or Nominatim to be found, stop positions go to OSRM for routes, and the map comes from OpenFreeMap.
