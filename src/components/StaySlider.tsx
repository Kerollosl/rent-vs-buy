import type { CSSProperties } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { YearResult } from '../lib/calculator'

const names = { buy: 'Buying wins', rent: 'Renting wins', tie: 'Even' }
const TICKS = [1, 10, 20, 30, 40]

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

/** Length of stay. The track itself shows which side wins in each year. */
export default function StaySlider({ years, stay, onStay }: {
  /** Full projection including year 0. */
  years: YearResult[]
  stay: number
  onStay: (years: number) => void
}) {
  const last = years.length - 1
  const share = (year: number) => (year - 1) / (last - 1)
  return (
    <div className="stay">
      <div className="stay-head">
        <label htmlFor="stay">How long will you stay?</label>
        <div className="stepper">
          <button type="button" aria-label="One year less" disabled={stay <= 1} onClick={() => onStay(stay - 1)}><Minus size={18} aria-hidden="true" /></button>
          <output htmlFor="stay">{stay} {stay === 1 ? 'year' : 'years'}</output>
          <button type="button" aria-label="One year more" disabled={stay >= last} onClick={() => onStay(stay + 1)}><Plus size={18} aria-hidden="true" /></button>
        </div>
      </div>
      <div className="stay-track">
        <div className="stay-zones" aria-hidden="true">
          {stretches(years.slice(1)).map(({ winner, from, to }) => {
            // A zone changes hands halfway between the two years on either side.
            const start = from === 1 ? 0 : share(from - 0.5)
            const end = to === last ? 1 : share(to + 0.5)
            return <span key={from} className={winner} style={{ '--from': start, '--to': end, '--first': from === 1 ? 0 : 1, '--last': to === last ? 0 : 1 } as CSSProperties}><b>{names[winner]}</b></span>
          })}
        </div>
        <input
          id="stay" type="range" min={1} max={last} step={1} value={stay}
          aria-valuetext={`${stay} ${stay === 1 ? 'year' : 'years'}, ${names[years[stay].winner].toLowerCase()}`}
          onChange={(event) => onStay(Number(event.target.value))}
        />
      </div>
      <div className="stay-ticks" aria-hidden="true">{TICKS.map((year) => <span key={year} style={{ '--at': share(year) } as CSSProperties}>{year}</span>)}</div>
      <p className="stacks">Each stack is what you’d have by then: investments, plus the home if you sold it.</p>
    </div>
  )
}
