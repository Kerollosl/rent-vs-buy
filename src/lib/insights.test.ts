import { describe, expect, it } from 'vitest'
import { BASELINE_INPUTS, calculateScenario, findBreakEvenStockReturn, type CalculationResult, type YearResult } from './calculator'
import { CLOSE_CALL, deriveInsight, stayOutlook, staySentence, verdict } from './insights'
import { niceScale, niceStep, yearTicks } from './ticks'

function fake(overrides: Partial<CalculationResult['summary']>, yearOne = { ownerHousingCost: 36000, renterHousingCost: 30000 }): CalculationResult {
  const base = calculateScenario(BASELINE_INPUTS)
  const years = base.years.map((year) => ({ ...year }))
  years[1] = { ...years[1], ...yearOne }
  return { ...base, years, summary: { ...base.summary, ...overrides } }
}

describe('deriveInsight', () => {
  it('reads the baseline consistently with the calculator', () => {
    const result = calculateScenario(BASELINE_INPUTS)
    const breakEven = findBreakEvenStockReturn(BASELINE_INPUTS, { minRate: 0, maxRate: 0.2, dollarTolerance: 50 })
    const insight = deriveInsight(BASELINE_INPUTS, result, breakEven)
    expect(insight.winner).toBe(result.summary.winner)
    expect(insight.gap).toBe(result.summary.advantage)
    expect(insight.monthlyCostGap).toBeCloseTo((result.years[1].ownerHousingCost - result.years[1].renterHousingCost) / 12, 6)
  })

  it('calls a small relative gap a close call', () => {
    const insight = deriveInsight(BASELINE_INPUTS, fake({ winner: 'buy', advantage: 70000, percentageAdvantage: 0.046, crossoverYears: [19], crossoverYear: 19 }), 0.2)
    expect(insight.closeness).toBe('close')
  })

  it('calls a break-even return near the assumption a close call even with a large gap', () => {
    const inputs = { ...BASELINE_INPUTS, stockReturnRate: 0.08 }
    const insight = deriveInsight(inputs, fake({ winner: 'buy', advantage: 400000, percentageAdvantage: 0.3 }), 0.08 + CLOSE_CALL.returnMargin / 2)
    expect(insight.closeness).toBe('close')
  })

  it('calls a large gap with a distant break-even a clear lead', () => {
    const inputs = { ...BASELINE_INPUTS, stockReturnRate: 0.08 }
    const insight = deriveInsight(inputs, fake({ winner: 'rent', advantage: 400000, percentageAdvantage: 0.3 }), 0.03)
    expect(insight.closeness).toBe('clear')
  })
})

describe('verdict copy', () => {
  const insight = (winner: 'buy' | 'rent' | 'tie', percentageAdvantage: number | null) =>
    deriveInsight(BASELINE_INPUTS, fake({ winner, percentageAdvantage }), null)

  it('says who wins and whether it is close', () => {
    expect(verdict(insight('buy', 0.048))).toBe('Buying wins, barely')
    expect(verdict(insight('rent', 0.3))).toBe('Renting wins')
    expect(verdict(insight('tie', null))).toBe('It’s a tie')
  })
})

describe('stay outlook', () => {
  const years = (pattern: string) => ['rent', ...[...pattern].map((c) => (c === 'b' ? 'buy' : 'rent'))].map((winner, year) => ({ year, winner })) as YearResult[]

  it('names the year buying takes over, from either side of it', () => {
    const projection = years('rrrbbb')
    expect(stayOutlook(projection, 5)).toEqual({ since: 4, until: null })
    expect(stayOutlook(projection, 2)).toEqual({ since: null, until: 4 })
    expect(staySentence('buy', { since: 4, until: null }, 40)).toBe('Renting wins if you leave before year 4.')
    expect(staySentence('rent', { since: null, until: 4 }, 40)).toBe('Buying wins if you stay 4 years or more.')
  })

  it('handles a lead that never changes and one that changes twice', () => {
    expect(staySentence('rent', stayOutlook(years('rrrr'), 3), 4)).toBe('Renting wins for any stay up to 4 years.')
    expect(stayOutlook(years('rrbbrr'), 3)).toEqual({ since: 3, until: 5 })
  })

  it('matches the calculator', () => {
    const projection = calculateScenario({ ...BASELINE_INPUTS, horizonYears: 40 })
    expect(stayOutlook(projection.years, 30).since).toBe(projection.summary.crossoverYears.at(-1))
  })
})

describe('axis ticks', () => {
  it('picks round steps', () => {
    expect(niceStep(0.37)).toBe(0.5)
    expect(niceStep(380000)).toBe(500000)
    expect(niceStep(210000)).toBe(250000)
  })

  it('spaces money ticks evenly from zero', () => {
    const { ticks, domain } = niceScale(0, 1552455, 5)
    expect(ticks).toEqual([0, 500000, 1000000, 1500000, 2000000])
    expect(domain).toEqual([0, 2000000])
    const gaps = ticks.slice(1).map((tick, index) => tick - ticks[index])
    expect(new Set(gaps).size).toBe(1)
  })

  it('includes zero for a series that crosses it', () => {
    const { ticks } = niceScale(-60000, 71500, 5)
    expect(ticks).toContain(0)
    expect(ticks[0]).toBeLessThanOrEqual(-60000)
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(71500)
  })

  it('uses whole-number year steps', () => {
    expect(yearTicks(0, 30, 6)).toEqual([0, 10, 20, 30])
    expect(yearTicks(0, 30, 7)).toEqual([0, 5, 10, 15, 20, 25, 30])
    expect(yearTicks(1, 30, 4)).toEqual([1, 10, 20, 30])
    expect(yearTicks(0, 7, 6)).toEqual([0, 2, 4, 6])
  })
})
