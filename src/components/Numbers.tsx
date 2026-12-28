import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import type { CalculatorInputs } from '../lib/calculator'
import { FIELD_GROUPS, type FieldGroup, type FieldSpec, type MainField } from '../lib/fieldSpecs'
import { formatPercent, money } from '../lib/format'
import { downPaymentOf, renterCashIsLinked, upfrontCash } from '../lib/scenario'
import type { MonthlyCosts } from '../lib/planning'
import NumberInput from './NumberInput'

type Change = (key: keyof CalculatorInputs, value: number | undefined) => void

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const toField = (value: number, format: FieldSpec['format']) => (format === 'percent' ? Number((value * 100).toFixed(2)) : value)
const fromField = (value: number, format: FieldSpec['format']) => (format === 'percent' ? value / 100 : format === 'number' ? Math.round(value) : value)

function Unit({ prefix, suffix, children }: { prefix?: string; suffix?: string; children: React.ReactNode }) {
  return (
    <span className="unit">
      {prefix && <span aria-hidden="true">{prefix}</span>}
      {children}
      {suffix && <span aria-hidden="true">{suffix}</span>}
    </span>
  )
}

function Slider({ label, value, min, max, step, onValue }: { label: string; value: number; min: number; max: number; step: number; onValue: (value: number) => void }) {
  const share = max > min ? clamp((value - min) / (max - min), 0, 1) : 0
  return (
    <input
      type="range" className="range" aria-label={`${label} slider`}
      min={min} max={max} step={step} value={clamp(value, min, max)}
      style={{ '--share': share } as CSSProperties}
      onChange={(event) => onValue(Number(event.target.value))}
    />
  )
}

function Field({ spec, inputs, onChange, slider = false, children }: { spec: FieldSpec; inputs: CalculatorInputs; onChange: Change; slider?: boolean; children?: React.ReactNode }) {
  const id = useId()
  const shape = {
    value: toField(Number(inputs[spec.key] ?? 0), spec.format),
    min: toField(spec.min, spec.format),
    max: toField(spec.max, spec.format),
    step: toField(spec.step, spec.format),
    onValue: (value: number) => onChange(spec.key, fromField(value, spec.format)),
  }
  return (
    <div className="field">
      <span className="name">
        <label htmlFor={id}>{spec.label}</label>
        {spec.help && <small id={`${id}-help`}>{spec.help}</small>}
      </span>
      <Unit prefix={spec.format === 'currency' ? '$' : undefined} suffix={spec.format === 'percent' ? '%' : undefined}>
        <NumberInput id={id} aria-describedby={spec.help ? `${id}-help` : undefined} {...shape} />
      </Unit>
      {children}
      {slider && <Slider label={spec.label} {...shape} />}
    </div>
  )
}

function DownPayment({ inputs, onChange }: { inputs: CalculatorInputs; onChange: Change }) {
  const id = useId()
  const cash = downPaymentOf(inputs)
  const set = (value: number) => onChange('downPayment', value)
  return (
    <div className="field">
      <label htmlFor={id}>Down payment</label>
      <span className="pair">
        <Unit suffix="%">
          <NumberInput
            aria-label="Down payment as a percent of the price"
            value={inputs.homePrice ? Number(((cash / inputs.homePrice) * 100).toFixed(1)) : 0} min={0} max={100} step={1}
            onValue={(value) => set((inputs.homePrice * value) / 100)}
          />
        </Unit>
        <Unit prefix="$"><NumberInput id={id} value={Math.round(cash)} min={0} max={inputs.homePrice} step={5000} onValue={set} /></Unit>
      </span>
      <Slider label="Down payment" value={cash} min={0} max={inputs.homePrice} step={5000} onValue={set} />
    </div>
  )
}

function Maintenance({ inputs, onChange }: { inputs: CalculatorInputs; onChange: Change }) {
  const id = useId()
  const fixed = inputs.maintenanceAnnual !== undefined
  return (
    <div className="field">
      <label htmlFor={id}>Maintenance</label>
      <span className="pair">
        <select
          className="select" aria-label="Maintenance unit" value={fixed ? 'fixed' : 'rate'}
          onChange={(event) => onChange('maintenanceAnnual', event.target.value === 'fixed' ? Math.round(inputs.homePrice * inputs.maintenanceRate) : undefined)}
        >
          <option value="rate">% of value</option>
          <option value="fixed">$ a year</option>
        </select>
        {fixed
          ? <Unit prefix="$"><NumberInput id={id} value={inputs.maintenanceAnnual!} min={0} max={100000} step={500} onValue={(value) => onChange('maintenanceAnnual', value)} /></Unit>
          : <Unit suffix="%"><NumberInput id={id} value={toField(inputs.maintenanceRate, 'percent')} min={0} max={5} step={0.1} onValue={(value) => onChange('maintenanceRate', value / 100)} /></Unit>}
      </span>
    </div>
  )
}

function LoanTerm({ inputs, onChange }: { inputs: CalculatorInputs; onChange: Change }) {
  const id = useId()
  const terms = [...new Set([10, 15, 20, 30, 40, inputs.mortgageTermYears])].sort((a, b) => a - b)
  return (
    <div className="field">
      <label htmlFor={id}>Loan length</label>
      <select id={id} className="select" value={inputs.mortgageTermYears} onChange={(event) => onChange('mortgageTermYears', Number(event.target.value))}>
        {terms.map((years) => <option key={years} value={years}>{years} years</option>)}
      </select>
    </div>
  )
}

/** What sums a group up, shown on its tab: the first-year cost of each side, so mortgage and rent sit next to each other. */
const gist = (id: FieldGroup['id'], inputs: CalculatorInputs, firstYear: MonthlyCosts) => ({
  buy: `${money.format(firstYear.buyTotal)}/mo`,
  rent: `${money.format(firstYear.rentTotal)}/mo`,
  both: `${formatPercent(inputs.stockReturnRate).replace('.0%', '%')} stocks`,
})[id]

export default function Numbers({ inputs, firstYear, onChange, onReset }: { inputs: CalculatorInputs; firstYear: MonthlyCosts; onChange: Change; onReset: () => void }) {
  const [open, setOpen] = useState<FieldGroup['id']>('buy')
  const tabs = useRef<HTMLDivElement>(null)
  const id = useId()

  const onTabKey = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (FIELD_GROUPS.findIndex((group) => group.id === open) + step + FIELD_GROUPS.length) % FIELD_GROUPS.length
    setOpen(FIELD_GROUPS[next].id)
    tabs.current?.querySelectorAll('button')[next].focus()
  }

  const control = (field: MainField) => {
    if (field === 'downPayment') return <DownPayment key={field} inputs={inputs} onChange={onChange} />
    if (field === 'mortgageTermYears') return <LoanTerm key={field} inputs={inputs} onChange={onChange} />
    if (field === 'maintenance') return <Maintenance key={field} inputs={inputs} onChange={onChange} />
    return (
      <Field key={field.key} spec={field} inputs={inputs} onChange={onChange} slider={field.slider}>
        {field.key === 'renterInitialInvestment' && !renterCashIsLinked(inputs) && (
          <button type="button" className="text-button" onClick={() => onChange('renterInitialInvestment', upfrontCash(inputs))}>Match the buyer’s up-front cash</button>
        )}
      </Field>
    )
  }

  return (
    <section className="numbers" id="numbers" aria-labelledby="numbers-title">
      <header>
        <h2 id="numbers-title">Your numbers</h2>
        <button type="button" className="text-button" onClick={onReset}>Reset</button>
      </header>
      <div className="tabs" role="tablist" aria-labelledby="numbers-title" ref={tabs} onKeyDown={onTabKey}>
        {FIELD_GROUPS.map((group) => (
          <button
            key={group.id} type="button" role="tab" className={group.id} id={`${id}-${group.id}`} aria-controls={`${id}-${group.id}-panel`}
            aria-selected={group.id === open} tabIndex={group.id === open ? 0 : -1} onClick={() => setOpen(group.id)}
          >
            <b>{group.title}</b><small>{gist(group.id, inputs, firstYear)}</small>
          </button>
        ))}
      </div>
      {firstYear.investor && <p className="invests">The {firstYear.investor === 'rent' ? 'renter' : 'buyer'} saves <b>{money.format(firstYear.invested)}</b> a month and invests it.</p>}
      {FIELD_GROUPS.map((group) => (
        <div key={group.id} role="tabpanel" id={`${id}-${group.id}-panel`} aria-labelledby={`${id}-${group.id}`} hidden={group.id !== open}>
          <div className="main-fields">{group.main.map(control)}</div>
          <details className="group">
            <summary>Fine-tune<ChevronDown size={18} aria-hidden="true" /></summary>
            <div>{group.fine.map(control)}</div>
          </details>
        </div>
      ))}
    </section>
  )
}
