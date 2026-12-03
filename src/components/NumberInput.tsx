import { useState, type KeyboardEvent } from 'react'

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const decimals = (step: number) => (String(step).split('.')[1] ?? '').length

/** Shows grouped digits ("500,000") and accepts typing with or without commas. */
export function formatEditable(value: number, step: number): string {
  if (!Number.isFinite(value)) return ''
  return value.toLocaleString('en-US', { maximumFractionDigits: Math.max(2, decimals(step)) })
}

export function parseEditable(text: string): number | null {
  const cleaned = text.replace(/[,\s$%]/g, '')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Text input with numeric keyboard. A draft keeps partial typing ("250,0") from being clamped
 * mid-keystroke; the value commits on blur or Enter. Arrow keys step like a native number field.
 */
export default function NumberInput({
  value, min, max, step, onValue, blankZero = false, className, ...aria
}: {
  value: number
  min: number
  max: number
  step: number
  onValue: (value: number) => void
  blankZero?: boolean
  className?: string
  id?: string
  placeholder?: string
  'aria-labelledby'?: string
  'aria-label'?: string
  'aria-describedby'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (blankZero && value === 0 ? '' : formatEditable(value, step))

  const commit = (text: string) => {
    const parsed = parseEditable(text)
    if (parsed !== null) onValue(clamp(parsed, min, max))
    else if (blankZero && text.trim() === '') onValue(clamp(0, min, max))
    setDraft(null)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') commit(event.currentTarget.value)
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const base = parseEditable(event.currentTarget.value) ?? value
    const next = clamp(Number((base + (event.key === 'ArrowUp' ? step : -step) * (event.shiftKey ? 10 : 1)).toFixed(6)), min, max)
    setDraft(null)
    onValue(next)
  }

  return (
    <input
      {...aria}
      className={className}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      value={shown}
      onChange={(event) => {
        setDraft(event.target.value)
        const parsed = parseEditable(event.target.value)
        if (parsed !== null && parsed >= min && parsed <= max) onValue(parsed)
      }}
      onBlur={(event) => commit(event.target.value)}
      onKeyDown={onKeyDown}
    />
  )
}
