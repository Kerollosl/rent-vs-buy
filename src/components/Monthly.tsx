import { useState } from 'react'
import type { YearResult } from '../lib/calculator'
import { money } from '../lib/format'
import { monthlyCosts } from '../lib/planning'
import LineChart from './LineChart'
import { useMediaQuery } from '../hooks'

const SIDES = { buy: 'buyer', rent: 'renter' }

/** Mortgage against rent, month by month, and where the difference goes. */
export default function Monthly({ years, stay, takeHome, upfront }: {
  /** Full projection including year 0. */
  years: YearResult[]
  stay: number
  /** Pay after tax a month; 0 when unknown. */
  takeHome: number
  /** What the buyer needs on day one, in words. */
  upfront: string
}) {
  const compact = useMediaQuery('(max-width: 640px)')
  const [picked, setPicked] = useState(1)
  const choices = [...new Set([1, 5, 10, 20, 30].filter((year) => year < stay).concat(stay))]
  const year = choices.includes(picked) ? picked : 1
  const costs = monthlyCosts(years[year])
  const { investor, invested } = costs
  const most = Math.max(costs.buyTotal, costs.rentTotal, invested, 1)
  const modeled = years.slice(1).map(monthlyCosts)
  const first = modeled[0].investor
  const swap = modeled.findIndex((month) => month.investor !== null && month.investor !== first) + 1

  return (
    <section className="monthly" aria-labelledby="monthly-title">
      <h2 id="monthly-title">Each month: mortgage or rent</h2>
      <p className="lead-line" aria-live="polite">
        {investor
          ? <>In year {year} the {SIDES[investor]} pays <b>{money.format(invested)} less a month</b> and invests it in stocks.</>
          : <>In year {year} both cost the same, so nobody invests a difference.</>}
      </p>
      <div className="chips" role="group" aria-label="Year">
        {choices.map((choice) => <button type="button" key={choice} aria-pressed={choice === year} onClick={() => setPicked(choice)}>Year {choice}</button>)}
      </div>
      <div className="month-sides">
        {([['buy', 'Buying', costs.buy, costs.buyTotal], ['rent', 'Renting', costs.rent, costs.rentTotal]] as const).map(([side, name, bills, total]) => (
          <div key={side}>
            <div className="month-total"><h3>{name}</h3><b>{money.format(total)}</b><span>a month{takeHome > 0 && `, ${Math.round((total / takeHome) * 100)}% of take-home pay`}</span></div>
            <div className={`month-bar ${side}`} aria-hidden="true">
              <i style={{ width: `${Math.max(0, total / most) * 100}%` }} />
              {investor === side && <em style={{ width: `${(invested / most) * 100}%` }} />}
            </div>
            <dl className="ledger">
              {bills.map(([label, amount]) => <div key={label}><dt>{label}{label === 'Mortgage payment' && costs.principal >= 0.5 && <small>{money.format(costs.principal)} of it pays off the loan, so you keep it</small>}</dt><dd>{money.format(amount)}</dd></div>)}
              {investor === side && <div className="invested"><dt>Goes into stocks</dt><dd>{money.format(invested)}</dd></div>}
            </dl>
          </div>
        ))}
      </div>
      <h3 className="month-over">Monthly cost over time</h3>
      <p className="caption">
        {first === null ? '' : swap === 0
          ? `The ${SIDES[first]} pays less in every year.`
          : `The ${SIDES[first]} pays less until year ${swap}. From then on the ${SIDES[first === 'rent' ? 'buy' : 'rent']} pays less and invests the difference.`}
      </p>
      <LineChart
        height={compact ? 220 : 260} marked={stay}
        series={[{ label: 'Buying', color: 'var(--buy)', values: modeled.map((month) => month.buyTotal) }, { label: 'Renting', color: 'var(--rent)', dash: true, values: modeled.map((month) => month.rentTotal) }]}
      />
      <p className="caption">{upfront}</p>
    </section>
  )
}
