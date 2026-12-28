import { describe, expect, it } from 'vitest'
import { BASELINE_INPUTS, calculateScenario } from './calculator'
import { monthlyCosts, planBudget, presentValue } from './planning'
import { isPreset, readPresets } from './presets'

describe('household planning', () => {
  it('keeps renovation out of recurring housing and funds it once in cash', () => {
    const base = calculateScenario(BASELINE_INPUTS)
    const renovated = calculateScenario({ ...BASELINE_INPUTS, renovationCosts: 20000 })
    const budget = { takeHome: 10000, livingCosts: 2000, debtPayments: 500, liquidSavings: 200000, reserveMonths: 6 }
    const a = planBudget(base, budget), b = planBudget(renovated, budget)
    expect(b.ownerHousing).toBeCloseTo(a.ownerHousing)
    expect(b.remainingCash).toBeCloseTo(a.remainingCash - 20000)
    expect(b.ownerHeadroom).toBeCloseTo(10000 - 2500 - b.ownerHousing - b.investment)
  })
  it('does not count tax benefits as available monthly bill money', () => {
    const budget = { takeHome: 0, livingCosts: 0, debtPayments: 0, liquidSavings: 0, reserveMonths: 6 }
    const a = planBudget(calculateScenario(BASELINE_INPUTS), budget)
    const b = planBudget(calculateScenario({ ...BASELINE_INPUTS, mortgageInterestTaxBenefitRate: 0.3 }), budget)
    expect(b.ownerHousing).toBeCloseTo(a.ownerHousing)
    expect(a.reserveGap).toBeGreaterThan(a.cashNeeded)
    expect(a.ownerHeadroom).toBeLessThan(0)
  })
  it('includes owner investments in the cash reserve check', () => {
    const budget = { takeHome: 1, livingCosts: 1, debtPayments: 0, liquidSavings: 200000, reserveMonths: 0 }
    const a = planBudget(calculateScenario({ ...BASELINE_INPUTS, ownerInitialInvestment: 12345 }), budget)
    expect(a.remainingCash).toBeCloseTo(200000 - a.cashNeeded - 12345)
  })
  it('keeps recurring capital improvements in the monthly budget', () => {
    const budget = { takeHome: 10000, livingCosts: 0, debtPayments: 0, liquidSavings: 200000, reserveMonths: 6 }
    const a = planBudget(calculateScenario(BASELINE_INPUTS), budget)
    const b = planBudget(calculateScenario({ ...BASELINE_INPUTS, annualCapitalImprovements: 12000 }), budget)
    expect(b.ownerHousing - a.ownerHousing).toBeCloseTo(1000)
    expect(b.cashNeeded).toBe(a.cashNeeded)
  })
  it('deflates future values and preserves negative signs', () => {
    expect(presentValue(121, 2, 0.1)).toBeCloseTo(100)
    expect(presentValue(-121, 2, 0.1)).toBeCloseTo(-100)
    expect(presentValue(121, 0, 0.1)).toBe(121)
    expect(() => presentValue(1, 1, -1)).toThrow()
  })
})

describe('monthly costs', () => {
  const inputs = { ...BASELINE_INPUTS, horizonYears: 40, hoaMonthly: 300, pmiAnnual: 1200, downPayment: 25000, renovationCosts: 6000, mortgageInterestTaxBenefitRate: 0.15, propertyTaxBenefitRate: 0.15, roomRentMonthly: 400 }
  const { years } = calculateScenario(inputs)

  it('lists bills that add up to each total in every year', () => {
    const sum = (bills: [string, number][]) => bills.reduce((total, [, amount]) => total + amount, 0)
    for (const year of years.slice(1)) {
      const month = monthlyCosts(year)
      expect(Math.abs(sum(month.buy) - month.buyTotal)).toBeLessThan(1)
      expect(Math.abs(sum(month.rent) - month.rentTotal)).toBeLessThan(1)
    }
  })
  it('gives the same difference the projection invests', () => {
    for (const year of years.slice(1)) {
      const { investor, invested } = monthlyCosts(year)
      expect((investor === 'rent' ? invested : 0) * 12).toBeCloseTo(year.renterCashFlowDifferenceInvested, 4)
      expect((investor === 'buy' ? invested : 0) * 12).toBeCloseTo(year.ownerCashFlowDifferenceInvested, 4)
    }
    expect(new Set(years.slice(1).map((year) => monthlyCosts(year).investor))).toEqual(new Set(['buy', 'rent']))
  })
})

describe('presets', () => {
  it('reads valid setups and skips broken ones', () => {
    const presets = readPresets([{ name: 'Sample', inputs: { ...BASELINE_INPUTS, homePrice: 300000, downPayment: 60000 }, takeHome: 5000 }, { name: 'Broken', inputs: { homePrice: 'x' } }, null])
    expect(presets.map(({ name, takeHome }) => [name, takeHome])).toEqual([['Sample', 5000]])
    expect(isPreset(presets[0], { ...presets[0].inputs, horizonYears: 3 })).toBe(true)
    expect(isPreset(presets[0], { ...presets[0].inputs, homePrice: 1 })).toBe(false)
    expect(readPresets(undefined)).toEqual([])
  })
})
