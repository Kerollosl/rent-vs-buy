import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { axisMoney, labelMoney, money } from '../lib/format'
import { niceScale, yearTicks } from '../lib/ticks'

export interface Series {
  label: string
  color: string
  dash?: boolean
  /** One value per year, starting at year 1. */
  values: number[]
}

export interface Plot {
  left: number
  right: number
  top: number
  bottom: number
  x: (year: number) => number
  y: (value: number) => number
}

/** Tracks an element's width so the chart is always drawn at its real size. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Splits end labels that would overlap, keeping their order and staying inside the plot. */
function spread(positions: { y: number }[], gap: number, bottom: number) {
  const order = positions.map((_, index) => index).sort((a, b) => positions[a].y - positions[b].y)
  const placed = positions.map(({ y }) => y)
  order.forEach((item, rank) => { if (rank) placed[item] = Math.max(placed[item], placed[order[rank - 1]] + gap) })
  const overflow = order.length ? placed[order[order.length - 1]] - bottom : 0
  return overflow > 0 ? placed.map((y) => y - overflow) : placed
}

/**
 * A line chart over years 1..n. Hovering shows the values for a year; dragging or
 * tapping reports the year through `onPick` when it is given.
 */
export default function LineChart({ series, height, marked, onPick, under, over, gutter = 52, endLabels = true, top = 16, signed = false }: {
  series: Series[]
  height: number
  /** Year with a permanent marker. */
  marked: number
  onPick?: (year: number) => void
  under?: (plot: Plot) => ReactNode
  over?: (plot: Plot) => ReactNode
  gutter?: number
  endLabels?: boolean
  top?: number
  /** Names the leader in the tooltip instead of showing a signed number. */
  signed?: boolean
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const dragging = useRef(false)
  const last = series[0].values.length
  const all = series.flatMap(({ values }) => values)
  const scale = niceScale(Math.min(...all), Math.max(...all), height < 260 ? 4 : 5)
  const plot: Plot = {
    left: gutter,
    right: Math.max(gutter + 1, width - (endLabels ? 96 : 12)),
    top,
    bottom: height - 28,
    x: (year) => plot.left + (last > 1 ? (year - 1) / (last - 1) : 0.5) * (plot.right - plot.left),
    y: (value) => plot.bottom - ((value - scale.domain[0]) / (scale.domain[1] - scale.domain[0])) * (plot.bottom - plot.top),
  }
  const yearAt = (event: PointerEvent<HTMLDivElement>) => {
    const share = (event.clientX - event.currentTarget.getBoundingClientRect().left - plot.left) / (plot.right - plot.left)
    return Math.max(1, Math.min(last, Math.round(1 + share * (last - 1))))
  }
  const labels = spread(series.map(({ values }) => ({ y: plot.y(values[last - 1]) })), 34, plot.bottom - 6)
  const shown = hover ?? marked

  return (
    <div
      className={`chart ${onPick ? 'pickable' : ''}`} ref={ref} style={{ height }}
      onPointerDown={(event) => { dragging.current = true; onPick?.(yearAt(event)) }}
      onPointerMove={(event) => {
        const year = yearAt(event)
        if (dragging.current && event.buttons) onPick?.(year)
        setHover(event.pointerType === 'mouse' || !onPick ? year : null)
      }}
      onPointerUp={() => { dragging.current = false }}
      onPointerCancel={() => { dragging.current = false }}
      onPointerLeave={() => { dragging.current = false; setHover(null) }}
    >
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true">
          {under?.(plot)}
          {scale.ticks.map((tick) => (
            <g key={tick}>
              <line x1={plot.left} x2={plot.right} y1={plot.y(tick)} y2={plot.y(tick)} className={tick === 0 ? 'zero' : 'grid'} />
              <text x={plot.left - 8} y={plot.y(tick) + 4} textAnchor="end">{axisMoney(tick)}</text>
            </g>
          ))}
          {yearTicks(1, last, width < 480 ? 5 : 9).map((year) => (
            <text key={year} x={plot.x(year)} y={height - 8} textAnchor="middle">{year}</text>
          ))}
          {series.map(({ label, values, color, dash }) => (
            <path key={label} className="line" stroke={color} strokeDasharray={dash ? '7 5' : undefined} d={values.map((value, index) => `${index ? 'L' : 'M'}${plot.x(index + 1).toFixed(1)} ${plot.y(value).toFixed(1)}`).join('')} />
          ))}
          <line className="marker" x1={plot.x(marked)} x2={plot.x(marked)} y1={plot.top} y2={plot.bottom} />
          {hover !== null && hover !== marked && <line className="crosshair" x1={plot.x(hover)} x2={plot.x(hover)} y1={plot.top} y2={plot.bottom} />}
          {series.map(({ label, values, color }) => <circle key={label} className="dot" cx={plot.x(shown)} cy={plot.y(values[shown - 1])} r={5} fill={color} />)}
          {endLabels && series.map(({ label, values }, index) => (
            <text key={label} x={plot.right + 10} y={labels[index]} className="end">
              <tspan className="end-name">{label}</tspan>
              <tspan x={plot.right + 10} dy={16}>{labelMoney.format(values[last - 1])}</tspan>
            </text>
          ))}
          {over?.(plot)}
        </svg>
      )}
      {hover !== null && (
        <div className="tooltip" style={plot.x(hover) > width / 2 ? { right: width - plot.x(hover) + 12 } : { left: plot.x(hover) + 12 }}>
          <b>Year {hover}</b>
          {signed
            ? <span>{series[0].values[hover - 1] >= 0 ? 'Buying' : 'Renting'} ahead by {money.format(Math.abs(series[0].values[hover - 1]))}</span>
            : series.map(({ label, values, color }) => <span key={label}><i style={{ background: color }} />{label} {money.format(values[hover - 1])}</span>)}
        </div>
      )}
    </div>
  )
}
