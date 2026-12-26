import { useState } from 'react'
import { Segmented } from '../ui/segmented.tsx'
import type { Board } from './-board.ts'
import { incomes, purses, samples, tail } from './-kit-home-data.ts'
import { tiles } from './-tiles.tsx'

const picks = [
  { value: 'institution', label: 'Institution' },
  { value: 'balance', label: 'Account balance' },
  { value: 'between', label: 'Between accounts' },
  { value: 'renewals', label: 'Yearly renewals' },
  { value: 'fees', label: 'Fees' },
  { value: 'receipt', label: 'Monthly receipt' },
  { value: 'split', label: 'Spent by category' },
  { value: 'load', label: 'Subscriptions' },
  { value: 'estimate', label: 'Subscriptions by month' },
  { value: 'paid', label: 'What you pay for' },
  { value: 'check', label: 'To check' },
  { value: 'fixed', label: 'Subscriptions and bills' },
  { value: 'prices', label: 'Price changes' },
  { value: 'accounts', label: 'Accounts' },
  { value: 'coming', label: 'Coming up' },
  { value: 'account', label: 'Account' },
  { value: 'flow', label: 'Flow' },
  { value: 'worth', label: 'Line' },
  { value: 'spent', label: 'Line against usual' },
  { value: 'months', label: 'Bars' },
  { value: 'kept', label: 'Kept' },
  { value: 'where', label: 'Rows' },
  { value: 'days', label: 'Days' },
  { value: 'mix', label: 'Assets' },
  { value: 'places', label: 'Places' },
] as const

type Pick = (typeof picks)[number]['value']

const bank = samples.full.accounts.findIndex(({ moves }) => moves.length > 0)

const second: Partial<Record<Pick, { board: Board; nth: number }>> = {
  account: { board: samples.full, nth: bank },
  flow: { board: incomes, nth: 0 },
  between: { board: purses, nth: 0 },
  institution: { board: purses, nth: 3 },
  mix: { board: tail, nth: 0 },
  check: { board: samples.full, nth: 1 },
}

const crowded: ReadonlySet<Pick> = new Set(['accounts', 'balance'])

function Sizes({ shown, board, nth }: { shown: Pick; board: Board; nth: number }) {
  const { view: View, sizes } = tiles[shown]
  return (
    <div className="@container">
      <div className="tiles">
        {sizes.toReversed().map((size) => (
          <View key={size} size={size} board={board} nth={nth} />
        ))}
      </div>
    </div>
  )
}

export function KitSizes() {
  const [shown, setShown] = useState<Pick>('institution')
  const other = second[shown]
  return (
    <>
      <div className="flex overflow-x-auto">
        <Segmented label="Chart" options={picks} value={shown} onChange={setShown} />
      </div>
      <Sizes key={shown} shown={shown} board={crowded.has(shown) ? purses : samples.full} nth={0} />
      {other && <Sizes key={`${shown} other`} shown={shown} {...other} />}
    </>
  )
}
