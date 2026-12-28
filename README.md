# Rent vs Buy

Rent vs Buy says whether buying or renting a home leaves you with more money, for any stay from 1 to 40 years. Whichever side pays less for housing in a year invests the difference, so the comparison is fair.

The page opens on a 3D model: a house and an apartment block, each standing on the money that choice leaves you with. Both buildings are equally tall and share one scale, so the taller side always has more money, and the part of its stack above the other side is colored. Drag the length of stay, or change your numbers beside it, and the stacks follow. The numbers sit in three groups, Buy, Rent and Both, each with the settings that matter most on top and the rest under Fine-tune. The lead is shown in dollars and as a percent of the other side’s total. Below are the monthly cost of each side with the amount that gets invested, and what would change the answer. Everything else sits in closed sections under "Look closer".

The model is built with three.js in `src/scene/moneyScene.ts`, loaded after the text. It draws only while something moves, and without WebGL the page shows two bars instead.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Verify

```bash
npm test
npm run build
node work/verify-app.cjs   # drives the running page in a browser; needs Playwright
```

The calculation suite covers fixed-rate amortization, principal-versus-expense accounting, sale-ready equity, cash-flow symmetry, portfolio reconciliation, crossover years, sensitivity analysis, tipping points, and scenario import.

## Model conventions

- Mortgage principal is a transfer into equity, not an unrecoverable expense.
- Owner cash cost includes principal when comparing annual budgets, so the cheaper strategy can invest the exact difference.
- Net worth uses home equity after estimated selling costs.
- The renter begins with the cash otherwise used for the down payment and buyer closing costs unless that initial investment is overridden.
- Home appreciation posts annually. Monthly base investment contributions compound monthly; annual base contributions and cash-flow-difference contributions post at year-end for both strategies.
- PMI is charged monthly only while the balance exceeds 80% of the modeled current home value. A refinance can reset the rate on the remaining original mortgage term.
- The tax break on mortgage interest and property tax ends when the loan is paid off, because without interest the standard deduction is usually larger.
- Rent from roommates lowers the owner's cost and grows with rent. Enter it after tax and empty months.
- Home capital-gains tax, when entered, reduces sale-ready equity on modeled gains above the entered exclusion. Selling costs, renovation and improvements reduce the gain first.
- Investment taxes are represented as a simplified annual drag on positive portfolio returns.
- The model is deterministic. The volatility inputs are kept in saved scenarios but have no effect, so the page doesn't show them. The entered refinance year and rate are supported; refinance fees are not included.

## Length of stay, tipping points and budget

- One 40-year projection answers every length of stay: year N of it equals a calculation that ends in year N.
- "What would change the answer" moves one assumption at a time (prices and rent by 30%, rates by 3 to 4 points) and finds the nearest value where the winner changes.
- "Barely" means the lead is under 10%, or the break-even stock return is within 1 point of yours.
- Today's money divides the final lead by `(1 + inflationRate) ^ years`.
- The monthly budget uses first-year average costs before tax benefits. Renovation counts as purchase cash, and planned investing is subtracted once.

## Local data

The current numbers and saved scenarios stay in the browser's local storage. The monthly budget is never stored, copied or put in a link. Scenarios move between devices with Copy setup and paste, a link, or a JSON file. The theme follows the device.

## Publishing as an artifact

Build with `npx vite build --base=./`. Inside an artifact, downloads and links to the page don't work, so those buttons are hidden and the copy buttons remain.

## Your own setups

A copy of the page can carry ready-made setups without them being in this repository. Put a `presets.js` next to the built `index.html` that sets `window.rentVsBuyPresets` to a list of `{ name, note, inputs, takeHome }`, and add `<script src="./presets.js"></script>` before the main script. They show as buttons at the top and in Saved. `presets.js` is ignored by git because it can hold personal numbers.
