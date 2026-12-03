/** "Nice" axis steps: 1, 2, 2.5 or 5 times a power of ten. */
export function niceStep(rough: number): number {
  if (!Number.isFinite(rough) || rough <= 0) return 1
  const power = Math.pow(10, Math.floor(Math.log10(rough)))
  const fraction = rough / power
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return nice * power
}

/** A zero-anchored domain with evenly spaced, round ticks. */
export function niceScale(min: number, max: number, target = 5): { domain: [number, number]; ticks: number[] } {
  let low = Math.min(0, min)
  let high = Math.max(0, max)
  if (high === low) high = low + 1
  const step = niceStep((high - low) / Math.max(1, target - 1))
  low = Math.floor(low / step + 1e-9) * step
  high = Math.ceil(high / step - 1e-9) * step
  const ticks: number[] = []
  for (let value = low; value <= high + step / 2; value += step) ticks.push(Math.round(value / step) * step)
  return { domain: [low, high], ticks }
}

/** Whole-year ticks on steps of 1, 2, 5, 10 or 20, always including the first year shown. */
export function yearTicks(first: number, last: number, target = 6): number[] {
  if (last <= first) return [first]
  const range = last - first
  const step = [1, 2, 5, 10, 20].find((candidate) => range / candidate <= target - 1) ?? 20
  const ticks: number[] = []
  for (let year = Math.ceil(first / step) * step; year <= last; year += step) ticks.push(year)
  if (ticks[0] !== first) {
    if (ticks.length && ticks[0] - first < step / 2) ticks.shift()
    ticks.unshift(first)
  }
  return ticks
}
