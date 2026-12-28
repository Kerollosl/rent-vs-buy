import { describe, expect, it } from 'vitest'
import { BASELINE_INPUTS, calculateScenario } from './calculator'
import { leadAt, tippingPoints } from './tipping'

describe('tippingPoints', () => {
  const points = tippingPoints(BASELINE_INPUTS)

  it('finds values where the two strategies finish level', () => {
    const flips = points.filter((point) => point.flip !== null)
    expect(flips.length).toBeGreaterThan(3)
    for (const point of flips) expect(Math.abs(leadAt(BASELINE_INPUTS, point.key, point.flip!))).toBeLessThan(25)
  })

  it('colors the current value with the actual winner', () => {
    const { winner } = calculateScenario(BASELINE_INPUTS).summary
    for (const point of points) {
      const here = point.segments.find((segment) => segment.from <= point.current && point.current <= segment.to)
      expect(here?.winner).toBe(winner)
    }
  })

  it('puts the most sensitive assumption first and unreachable flips last', () => {
    const distances = points.map((point) => point.distance ?? 2)
    expect(distances).toEqual([...distances].sort((a, b) => a - b))
  })

  it('reports no flip when one side wins across the whole range', () => {
    const cheapRent = tippingPoints({ ...BASELINE_INPUTS, initialMonthlyRent: 500 })
    expect(cheapRent.every((point) => point.flip === null && point.segments.length === 1 && point.segments[0].winner === 'rent')).toBe(true)
  })

  it('never sets a down payment above a lower tested price', () => {
    expect(() => tippingPoints({ ...BASELINE_INPUTS, downPayment: 500000 })).not.toThrow()
  })
})
