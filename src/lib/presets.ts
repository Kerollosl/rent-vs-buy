import type { CalculatorInputs } from './calculator'
import { sanitizeInputs } from './scenario'

/** A ready-made setup that ships with one copy of the page rather than with this code. */
export interface Preset {
  name: string
  /** Where the numbers come from, in a sentence or two. */
  note: string
  inputs: CalculatorInputs
  /** Household pay after tax, a month. Fills the budget check. */
  takeHome: number
}

declare global {
  interface Window {
    /** Set by an optional presets.js next to index.html. Never committed: it can hold personal numbers. */
    rentVsBuyPresets?: unknown
  }
}

export function readPresets(source: unknown): Preset[] {
  if (!Array.isArray(source)) return []
  return source.flatMap((item) => {
    const raw = (item ?? {}) as Partial<Preset>
    const inputs = sanitizeInputs(raw.inputs)
    if (typeof raw.name !== 'string' || !inputs) return []
    const takeHome = Number(raw.takeHome)
    return [{ name: raw.name, note: typeof raw.note === 'string' ? raw.note : '', inputs, takeHome: Number.isFinite(takeHome) && takeHome > 0 ? takeHome : 0 }]
  })
}

/** Whether the numbers on screen are still this setup. The length of stay is free to change. */
export const isPreset = (preset: Preset, inputs: CalculatorInputs) =>
  (Object.keys(preset.inputs) as (keyof CalculatorInputs)[]).every((key) => key === 'horizonYears' || preset.inputs[key] === inputs[key])
