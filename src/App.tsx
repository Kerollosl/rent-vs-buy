import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bookmark, ChevronDown } from 'lucide-react'
import Budget, { EMPTY_BUDGET } from './components/Budget'
import FlipMap from './components/FlipMap'
import MoneyStage from './components/MoneyStage'
import Monthly from './components/Monthly'
import Numbers from './components/Numbers'
import OverTime from './components/OverTime'
import SavedDialog, { framed } from './components/SavedDialog'
import Tipping from './components/Tipping'
import { BASELINE_INPUTS, calculateScenario, type CalculatorInputs, type YearResult } from './lib/calculator'
import { compactMoney, leadPercent, money } from './lib/format'
import { CLOSE_CALL, deriveInsight, stayOutlook, staySentence, verdict } from './lib/insights'
import { monthlyCosts, planBudget, presentValue, type HouseholdBudget } from './lib/planning'
import { isPreset, readPresets, type Preset } from './lib/presets'
import {
  decodeLink, editInputs, MAX_STAY, readCurrent, readSaved, upfrontCash, withVisibleInitialInvestment, writeCurrent, writeSaved, type SavedScenario,
} from './lib/scenario'
import { tippingPoints } from './lib/tipping'
import { useAnimatedNumber } from './hooks'

interface Toast {
  message: string
  undo?: () => void
}

const TABLE: [string, keyof YearResult, boolean?][] = [
  ['Year', 'year', true], ['Home value', 'homeValue'], ['Loan left', 'mortgageBalance'], ['Equity after sale', 'realizableHomeEquity'], ['Buyer’s investments', 'ownerInvestmentPortfolio'],
  ['Buyer pays', 'ownerHousingCost'], ['Renter pays', 'renterHousingCost'], ['Buying', 'ownerNetWorth', true], ['Renting', 'renterNetWorth', true], ['Buying’s lead', 'netWorthDifference', true],
]

const tableText = (years: YearResult[], separator: string) =>
  [TABLE.map(([label]) => label).join(separator), ...years.map((year) => TABLE.map(([, key]) => Math.round(Number(year[key]))).join(separator))].join('\n')

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

const PRESETS = readPresets(window.rentVsBuyPresets)

function startingInputs(): { inputs: CalculatorInputs; badLink: boolean } {
  const hash = framed ? '' : window.location.hash.slice(1)
  const linked = hash ? decodeLink(hash) : null
  return { inputs: linked ?? readCurrent() ?? PRESETS[0]?.inputs ?? withVisibleInitialInvestment({ ...BASELINE_INPUTS }), badLink: Boolean(hash) && !linked }
}

/** A closed section whose contents are only calculated once it is opened. */
function Fold({ title, children }: { title: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="fold" onToggle={(event) => { if (event.target === event.currentTarget) setOpen(event.currentTarget.open) }}>
      <summary>{title}<ChevronDown size={20} aria-hidden="true" /></summary>
      {open && <div>{children()}</div>}
    </details>
  )
}

export default function App({ initialBudget = EMPTY_BUDGET }: { initialBudget?: HouseholdBudget }) {
  const [start] = useState(startingInputs)
  const [inputs, setInputs] = useState(start.inputs)
  const [budget, setBudget] = useState(() => (initialBudget.takeHome ? initialBudget : { ...initialBudget, takeHome: PRESETS.find((preset) => isPreset(preset, start.inputs))?.takeHome ?? 0 }))
  const [saved, setSaved] = useState<SavedScenario[]>(readSaved)
  const [savedOpen, setSavedOpen] = useState(false)
  const [toast, setToast] = useState<Toast | null>(start.badLink ? { message: 'That link didn’t work, so your last numbers are shown.' } : null)
  const [heroVisible, setHeroVisible] = useState(true)
  const heroRef = useRef<HTMLElement>(null)

  // Slower work follows a deferred copy so dragging a slider stays smooth.
  const settled = useDeferredValue(inputs)
  const stay = inputs.horizonYears
  const projection = useMemo(() => calculateScenario({ ...inputs, horizonYears: MAX_STAY }).years, [inputs])
  const result = useMemo(() => calculateScenario(inputs), [inputs])
  const points = useMemo(() => tippingPoints(settled), [settled])
  const settledWinner = useMemo(() => calculateScenario(settled).summary.winner, [settled])
  const final = result.years.at(-1)!
  const insight = deriveInsight(inputs, result, points.find((point) => point.key === 'stockReturnRate')?.flip ?? null)
  const outlook = stayOutlook(projection, stay)
  const { winner } = insight
  const headline = verdict(insight)
  const gap = useAnimatedNumber(insight.gap, 240)
  const percent = leadPercent(Math.max(final.ownerNetWorth, final.renterNetWorth), Math.min(final.ownerNetWorth, final.renterNetWorth))
  const { cashNeeded } = planBudget(result, EMPTY_BUDGET)

  useEffect(() => writeCurrent(inputs), [inputs])

  useEffect(() => { window.claude?.hot?.snapshot?.(() => ({ budget })) }, [budget])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toast.undo ? 6000 : 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!heroRef.current) return
    const observer = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting))
    observer.observe(heroRef.current)
    return () => observer.disconnect()
  }, [])

  const change = (key: keyof CalculatorInputs, value: number | undefined) => setInputs((current) => editInputs(current, key, value))
  const setStay = (years: number) => change('horizonYears', years)

  const load = (next: CalculatorInputs, message: string) => {
    const before = inputs
    setInputs(next)
    setSavedOpen(false)
    setToast({ message, undo: () => { setInputs(before); setToast(null) } })
  }

  const loadPreset = (preset: Preset) => {
    const before = { inputs, budget }
    setInputs(preset.inputs)
    setBudget({ ...budget, takeHome: preset.takeHome })
    setSavedOpen(false)
    // Moving between setups needs no undo. Leaving your own edits does.
    if (PRESETS.some((known) => isPreset(known, before.inputs))) return
    setToast({ message: `${preset.name} opened`, undo: () => { setInputs(before.inputs); setBudget(before.budget); setToast(null) } })
  }

  const store = (next: SavedScenario[], message: Toast) => {
    try {
      writeSaved(next)
      setSaved(next)
      setToast(message)
    } catch {
      setToast({ message: 'This browser blocked saving. Use Copy setup to keep it.' })
    }
  }

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setToast({ message: done })
    } catch {
      setToast({ message: 'Copying was blocked by this browser.' })
    }
  }

  const notice = toast && (
    <div className="toast" role="status">
      <span>{toast.message}</span>
      {toast.undo && <button type="button" onClick={toast.undo}>Undo</button>}
    </div>
  )

  return (
    <>
      <div className={`mini ${winner} ${heroVisible ? '' : 'shown'}`} aria-hidden="true">
        <b>{headline}</b><span>{winner === 'tie' ? '' : `+${compactMoney.format(insight.gap)}${percent ? ` (${percent})` : ''} · `}{stay} {stay === 1 ? 'yr' : 'yrs'}</span>
      </div>

      <section className="hero" ref={heroRef} aria-labelledby="verdict">
        <MoneyStage
          years={projection} stay={stay} winner={winner} onStay={setStay}
          side={<Numbers inputs={inputs} firstYear={monthlyCosts(projection[1])} onChange={change} onReset={() => load(withVisibleInitialInvestment({ ...BASELINE_INPUTS, horizonYears: stay }), 'Numbers reset')} />}
        >
          <header>
            <span className={PRESETS.length ? 'title beside' : 'title'}>Rent vs Buy</span>
            {PRESETS.length > 0 && (
              <div className="presets" role="group" aria-label="Your setups">
                {PRESETS.map((preset) => <button type="button" key={preset.name} aria-pressed={isPreset(preset, inputs)} onClick={() => loadPreset(preset)}>{preset.name}</button>)}
              </div>
            )}
            <button type="button" onClick={() => setSavedOpen(true)}><Bookmark size={18} aria-hidden="true" /><span>Saved{saved.length > 0 && ` (${saved.length})`}</span></button>
          </header>
          <h1 id="verdict">{headline}</h1>
          <p className="gap">
            {winner === 'tie'
              ? <>Both leave you with the same amount after {stay} {stay === 1 ? 'year' : 'years'}.</>
              : <>You’d have <b>{money.format(gap)}{percent && ` (${percent})`}</b> more after {stay} {stay === 1 ? 'year' : 'years'}<span className="today">, or about {compactMoney.format(presentValue(insight.gap, stay, inputs.inflationRate ?? 0))} in today’s money</span>.</>}
          </p>
          <p className="flip">{staySentence(winner, outlook, MAX_STAY)}</p>
        </MoneyStage>
      </section>

      <main className="wrap page">
        <Monthly
          years={projection} stay={stay} takeHome={budget.takeHome}
          upfront={`To buy you also need ${money.format(cashNeeded)} up front for the down payment and closing costs${inputs.renovationCosts ? ', plus renovation' : ''}.${Math.abs((inputs.renterInitialInvestment ?? 0) - upfrontCash(inputs)) < 1 ? ' The renter invests that on day one instead.' : ''}`}
        />

        <Tipping points={points} winner={settledWinner} />

        <section className="more" aria-labelledby="more-title">
          <h2 id="more-title">Look closer</h2>
          <Fold title="Charts over time">{() => <OverTime years={projection} stay={stay} />}</Fold>
          <Fold title="If stocks and home prices both change">{() => <FlipMap inputs={settled} />}</Fold>
          <Fold title="Can I afford it each month?">{() => <Budget result={result} budget={budget} onBudget={setBudget} />}</Fold>
          <Fold title="What’s in each total">{() => (
            <div className="breakdown">
              {([
                ['Buying', [
                  ['Home value', final.homeValue], ['Loan left', 0 - final.mortgageBalance], ['Cost to sell', 0 - final.sellingCosts], ['Investments', final.ownerInvestmentPortfolio],
                ], final.ownerNetWorth, [
                  ['Interest', final.cumulativeInterestPaid], ['Property tax', final.cumulativePropertyTaxes], ['Maintenance', final.cumulativeMaintenance], ['Loan payment a month', result.summary.mortgagePaymentMonthly],
                ]],
                ['Renting', [
                  ['Money put in', final.cumulativeRenterInvestmentContributions + result.summary.initialRenterInvestment], ['Growth', final.renterInvestmentGains],
                ], final.renterNetWorth, [
                  ['Rent', final.cumulativeRentPaid], ['Rent a month, final year', final.rent / 12],
                ]],
              ] as [string, [string, number][], number, [string, number][]][]).map(([title, parts, total, paid]) => (
                <dl className="ledger" key={title}>
                  <h3>{title} after {stay} {stay === 1 ? 'year' : 'years'}</h3>
                  {parts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money.format(value)}</dd></div>)}
                  <div className="sum"><dt>Total</dt><dd>{money.format(total)}</dd></div>
                  <h4>Paid along the way</h4>
                  {paid.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money.format(value)}</dd></div>)}
                </dl>
              ))}
            </div>
          )}</Fold>
          <Fold title="Year-by-year table">{() => (
            <>
              <div className="row">
                <button type="button" className="button" onClick={() => copy(tableText(projection, '\t'), 'Table copied. Paste it into a spreadsheet.')}>Copy for a spreadsheet</button>
                {!framed && <button type="button" className="button" onClick={() => download('rent-vs-buy.csv', tableText(projection, ','))}>Download CSV</button>}
              </div>
              <div className="scroll"><table>
                <thead><tr>{TABLE.map(([label, key, main]) => <th key={key} scope="col" className={main ? '' : 'wide'}>{label}</th>)}</tr></thead>
                <tbody>
                  {projection.slice(1).map((year) => (
                    <tr key={year.year} className={year.year === stay ? 'chosen' : ''}>
                      {TABLE.map(([, key, main], index) => index === 0
                        ? <th key={key} scope="row">{year.year}</th>
                        : <td key={key} className={main ? '' : 'wide'}>{money.format(Number(year[key]))}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <p className="caption only-narrow">Copying includes every column.</p>
            </>
          )}</Fold>
          <Fold title="How it works">{() => (
            <div className="prose">
              <p><b>Fair comparison.</b> Both sides start with the same cash. Whoever pays less for housing in a year invests the difference.</p>
              <p><b>What counts.</b> Buying counts the home’s value minus the loan, selling costs and any tax on the gain, plus investments. Renting counts investments.</p>
              <p><b>“Barely” means</b> a lead under {CLOSE_CALL.relativeGap * 100}%, or one that flips if stocks return about {CLOSE_CALL.returnMargin * 100} point more or less.</p>
              <p><b>Limits.</b> Growth is steady every year, with no market swings. Tax benefits are rough estimates and refinancing fees aren’t included.</p>
              <p><b>Privacy.</b> Your numbers stay in this browser. The monthly budget isn’t saved at all.</p>
            </div>
          )}</Fold>
        </section>
      </main>

      <SavedDialog
        open={savedOpen} inputs={inputs} saved={saved} presets={PRESETS} onPreset={loadPreset} onClose={() => setSavedOpen(false)}
        onSave={(name) => store([{ id: crypto.randomUUID(), name, inputs: { ...inputs }, savedAt: new Date().toISOString() }, ...saved], { message: `${name} saved` })}
        onDelete={(scenario) => {
          const before = saved
          store(saved.filter((item) => item.id !== scenario.id), { message: `${scenario.name} deleted`, undo: () => store(before, { message: `${scenario.name} restored` }) })
        }}
        onLoad={(next, name) => load(next, `${name} opened`)}
        onCopy={copy}
        notice={notice}
      />

      {!savedOpen && notice}
    </>
  )
}
