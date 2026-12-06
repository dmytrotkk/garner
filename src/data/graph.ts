import { type Range, within } from './cashflow.ts'
import type { Event, Party } from './classify.ts'
import type { Known } from './known.ts'
import type { Exchange } from './roles.ts'
import type { Address } from './schema.ts'
import type { Valued } from './values.ts'

export type Ref =
  | { kind: 'wallet'; address: Address }
  | { kind: 'known'; role: Known['kind']; name: Known['name'] }
  | { kind: 'exchange'; exchange: Exchange }
  | { kind: 'reward'; source: string }
  | { kind: 'dex' }
  | { kind: 'others' }
  | { kind: 'gas' }
  | { kind: 'held' }
  | { kind: 'other'; folded: readonly Fold[] }

export type Fold = { ref: Ref; value: number }

export type Edge = { from: string; to: string; value: number }

export type Flow = {
  nodes: readonly { id: string; ref: Ref }[]
  edges: readonly Edge[]
  unpriced: number
}

type Side = 'in' | 'out'

const cent = 0.005

const name = (ref: Ref) =>
  ref.kind === 'known'
    ? `${ref.role}:${ref.name}`
    : ref.kind === 'exchange'
      ? `exchange:${ref.exchange}`
      : ref.kind === 'reward'
        ? `reward:${ref.source}`
        : ref.kind === 'wallet'
          ? `wallet:${ref.address}`
          : ref.kind

const inner = (id: string) => id.startsWith('wallet:')

export function graph(events: readonly Event<Address, Valued>[], range: Range, limit = 10): Flow {
  const refs = new Map<string, Ref>()
  const edges = new Map<string, number>()
  let unpriced = 0
  const wallet = (address: Address) => {
    const id = `wallet:${address}`
    refs.set(id, { kind: 'wallet', address })
    return id
  }
  const end = (side: Side, ref: Ref) => {
    const id = `${side}:${name(ref)}`
    refs.set(id, ref)
    return id
  }
  const link = (from: string, to: string, value: number) => {
    if (value > 0) edges.set(`${from}|${to}`, (edges.get(`${from}|${to}`) ?? 0) + value)
  }
  const add = (side: Side, amount: Valued, other: string) => {
    const own = wallet(amount.wallet)
    if (amount.value === null) unpriced++
    else if (side === 'in') link(other, own, amount.value)
    else link(own, other, amount.value)
  }
  const into = (amount: Valued, ref: Ref) => add('in', amount, end('in', ref))
  const out = (amount: Valued, ref: Ref) => add('out', amount, end('out', ref))
  const party = (from: Party<Address>): Ref => (from.kind === 'known' ? from : { kind: 'others' })

  for (const { time, effects } of events) {
    if (!within(range, time)) continue
    for (const effect of effects) {
      if (effect.kind === 'swap') {
        if (effect.venue?.by === 'known' && effect.venue.role === 'wrapped') continue
        const ref: Ref =
          effect.venue?.by === 'known'
            ? { kind: 'known', role: 'dex', name: effect.venue.name }
            : { kind: 'dex' }
        for (const sold of effect.sold) out(sold, ref)
        for (const bought of effect.bought) into(bought, ref)
      } else if (effect.kind === 'move') add('out', effect.amount, wallet(effect.to))
      else if (effect.kind === 'reward')
        into(effect.amount, { kind: 'reward', source: effect.source })
      else if (effect.kind === 'deposit')
        out(effect.amount, { kind: 'exchange', exchange: effect.exchange })
      else if (effect.kind === 'withdrawal')
        into(effect.amount, { kind: 'exchange', exchange: effect.exchange })
      else if (effect.kind === 'fee') out(effect.amount, { kind: 'gas' })
      else if (effect.unsought) continue
      else if (effect.kind === 'received') into(effect.amount, party(effect.from))
      else out(effect.amount, party(effect.to))
    }
  }

  for (const [key, value] of [...edges]) {
    const [from = '', to = ''] = key.split('|')
    const back = edges.get(`${to}|${from}`)
    if (!inner(from) || !inner(to) || back === undefined || !edges.has(key)) continue
    edges.delete(key)
    edges.delete(`${to}|${from}`)
    link(from, to, value - back)
    link(to, from, back - value)
  }

  const cyclic = () => {
    const moves = [...edges.keys()]
      .map((key) => key.split('|') as [string, string])
      .filter(([from, to]) => inner(from) && inner(to))
    const reaches = (at: string, to: string, seen = new Set<string>()): boolean =>
      at === to ||
      (!seen.has(at) &&
        seen.add(at) &&
        moves.some(([from, next]) => from === at && reaches(next, to, seen)))
    return moves.filter(([from, to]) => reaches(to, from))
  }
  for (let loop = cyclic(); loop.length; loop = cyclic()) {
    const [from, to] = loop.toSorted(
      (a, b) => (edges.get(a.join('|')) ?? 0) - (edges.get(b.join('|')) ?? 0),
    )[0] ?? ['', '']
    const value = edges.get(`${from}|${to}`) ?? 0
    const [source, target] = [refs.get(from), refs.get(to)]
    edges.delete(`${from}|${to}`)
    if (target) link(from, end('out', target), value)
    if (source) link(end('in', source), to, value)
  }

  const flow = (id: string, side: Side) =>
    [...edges].reduce(
      (sum, [key, value]) => sum + (key.split('|')[side === 'in' ? 1 : 0] === id ? value : 0),
      0,
    )
  for (const id of [...refs.keys()].filter(inner)) {
    const rest = flow(id, 'in') - flow(id, 'out')
    if (rest > cent) link(id, end('out', { kind: 'held' }), rest)
    else if (-rest > cent) link(end('in', { kind: 'held' }), id, -rest)
  }

  for (const side of ['in', 'out'] as const) {
    const folded = [...refs]
      .filter(
        ([id, ref]) =>
          id.startsWith(`${side}:`) &&
          (ref.kind === 'known' || ref.kind === 'exchange' || ref.kind === 'reward'),
      )
      .map(([id, ref]) => ({ id, ref, value: flow(id, side === 'in' ? 'out' : 'in') }))
      .toSorted((a, b) => b.value - a.value)
      .slice(limit)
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
        link(from === id ? other : from, to === id ? other : to, value)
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
  return {
    nodes: [...refs]
      .filter(([id]) => used.has(id))
      .map(([id, ref]) => ({ id, ref }))
      .toSorted((a, b) => Number(inner(b.id)) - Number(inner(a.id)) || weight(b.id) - weight(a.id)),
    edges: list,
    unpriced,
  }
}
