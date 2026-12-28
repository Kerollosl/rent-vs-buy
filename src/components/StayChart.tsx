import { Minus, Plus } from 'lucide-react'
import type { YearResult } from '../lib/calculator'
import type { StayOutlook } from '../lib/insights'
import { useMediaQuery } from '../hooks'
import LineChart, { type Plot } from './LineChart'

const GUTTER = 52
const EDGE = 12

/** Consecutive years won by the same side. */
function stretches(years: YearResult[]) {
  const found: { winner: YearResult['winner']; from: number; to: number }[] = []
  for (const { year, winner } of years) {
    const current = found.at(-1)
    if (current?.winner === winner) current.to = year
    else found.push({ winner, from: year, to: year })
  }
  return found
}

const names = { buy: 'Buying wins', rent: 'Renting wins', tie: 'Even' }
const shortNames = { buy: 'Buy', rent: 'Rent', tie: '' }

/** The answer for every length of stay, with the chosen stay marked. The slider lines up with the chart. */
export default function StayChart({ years, stay, outlook, onStay }: {
  /** Full projection including year 0. */
  years: YearResult[]
  stay: number
  outlook: StayOutlook
  onStay: (years: number) => void
}) {
  const compact = useMediaQuery('(max-width: 640px)')
  const modeled = years.slice(1)
  const last = modeled.length
  const zones = (plot: Plot) => {
    const parts = stretches(modeled)
    // A zone changes hands halfway between the two years on either side.
    const edge = (year: number) => (plot.x(year) + plot.x(year + 1)) / 2
    return parts.map(({ winner, from, to }) => {
      const x = from === 1 ? plot.left : edge(from - 1)
      const width = (to === last ? plot.right : edge(to)) - x
      const name = width > 104 ? names[winner] : width > 44 ? shortNames[winner] : ''
      return (
        <g key={from} className={`zone ${winner}`}>
          <rect className="wash" x={x} y={0} width={width} height={plot.bottom} />
          <rect className="strip" x={x} y={0} width={width} height={32} />
          {name && <text x={x + width / 2} y={21} textAnchor="middle">{name}</text>}
        </g>
      )
    })
  }

  return (
    <section className="stay" aria-labelledby="stay-title">
      <header>
        <h2 id="stay-title"><label htmlFor="stay">How long will you stay?</label></h2>
        <div className="stepper">
          <button type="button" aria-label="One year less" disabled={stay <= 1} onClick={() => onStay(stay - 1)}><Minus size={18} aria-hidden="true" /></button>
          <output htmlFor="stay">{stay} {stay === 1 ? 'year' : 'years'}</output>
          <button type="button" aria-label="One year more" disabled={stay >= last} onClick={() => onStay(stay + 1)}><Plus size={18} aria-hidden="true" /></button>
        </div>
      </header>
      <LineChart
        series={[{ label: 'Lead', color: 'var(--ink)', values: modeled.map((year) => year.netWorthDifference) }]}
        height={compact ? 230 : 300} top={48} gutter={GUTTER} endLabels={false} marked={stay} onPick={onStay} signed under={zones}
      />
      <input
        id="stay" type="range" className="range stay-range" min={1} max={last} step={1} value={stay}
        style={{ marginLeft: GUTTER - 14, width: `calc(100% - ${GUTTER + EDGE - 28}px)`, '--share': (stay - 1) / (last - 1) } as React.CSSProperties}
        aria-valuetext={`${stay} ${stay === 1 ? 'year' : 'years'}`}
        onChange={(event) => onStay(Number(event.target.value))}
      />
      <p className="caption">
        How far ahead you’d be if you sold in that year. Above $0 buying leads, below $0 renting leads.
        {outlook.since !== null && <span className="sr-only"> The lead last changes in year {outlook.since}.</span>}
      </p>
    </section>
  )
}
