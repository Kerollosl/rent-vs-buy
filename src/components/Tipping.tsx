import type { TippingPoint } from '../lib/tipping'
import type { Winner } from '../lib/calculator'
import { formatPercent, money } from '../lib/format'

const show = (value: number, unit: TippingPoint['unit']) =>
  unit === 'money' ? money.format(value >= 20000 ? Math.round(value / 1000) * 1000 : Math.round(value / 10) * 10) : formatPercent(value)

/** Each assumption as a track: who wins along it, where you are, and where the answer changes. */
export default function Tipping({ points, winner }: { points: TippingPoint[]; winner: Winner }) {
  const other = winner === 'buy' ? 'Renting' : 'Buying'
  const steady = points.every((point) => point.flip === null)
  return (
    <section className="tipping" aria-labelledby="tipping-title">
      <header>
        <h2 id="tipping-title">What would change the answer</h2>
        <p>{steady ? `Nothing here on its own. ${winner === 'buy' ? 'Buying' : 'Renting'} wins across every range below.` : 'One change at a time, most sensitive first. The marker is you.'}</p>
      </header>
      <ul>
        {points.map(({ key, label, unit, low, high, current, segments, flip }) => {
          const at = (value: number) => ((value - low) / (high - low)) * 100
          return (
            <li key={key}>
              <span className="tip-label"><b>{label}</b> {unit === 'money' ? money.format(current) : formatPercent(current, 2).replace(/0%$/, '%')}</span>
              <span className="tip-track" aria-hidden="true">
                {segments.map((segment) => <i key={segment.from} className={segment.winner} style={{ left: `${at(segment.from)}%`, width: `${at(segment.to) - at(segment.from)}%` }} />)}
                <em style={{ left: `${at(current)}%` }} />
              </span>
              <span className="tip-flip">
                {flip === null
                  ? <>No flip from {show(low, unit)} to {show(high, unit)}</>
                  : winner === 'tie' ? <>Even at {show(flip, unit)}</> : <>{other} wins {flip > current ? 'above' : 'below'} <b>{show(flip, unit)}</b></>}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="key"><span><i className="buy" />Buying wins</span><span><i className="rent" />Renting wins</span></p>
    </section>
  )
}
