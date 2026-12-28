import type { CalculationResult, CalculatorInputs, Winner, YearResult } from './calculator'

/**
 * Presentation-only reading of a finished calculation. Nothing here changes the
 * projection; it only decides how plainly the verdict can be stated.
 *
 * A result is a "close call" when either test holds:
 * - the winner's lead is under 10% of the trailing strategy's final wealth, or
 * - the break-even stock return sits within 1 percentage point of the assumed return
 *   (a small, plausible change in one input would flip the winner).
 */
export const CLOSE_CALL = { relativeGap: 0.1, returnMargin: 0.01 } as const

export type Closeness = 'tie' | 'close' | 'clear'

export interface Insight {
  winner: Winner
  closeness: Closeness
  /** Absolute final-year wealth gap in dollars. */
  gap: number
  /** Gap as a share of the trailing strategy's final wealth (calculator definition). */
  gapShare: number | null
  breakEvenReturn: number | null
  assumedReturn: number
  /** Year-one monthly cash outlay, buying minus renting. Positive means buying costs more. */
  monthlyCostGap: number
}

export function deriveInsight(inputs: CalculatorInputs, result: CalculationResult, breakEvenReturn: number | null): Insight {
  const { winner, advantage, percentageAdvantage } = result.summary
  const assumedReturn = inputs.stockReturnRate
  const yearOne = result.years[1] ?? result.years[0]
  const monthlyCostGap = (yearOne.ownerHousingCost - yearOne.renterHousingCost) / 12
  const nearReturn = breakEvenReturn !== null && Math.abs(breakEvenReturn - assumedReturn) <= CLOSE_CALL.returnMargin + 1e-9
  const smallGap = percentageAdvantage !== null && percentageAdvantage < CLOSE_CALL.relativeGap
  const closeness: Closeness = winner === 'tie' ? 'tie' : nearReturn || smallGap ? 'close' : 'clear'
  return { winner, closeness, gap: advantage, gapShare: percentageAdvantage, breakEvenReturn, assumedReturn, monthlyCostGap }
}

/** The winner in as few words as possible. */
export function verdict(insight: Insight): string {
  if (insight.winner === 'tie') return 'It’s a tie'
  const side = insight.winner === 'buy' ? 'Buying' : 'Renting'
  return insight.closeness === 'close' ? `${side} wins, barely` : `${side} wins`
}

export interface StayOutlook {
  /** First year of the unbroken stretch, containing the chosen stay, that the same side wins. */
  since: number | null
  /** First later year when the other side wins. */
  until: number | null
}

/** How the answer changes with a shorter or longer stay. `years` is the full projection, indexed by year. */
export function stayOutlook(years: YearResult[], stay: number): StayOutlook {
  const { winner } = years[stay]
  let first = stay
  while (first > 1 && years[first - 1].winner === winner) first -= 1
  const later = years.findIndex((year, index) => index > stay && year.winner !== winner)
  return { since: first > 1 ? first : null, until: later === -1 ? null : later }
}

/** Says when a different length of stay would change the answer. */
export function staySentence(winner: Winner, { since, until }: StayOutlook, longest: number): string {
  if (winner === 'tie') return 'Stay a little longer or shorter and one side pulls ahead.'
  const other = winner === 'buy' ? 'Renting' : 'Buying'
  const same = winner === 'buy' ? 'Buying' : 'Renting'
  if (since === null && until === null) return `${same} wins for any stay up to ${longest} years.`
  if (until === null) return `${other} wins if you leave before year ${since}.`
  if (since === null) return `${other} wins if you stay ${until} years or more.`
  return `${other} wins if you leave before year ${since} or stay ${until} years or more.`
}
