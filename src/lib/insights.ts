import type { CalculationResult, CalculatorInputs, Winner } from './calculator'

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
  /** First year of the final, uninterrupted lead; null when the winner led from year 0 or it is a tie. */
  leadYear: number | null
  breakEvenReturn: number | null
  assumedReturn: number
  /** Which side of the break-even return hands the lead to the other strategy. */
  flipsWhenReturnIs: 'above' | 'below' | null
  /** Year-one monthly cash outlay, buying minus renting. Positive means buying costs more. */
  monthlyCostGap: number
}

export function deriveInsight(inputs: CalculatorInputs, result: CalculationResult, breakEvenReturn: number | null): Insight {
  const { winner, advantage, percentageAdvantage, crossoverYears } = result.summary
  const assumedReturn = inputs.stockReturnRate
  const yearOne = result.years[1] ?? result.years[0]
  const monthlyCostGap = (yearOne.ownerHousingCost - yearOne.renterHousingCost) / 12
  const lastFlip = crossoverYears.at(-1) ?? null
  const leadYear = winner === 'tie' || lastFlip === null || result.years[lastFlip]?.winner !== winner ? null : lastFlip
  const flipsWhenReturnIs = breakEvenReturn === null || winner === 'tie' ? null : breakEvenReturn >= assumedReturn ? 'above' : 'below'
  const nearReturn = breakEvenReturn !== null && Math.abs(breakEvenReturn - assumedReturn) <= CLOSE_CALL.returnMargin + 1e-9
  const smallGap = percentageAdvantage !== null && percentageAdvantage < CLOSE_CALL.relativeGap
  const closeness: Closeness = winner === 'tie' ? 'tie' : nearReturn || smallGap ? 'close' : 'clear'
  return { winner, closeness, gap: advantage, gapShare: percentageAdvantage, leadYear, breakEvenReturn, assumedReturn, flipsWhenReturnIs, monthlyCostGap }
}

const side = (winner: Winner) => (winner === 'buy' ? 'buying' : 'renting')
const other = (winner: Winner) => (winner === 'buy' ? 'renting' : 'buying')
const pct = (value: number) => `${(value * 100).toFixed(1)}%`
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Headline split so the UI can emphasize the margin. */
export function verdictHeadline(insight: Insight, compact: (value: number) => string): { lead: string; emphasis: string } {
  if (insight.winner === 'tie') return { lead: 'Buying and renting', emphasis: 'finish even.' }
  const share = insight.gapShare === null ? '' : ` (${pct(insight.gapShare)})`
  const lead = `${insight.closeness === 'close' ? `Close call: ${side(insight.winner)}` : capital(side(insight.winner))} leads by `
  return { lead, emphasis: `${compact(insight.gap)}${share}.` }
}

/** The sentence that says what would change the answer. */
export function flipSentence(insight: Insight): string {
  if (insight.winner === 'tie') return `At your assumed ${pct(insight.assumedReturn)} stock return, both strategies end with the same wealth.`
  if (insight.breakEvenReturn === null || insight.flipsWhenReturnIs === null) {
    return `No stock return between 0% and 20% hands the lead to ${other(insight.winner)}.`
  }
  return `The lead flips to ${other(insight.winner)} if stocks return ${insight.flipsWhenReturnIs === 'above' ? 'more' : 'less'} than ${pct(insight.breakEvenReturn)} a year. You assumed ${pct(insight.assumedReturn)}.`
}
