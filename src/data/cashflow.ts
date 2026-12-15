import type { Movement } from './ledger.ts'
import { monthOf } from './schema.ts'
import { type Valuation, valuer } from './spending.ts'

type Month = `${number}-${number}`

export type Grain = 'month' | 'quarter' | 'year'

export type Range = { from: Month; to: Month }

export type Scope =
  | { kind: 'institution'; institutionId: string }
  | { kind: 'account'; accountId: string }

export type Ref =
  | { kind: 'category'; categoryId: string }
  | { kind: 'merchant'; merchantId: string; categoryId: string }
  | { kind: 'account'; accountId: string }
  | { kind: 'institution'; institutionId: string }
  | { kind: 'none' }
  | { kind: 'other'; folded: readonly Fold[] }
  | { kind: 'kept' }
  | { kind: 'balance' }

type Fold = { ref: Ref; value: number }

type Edge = { from: string; to: string; value: number }

type Node = { id: string; ref: Ref }

type Cashflow = { nodes: readonly Node[]; edges: readonly Edge[]; unpriced: number }

type Side = 'in' | 'out'

const cent = 0.005

const spans: Record<Grain, number> = { month: 1, quarter: 3, year: 12 }

const parse = (month: Month) => {
  const [year = 0, index = 1] = month.split('-').map(Number)
  return year * 12 + index - 1
}

const make = (months: number): Month =>
  `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, '0')}` as Month

export const monthAt = (time: number) => monthOf(time) as Month

export const period = (grain: Grain, at: Month): Range => {
  const span = spans[grain]
  const start = Math.floor(parse(at) / span) * span
  return { from: make(start), to: make(start + span - 1) }
}

const length = ({ from, to }: Range) => parse(to) - parse(from) + 1

export const shift = (range: Range, by: 1 | -1): Range => {
  const step = length(range) * by
  return { from: make(parse(range.from) + step), to: make(parse(range.to) + step) }
}

export const grainOf = (range: Range): Grain | undefined =>
  (Object.keys(spans) as Grain[]).find((grain) => {
    const { from, to } = period(grain, range.from)
    return from === range.from && to === range.to
  })

export const within = ({ from, to }: Range, time: number) => {
  const month = monthAt(time)
  return month >= from && month <= to
}

export const latest = (rows: readonly Movement[]) =>
  rows.length ? monthAt(Math.max(...rows.map(({ time }) => time))) : undefined

const leaf = (side: Side, ref: Ref) =>
  `${side}:${
    ref.kind === 'category'
      ? `category:${ref.categoryId}`
      : ref.kind === 'merchant'
        ? `merchant:${ref.merchantId}`
        : ref.kind === 'account'
          ? `account:${ref.accountId}`
          : ref.kind === 'institution'
            ? `institution:${ref.institutionId}`
            : ref.kind
  }`

export function cashflow(
  rows: readonly Movement[],
  range: Range,
  scope: Scope,
  owners: ReadonlyMap<string, string>,
  context: Valuation,
  limit = 10,
): Cashflow {
  const refs = new Map<string, Ref>()
  const edges = new Map<string, number>()
  const inside = (accountId: string) =>
    scope.kind === 'institution'
      ? owners.get(accountId) === scope.institutionId
      : accountId === scope.accountId
  const node =
    scope.kind === 'account' ? `account:${scope.accountId}` : `institution:${scope.institutionId}`
  refs.set(node, scope)
  const end = (side: Side, ref: Ref) => {
    const id = leaf(side, ref)
    refs.set(id, ref)
    return id
  }
  const add = (from: string, to: string, value: number) => {
    if (value > 0) edges.set(`${from}|${to}`, (edges.get(`${from}|${to}`) ?? 0) + value)
  }
  const peerEnd = (side: Side, accountId: string) =>
    end(
      side,
      scope.kind === 'account'
        ? { kind: 'account', accountId }
        : { kind: 'institution', institutionId: owners.get(accountId) ?? '' },
    )
  const worth = valuer(context)
  const tally = new Map<string, number>()
  let unpriced = 0
  const kept = rows
    .filter((row) => within(range, row.time) && inside(row.accountId))
    .toSorted((a, b) => a.time - b.time)
  for (const row of kept) {
    if (row.kind === 'trade') continue
    const priced = worth(row.assetId, row.time)
    const value = priced(row.quantity)
    if (value === undefined) {
      unpriced++
      continue
    }
    const fee = row.kind === 'transfer' ? row.fee : 0n
    const feeOut = () => {
      if (fee < 0n) add(node, end('out', { kind: 'none' }), priced(-fee) ?? 0)
    }
    if (row.kind === 'transfer' && row.transfer.state === 'paired') {
      const { transfer } = row
      const peer = transfer.with.accountId
      if (row.quantity < 0n) {
        if (!inside(peer)) add(node, peerEnd('out', peer), priced(transfer.received) ?? 0)
        const hidden = transfer.sent - transfer.received - fee
        if (hidden > 0n) add(node, end('out', { kind: 'none' }), priced(hidden) ?? 0)
      } else {
        if (!inside(peer)) add(peerEnd('in', peer), node, priced(transfer.received) ?? 0)
        feeOut()
      }
      continue
    }
    const { assignment } = row
    const type = 'categoryId' in assignment ? context.types.get(assignment.categoryId) : undefined
    if (type === 'transfer' && 'categoryId' in assignment) {
      const amount = row.quantity - fee
      const ref: Ref =
        row.identity.state === 'linked'
          ? {
              kind: 'merchant',
              merchantId: row.identity.merchantId,
              categoryId: assignment.categoryId,
            }
          : { kind: 'category', categoryId: assignment.categoryId }
      if (amount > 0n) add(end('in', ref), node, priced(amount) ?? 0)
      else if (amount < 0n) add(node, end('out', ref), priced(-amount) ?? 0)
      feeOut()
      continue
    }
    if ((type === 'expense' || type === 'income') && 'categoryId' in assignment) {
      tally.set(assignment.categoryId, (tally.get(assignment.categoryId) ?? 0) + value)
      continue
    }
    if (value > 0) add(end('in', { kind: 'none' }), node, value)
    else add(node, end('out', { kind: 'none' }), -value)
  }
  for (const [categoryId, net] of tally) {
    const ref: Ref = { kind: 'category', categoryId }
    if (net > 0) add(end('in', ref), node, net)
    else if (net < 0) add(node, end('out', ref), -net)
  }
  const flow = (id: string, side: Side) =>
    [...edges].reduce(
      (sum, [key, value]) => sum + (key.split('|')[side === 'in' ? 1 : 0] === id ? value : 0),
      0,
    )
  const into = flow(node, 'in')
  const out = flow(node, 'out')
  if (into - out > cent) add(node, end('out', { kind: 'kept' }), into - out)
  else if (out - into > cent) add(end('in', { kind: 'balance' }), node, out - into)
  for (const side of ['in', 'out'] as const) {
    const named = [...refs]
      .filter(
        ([id, ref]) =>
          id.startsWith(`${side}:`) && (ref.kind === 'category' || ref.kind === 'merchant'),
      )
      .map(([id, ref]) => ({ id, ref, value: flow(id, side === 'in' ? 'out' : 'in') }))
      .toSorted((a, b) => b.value - a.value)
    const folded = named.slice(limit)
    if (folded.length < 2) continue
    const other = end(side, {
      kind: 'other',
      folded: folded.map(({ ref, value }) => ({ ref, value })),
    })
    for (const { id } of folded) {
      for (const [key, value] of [...edges]) {
        const [from = '', to = ''] = key.split('|')
        if (from !== id && to !== id) continue
        edges.delete(key)
        add(from === id ? other : from, to === id ? other : to, value)
      }
      refs.delete(id)
    }
  }
  const list = [...edges]
    .map(([key, value]) => {
      const [from = '', to = ''] = key.split('|')
      return { from, to, value }
    })
    .filter(({ value }) => value >= cent)
    .toSorted((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
  const used = new Set(list.flatMap(({ from, to }) => [from, to]))
  const weight = (id: string) => flow(id, 'in') + flow(id, 'out')
  const rank = (ref: Ref) =>
    ref.kind === 'category'
      ? 0
      : ref.kind === 'none'
        ? 2
        : ref.kind === 'other'
          ? 3
          : ref.kind === 'kept' || ref.kind === 'balance'
            ? 4
            : 1
  const nodes = [...refs]
    .filter(([id]) => used.has(id))
    .map(([id, ref]) => ({ id, ref }))
    .toSorted(
      (a, b) =>
        Number(b.id === node) - Number(a.id === node) ||
        rank(a.ref) - rank(b.ref) ||
        weight(b.id) - weight(a.id),
    )
  return { nodes, edges: list, unpriced }
}
