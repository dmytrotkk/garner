import { expect, test } from 'bun:test'
import { type Column, controls, type Levels, monthEnd, table, type View } from './table.ts'

type Paid = {
  day: string
  value: number
  unit: string
  name: string | null
  kind: string | null
  category: string
  account: string
  memo: string
}
type Held = { day: string; value: number | null; coin: string; kind: string; account: string }

const by = <Row>(
  id: string,
  steps: Readonly<Record<string, (row: Row) => string | null>>,
): Column<Row> => ({
  id,
  title: id,
  steps: Object.entries(steps).map(([step, of]) => ({ id: step, title: step, of })),
})

const payments: View<Paid> = {
  id: 'payments',
  title: 'Payments',
  kind: 'flow',
  day: ({ day }) => day,
  amount: ({ value, unit }) => ({ value, unit }),
  columns: [
    by('payee', { kind: ({ kind }) => kind, name: ({ name }) => name }),
    by('category', { name: ({ category }) => category }),
    by('account', { name: ({ account }) => account }),
  ],
}
const balances: View<Held> = {
  id: 'balances',
  title: 'Balances',
  kind: 'stock',
  day: ({ day }) => day,
  amount: ({ value }) => (value === null ? null : { value, unit: 'EUR' }),
  columns: [
    by('holding', { kind: ({ kind }) => kind, name: ({ coin }) => coin }),
    by('account', { name: ({ account }) => account }),
  ],
}

const seeded = (start: number) => {
  let seed = start
  return () => {
    seed = (seed * 48271) % 2147483647
    return seed / 2147483647
  }
}
const any = <Item>(items: readonly Item[], next: () => number) =>
  items[Math.floor(next() * items.length)] as Item
const shuffled = <Item>(items: readonly Item[], next: () => number) =>
  items
    .map((item) => [next(), item] as const)
    .sort(([a], [b]) => a - b)
    .map(([, item]) => item)
const combinations = <Row>(view: View<Row>) =>
  controls(view).reduce<Levels[]>(
    (all, { id, steps }) =>
      all.flatMap((levels) => [levels, ...steps.map((step) => ({ ...levels, [id]: step.id }))]),
    [{}],
  )

const today = '2026-12-31'
const shops = [
  { name: 'Mercado', kind: 'Groceries', category: 'Food' },
  { name: 'Padaria', kind: 'Groceries', category: 'Food' },
  { name: 'Flixo', kind: 'Streaming', category: 'Fun' },
  { name: null, kind: null, category: 'Other' },
]
const accounts = ['Main', 'Savings']
const paid = (next: () => number) =>
  Array.from(
    { length: 200 },
    (): Paid => ({
      ...any(shops, next),
      day: new Date(Date.UTC(2025, 9, 1 + Math.floor(next() * 456))).toISOString().slice(0, 10),
      value: Math.round(next() * 9000 - 7000) / 100,
      unit: next() < 0.9 ? 'EUR' : 'USD',
      account: any(accounts, next),
      memo: `memo ${next()}`,
    }),
  )
const coins = [
  { coin: 'BTC', kind: 'Crypto' },
  { coin: 'ETH', kind: 'Crypto' },
  { coin: 'EUR', kind: 'Cash' },
]
const held = (next: () => number) =>
  ['2026-10-31', '2026-11-30', '2026-12-30'].flatMap((day) =>
    coins.flatMap((coin) =>
      accounts.map(
        (account): Held => ({
          ...coin,
          day,
          account,
          value:
            coin.coin === 'BTC' && account === 'Main'
              ? null
              : Math.round(next() * 900000 - 50000) / 100,
        }),
      ),
    ),
  )

test('payments that look the same at the levels give the same table, at every combination', () => {
  const all = combinations(payments)
  expect(all).toHaveLength(4 * 3 * 3 * 2 * 2)
  for (const levels of all)
    for (const seed of [1, 2, 3]) {
      const next = seeded(seed)
      const rows = paid(next)
      const { date, amount, payee, category, account } = levels
      const span = date === 'quarter' ? 3 : 1
      const twin = shuffled(rows, next).map((row): Paid => {
        const month = Number(row.day.slice(5, 7)) - 1
        const first = month - (month % span)
        const moved = Date.UTC(Number(row.day.slice(0, 4)), first, 1 + Math.floor(next() * 28))
        const shop = any(
          payee === 'kind' ? shops.filter(({ kind }) => kind === row.kind) : shops,
          next,
        )
        return {
          day: date === 'day' ? row.day : new Date(moved).toISOString().slice(0, 10),
          value: amount ? row.value : next(),
          unit: amount ? row.unit : 'GBP',
          name: payee === 'name' ? row.name : shop.name,
          kind: payee ? row.kind : shop.kind,
          category: category ? row.category : `${next()}`,
          account: account ? row.account : `${next()}`,
          memo: `${next()}`,
        }
      })
      expect(table(payments, twin, levels, today)).toEqual(table(payments, rows, levels, today))
    }
})

test('balances that look the same at the levels give the same table, at every combination', () => {
  const all = combinations(balances)
  expect(all).toHaveLength(3 * 3 * 2)
  for (const levels of all)
    for (const seed of [1, 2, 3]) {
      const next = seeded(seed)
      const rows = held(next)
      const { amount, holding, account } = levels
      const twin = shuffled(rows, next).flatMap((row): Held[] => {
        if (row.day !== monthEnd(today)) return [{ ...row, value: next() }]
        const coin = any(
          coins.filter(({ kind }) => kind === row.kind),
          next,
        ).coin
        const seen = {
          ...row,
          coin: holding === 'name' ? row.coin : coin,
          kind: holding ? row.kind : `${next()}`,
          account: account ? row.account : `${next()}`,
        }
        if (!amount) return [{ ...seen, value: next() }]
        if (row.value === null) return [seen]
        const part = Math.round(next() * 1000) / 100
        return [
          { ...seen, value: row.value - part },
          { ...seen, value: part },
        ]
      })
      expect(table(balances, twin, levels, today)).toEqual(table(balances, rows, levels, today))
    }
})

test('a step nobody offered shows nothing', () => {
  const levels = { date: 'toString', payee: 'constructor', amount: '__proto__', memo: 'name' }
  expect(table(payments, paid(seeded(1)), levels, today)).toEqual([{ cells: {} }])
})

test('only finished months are in, balances only at the last month end', () => {
  const paidOn = (day: string, value: number): Paid => ({
    day,
    value,
    unit: 'EUR',
    name: null,
    kind: null,
    category: 'Food',
    account: 'Main',
    memo: '',
  })
  const rows = [paidOn('2026-11-30', -13), paidOn('2026-11-02', -20), paidOn('2026-12-01', -500)]
  expect(table(payments, rows, { date: 'month', amount: 'range' }, today)).toEqual([
    { cells: { date: '2026-11' }, amount: { from: -50, to: -20, unit: 'EUR' } },
  ])
  expect(table(payments, rows, { date: 'day', category: 'name' }, today)).toEqual([
    { cells: { date: '2026-11-02', category: 'Food' } },
    { cells: { date: '2026-11-30', category: 'Food' } },
    { cells: { date: '2026-12-01', category: 'Food' } },
  ])
  const owned = [
    { day: '2026-10-31', value: 9, coin: 'ETH', kind: 'Crypto', account: 'Main' },
    { day: '2026-11-30', value: 30_000, coin: 'ETH', kind: 'Crypto', account: 'Main' },
    { day: '2026-11-30', value: -400, coin: 'EUR', kind: 'Cash', account: 'Card' },
    { day: '2026-11-30', value: null, coin: 'NEW', kind: 'Crypto', account: 'Main' },
    { day: '2026-12-30', value: 9, coin: 'ETH', kind: 'Crypto', account: 'Main' },
  ]
  expect(table(balances, owned, { amount: 'range' }, today)).toEqual([
    { cells: {}, amount: { from: 20_000, to: 50_000, unit: 'EUR' } },
    { cells: {} },
  ])
  expect(table(balances, owned, { amount: 'exact', holding: 'kind' }, today)).toEqual([
    { cells: { holding: 'Cash' }, amount: { from: -400, to: -400, unit: 'EUR' } },
    { cells: { holding: 'Crypto' }, amount: { from: 30_000, to: 30_000, unit: 'EUR' } },
    { cells: { holding: 'Crypto' } },
  ])
})
