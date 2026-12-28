import { useState } from 'react'
import type { YearResult } from '../lib/calculator'
import { useMediaQuery } from '../hooks'
import LineChart, { type Series } from './LineChart'

const BUY = 'var(--buy)'
const RENT = 'var(--rent)'
const THIRD = 'var(--third)'

type Line = Omit<Series, 'values'> & { key: keyof YearResult }

const VIEWS: { id: string; label: string; note: string; signed?: boolean; lines: Line[] }[] = [
  {
    id: 'totals', label: 'Total wealth', note: 'Investments, plus the home equity you’d keep after selling.',
    lines: [{ key: 'ownerNetWorth', label: 'Buying', color: BUY }, { key: 'renterNetWorth', label: 'Renting', color: RENT, dash: true }],
  },
  {
    id: 'lead', label: 'Lead', note: 'Above $0 buying is ahead. Below $0 renting is ahead.', signed: true,
    lines: [{ key: 'netWorthDifference', label: 'Lead', color: 'var(--ink)' }],
  },
  {
    id: 'assets', label: 'What you own', note: 'Buyers build equity and invest what they save. Renters only invest.',
    lines: [{ key: 'realizableHomeEquity', label: 'Equity', color: BUY }, { key: 'ownerInvestmentPortfolio', label: 'Buyer invests', color: THIRD }, { key: 'renterInvestmentPortfolio', label: 'Renter invests', color: RENT, dash: true }],
  },
  {
    id: 'yearly', label: 'Cost each year', note: 'Money you don’t get back: rent, or interest and other housing bills.',
    lines: [{ key: 'ownerUnrecoverableCost', label: 'Buying', color: BUY }, { key: 'renterHousingCost', label: 'Renting', color: RENT, dash: true }],
  },
  {
    id: 'spent', label: 'Cost so far', note: 'All costs up to that year. Buying includes closing costs and selling that year.',
    lines: [{ key: 'cumulativeOwnerUnrecoverableCost', label: 'Buying', color: BUY }, { key: 'cumulativeRenterHousingCost', label: 'Renting', color: RENT, dash: true }],
  },
  {
    id: 'loan', label: 'Loan payments', note: 'Principal pays down the loan. Interest is a cost.',
    lines: [{ key: 'principalPaid', label: 'Principal', color: THIRD }, { key: 'interestPaid', label: 'Interest', color: BUY }],
  },
]

export default function OverTime({ years, stay }: { years: YearResult[]; stay: number }) {
  const [id, setId] = useState('totals')
  const compact = useMediaQuery('(max-width: 640px)')
  const view = VIEWS.find((item) => item.id === id)!
  return (
    <>
      <div className="chips" role="group" aria-label="Chart">
        {VIEWS.map((item) => <button type="button" key={item.id} aria-pressed={item.id === id} onClick={() => setId(item.id)}>{item.label}</button>)}
      </div>
      <p>{view.note}</p>
      <LineChart
        height={compact ? 240 : 300} marked={stay} signed={view.signed}
        series={view.lines.map(({ key, ...line }) => ({ ...line, values: years.slice(1).map((year) => Number(year[key])) }))}
      />
      <p className="caption">Years from now. The line marks your {stay}-year stay.</p>
    </>
  )
}
