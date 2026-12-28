import { BASELINE_INPUTS, calculateScenario, type CalculatorInputs } from './calculator'

export interface SavedScenario {
  id: string
  name: string
  inputs: CalculatorInputs
  savedAt: string
}

/** The longest stay the page models, in years. */
export const MAX_STAY = 40

const SAVED_KEY = 'rent-vs-buy-scenarios'
const LEGACY_SAVED_KEY = 'equity-fold-scenarios'
const CURRENT_KEY = 'rent-vs-buy-current'

export const downPaymentOf = (inputs: CalculatorInputs) =>
  inputs.downPayment ?? inputs.homePrice * (inputs.downPaymentPercent ?? 0.2)

/** Cash a buyer spends on day one, which the renter invests instead. */
export const upfrontCash = (inputs: CalculatorInputs) => downPaymentOf(inputs) + inputs.buyerClosingCosts

const near = (a: number, b: number) => Math.abs(a - b) < 0.5

/** True while the renter's starting portfolio simply mirrors the buyer's up-front cash. */
export const renterCashIsLinked = (inputs: CalculatorInputs) =>
  inputs.renterInitialInvestment === undefined || near(inputs.renterInitialInvestment, upfrontCash(inputs))

export function withVisibleInitialInvestment(inputs: CalculatorInputs): CalculatorInputs {
  return inputs.renterInitialInvestment === undefined ? { ...inputs, renterInitialInvestment: upfrontCash(inputs) } : inputs
}

/** Applies one edit, keeping the down payment within the price and the renter's starting cash linked. */
export function editInputs(current: CalculatorInputs, key: keyof CalculatorInputs, value: number | undefined): CalculatorInputs {
  const next = { ...current, [key]: value }
  if (key === 'homePrice' || key === 'downPayment') next.downPayment = Math.min(downPaymentOf(next), next.homePrice)
  if (key !== 'renterInitialInvestment' && renterCashIsLinked(current)) next.renterInitialInvestment = upfrontCash(next)
  return next
}

export function sanitizeInputs(value: unknown): CalculatorInputs | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const allowed = new Set([...Object.keys(BASELINE_INPUTS), 'renterInitialInvestment', 'maintenanceAnnual', 'downPaymentPercent'])
  const candidate: CalculatorInputs = { ...BASELINE_INPUTS }
  for (const [key, raw] of Object.entries(value)) {
    if (!allowed.has(key)) continue
    if (typeof raw !== 'number' || !Number.isFinite(raw) || Math.abs(raw) > 100_000_000) return null
    if (/Rate|Volatility|Drag|Percent/.test(key) && (raw < -0.5 || raw > 1)) return null
    Object.assign(candidate, { [key]: raw })
  }
  if (!Number.isInteger(candidate.horizonYears) || candidate.horizonYears < 1 || candidate.horizonYears > MAX_STAY) return null
  if (!Number.isInteger(candidate.mortgageTermYears) || candidate.mortgageTermYears < 1 || candidate.mortgageTermYears > 50) return null
  if (candidate.homePrice < 0 || candidate.homePrice > 10_000_000 || candidate.initialMonthlyRent < 0 || candidate.initialMonthlyRent > 50_000) return null
  if (candidate.mortgageInterestRate < 0 || candidate.mortgageInterestRate > 0.5 || candidate.stockReturnRate < -0.5 || candidate.stockReturnRate > 0.5 || candidate.homeAppreciationRate < -0.5 || candidate.homeAppreciationRate > 0.5) return null
  try {
    calculateScenario(candidate)
    return withVisibleInitialInvestment(candidate)
  } catch {
    return null
  }
}

/** Reads text copied or exported from this page. */
export function parseScenario(text: string): CalculatorInputs | null {
  try {
    const raw = JSON.parse(text)
    return raw && typeof raw === 'object' && 'homePrice' in raw && 'horizonYears' in raw ? sanitizeInputs(raw) : null
  } catch {
    return null
  }
}

export const encodeLink = (inputs: CalculatorInputs) => btoa(encodeURIComponent(JSON.stringify(inputs)))

export function decodeLink(hash: string): CalculatorInputs | null {
  try {
    return parseScenario(decodeURIComponent(atob(hash)))
  } catch {
    return null
  }
}

export function readSaved(): SavedScenario[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) ?? localStorage.getItem(LEGACY_SAVED_KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw.slice(0, 100).flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const record = item as Partial<SavedScenario>
      const inputs = sanitizeInputs(record.inputs)
      if (typeof record.id !== 'string' || typeof record.name !== 'string' || typeof record.savedAt !== 'string' || !inputs) return []
      return [{ id: record.id, name: record.name, savedAt: record.savedAt, inputs }]
    })
  } catch {
    return []
  }
}

/** Throws when the browser blocks storage, so the caller can say so. */
export const writeSaved = (saved: SavedScenario[]) => localStorage.setItem(SAVED_KEY, JSON.stringify(saved))

export function readCurrent(): CalculatorInputs | null {
  try {
    return parseScenario(localStorage.getItem(CURRENT_KEY) ?? '')
  } catch {
    return null
  }
}

export function writeCurrent(inputs: CalculatorInputs) {
  try {
    localStorage.setItem(CURRENT_KEY, JSON.stringify(inputs))
  } catch { /* the page still works without remembering */ }
}
