import { useId } from 'react'
import NumberInput from './NumberInput'
import type { CalculationResult } from '../lib/calculator'
import { planBudget, type HouseholdBudget } from '../lib/planning'
import { money } from '../lib/format'

export const EMPTY_BUDGET: HouseholdBudget = { takeHome: 0, livingCosts: 0, debtPayments: 0, liquidSavings: 0, reserveMonths: 6 }

const FIELDS: { key: keyof HouseholdBudget; label: string; max: number }[] = [
  { key: 'takeHome', label: 'Take-home pay a month', max: 1000000 },
  { key: 'livingCosts', label: 'Living costs a month', max: 1000000 },
  { key: 'debtPayments', label: 'Debt payments a month', max: 1000000 },
  { key: 'liquidSavings', label: 'Cash savings', max: 100000000 },
  { key: 'reserveMonths', label: 'Months of emergency savings', max: 60 },
]

/** Household budget check. The entries stay in memory: never stored, copied or put in a link. */
export default function Budget({ result, budget, onBudget }: { result: CalculationResult; budget: HouseholdBudget; onBudget: (budget: HouseholdBudget) => void }) {
  const id = useId()
  const plan = planBudget(result, budget)
  const left = (value: number) => (value < 0 ? `${money.format(-value)} short` : `${money.format(value)} left`)
  return (
    <div className="budget">
      <div>
        {FIELDS.map(({ key, label, max }) => (
          <div className="field" key={key}>
            <label htmlFor={`${id}-${key}`}>{label}</label>
            <span className="unit">
              {key !== 'reserveMonths' && <span aria-hidden="true">$</span>}
              <NumberInput
                id={`${id}-${key}`} value={budget[key]} min={0} max={max} step={key === 'reserveMonths' ? 1 : 100}
                blankZero={key !== 'reserveMonths'} placeholder="0" onValue={(value) => onBudget({ ...budget, [key]: value })}
              />
            </span>
          </div>
        ))}
        <p className="caption">Stays on this page only. It clears when you reload.</p>
      </div>
      {budget.takeHome > 0 ? (
        <dl className="ledger" aria-live="polite">
          <div><dt>If you buy, each month</dt><dd>{left(plan.ownerHeadroom)}</dd></div>
          <div><dt>If you rent, each month</dt><dd>{left(plan.renterHeadroom)}</dd></div>
          <div><dt>Cash after buying</dt><dd>{left(plan.remainingCash)}</dd></div>
          <div><dt>Emergency savings goal</dt><dd>{money.format(plan.reserveTarget)}</dd></div>
          <div className="sum"><dt>{plan.reserveGap > 0 ? 'More cash you’d need' : 'Your savings cover it'}</dt><dd>{money.format(plan.reserveGap)}</dd></div>
        </dl>
      ) : <p className="empty">Enter your take-home pay to see what each option leaves you every month.</p>}
      <p className="caption">First-year average, before any tax benefit and after planned investing. Moving costs and rental deposits aren’t included.</p>
    </div>
  )
}
