import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Trash2, X } from 'lucide-react'
import { calculateScenario, type CalculatorInputs } from '../lib/calculator'
import { EXAMPLES } from '../lib/fieldSpecs'
import { compactMoney, labelMoney, leadPercent } from '../lib/format'
import type { Preset } from '../lib/presets'
import { encodeLink, parseScenario, withVisibleInitialInvestment, type SavedScenario } from '../lib/scenario'

/** Inside another page (such as an artifact) links to this address and downloads don't work. */
export const framed = window.self !== window.top

function Outcome({ inputs }: { inputs: CalculatorInputs }) {
  const { summary, years } = calculateScenario(inputs)
  const final = years.at(-1)!
  const percent = leadPercent(Math.max(final.ownerNetWorth, final.renterNetWorth), Math.min(final.ownerNetWorth, final.renterNetWorth))
  return (
    <span className="outcome">
      <b className={summary.winner}>{summary.winner === 'tie' ? 'Even' : `${summary.winner === 'buy' ? 'Buying' : 'Renting'} +${compactMoney.format(summary.advantage)}${percent ? ` (${percent})` : ''}`}</b>
      <small>{inputs.horizonYears} {inputs.horizonYears === 1 ? 'year' : 'years'} · {labelMoney.format(inputs.homePrice)} home · ends with {labelMoney.format(Math.max(final.ownerNetWorth, final.renterNetWorth))}</small>
    </span>
  )
}

export default function SavedDialog({ open, inputs, saved, presets, onPreset, onClose, onSave, onDelete, onLoad, onCopy, notice }: {
  open: boolean
  inputs: CalculatorInputs
  saved: SavedScenario[]
  presets: Preset[]
  onPreset: (preset: Preset) => void
  onClose: () => void
  onSave: (name: string) => void
  onDelete: (scenario: SavedScenario) => void
  onLoad: (inputs: CalculatorInputs, name: string) => void
  onCopy: (text: string, done: string) => void
  /** Shown in here while open, because the page behind a modal can't be clicked. */
  notice: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [pasted, setPasted] = useState('')
  const [problem, setProblem] = useState('')

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const save = () => {
    onSave(name.trim() || `Scenario ${saved.length + 1}`)
    setName('')
  }

  const bringIn = (text: string, label: string) => {
    const next = parseScenario(text)
    if (!next) { setProblem('That isn’t a Rent vs Buy setup. Copy one from this page and try again.'); return }
    setProblem('')
    setPasted('')
    onLoad(next, label)
  }

  return (
    <dialog ref={ref} className="saved" aria-labelledby="saved-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      {open && (
        <div>
          <header>
            <h2 id="saved-title">Saved scenarios</h2>
            <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={20} aria-hidden="true" /></button>
          </header>

          {/* Not a form: sandboxed frames block form submission. */}
          <div className="save">
            <input
              id="scenario-name" className="input" value={name} maxLength={100} placeholder="Name this scenario" aria-label="Scenario name" enterKeyHint="done"
              onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) save() }}
            />
            <button type="button" className="button primary" onClick={save}>Save</button>
          </div>

          <ul>
            <li className="current"><span><strong>On screen now</strong><Outcome inputs={inputs} /></span></li>
            {presets.map((preset) => (
              <li key={`preset-${preset.name}`}>
                <span><strong>{preset.name}</strong><Outcome inputs={preset.inputs} />{preset.note && <small className="note">{preset.note}</small>}</span>
                <button type="button" className="button" aria-label={`Open ${preset.name}`} onClick={() => onPreset(preset)}>Open</button>
              </li>
            ))}
            {saved.map((scenario) => (
              <li key={scenario.id}>
                <span><strong>{scenario.name}</strong><Outcome inputs={scenario.inputs} /></span>
                <button type="button" className="button" aria-label={`Open ${scenario.name}`} onClick={() => onLoad(scenario.inputs, scenario.name)}>Open</button>
                <button type="button" className="icon-button" aria-label={`Delete ${scenario.name}`} onClick={() => onDelete(scenario)}><Trash2 size={18} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
          {saved.length === 0 && <p className="empty">Save this one, change a few numbers, then save again to see them side by side.</p>}

          <details className="group">
            <summary>Examples<ChevronDown size={18} aria-hidden="true" /></summary>
            <ul>
              {Object.entries(EXAMPLES).map(([label, example]) => (
                <li key={label}>
                  <span><strong>{label}</strong><Outcome inputs={example} /></span>
                  <button type="button" className="button" aria-label={`Open ${label}`} onClick={() => onLoad(withVisibleInitialInvestment({ ...example }), label)}>Open</button>
                </li>
              ))}
            </ul>
          </details>

          <details className="group">
            <summary>Move to another device<ChevronDown size={18} aria-hidden="true" /></summary>
            <div className="move">
              <p>Scenarios are kept in this browser. Copy this one, then paste it here on the other device.</p>
              <div className="row">
                <button type="button" className="button" onClick={() => onCopy(JSON.stringify(inputs), 'Setup copied')}>Copy setup</button>
                {!framed && <button type="button" className="button" onClick={() => onCopy(`${window.location.origin}${window.location.pathname}#${encodeLink(inputs)}`, 'Link copied')}>Copy link</button>}
                <label className="button">Open a file
                  <input type="file" className="sr-only" accept=".json,application/json" onChange={async (event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) bringIn(file.size > 100000 ? '' : await file.text(), file.name.replace(/\.json$/i, ''))
                  }} />
                </label>
              </div>
              <textarea id="paste-setup" className="input" rows={3} value={pasted} placeholder="Paste a copied setup" aria-label="Paste a copied setup" onChange={(event) => { setPasted(event.target.value); setProblem('') }} />
              <button type="button" className="button" disabled={!pasted.trim()} onClick={() => bringIn(pasted, 'Pasted setup')}>Open pasted setup</button>
              {problem && <p role="alert" className="problem">{problem}</p>}
            </div>
          </details>
          {notice}
        </div>
      )}
    </dialog>
  )
}
