import type { CalculationResult } from './calculator'

export interface HouseholdBudget {
  takeHome: number
  livingCosts: number
  debtPayments: number
  liquidSavings: number
  reserveMonths: number
}

export function planBudget(result: CalculationResult, budget: HouseholdBudget) {
  for (const value of Object.values(budget)) {
    if (!Number.isFinite(value) || value < 0) throw new RangeError('Budget values must be finite and non-negative')
  }
  const first = result.years[1]
  if (!first) throw new RangeError('A budget requires at least one modeled year')
  const i = result.inputs
  // Reserve for bills before estimated tax refunds. Renovation is funded separately.
  const ownerHousing = (first.ownerHousingCost + first.ownerTaxBenefits - i.renovationCosts) / 12
  const renterHousing = first.renterHousingCost / 12
  const investment = i.additionalMonthlyInvestment + i.additionalAnnualInvestment / 12
  const other = budget.livingCosts + budget.debtPayments
  const cashNeeded = i.downPayment + i.buyerClosingCosts + i.renovationCosts
  const remainingCash = budget.liquidSavings - cashNeeded - i.ownerInitialInvestment
  const reserveTarget = (ownerHousing + other) * budget.reserveMonths
  return {
    ownerHousing, renterHousing, investment, cashNeeded, remainingCash, reserveTarget,
    reserveGap: Math.max(0, reserveTarget - remainingCash),
    ownerHeadroom: budget.takeHome - ownerHousing - other - investment,
    renterHeadroom: budget.takeHome - renterHousing - other - investment,
    reserveRunway: ownerHousing + other > 0 ? Math.max(0, remainingCash) / (ownerHousing + other) : null,
  }
}

export function presentValue(amount: number, years: number, inflation: number) {
  if (!Number.isFinite(amount) || !Number.isFinite(years) || years < 0 || !Number.isFinite(inflation) || inflation <= -1) throw new RangeError('Invalid purchasing-power inputs')
  return amount / Math.pow(1 + inflation, years)
}
