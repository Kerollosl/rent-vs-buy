import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  BookmarkPlus, ChartLine, Download, FileSpreadsheet, Gauge, Home, Moon, Share2,
  SlidersHorizontal, Sun, Trash2, Upload, Wallet, X, Bookmark,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Affordability from './PlanningTools'
import AssumptionFolio, { type DownPaymentMode, type FolioTab, type MaintenanceMode } from './components/Fields'
import WealthPath from './components/WealthPath'
import FlipMap from './components/FlipMap'
import StressTest from './components/StressTest'
import {
  BASELINE_INPUTS,
  calculateScenario,
  findBreakEvenStockReturn,
  type CalculatorInputs,
} from './lib/calculator'
import { PRESETS, HORIZONS } from './lib/fieldSpecs'
import { compactMoney, formatPercent, money } from './lib/format'
import { stressScenarios } from './lib/planning'
import { CLOSE_CALL, deriveInsight, flipSentence, verdictHeadline } from './lib/insights'
import { useAnimatedNumber, useMediaQuery, usePrefersReducedMotion, useScrollSpy } from './hooks'

interface SavedScenario {
  id: string
  name: string
  inputs: CalculatorInputs
  savedAt: string
}

interface Toast {
  message: string
  action?: { label: string; run: () => void }
}

const SECTIONS: Array<{ id: string; label: string; short: string; Icon: LucideIcon }> = [
  { id: 'overview', label: 'Your result', short: 'Result', Icon: Gauge },
  { id: 'explore', label: 'Explore the numbers', short: 'Explore', Icon: ChartLine },
  { id: 'afford', label: 'Monthly budget', short: 'Budget', Icon: Wallet },
  { id: 'saved', label: 'Saved scenarios', short: 'Saved', Icon: Bookmark },
]

function csvForYears(years: ReturnType<typeof calculateScenario>['years']): string {
  const columns: Array<[string, keyof (typeof years)[number]]> = [
    ['Year', 'year'], ['Home Value', 'homeValue'], ['Mortgage Balance', 'mortgageBalance'], ['Home Equity After Sale', 'realizableHomeEquity'], ['Owner Portfolio', 'ownerInvestmentPortfolio'], ['Owner Net Worth', 'ownerNetWorth'], ['Annual Owner Cost', 'ownerHousingCost'], ['Annual Rent', 'rent'], ['Renter Contributions', 'renterInvestmentContributions'], ['Renter Portfolio', 'renterInvestmentPortfolio'], ['Renter Net Worth', 'renterNetWorth'], ['Buy Minus Rent', 'netWorthDifference'],
  ]
  return [columns.map(([label]) => label).join(','), ...years.map((year) => columns.map(([, key]) => year[key]).join(','))].join('\n')
}

function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function withVisibleInitialInvestment(value: CalculatorInputs): CalculatorInputs {
  if (value.renterInitialInvestment !== undefined) return value
  const downPayment = value.downPayment ?? value.homePrice * (value.downPaymentPercent ?? 0.2)
  return { ...value, renterInitialInvestment: downPayment + value.buyerClosingCosts }
}

function sanitizeInputs(value: unknown): CalculatorInputs | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const allowed = new Set(Object.keys(BASELINE_INPUTS))
  const candidate: CalculatorInputs = { ...BASELINE_INPUTS }
  for (const [key, raw] of Object.entries(value)) {
    if (!allowed.has(key)) continue
    if (typeof raw !== 'number' || !Number.isFinite(raw) || Math.abs(raw) > 100_000_000) return null
    if (/Rate|Volatility|Drag|Percent/.test(key) && (raw < -0.5 || raw > 1)) return null
    Object.assign(candidate, { [key]: raw })
  }
  if (!Number.isInteger(candidate.horizonYears) || candidate.horizonYears < 1 || candidate.horizonYears > 40) return null
  if (!Number.isInteger(candidate.mortgageTermYears) || candidate.mortgageTermYears < 1 || candidate.mortgageTermYears > 50) return null
  if (candidate.homePrice < 0 || candidate.homePrice > 10_000_000 || candidate.initialMonthlyRent < 0 || candidate.initialMonthlyRent > 50_000) return null
  if (candidate.mortgageInterestRate < 0 || candidate.mortgageInterestRate > 0.5 || candidate.stockReturnRate < -0.5 || candidate.stockReturnRate > 0.5 || candidate.homeAppreciationRate < -0.5 || candidate.homeAppreciationRate > 0.5) return null
  try {
    calculateScenario(candidate)
    return withVisibleInitialInvestment(candidate)
  } catch {
    return null
  }
}

function readHashScenario(): { inputs: CalculatorInputs; error: string } {
  const hash = window.location.hash.slice(1)
  if (!hash) return { inputs: withVisibleInitialInvestment({ ...BASELINE_INPUTS }), error: '' }
  try {
    const inputs = sanitizeInputs(JSON.parse(decodeURIComponent(atob(hash))))
    if (!inputs) throw new Error('Invalid scenario')
    return { inputs, error: '' }
  } catch {
    return { inputs: withVisibleInitialInvestment({ ...BASELINE_INPUTS }), error: 'Shared scenario was invalid. Baseline loaded instead.' }
  }
}

function readSavedScenarios(): SavedScenario[] {
  try {
    const raw = JSON.parse(localStorage.getItem('rent-vs-buy-scenarios') ?? localStorage.getItem('equity-fold-scenarios') ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw.slice(0, 100).flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const record = item as Partial<SavedScenario>
      const inputs = sanitizeInputs(record.inputs)
      if (typeof record.id !== 'string' || typeof record.name !== 'string' || typeof record.savedAt !== 'string' || !inputs) return []
      return [{ id: record.id, name: record.name, savedAt: record.savedAt, inputs }]
    })
  } catch {
    return []
  }
}

function readTheme(): 'light' | 'dark' {
  try {
    const stored = localStorage.getItem('rent-vs-buy-theme') ?? localStorage.getItem('equity-fold-theme')
    if (stored === 'dark' || stored === 'light') return stored
  } catch { /* fall through to the system preference */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function Money({ value }: { value: number }) {
  return <>{money.format(useAnimatedNumber(value))}</>
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span className="metric-label">{label}</span>
      <span className="metric-value">{value}</span>
    </div>
  )
}

export default function App() {
  const initialHash = useMemo(readHashScenario, [])
  const [inputs, setInputs] = useState<CalculatorInputs>(initialHash.inputs)
  const [folioTab, setFolioTab] = useState<FolioTab>('basics')
  const [downPaymentMode, setDownPaymentMode] = useState<DownPaymentMode>('dollars')
  const [maintenanceMode, setMaintenanceMode] = useState<MaintenanceMode>('rate')
  const [includeClosingCash, setIncludeClosingCash] = useState(true)
  const [selectedYear, setSelectedYear] = useState(inputs.horizonYears)
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme)
  const [toast, setToast] = useState<Toast | null>(initialHash.error ? { message: initialHash.error } : null)
  const [scenarioName, setScenarioName] = useState('My scenario')
  const [saved, setSaved] = useState<SavedScenario[]>(readSavedScenarios)
  const [compareA, setCompareA] = useState('current')
  const [compareB, setCompareB] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const narrow = useMediaQuery('(max-width: 980px)')
  const reduced = usePrefersReducedMotion()
  const sheetRef = useRef<HTMLDialogElement>(null)
  const editButtonRef = useRef<HTMLButtonElement>(null)

  // Heavy projections run on a deferred copy so slider drags stay responsive.
  const deferredInputs = useDeferredValue(inputs)
  const result = useMemo(() => calculateScenario(deferredInputs), [deferredInputs])
  const final = result.years.at(-1)!
  const variants = useMemo(() => stressScenarios(deferredInputs), [deferredInputs])
  const breakEven = useMemo(() => findBreakEvenStockReturn(deferredInputs, { minRate: 0, maxRate: 0.2, dollarTolerance: 50 }), [deferredInputs])
  const winner = result.summary.winner
  const winnerLabel = winner === 'buy' ? 'Buying' : winner === 'rent' ? 'Renting' : 'Both strategies'
  const insight = useMemo(() => deriveInsight(deferredInputs, result, breakEven), [deferredInputs, result, breakEven])
  const headline = verdictHeadline(insight, (value) => compactMoney.format(value))
  const active = useScrollSpy(SECTIONS.map((section) => section.id))
  const buyDisplay = useAnimatedNumber(final.ownerNetWorth, 280)
  const rentDisplay = useAnimatedNumber(final.renterNetWorth, 280)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('rent-vs-buy-theme', theme) } catch { setToast({ message: 'Theme preference could not be saved in this browser.' }) }
  }, [theme])

  useEffect(() => {
    setSelectedYear((year) => Math.min(year, inputs.horizonYears))
  }, [inputs.horizonYears])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toast.action ? 6000 : 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const dialog = sheetRef.current
    if (!dialog) return
    if (sheetOpen && narrow && !dialog.open) {
      dialog.showModal()
      const scroll = dialog.querySelector<HTMLElement>('.sheet-scroll')
      if (scroll) {
        scroll.scrollTop = 0
        scroll.focus({ preventScroll: true })
      }
    }
    if ((!sheetOpen || !narrow) && dialog.open) dialog.close()
  }, [sheetOpen, narrow])

  const commitSaved = (next: SavedScenario[], successMessage?: string) => {
    try {
      localStorage.setItem('rent-vs-buy-scenarios', JSON.stringify(next))
      setSaved(next)
      if (successMessage) setToast({ message: successMessage })
    } catch {
      setToast({ message: 'This browser blocked local saving. Export the configuration instead.' })
    }
  }

  const updateInput = (key: keyof CalculatorInputs, value: number | undefined) => {
    if (key === 'renterInitialInvestment') setIncludeClosingCash(false)
    setInputs((current) => {
      const next = { ...current, [key]: value }
      if (key === 'homePrice' && Number(next.downPayment) > Number(value)) next.downPayment = Number(value)
      if (key === 'downPayment' && Number(value) > next.homePrice) next.downPayment = next.homePrice
      if (includeClosingCash && ['homePrice', 'downPayment', 'buyerClosingCosts'].includes(String(key))) {
        const downPayment = next.downPayment ?? next.homePrice * (next.downPaymentPercent ?? 0.2)
        next.renterInitialInvestment = downPayment + next.buyerClosingCosts
      }
      return next
    })
  }

  const updateClosingCash = (value: boolean) => {
    setIncludeClosingCash(value)
    setInputs((current) => {
      const downPayment = Number(current.downPayment ?? current.homePrice * (current.downPaymentPercent ?? 0.2))
      return { ...current, renterInitialInvestment: downPayment + (value ? current.buyerClosingCosts : 0) }
    })
  }

  const applyPreset = (name: string) => {
    const before = { inputs, includeClosingCash, year: selectedYear }
    setInputs(withVisibleInitialInvestment({ ...PRESETS[name] }))
    setIncludeClosingCash(true)
    setSelectedYear(PRESETS[name].horizonYears)
    setToast({
      message: `${name} loaded`,
      action: { label: 'Undo', run: () => { setInputs(before.inputs); setIncludeClosingCash(before.includeClosingCash); setSelectedYear(before.year); setToast({ message: 'Restored your assumptions' }) } },
    })
  }

  const saveScenario = () => {
    const scenario: SavedScenario = { id: crypto.randomUUID(), name: scenarioName.trim() || 'Untitled scenario', inputs: { ...inputs }, savedAt: new Date().toISOString() }
    commitSaved([scenario, ...saved], 'Scenario saved in this browser')
    setCompareB(scenario.id)
  }

  const copyScenario = async () => {
    try {
      const hash = btoa(encodeURIComponent(JSON.stringify(inputs)))
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#${hash}`)
      setToast({ message: 'Shareable link copied' })
    } catch {
      setToast({ message: 'Clipboard access failed. Export the configuration instead.' })
    }
  }

  const goTo = (id: string) => {
    const target = document.getElementById(id)
    if (!target) return
    if (target instanceof HTMLDetailsElement) target.open = true
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    const heading = target.querySelector<HTMLElement>('h1, h2') ?? target
    heading.setAttribute('tabindex', '-1')
    heading.focus({ preventScroll: true })
  }

  const scenarioById = (id: string): CalculatorInputs | null => (id === 'current' ? inputs : saved.find((item) => item.id === id)?.inputs ?? null)

  const comparison = useMemo(() => {
    const first = scenarioById(compareA)
    const second = scenarioById(compareB)
    if (!first || !second) return null
    const a = calculateScenario(first).years.at(-1)!
    const b = calculateScenario(second).years.at(-1)!
    if (first.horizonYears !== second.horizonYears) return { horizonMismatch: true, difference: 0, aBest: 0, bBest: 0, horizonA: first.horizonYears, horizonB: second.horizonYears }
    const aBest = Math.max(a.ownerNetWorth, a.renterNetWorth)
    const bBest = Math.max(b.ownerNetWorth, b.renterNetWorth)
    return { horizonMismatch: false, difference: aBest - bBest, aBest, bBest, horizonA: first.horizonYears, horizonB: second.horizonYears }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareA, compareB, inputs, saved])

  const ownerMetrics: Array<[string, string]> = [
    ['Home value', money.format(final.homeValue)],
    ['Mortgage left', money.format(final.mortgageBalance)],
    ['Equity after sale', money.format(final.realizableHomeEquity)],
    ['Buyer’s investments', money.format(final.ownerInvestmentPortfolio)],
    ['Interest paid', money.format(final.cumulativeInterestPaid)],
    ['Property taxes', money.format(final.cumulativePropertyTaxes)],
    ['Maintenance', money.format(final.cumulativeMaintenance)],
    ['Mortgage principal and interest per month', money.format(result.summary.mortgagePaymentMonthly)],
  ]
  const renterMetrics: Array<[string, string]> = [
    ['Renter’s investments', money.format(final.renterInvestmentPortfolio)],
    ['Rent paid', money.format(final.cumulativeRentPaid)],
    ['Contributions', money.format(final.cumulativeRenterInvestmentContributions + result.summary.initialRenterInvestment)],
    ['Investment gains', money.format(final.renterInvestmentGains)],
    ['Year-one rent', money.format(inputs.initialMonthlyRent * 12)],
    ['Rent in final year', money.format(final.rent)],
    ['Initial investment', money.format(result.summary.initialRenterInvestment)],
    ['Return after fees and tax', formatPercent(result.summary.effectiveStockReturnRate)],
  ]

  const folio = (
    <AssumptionFolio
      inputs={inputs} tab={folioTab} downPaymentMode={downPaymentMode} maintenanceMode={maintenanceMode} includeClosingCash={includeClosingCash}
      onTab={setFolioTab} onDownPaymentMode={setDownPaymentMode} onMaintenanceMode={setMaintenanceMode} onIncludeClosingCash={updateClosingCash}
      onChange={updateInput} onPreset={applyPreset}
    />
  )

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><Home size={19} /></span>
          <span className="brand-name">Rent vs Buy</span>
        </div>

        <nav className="nav" aria-label="Sections" style={{ '--active-tab': SECTIONS.findIndex(({ id }) => id === active) } as CSSProperties}>
          {SECTIONS.map(({ id, label, short, Icon }) => (
            <button type="button" key={id} className={active === id ? 'active' : ''} aria-current={active === id ? 'true' : undefined} onClick={() => goTo(id)}>
              <Icon size={18} aria-hidden="true" />
              <span className="nav-full">{label}</span>
              <span className="nav-short">{short}</span>
            </button>
          ))}
        </nav>

        <div className="top-actions">
          <button className="button ghost" type="button" aria-label="Share link" onClick={copyScenario}><Share2 size={16} aria-hidden="true" /><span>Share link</span></button>
          <button className="icon-button" type="button" title={`Use ${theme === 'light' ? 'dark' : 'light'} theme`} aria-label={`Use ${theme === 'light' ? 'dark' : 'light'} theme`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            {theme === 'light' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main className="dashboard">
        {!narrow && <aside className="aside" aria-label="Assumptions">{folio}</aside>}

        <div className="workspace">
          <section className="sheet verdict-sheet" id="overview" aria-labelledby="verdict-title" data-winner={winner} data-closeness={insight.closeness}>
            <h1 className="verdict-title" id="verdict-title">
              <span key={`${winner}-${insight.closeness}`}>{headline.lead}<em>{headline.emphasis}</em></span>
            </h1>
            <p className="verdict-flip">{flipSentence(insight)}</p>
            <div className="verdict-meta">
              <label className="horizon">
                <span>Years you’ll stay</span>
                <select className="select" value={inputs.horizonYears} onChange={(event) => {
                  const year = Number(event.target.value)
                  updateInput('horizonYears', year)
                  setSelectedYear(year)
                }}>
                  {HORIZONS.map((year) => <option key={year} value={year}>{year} {year === 1 ? 'year' : 'years'}</option>)}
                </select>
              </label>
              <p className="verdict-copy">Projected wealth after selling costs, with the cheaper option investing its monthly savings.</p>
            </div>

            {narrow && <button className="adjust-bar" type="button" ref={editButtonRef} aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>
              <SlidersHorizontal size={18} aria-hidden="true" />
              <span><b>Edit your numbers</b><small>{money.format(inputs.homePrice)} home · {money.format(inputs.initialMonthlyRent)}/mo rent</small></span>
            </button>}

            <dl className="key-row" aria-label="Key numbers">
              <div className="key-figure">
                <dt>Wealth gap at year {inputs.horizonYears}</dt>
                <dd><Money value={insight.gap} /></dd>
                <dd className="key-note">{winner === 'tie' ? 'Even' : `${winnerLabel} ahead${insight.gapShare === null ? '' : ` · ${formatPercent(insight.gapShare)} of ${winner === 'buy' ? 'renting' : 'buying'}’s total`}`}</dd>
              </div>
              <div className="key-figure">
                <dt>Break-even year</dt>
                <dd>{insight.leadYear === null ? 'None' : `Year ${insight.leadYear}`}</dd>
                <dd className="key-note">{winner === 'tie' ? 'No lasting lead' : insight.leadYear === null ? `${winnerLabel} leads from the start` : `${winnerLabel} leads from here on`}</dd>
              </div>
              <div className="key-figure">
                <dt>Break-even stock return</dt>
                <dd>{breakEven === null ? 'None' : formatPercent(breakEven)}</dd>
                <dd className="key-note">{breakEven === null ? 'None between 0% and 20%' : `You assumed ${formatPercent(inputs.stockReturnRate)}`}</dd>
              </div>
              <div className="key-figure">
                <dt>Monthly cost difference</dt>
                <dd><Money value={Math.abs(insight.monthlyCostGap)} /></dd>
                <dd className="key-note">{Math.abs(insight.monthlyCostGap) < 1 ? 'Same cost in year one' : `${insight.monthlyCostGap > 0 ? 'Buying' : 'Renting'} costs more in year one`}</dd>
              </div>
            </dl>

            <div className="strategy-grid">
              {([
                ['buy', 'If you buy', buyDisplay],
                ['rent', 'If you rent', rentDisplay],
              ] as const).map(([side, title, amount]) => (
                <div className={`strategy ${side} ${winner === side ? 'ahead' : ''}`} key={side}>
                  <p className="strategy-name"><span className={`swatch ${side} ${side === 'rent' ? 'dash' : ''}`} aria-hidden="true" />{title}</p>
                  <strong className="strategy-number">{money.format(amount)}</strong>
                  <p>{side === 'buy' ? 'Equity after sale + investments' : 'Investments'}{winner === side ? ' · ahead' : ''}</p>
                </div>
              ))}
            </div>
            <details className="outcome-detail">
              <summary>What goes into each total</summary>
              <div className="outcome-metrics">
                {([['Buying', ownerMetrics], ['Renting', renterMetrics]] as const).map(([title, metrics]) => (
                  <div key={title}>
                    <h3>{title}</h3>
                    <div className="metric-grid">{metrics.map(([label, value]) => <Metric key={label} label={label} value={value} />)}</div>
                  </div>
                ))}
              </div>
            </details>
          </section>

          <div id="explore" className="explore-section">
            <WealthPath result={result} selectedYear={selectedYear} onYear={setSelectedYear} leadYear={insight.leadYear} />
            <FlipMap inputs={inputs} />
            <StressTest inputs={deferredInputs} result={result} variants={variants} />
          </div>

          <Affordability result={result} />

          <details className="sheet disclosure table-sheet" id="table">
            <summary><h2 id="table-title">Year-by-year table</h2><span className="summary-note">Every figure behind the charts, one row per year.</span></summary>
            <div className="table-tools">
              <p className="note">Scroll sideways for more columns; the year stays pinned.</p>
              <button className="button" type="button" onClick={() => { try { downloadText('rent-vs-buy.csv', csvForYears(result.years), 'text/csv') } catch { setToast({ message: 'CSV export failed. Try another browser or export the scenario configuration.' }) } }}><FileSpreadsheet size={16} aria-hidden="true" />Export CSV</button>
            </div>
            <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="table-title">
              <table>
                <thead><tr><th scope="col">Year</th><th scope="col">Home value</th><th scope="col">Mortgage</th><th scope="col">Equity after sale</th><th scope="col">Buyer investments</th><th scope="col">Owner net worth</th><th scope="col">Buyer cash outlay</th><th scope="col">Annual rent</th><th scope="col">Renter contribution</th><th scope="col">Renter investments</th><th scope="col">Renter net worth</th><th scope="col">Buy − rent</th></tr></thead>
                <tbody>{result.years.map((year) => <tr key={year.year} className={year.year === selectedYear ? 'selected' : ''} aria-current={year.year === selectedYear ? 'true' : undefined}><th scope="row">{year.year}</th><td>{money.format(year.homeValue)}</td><td>{money.format(year.mortgageBalance)}</td><td>{money.format(year.realizableHomeEquity)}</td><td>{money.format(year.ownerInvestmentPortfolio)}</td><td>{money.format(year.ownerNetWorth)}</td><td>{money.format(year.ownerHousingCost)}</td><td>{money.format(year.rent)}</td><td>{money.format(year.renterInvestmentContributions)}</td><td>{money.format(year.renterInvestmentPortfolio)}</td><td>{money.format(year.renterNetWorth)}</td><td className={year.netWorthDifference >= 0 ? 'positive' : 'negative'}>{money.format(year.netWorthDifference)}</td></tr>)}</tbody>
              </table>
            </div>
          </details>

          <details className="sheet disclosure" id="method">
            <summary><h2>How the comparison works</h2><span className="summary-note">What counts as wealth, how fairness is kept, and what is saved.</span></summary>
            <div className="method">
              <p><b>Wealth.</b> The owner’s portfolio plus home equity after mortgage payoff, selling costs, and entered home-gains tax. The renter’s wealth is the investment portfolio. Principal payments build equity; they also use monthly cash.</p>
              <p><b>Fairness.</b> Both strategies receive the same base investment contributions. The cheaper housing strategy invests the annual cost difference at year-end. By default, renters invest the cash otherwise spent on a down payment and closing. Custom starting portfolios can create unequal starting wealth.</p>
              <p><b>What moves the answer.</b> Returns, rent increases, repairs, transaction costs, and how long you stay. Stress tests change one assumption at a time and do not assign probabilities. Tax benefits are manual estimates; refinancing uses the remaining original loan term and does not include refinance fees.</p>
              <p><b>Close calls.</b> The headline says “close call” when the lead is under {CLOSE_CALL.relativeGap * 100}% of the trailing strategy’s wealth, or when the break-even stock return is within {CLOSE_CALL.returnMargin * 100} percentage point of your assumption.</p>
              <p><b>Saving and sharing.</b> Saved scenarios live in this browser. Export a configuration to back it up and import it later. Scenario links contain housing and investment assumptions. The household budget stays in this tab, resets on reload, and is never included in scenario links or exports.</p>
            </div>
          </details>

          <section className="sheet saved-sheet" id="saved" aria-labelledby="scenario-title">
            <div className="saved-grid">
              <div>
                <header className="mini-head"><h2 id="scenario-title">Saved scenarios</h2><p>Kept only in this browser.</p></header>
                <div className="save-row">
                  <input className="input" value={scenarioName} onChange={(event) => setScenarioName(event.target.value)} aria-label="Scenario name" />
                  <button className="button primary" type="button" onClick={saveScenario}><BookmarkPlus size={16} aria-hidden="true" />Save</button>
                </div>
                <div className="scenario-list">
                  {saved.length === 0 && <p className="empty">Nothing saved yet. Name the current assumptions and save them to compare later.</p>}
                  {saved.map((scenario) => (
                    <div className="scenario-row" key={scenario.id}>
                      <div><strong>{scenario.name}</strong><span>{new Date(scenario.savedAt).toLocaleDateString()}</span></div>
                      <div className="row-actions">
                        <button className="button" type="button" onClick={() => { setInputs(scenario.inputs); setToast({ message: `${scenario.name} loaded` }) }}>Load</button>
                        <button className="icon-button" type="button" aria-label={`Delete ${scenario.name}`} onClick={() => {
                          const before = saved
                          commitSaved(saved.filter((item) => item.id !== scenario.id))
                          setToast({ message: `${scenario.name} deleted`, action: { label: 'Undo', run: () => commitSaved(before, `${scenario.name} restored`) } })
                        }}><Trash2 size={16} aria-hidden="true" /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="file-actions">
                  <label className="button file-button">
                    <Upload size={16} aria-hidden="true" />Import configuration
                    <input type="file" accept=".json,application/json" onChange={async (event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (!file) return
                      if (file.size > 100000) { setToast({ message: 'Configuration is too large. Choose a Rent vs Buy JSON export.' }); return }
                      try {
                        const raw = JSON.parse(await file.text())
                        if (!raw || typeof raw !== 'object' || !('homePrice' in raw) || !('horizonYears' in raw)) throw new Error('Invalid configuration')
                        const imported = sanitizeInputs(raw)
                        if (!imported) throw new Error('Invalid configuration')
                        setInputs(imported)
                        setScenarioName(file.name.replace(/\.json$/i, '').slice(0, 100))
                        setToast({ message: 'Configuration loaded. Save it to keep a copy in this browser.' })
                      } catch { setToast({ message: 'Could not import this file. Choose a valid Rent vs Buy JSON configuration.' }) }
                    }} />
                  </label>
                  <button className="button" type="button" onClick={() => { try { downloadText('rent-vs-buy-scenario.json', JSON.stringify(inputs, null, 2), 'application/json') } catch { setToast({ message: 'Export failed. Try another browser or copy the scenario link.' }) } }}><Download size={16} aria-hidden="true" />Export configuration</button>
                </div>
              </div>
              <div>
                <header className="mini-head"><h3 id="compare-title">Compare scenarios</h3><p>Best outcome in each scenario, buying or renting.</p></header>
                <div className="compare-selects">
                  <select className="select" aria-label="First scenario" value={compareA} onChange={(event) => setCompareA(event.target.value)}><option value="current">Current scenario</option>{saved.map((scenario) => <option value={scenario.id} key={scenario.id}>{scenario.name}</option>)}</select>
                  <select className="select" aria-label="Second scenario" value={compareB} onChange={(event) => setCompareB(event.target.value)}><option value="">Choose a saved scenario</option>{saved.map((scenario) => <option value={scenario.id} key={scenario.id}>{scenario.name}</option>)}</select>
                </div>
                <div className="compare-result" aria-live="polite">
                  {comparison?.horizonMismatch
                    ? <p className="note">These scenarios end at years {comparison.horizonA} and {comparison.horizonB}. Set the same number of years in both to compare final wealth.</p>
                    : comparison
                      ? <><span className="compare-label">Difference, first minus second</span><strong>{money.format(comparison.difference)}</strong><p className="note">{`Best outcomes at year ${comparison.horizonA}: ${money.format(comparison.aBest)} and ${money.format(comparison.bBest)}.`}</p></>
                      : <p className="note">{saved.length ? 'Choose a saved scenario to compare.' : 'Save a scenario first, then compare it with the current one.'}</p>}
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <dialog
        ref={sheetRef}
        className="sheet-dialog"
        aria-label="Assumptions"
        onClose={() => {
          setSheetOpen(false)
          editButtonRef.current?.focus({ preventScroll: true })
        }}
        onClick={(event) => { if (event.target === event.currentTarget) setSheetOpen(false) }}
      >
        {narrow && (
          <>
            <div className="sheet-grab" aria-hidden="true" />
            <div className="sheet-live">
              <span className={`adjust-live ${winner}`}>{winner === 'tie' ? 'Even' : `${winner === 'buy' ? 'Buying' : 'Renting'} ahead by ${compactMoney.format(result.summary.advantage)}`}</span>
              <button type="button" className="button primary" onClick={() => setSheetOpen(false)}><X size={16} aria-hidden="true" />Done</button>
            </div>
            <div className="sheet-scroll" tabIndex={-1} role="region" aria-label="Assumption controls">{folio}</div>
          </>
        )}
      </dialog>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.action && <button type="button" onClick={() => { toast.action?.run() }}>{toast.action.label}</button>}
        </div>
      )}
    </div>
  )
}
