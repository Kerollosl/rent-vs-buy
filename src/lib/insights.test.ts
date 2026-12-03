import { describe, expect, it } from 'vitest'
import { BASELINE_INPUTS, calculateScenario, findBreakEvenStockReturn, type CalculationResult } from './calculator'
import { CLOSE_CALL, deriveInsight, flipSentence, verdictHeadline } from './insights'
import { niceScale, niceStep, yearTicks } from './ticks'

const compact = (value: number) => `$${Math.round(value / 1000)}K`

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
    if (insight.leadYear !== null) expect(result.years[insight.leadYear].winner).toBe(result.summary.winner)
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
    expect(insight.flipsWhenReturnIs).toBe('below')
  })

  it('reports no lead year when the winner led throughout', () => {
    const insight = deriveInsight(BASELINE_INPUTS, fake({ winner: 'buy', crossoverYears: [], crossoverYear: null }), null)
    expect(insight.leadYear).toBeNull()
  })
})

describe('verdict copy', () => {
  it('states a close call with its margin and the flip point', () => {
    const inputs = { ...BASELINE_INPUTS, stockReturnRate: 0.08 }
    const insight = deriveInsight(inputs, fake({ winner: 'buy', advantage: 71500, percentageAdvantage: 0.048 }), 0.082)
    const head = verdictHeadline(insight, compact)
    expect(head.lead + head.emphasis).toBe('Close call: buying leads by $72K (4.8%).')
    expect(flipSentence(insight)).toBe('The lead flips to renting if stocks return more than 8.2% a year. You assumed 8.0%.')
  })

  it('states a clear lead without hedging', () => {
    const inputs = { ...BASELINE_INPUTS, stockReturnRate: 0.08 }
    const head = verdictHeadline(deriveInsight(inputs, fake({ winner: 'rent', advantage: 250000, percentageAdvantage: 0.2 }), null), compact)
    expect(head.lead).toBe('Renting leads by ')
  })

  it('handles a tie', () => {
    const head = verdictHeadline(deriveInsight(BASELINE_INPUTS, fake({ winner: 'tie', advantage: 0, percentageAdvantage: null }), null), compact)
    expect(head.lead + ' ' + head.emphasis).toBe('Buying and renting finish even.')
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
