import { describe, expect, it } from 'vitest'
import { BASELINE_INPUTS, calculateScenario } from './calculator'
import { decodeLink, editInputs, encodeLink, MAX_STAY, parseScenario, renterCashIsLinked, sanitizeInputs, withVisibleInitialInvestment } from './scenario'

const base = withVisibleInitialInvestment({ ...BASELINE_INPUTS })

describe('editing inputs', () => {
  it('keeps the renter investing the cash a buyer would spend up front', () => {
    const next = editInputs(editInputs(base, 'downPayment', 150000), 'buyerClosingCosts', 20000)
    expect(next.renterInitialInvestment).toBe(170000)
    expect(renterCashIsLinked(next)).toBe(true)
  })

  it('leaves a custom starting portfolio alone', () => {
    const custom = editInputs(base, 'renterInitialInvestment', 40000)
    expect(editInputs(custom, 'downPayment', 150000).renterInitialInvestment).toBe(40000)
  })

  it('never lets the down payment exceed the price', () => {
    const next = editInputs(base, 'homePrice', 80000)
    expect(next.downPayment).toBe(80000)
    expect(() => calculateScenario(next)).not.toThrow()
  })
})

describe('reading scenarios', () => {
  it('round-trips custom starting cash and fixed maintenance through a link', () => {
    const custom = { ...base, renterInitialInvestment: 40000, maintenanceAnnual: 6500 }
    expect(decodeLink(encodeLink(custom))).toEqual(custom)
  })

  it('rejects damaged or out-of-range data', () => {
    expect(decodeLink('comment-1')).toBeNull()
    expect(parseScenario('{"homePrice":1}')).toBeNull()
    expect(sanitizeInputs({ ...base, horizonYears: 10000000 })).toBeNull()
    expect(sanitizeInputs({ ...base, homePrice: 'x' })).toBeNull()
  })
})

describe('one projection for every length of stay', () => {
  it('gives the same answer for year N as a calculation that ends in year N', () => {
    const inputs = { ...base, refinanceYear: 12, refinanceInterestRate: 0.05, pmiAnnual: 1200, mortgageTermYears: 15 }
    const long = calculateScenario({ ...inputs, horizonYears: MAX_STAY })
    for (const stay of [1, 7, 19, 30]) {
      expect(calculateScenario({ ...inputs, horizonYears: stay }).years.at(-1)).toEqual(long.years[stay])
    }
  })
})
