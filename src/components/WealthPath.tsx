import { useMemo, useState, type CSSProperties } from 'react'
import { Area, Bar, CartesianGrid, ComposedChart, Customized, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { CalculationResult, YearResult } from '../lib/calculator'
import { axisMoney, labelMoney, money } from '../lib/format'
import { niceScale, yearTicks } from '../lib/ticks'
import { useMediaQuery } from '../hooks'
import Segmented, { type SegmentOption } from './Segmented'

type View = 'lead' | 'wealth' | 'assets' | 'cost' | 'mortgage'
type CostMode = 'annual' | 'total'
type Tone = 'buy' | 'rent' | 'equity' | 'invest' | 'principal' | 'interest' | 'neutral'

const VIEWS: SegmentOption<View>[] = [
  { id: 'lead', label: 'Buying’s lead', short: 'Lead' },
  { id: 'wealth', label: 'Both totals', short: 'Totals' },
  { id: 'assets', label: 'Assets' },
  { id: 'cost', label: 'Costs' },
  { id: 'mortgage', label: 'Mortgage', short: 'Loan' },
]

const COST_MODES: SegmentOption<CostMode>[] = [
  { id: 'annual', label: 'Each year' },
  { id: 'total', label: 'Through sale' },
]

interface Series {
  key: keyof YearResult
  label: string
  short: string
  tone: Tone
  color: string
  dash?: boolean
}

const WEALTH: Series[] = [
  { key: 'ownerNetWorth', label: 'Buying', short: 'Buy', tone: 'buy', color: 'var(--buy)' },
  { key: 'renterNetWorth', label: 'Renting', short: 'Rent', tone: 'rent', color: 'var(--rent)', dash: true },
]

const ASSETS: Series[] = [
  { key: 'realizableHomeEquity', label: 'Equity after sale', short: 'Equity', tone: 'buy', color: 'var(--buy)' },
  { key: 'ownerInvestmentPortfolio', label: 'Buyer’s investments', short: 'Buyer inv.', tone: 'invest', color: 'var(--principal)' },
  { key: 'renterInvestmentPortfolio', label: 'Renter’s investments', short: 'Renter inv.', tone: 'rent', color: 'var(--rent)', dash: true },
]

const MORTGAGE: Series[] = [
  { key: 'principalPaid', label: 'Principal paid', short: 'Principal', tone: 'principal', color: 'var(--principal)' },
  { key: 'interestPaid', label: 'Interest paid', short: 'Interest', tone: 'interest', color: 'var(--buy)' },
]

const LEAD: Series = { key: 'netWorthDifference', label: 'Buying’s lead', short: 'Lead', tone: 'neutral', color: 'var(--ink)' }

const tickStyle = { fill: 'var(--ink-soft)', fontSize: 13 }

interface AxisLike { scale: (value: number) => number }
interface ChartGeometry { xAxisMap?: Record<string, AxisLike>; yAxisMap?: Record<string, AxisLike>; offset?: { top: number; height: number; left: number; width: number } }

/** Direct labels at the right end of each line. Labels that would collide are spread apart and tied back with a leader line. */
function EndLabels({ geometry, items, lastYear, compact }: {
  geometry: ChartGeometry
  items: { name: string; value: number; display: string }[]
  lastYear: number
  compact: boolean
}) {
  const x = Object.values(geometry.xAxisMap ?? {})[0]
  const y = Object.values(geometry.yAxisMap ?? {})[0]
  const offset = geometry.offset
  if (!x || !y || !offset) return null
  const anchorX = x.scale(lastYear)
  const gap = compact ? 28 : 32
  const placed = items
    .map((item) => ({ ...item, anchorY: y.scale(item.value), labelY: y.scale(item.value) }))
    .sort((a, b) => a.anchorY - b.anchorY)
  for (let index = 1; index < placed.length; index += 1) {
    placed[index].labelY = Math.max(placed[index].labelY, placed[index - 1].labelY + gap)
  }
  const overflow = placed.length ? placed[placed.length - 1].labelY - (offset.top + offset.height - 8) : 0
  if (overflow > 0) placed.forEach((item) => { item.labelY -= overflow })
  const labelX = anchorX + 12
  return (
    <g className="end-labels">
      {placed.map((item) => (
        <g key={item.name}>
          {Math.abs(item.labelY - item.anchorY) > 3 && <line x1={anchorX + 3} y1={item.anchorY} x2={labelX - 3} y2={item.labelY} stroke="var(--ink-mute)" strokeWidth={1} />}
          <text x={labelX} y={item.labelY - 3} className="end-label-name">{item.name}</text>
          <text x={labelX} y={item.labelY + 12} className="end-label-value">{item.display}</text>
        </g>
      ))}
    </g>
  )
}

export default function WealthPath({ result, selectedYear, onYear, leadYear }: {
  result: CalculationResult
  selectedYear: number
  onYear: (year: number) => void
  /** First year of the final winner's uninterrupted lead, marked on the wealth views. */
  leadYear: number | null
}) {
  const [view, setView] = useState<View>('lead')
  const [costMode, setCostMode] = useState<CostMode>('annual')
  const compact = useMediaQuery('(max-width: 640px)')
  const last = result.years.length - 1
  const annualCosts = costMode === 'annual'
  const first = view === 'mortgage' || (view === 'cost' && annualCosts) ? 1 : 0
  const year = Math.min(Math.max(first, selectedYear), last)
  const data = first ? result.years.slice(first) : result.years
  const at = result.years[year]
  const final = result.years[last]
  const finalWinner = result.summary.winner

  let series = WEALTH
  let description = 'Estimated wealth: investments plus any home equity you could keep after selling.'
  if (view === 'lead') {
    series = [LEAD]
    description = 'Buying’s wealth minus renting’s. Above zero, buying leads; below zero, renting leads.'
  } else if (view === 'assets') {
    series = ASSETS
    description = 'Buying combines equity after selling with investments. Renting builds wealth through investments.'
  } else if (view === 'cost') {
    series = [
      { ...WEALTH[0], key: annualCosts ? 'ownerUnrecoverableCost' : 'cumulativeOwnerUnrecoverableCost' },
      { ...WEALTH[1], key: annualCosts ? 'renterHousingCost' : 'cumulativeRenterHousingCost' },
    ]
    description = annualCosts
      ? 'Annual housing expenses: rent, or mortgage interest plus other housing bills. Principal builds equity, so it is left out.'
      : 'Total expenses through each year. Buying includes closing costs and what it would cost to sell that year.'
  } else if (view === 'mortgage') {
    series = MORTGAGE
    description = 'Each year’s mortgage payments, split into principal (which reduces the loan) and interest.'
  }

  const scale = useMemo(() => {
    const values = data.flatMap((row) => view === 'mortgage'
      ? [Number(row.principalPaid) + Number(row.interestPaid)]
      : series.map(({ key }) => Number(row[key])))
    return niceScale(Math.min(...values), Math.max(...values), compact ? 4 : 5)
  }, [data, series, view, compact])
  const ticks = yearTicks(first, last, compact ? 4 : 7)
  const marksLead = (view === 'lead' || view === 'wealth') && leadYear !== null && leadYear >= first

  const facts: { label: string; value: string; tone?: Tone; dash?: boolean }[] = view === 'lead'
    ? [{ label: at.winner === 'tie' ? 'Even' : at.winner === 'buy' ? 'Buying ahead by' : 'Renting ahead by', value: money.format(Math.abs(at.netWorthDifference)) }]
    : series.map(({ key, label, tone, dash }) => ({ label, value: money.format(Number(at[key])), tone, dash }))
  if (view === 'mortgage') facts.push({ label: 'Mortgage balance', value: money.format(at.mortgageBalance) })

  const endItems = view === 'mortgage' ? [] : series.map(({ key, label, short }) => {
    const value = Number(final[key])
    const shown = view === 'lead' ? `${value >= 0 ? '+' : '−'}${labelMoney.format(Math.abs(value))}` : labelMoney.format(value)
    return { name: view === 'lead' ? (value >= 0 ? 'Buy ahead' : 'Rent ahead') : compact ? short : label, value, display: shown }
  })

  const selectPoint = (state: { activeLabel?: number | string } | null) => {
    const point = Number(state?.activeLabel)
    if (Number.isInteger(point) && point >= first && point <= last && point !== selectedYear) onYear(point)
  }

  const zeroOffset = scale.domain[1] === scale.domain[0] ? 0.5 : scale.domain[1] / (scale.domain[1] - scale.domain[0])
  const leadValues = data.map((row) => row.netWorthDifference)
  const leadMax = Math.max(0, ...leadValues)
  const leadMin = Math.min(0, ...leadValues)
  const fillSplit = leadMax === leadMin ? zeroOffset : leadMax / (leadMax - leadMin)

  return (
    <section className="sheet chart-sheet" id="wealth" aria-labelledby="chart-title">
      <header className="sheet-head">
        <div>
          <h2 id="chart-title">Wealth over time</h2>
          <p>{description}</p>
        </div>
      </header>
      <div className="chart-controls">
        <Segmented options={VIEWS} value={view} onChange={setView} label="Chart view" />
        {view === 'cost' && <Segmented options={COST_MODES} value={costMode} onChange={setCostMode} label="Cost measure" size="sm" />}
      </div>

      <dl className="facts" aria-live="polite">
        <div className="fact fact-year"><dt>Selected year</dt><dd>{year === 0 ? 'Today' : `Year ${year}`}</dd></div>
        {facts.map(({ label, value, tone, dash }) => (
          <div className="fact" key={label}>
            <dt>{tone && tone !== 'neutral' && <span className={`swatch ${tone} ${dash ? 'dash' : ''}`} aria-hidden="true" />}{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="chart-stage" key={`${view}-${costMode}`} aria-hidden="true">
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart data={data} margin={{ top: 28, right: view === 'mortgage' ? 16 : compact ? 86 : 104, bottom: 3, left: 0 }} onClick={selectPoint} onMouseMove={selectPoint}>
              {view === 'lead' && (
                <defs>
                  <linearGradient id="lead-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset={0} stopColor="var(--buy)" stopOpacity={0.16} />
                    <stop offset={fillSplit} stopColor="var(--buy)" stopOpacity={0.16} />
                    <stop offset={fillSplit} stopColor="var(--rent)" stopOpacity={0.16} />
                    <stop offset={1} stopColor="var(--rent)" stopOpacity={0.16} />
                  </linearGradient>
                </defs>
              )}
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="year" type="number" domain={[first, last]} ticks={ticks} interval={0} tick={tickStyle} tickMargin={8} tickLine={false} axisLine={false} padding={view === 'mortgage' ? { left: 14, right: 14 } : undefined} tickFormatter={(value: number) => (value === 0 ? 'Now' : `Yr ${value}`)} />
              <YAxis width={compact ? 52 : 64} domain={scale.domain} ticks={scale.ticks} interval={0} tickFormatter={axisMoney} tick={tickStyle} tickLine={false} axisLine={false} />
              <Tooltip content={() => null} cursor={false} />
              <ReferenceLine y={0} stroke="var(--ink)" strokeOpacity={view === 'lead' ? 0.7 : 0.3} />
              {marksLead && (
                <ReferenceLine
                  x={leadYear!}
                  stroke="var(--ink)"
                  strokeOpacity={0.55}
                  strokeDasharray="3 4"
                  label={{ value: compact ? `Yr ${leadYear}: ${finalWinner === 'buy' ? 'buy' : 'rent'} leads` : `Year ${leadYear}: ${finalWinner === 'buy' ? 'buying' : 'renting'} takes the lead`, position: leadYear! > (first + last) / 2 ? 'insideTopRight' : 'insideTopLeft', offset: 0, dy: -20, fill: 'var(--ink-soft)', fontSize: 13, fontWeight: 600 }}
                />
              )}
              <ReferenceLine x={year} stroke="var(--ink)" strokeOpacity={0.35} />
              {view === 'lead' && <Area dataKey="netWorthDifference" type="linear" fill="url(#lead-fill)" stroke="none" baseValue={0} isAnimationActive={false} activeDot={false} />}
              {series.map(({ key, color, dash }) => view === 'mortgage'
                ? <Bar key={key} dataKey={key} stackId="mortgage" fill={color} maxBarSize={18} stroke="var(--paper)" strokeWidth={1} isAnimationActive={false} />
                : <Line key={key} dataKey={key} type="linear" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash ? '7 5' : undefined} dot={false} activeDot={false} isAnimationActive={false} />)}
              {view !== 'mortgage' && series.map(({ key, color }) => (
                <ReferenceDot key={key} x={year} y={Number(at[key])} r={4.5} fill={color} stroke="var(--paper)" strokeWidth={2} isFront />
              ))}
              {view !== 'mortgage' && <Customized component={(geometry: ChartGeometry) => <EndLabels geometry={geometry} items={endItems} lastYear={last} compact={compact} />} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="scrub">
        <label htmlFor="year-scrub">Inspect a year</label>
        <input
          id="year-scrub" className="range" type="range" min={first} max={last} step={1} value={year} disabled={last === first}
          aria-valuetext={year === 0 ? 'Today' : `Year ${year}`}
          style={{ '--pct': `${last > first ? (year - first) / (last - first) * 100 : 0}%` } as CSSProperties}
          onChange={(event) => onYear(Number(event.target.value))}
        />
      </div>
    </section>
  )
}
