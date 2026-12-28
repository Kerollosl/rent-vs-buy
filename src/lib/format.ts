export const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

export const compactMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})

export function formatPercent(value: number | null, digits = 1): string {
  return value === null ? '—' : `${(value * 100).toFixed(digits)}%`
}

const axisCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
})

/** Chart end labels: three significant digits, "$1.55M", "$412K", "$71.5K". */
export const labelMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumSignificantDigits: 3,
})

/** Axis tick: "$0", "$500K", "$1.25M". Two decimals so 2.5-step ticks stay exact. */
export function axisMoney(value: number): string {
  return value === 0 ? '$0' : axisCompact.format(value)
}

/** How much more the side ahead has than the side behind: "4.8%", "132%". Null when the side behind has nothing to compare with. */
export function leadPercent(ahead: number, behind: number): string | null {
  if (behind <= 0 || ahead <= behind) return null
  const share = (ahead / behind - 1) * 100
  if (share < 0.05) return 'under 0.1%'
  return `${share.toLocaleString('en-US', { maximumFractionDigits: share < 9.95 ? 1 : 0 })}%`
}
