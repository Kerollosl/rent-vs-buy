import { describe, expect, it } from 'vitest'
import { BASELINE_INPUTS } from './calculator'
import { FIELD_GROUPS } from './fieldSpecs'
import { leadPercent } from './format'

describe('settings', () => {
  const shown = FIELD_GROUPS.flatMap(({ main, fine }) => [...main, ...fine]).map((field) => (typeof field === 'string' ? field : field.key))

  it('shows every setting the model uses exactly once', () => {
    // The stay has its own slider, volatility has no effect, and the buyer's starting investment is not offered.
    const elsewhere = ['horizonYears', 'stockReturnVolatility', 'homeAppreciationVolatility', 'ownerInitialInvestment', 'maintenanceRate']
    const expected = Object.keys(BASELINE_INPUTS).filter((key) => !elsewhere.includes(key))
    expect([...shown].sort()).toEqual([...new Set([...expected, 'maintenance', 'renterInitialInvestment'])].sort())
  })
})

describe('leadPercent', () => {
  it('compares the side ahead with the side behind', () => {
    expect(leadPercent(1_552_455, 1_480_957)).toBe('4.8%')
    expect(leadPercent(300, 100)).toBe('200%')
    expect(leadPercent(100_001, 100_000)).toBe('under 0.1%')
  })

  it('has no percent for a tie or when the side behind has nothing', () => {
    expect(leadPercent(100, 100)).toBeNull()
    expect(leadPercent(100, 0)).toBeNull()
    expect(leadPercent(100, -50)).toBeNull()
  })
})
