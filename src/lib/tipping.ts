import { calculateScenario, type CalculatorInputs, type Winner } from './calculator'
import { downPaymentOf } from './scenario'

/** The assumptions worth testing, and how far either side of the current value to look. */
const TESTED = [
  { key: 'homePrice', label: 'Home price', unit: 'money', reach: 0.3 },
  { key: 'initialMonthlyRent', label: 'Monthly rent', unit: 'money', reach: 0.3 },
  { key: 'mortgageInterestRate', label: 'Mortgage rate', unit: 'percent', reach: 0.03 },
  { key: 'homeAppreciationRate', label: 'Home price growth', unit: 'percent', reach: 0.03 },
  { key: 'rentInflationRate', label: 'Rent growth', unit: 'percent', reach: 0.03 },
  { key: 'stockReturnRate', label: 'Stock return', unit: 'percent', reach: 0.04 },
] as const

export type TestedKey = (typeof TESTED)[number]['key']

export interface TippingPoint {
  key: TestedKey
  label: string
  unit: 'money' | 'percent'
  low: number
  high: number
  current: number
  /** Stretches of the range by winner, in order from low to high. */
  segments: { from: number; to: number; winner: Winner }[]
  /** The nearest value to the current one where the winner changes; null when none is in range. */
  flip: number | null
  /** Distance to the flip as a share of the reach: 0 is a coin toss, 1 is the edge of the range. */
  distance: number | null
}

const SAMPLES = 16

export function leadAt(inputs: CalculatorInputs, key: TestedKey, value: number): number {
  const next = { ...inputs, [key]: value }
  if (key === 'homePrice') next.downPayment = Math.min(downPaymentOf(inputs), value)
  return calculateScenario(next).years.at(-1)!.netWorthDifference
}

const winnerOf = (lead: number): Winner => (Math.abs(lead) < 1 ? 'tie' : lead > 0 ? 'buy' : 'rent')

function bisect(leadFor: (value: number) => number, low: number, high: number): number {
  const lowSign = Math.sign(leadFor(low))
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2
    if (Math.sign(leadFor(middle)) === lowSign) low = middle
    else high = middle
  }
  return (low + high) / 2
}

/** Moves one assumption at a time and finds where the answer changes, most sensitive first. */
export function tippingPoints(inputs: CalculatorInputs): TippingPoint[] {
  return TESTED.map(({ key, label, unit, reach }) => {
    const current = Number(inputs[key])
    const span = unit === 'money' ? Math.max(1, current * reach) : reach
    const floor = key === 'mortgageInterestRate' || unit === 'money' ? 0 : -0.5
    const low = Math.max(floor, current - span)
    const high = current + span
    const leadFor = (value: number) => leadAt(inputs, key, value)
    const points = Array.from({ length: SAMPLES + 1 }, (_, index) => low + ((high - low) * index) / SAMPLES)
    const leads = points.map(leadFor)
    const crossings: number[] = []
    for (let index = 1; index < points.length; index += 1) {
      if (Math.sign(leads[index]) !== Math.sign(leads[index - 1])) crossings.push(bisect(leadFor, points[index - 1], points[index]))
    }
    const edges = [low, ...crossings, high]
    const segments = edges.slice(1).map((to, index) => ({ from: edges[index], to, winner: winnerOf(leadFor((edges[index] + to) / 2)) }))
    const flip = crossings.length ? crossings.reduce((best, value) => (Math.abs(value - current) < Math.abs(best - current) ? value : best)) : null
    return { key, label, unit, low, high, current, segments, flip, distance: flip === null ? null : Math.abs(flip - current) / span }
  }).sort((a, b) => (a.distance ?? 2) - (b.distance ?? 2))
}
