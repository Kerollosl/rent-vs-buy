import type { CalculationResult, YearResult } from './calculator'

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

export interface MonthlyCosts {
  /** Named bills a buyer pays, as an average month of the year. Tax savings are negative. */
  buy: [label: string, amount: number][]
  rent: [label: string, amount: number][]
  buyTotal: number
  /** The part of the mortgage payment that pays down the loan, so the buyer keeps it as equity. */
  principal: number
  rentTotal: number
  /** Who pays less that year, and so invests the difference. */
  investor: 'buy' | 'rent' | null
  invested: number
}

/** What each side pays in an average month of one year. The totals are the ones the projection invests from. */
export function monthlyCosts(year: YearResult): MonthlyCosts {
  const month = (amount: number) => amount / 12
  const buyTotal = month(year.ownerHousingCost)
  const rentTotal = month(year.renterHousingCost)
  const gap = buyTotal - rentTotal
  const bills = (items: [string, number][]) => items.filter(([, amount], index) => index === 0 || Math.abs(amount) >= 0.5)
  return {
    buy: bills([
      ['Mortgage payment', month(year.mortgagePayments)], ['Property tax', month(year.propertyTaxes)], ['HOA or condo fee', month(year.hoa)], ['Maintenance', month(year.maintenance)],
      ['Home insurance', month(year.homeownersInsurance)], ['PMI', month(year.pmi)], ['Renovation and improvements', month(year.renovationCosts)], ['Tax savings', 0 - month(year.ownerTaxBenefits)], ['Rent from roommates', 0 - month(year.roomRent)],
    ]),
    rent: bills([['Rent', month(year.rent)], ['Renters insurance', rentTotal - month(year.rent)]]),
    buyTotal,
    principal: month(year.principalPaid),
    rentTotal,
    investor: Math.abs(gap) < 0.5 ? null : gap > 0 ? 'rent' : 'buy',
    invested: Math.abs(gap),
  }
}
