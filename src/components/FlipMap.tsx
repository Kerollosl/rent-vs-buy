import { useMemo, useState } from 'react'
import { calculateSensitivity, type CalculatorInputs, type SensitivityCell } from '../lib/calculator'
import { formatPercent, labelMoney, money } from '../lib/format'

const round = (value: number) => Math.round(value * 10000) / 10000

function describe(cell: SensitivityCell) {
  if (cell.winner === 'tie') return 'Buying and renting come out even'
  return `${cell.winner === 'buy' ? 'Buying' : 'Renting'} ahead by ${money.format(Math.abs(cell.advantage))}`
}

/** Who wins when stock returns and home prices both differ from the plan. */
export default function FlipMap({ inputs }: { inputs: CalculatorInputs }) {
  const stockRates = useMemo(() => [-2, -1, 0, 1, 2].map((k) => round(inputs.stockReturnRate + k * 0.02)), [inputs.stockReturnRate])
  const homeRates = useMemo(() => [2, 1, 0, -1, -2].map((k) => round(inputs.homeAppreciationRate + k * 0.01)), [inputs.homeAppreciationRate])
  const grid = useMemo(() => calculateSensitivity(inputs, stockRates, homeRates), [inputs, stockRates, homeRates])
  const [picked, setPicked] = useState({ row: 2, column: 2 })
  const active = grid.cells[picked.row][picked.column]

  return (
    <div className="heat" role="group" aria-label="Winner by stock return and home price growth">
      <p className="heat-top">Stock return each year</p>
      <div className="heat-grid">
        <span className="heat-corner">Home price growth</span>
        {stockRates.map((rate, index) => <span key={rate} className={index === 2 ? 'now' : ''}>{formatPercent(rate)}</span>)}
        {grid.cells.map((row, r) => [
          <span key={`row-${r}`} className={r === 2 ? 'now' : ''}>{formatPercent(homeRates[r])}</span>,
          ...row.map((cell, c) => (
            <button
              type="button" key={`${r}-${c}`} className={`${cell.winner} ${r === 2 && c === 2 ? 'you' : ''}`}
              aria-pressed={picked.row === r && picked.column === c}
              aria-label={`Home price growth ${formatPercent(cell.homeAppreciationRate)}, stock return ${formatPercent(cell.stockReturnRate)}. ${describe(cell)}.`}
              onClick={() => setPicked({ row: r, column: c })}
            >
              <b>{cell.winner === 'buy' ? 'Buy' : cell.winner === 'rent' ? 'Rent' : 'Even'}</b>
              <small>{labelMoney.format(Math.abs(cell.advantage))}</small>
            </button>
          )),
        ])}
      </div>
      <p aria-live="polite"><b>Home price growth {formatPercent(active.homeAppreciationRate)}, stocks {formatPercent(active.stockReturnRate)}:</b> {describe(active)}. The outlined square is your plan.</p>
    </div>
  )
}
