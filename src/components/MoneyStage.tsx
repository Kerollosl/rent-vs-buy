import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Winner, YearResult } from '../lib/calculator'
import { compactMoney, labelMoney, leadPercent } from '../lib/format'
import type { MoneyScene } from '../scene/moneyScene'
import { usePrefersReducedMotion } from '../hooks'
import StaySlider from './StaySlider'

/** Room above the taller building for its tag, which has three lines. */
const LEADER_TAG = 74

/** The 3D answer: each building stands on the money that choice leaves you with. Falls back to two bars without WebGL. */
export default function MoneyStage({ years, stay, winner, onStay, children, side }: {
  years: YearResult[]
  stay: number
  winner: Winner
  onStay: (years: number) => void
  /** The answer in words, shown over the top of the scene. */
  children: ReactNode
  /** The numbers panel, which covers the right of the scene on wide screens. */
  side: ReactNode
}) {
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const buyLabel = useRef<HTMLDivElement>(null)
  const rentLabel = useRef<HTMLDivElement>(null)
  const scene = useRef<MoneyScene | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'flat'>('loading')
  const still = usePrefersReducedMotion()

  const { ownerNetWorth: buy, renterNetWorth: rent, netWorthDifference } = years[stay]
  const percent = leadPercent(Math.max(buy, rent), Math.min(buy, rent))
  const largest = useMemo(() => Math.max(1, ...years.flatMap((year) => [year.ownerNetWorth, year.renterNetWorth])), [years])
  const totals = useRef({ buy, rent, largest })
  totals.current = { buy, rent, largest }

  useEffect(() => {
    let stopped = false
    let watcher: ResizeObserver | undefined
    const lost = () => setState('flat')
    const target = canvas.current!
    import('../scene/moneyScene')
      .then(async ({ createMoneyScene }) => {
        await document.fonts?.load('700 46px "Schibsted Grotesk Variable"').catch(() => undefined)
        if (stopped) return
        const made = createMoneyScene({ canvas: target, labels: { buy: buyLabel.current!, rent: rentLabel.current! }, still })
        scene.current = made
        target.addEventListener('webglcontextlost', lost)
        const fit = () => {
          const box = stage.current!.getBoundingClientRect()
          const beside = panel.current!.getBoundingClientRect()
          const covered = beside.top < box.bottom - 80 && beside.left > box.left + box.width / 2
          made.resize({
            top: words.current!.getBoundingClientRect().bottom - box.top + LEADER_TAG,
            bottom: box.bottom - controls.current!.getBoundingClientRect().top + 6,
            left: 0,
            right: covered ? box.right - beside.left : 0,
          })
        }
        fit()
        watcher = new ResizeObserver(fit)
        for (const element of [stage.current!, words.current!, controls.current!]) watcher.observe(element)
        made.update(totals.current)
        setState('ready')
      })
      .catch(() => { if (!stopped) setState('flat') })
    return () => {
      stopped = true
      watcher?.disconnect()
      target.removeEventListener('webglcontextlost', lost)
      scene.current?.dispose()
      scene.current = null
    }
  }, [still])

  useEffect(() => scene.current?.update({ buy, rent, largest }), [buy, rent, largest])

  return (
    <div className="desk">
      <div className={`stage ${state}`} ref={stage}>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="words" ref={words}>{children}</div>
        <dl className="tags">
          {([['buy', 'If you buy', buy, buyLabel], ['rent', 'If you rent', rent, rentLabel]] as const).map(([key, name, value, ref]) => (
            <div key={key} ref={ref} className={`tag ${key} ${winner === key ? 'ahead' : ''}`} style={state === 'flat' ? { height: `${20 + 80 * Math.max(0, value) / largest}%` } : undefined}>
              <dt>{name}</dt>
              <dd>{labelMoney.format(value)}</dd>
              {winner === key && <dd className="lead">+{compactMoney.format(Math.abs(netWorthDifference))}{percent && ` · ${percent}`}</dd>}
            </div>
          ))}
        </dl>
        <div className="controls" ref={controls}><StaySlider years={years} stay={stay} onStay={onStay} /></div>
      </div>
      <div className="side" ref={panel}>{side}</div>
    </div>
  )
}
