import { Fragment, useState } from 'react'
import { day, month, plural } from '../core/format.ts'
import type { Effect } from '../data/classify.ts'
import { dayOf, monthOf } from '../data/schema.ts'
import type { Currency } from '../data/settings.ts'
import type { Action } from '../ui/command.ts'
import { type Column, DataTable, type Fold, type Group } from '../ui/data-table.tsx'
import { Section } from '../ui/page.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { Tile } from '../ui/tile.tsx'
import { Money } from './-money.tsx'
import { marks, sum } from './-onchain.tsx'

type Kind = Effect<unknown, unknown>['kind']

type Coin = { amount: number | null; symbol: string | null }

type Sums = { in: number; out: number; gas: number; unpriced: number }

export type Line = {
  id: string
  time: number
  kind: Kind
  wallet: string
  note: string | null
  out: readonly Coin[]
  into: readonly Coin[]
  value: number | null
  sums: Sums
  quiet: boolean
  actions: readonly Action[]
}

type Cluster = Line & { count: number }

export const verbs: Record<Kind, string> = {
  swap: 'Swapped',
  move: 'Moved',
  reward: 'Earned',
  deposit: 'Deposited',
  withdrawal: 'Withdrew',
  received: 'Received',
  sent: 'Sent',
  fee: 'Signed',
}

const shows = [
  { value: 'all', label: 'All' },
  { value: 'received', label: 'Received' },
  { value: 'sent', label: 'Sent' },
  { value: 'swap', label: 'Swaps' },
  { value: 'move', label: 'Moves' },
  { value: 'exchange', label: 'Exchanges' },
  { value: 'reward', label: 'Rewards' },
] as const

type Show = (typeof shows)[number]['value']

const family = (kind: Kind) => (kind === 'deposit' || kind === 'withdrawal' ? 'exchange' : kind)

const dust = 0.01

const symbols = (coins: readonly Coin[]) => coins.map(({ symbol }) => symbol).join(',')

const keyOf = (line: Line) =>
  [...line.out, ...line.into].some(({ symbol }) => symbol === null)
    ? line.id
    : [
        dayOf(line.time),
        line.kind,
        line.wallet,
        line.note,
        symbols(line.out),
        symbols(line.into),
      ].join(' ')

const merge = (all: readonly Coin[], more: readonly Coin[]) =>
  all.map((coin, index) => {
    const add = more[index]?.amount ?? null
    return { ...coin, amount: coin.amount === null || add === null ? null : coin.amount + add }
  })

const added = (a: Sums, b: Sums): Sums => ({
  in: a.in + b.in,
  out: a.out + b.out,
  gas: a.gas + b.gas,
  unpriced: a.unpriced + b.unpriced,
})

export const clustered = (lines: readonly Line[]) =>
  [...Map.groupBy(lines, keyOf).values()].flatMap((group): Cluster[] => {
    const [first] = group
    return first
      ? [
          {
            ...first,
            time: Math.max(...group.map(({ time }) => time)),
            out: group.map(({ out }) => out).reduce(merge),
            into: group.map(({ into }) => into).reduce(merge),
            value: group.reduce<number | null>(
              (sum, { value }) => (sum === null || value === null ? null : sum + value),
              0,
            ),
            sums: group.map(({ sums }) => sums).reduce(added),
            count: group.length,
          },
        ]
      : []
  })

const quiet: Fold<Cluster> = {
  when: ({ quiet, value }) => quiet || (value !== null && value < dust),
  label: (count) =>
    plural(
      count,
      'signature, small amount or token you never asked for',
      'signatures, small amounts and tokens you never asked for',
    ),
}

const coins = (list: readonly Coin[]) =>
  list.map((coin, index) => (
    <Fragment key={`${coin.symbol} ${coin.amount}`}>
      {index > 0 && ', '}
      {sum(coin)}
    </Fragment>
  ))

export function What({ row }: { row: Cluster }) {
  const tail = [row.note, row.count > 1 && `${row.count} times`].filter(Boolean).join(', ')
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Tile {...marks[row.kind]} size="sm" />
      <span className="flex min-w-0 gap-1.5">
        <span className="font-medium">{verbs[row.kind]}</span>
        <span className="truncate">
          {row.kind === 'swap' ? (
            <>
              {coins(row.out)} for <span className="text-positive">{coins(row.into)}</span>
            </>
          ) : (
            <span className={row.into.length ? 'text-positive' : ''}>
              {coins(row.into.length ? row.into : row.out)}
            </span>
          )}
          {tail && <span className="text-dim"> {tail}</span>}
        </span>
      </span>
    </span>
  )
}

type Props = { lines: readonly Line[]; currency: Currency }

export function Activity({ lines, currency }: Props) {
  const [show, setShow] = useState<Show>('all')
  const options = shows.filter(
    ({ value }) => value === 'all' || lines.some(({ kind }) => family(kind) === value),
  )
  const current = options.some(({ value }) => value === show) ? show : 'all'
  const rows = clustered(
    current === 'all' ? lines : lines.filter(({ kind }) => family(kind) === current),
  )
  const worth = (amount: number | null) => (
    <Money value={amount === null ? null : { amount, currency }} />
  )
  const figure = (label: string, amount: number) =>
    amount > 0 && (
      <span className="flex gap-1.5">
        <span className="text-dim">{label}</span>
        {worth(amount)}
      </span>
    )
  const monthly: Group<Cluster> = {
    by: 'date',
    of: ({ time }) => monthOf(time),
    head: (key, inside) => {
      const total = inside.map(({ sums }) => sums).reduce(added)
      return (
        <span className="flex flex-col gap-0.5">
          <span className="font-medium">{month(Date.parse(`${key}-01`))}</span>
          <span className="flex gap-4">
            <span className="text-dim">
              {plural(
                inside.reduce((sum, { count }) => sum + count, 0),
                'transaction',
              )}
            </span>
            {figure('In', total.in)}
            {figure('Out', total.out)}
            {figure('Gas', total.gas)}
            {total.unpriced > 0 && (
              <span className="text-dim">{plural(total.unpriced, 'amount')} without a price</span>
            )}
          </span>
        </span>
      )
    },
  }
  const columns: readonly Column<Cluster>[] = [
    { id: 'what', header: 'Transaction', cell: (row) => <What row={row} />, width: 'fill' },
    {
      id: 'wallet',
      header: 'Wallet',
      cell: ({ wallet }) => wallet,
      sort: ({ wallet }) => wallet.toLowerCase(),
    },
    { id: 'date', header: 'Date', cell: ({ time }) => day(time), sort: ({ time }) => time },
    {
      id: 'value',
      header: 'Value',
      cell: ({ value }) => worth(value),
      sort: ({ value }) => value ?? 0,
      end: true,
    },
  ]
  return (
    <Section
      id="transactions"
      title="Transactions"
      empty={!lines.length && 'Nothing read yet.'}
      action={
        options.length > 2 && (
          <Segmented label="Show" value={current} options={options} onChange={setShow} />
        )
      }
    >
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={({ id }) => id}
        initial={{ id: 'date', desc: true }}
        group={monthly}
        fold={quiet}
        actions={{ items: ({ actions }) => actions, button: 'Answer' }}
      />
    </Section>
  )
}
