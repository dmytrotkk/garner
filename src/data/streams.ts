import { dayMs } from '../core/format.ts'
import { keyOf, type MovementKey } from './ledger.ts'
import type { Day } from './schema.ts'
import { max, min } from './transfers.ts'

type Cadence = { unit: 'week' | 'month'; every: number }

export const periods = {
  week: { unit: 'week', every: 1 },
  'two weeks': { unit: 'week', every: 2 },
  'four weeks': { unit: 'week', every: 4 },
  month: { unit: 'month', every: 1 },
  'two months': { unit: 'month', every: 2 },
  quarter: { unit: 'month', every: 3 },
  'half year': { unit: 'month', every: 6 },
  year: { unit: 'month', every: 12 },
} as const satisfies Record<string, Cadence>

export type Period = keyof typeof periods
export type UserWord =
  | { source: 'user'; billed: Period; cancelledOn: Day | null }
  | { source: 'user'; billed: 'once' }
export type Word = UserWord | { source: 'ai'; billed: Period | 'once' | null }

export type Charge = MovementKey & { day: number; amount: bigint }
type Plan = { period: Period; phase: number; day: number }
type Hit = { charge: Charge; slot: number; off: number }
export type Segment = { plan: Plan; hits: [Hit, ...Hit[]] }
export type Stream = {
  proof: UserWord | { source: 'dates' | 'ai' }
  segments: [Segment, ...Segment[]]
}
type Found = Segment & { chance: number }
type Fit = (a: bigint, b: bigint) => boolean

const unitDays = { week: 7, month: 30.44 }
export const reach = 3
const limit = 1 / 300
const drift = 8n
const dated = (Object.keys(periods) as Period[]).filter((key) => periods[key].unit === 'month')

export const last = <Item>(list: readonly [Item, ...Item[]]) => list.at(-1) ?? list[0]
export const chargesOf = ({ segments }: Stream): [Charge, ...Charge[]] => {
  const [, ...rest] = segments.flatMap(({ hits }) => hits.map(({ charge }) => charge))
  return [segments[0].hits[0].charge, ...rest]
}

const daysIn = (period: Period) => unitDays[periods[period].unit] * periods[period].every
export const reachOf = (period: Period) => Math.min(reach, Math.floor(daysIn(period) / 7))

const startOf = (unit: Cadence['unit'], at: number) =>
  unit === 'week' ? 7 * at : Date.UTC(1970, at) / dayMs

const unitAt = (unit: Cadence['unit'], day: number) => {
  if (unit === 'week') return Math.floor(day / 7)
  const date = new Date(day * dayMs)
  return (date.getUTCFullYear() - 1970) * 12 + date.getUTCMonth()
}

export const dayAt = ({ period, phase, day }: Plan, slot: number) => {
  const { unit, every } = periods[period]
  const at = phase + every * slot
  return Math.min(startOf(unit, at) + day, startOf(unit, at + 1) - 1)
}

const nearest = (plan: Plan, day: number) =>
  Math.round((day - dayAt(plan, 0)) / daysIn(plan.period))

function plans(days: Iterable<number>, period: Period): Plan[] {
  const { unit, every } = periods[period]
  const found = new Map<string, Plan>()
  for (const day of days) {
    const at = unitAt(unit, day)
    const plan = { period, phase: at % every, day: day - startOf(unit, at) }
    found.set(`${plan.phase} ${plan.day}`, plan)
  }
  return [...found.values()]
}

const chanceOf = (hits: number, others: number, spread: number, days: number) => {
  let chance = days * (1 - ((spread - 1) / spread) ** hits)
  for (let hit = 1; hit <= hits; hit++) chance *= ((others + hit) * spread) / (hit * days)
  return chance
}

const few = (hits: number, period: Period) => chanceOf(hits, 0, 1, daysIn(period)) > limit

const gap = (a: bigint, b: bigint) => max(a, b) - min(a, b)
const alike: Fit = (a, b) => gap(a, b) * 100n <= drift * max(a, b)
const loose: Fit = (a, b) => max(a, b) <= 3n * min(a, b)
const any: Fit = () => true

const closest = (hits: readonly Hit[], amount: bigint) =>
  hits.toSorted(
    (a, b) =>
      Number(gap(a.charge.amount, amount) - gap(b.charge.amount, amount)) ||
      Math.abs(a.off) - Math.abs(b.off),
  )[0]

function follow(rows: readonly (readonly Hit[])[], seed: Hit, fits: Fit) {
  const taken: Hit[] = []
  let { amount } = seed.charge
  for (const row of rows) {
    const next = closest(
      row.filter(({ charge }) => fits(charge.amount, amount)),
      amount,
    )
    if (!next) continue
    taken.push(next)
    amount = next.charge.amount
  }
  return taken
}

function dense(hits: readonly Hit[], seed?: Charge) {
  const held = hits.findIndex(({ charge }) => charge === seed)
  let best = { from: 0, to: 0, score: 0 }
  for (const [from, first] of hits.entries())
    for (const [to, { slot }] of hits.entries().drop(from)) {
      if (held >= 0 && (from > held || to < held)) continue
      const score = 2 * (to - from) - (slot - first.slot) + 1
      if (score > best.score || (score === best.score && to - from > best.to - best.from))
        best = { from, to, score }
    }
  return hits.slice(best.from, best.to + 1)
}

function scored(pool: readonly Charge[], plan: Plan, hits: readonly Hit[]) {
  const offs = hits.map(({ off }) => off)
  const amounts = hits.map(({ charge }) => charge.amount)
  const low = amounts.reduce(min)
  const high = amounts.reduce(max)
  const slack = low === high ? 0n : drift
  const floor = low - (low * slack) / 100n
  const ceiling = high + (high * slack) / 100n
  const around = pool.filter(({ amount }) => amount >= floor && amount <= ceiling)
  return chanceOf(
    hits.length,
    around.length - hits.length,
    Math.max(...offs) - Math.min(...offs) + 1,
    daysIn(plan.period),
  )
}

const away = ({ hits }: Segment) => hits.reduce((sum, { off }) => sum + Math.abs(off), 0)
const order = (a: Found, b: Found) => a.chance - b.chance || away(a) - away(b)

type Hunt = { among: readonly Period[]; fits: Fit; seed?: Charge; whole?: boolean; steps?: boolean }

const stepped = (hits: readonly Hit[]) =>
  hits.every(({ charge }, at) =>
    [hits[at - 1], hits[at + 1]].some(
      (other) => other && alike(other.charge.amount, charge.amount),
    ),
  )

function search(
  pool: readonly Charge[],
  { among, fits, seed, whole, steps }: Hunt,
): Found | undefined {
  const byDay = Map.groupBy(pool, ({ day }) => day)
  const days = [...byDay.keys()]
  let best: Found | undefined
  for (const period of among)
    for (const plan of plans(days, period)) {
      const rows: Hit[][] = []
      const end = nearest(plan, Math.max(...days))
      const near = reachOf(period)
      for (let slot = nearest(plan, Math.min(...days)); slot <= end; slot++) {
        const day = dayAt(plan, slot)
        const row: Hit[] = []
        for (let off = -near; off <= near; off++)
          for (const charge of byDay.get(day + off) ?? []) row.push({ charge, slot, off })
        if (row.length) rows.push(row)
      }
      const used = new Set<Charge>()
      for (const [at, row] of rows.entries())
        for (const hit of row) {
          if (seed ? hit.charge !== seed : used.has(hit.charge)) continue
          const run = [
            ...follow(rows.slice(0, at).reverse(), hit, fits).reverse(),
            hit,
            ...follow(rows.slice(at + 1), hit, fits),
          ]
          for (const { charge } of run) used.add(charge)
          if (!seed && few(run.length, period)) continue
          const [head, ...rest] = dense(run, seed)
          if (!head) continue
          const hits: Segment['hits'] = [head, ...rest]
          if ((whole && hits.length < pool.length) || (steps && !stepped(hits))) continue
          const found = { plan, hits, chance: scored(pool, plan, hits) }
          if ((seed || found.chance <= limit) && (!best || order(found, best) < 0)) best = found
        }
    }
  return best
}

const joins = ({ plan, hits }: Segment, next: Segment) => {
  const { charge, slot } = last(hits)
  const [{ charge: first }] = next.hits
  const near = reachOf(plan.period)
  const at = nearest(plan, first.day)
  return (
    plan.period === next.plan.period &&
    charge.day < first.day &&
    last(next.hits).charge.day >= dayAt(plan, slot + 1) - near &&
    (alike(charge.amount, first.amount) ||
      (at > slot && Math.abs(first.day - dayAt(plan, at)) <= near))
  )
}

const newest = (segments: Stream['segments']) => last(last(segments).hits).charge

function extend({ plan, hits }: Segment, free: Set<Charge>) {
  const { charge, slot: before } = last(hits)
  const offs = hits.map(({ off }) => off)
  const slot = before + 1
  const day = dayAt(plan, slot)
  const next = closest(
    [...free]
      .map((other) => ({ charge: other, slot, off: other.day - day }))
      .filter(
        ({ off, charge: { amount } }) =>
          off >= Math.min(...offs) - 1 &&
          off <= Math.max(...offs) + 1 &&
          amount * 10n >= charge.amount * 9n &&
          amount * 2n <= charge.amount * 3n,
      ),
    charge.amount,
  )
  if (!next) return
  hits.push(next)
  free.delete(next.charge)
  extend({ plan, hits }, free)
}

function hold(pool: readonly Charge[], seed: Charge, period: Period) {
  const among = [period]
  const whole = search(pool, { among, fits: any, seed, whole: true })
  if (whole && whole.chance <= limit) return whole
  const tight = search(pool, { among, fits: alike, seed })
  if (pool.some((charge) => charge !== seed && charge.amount === seed.amount)) return tight
  const wide = search(pool, { among, fits: loose, seed })
  return wide && wide.hits.length * 2 >= pool.length ? wide : tight
}

const repeats = (all: readonly Charge[], seed: Charge, { hits }: Segment) => {
  const held = new Set(hits.map(({ charge }) => charge))
  return (
    hits.some(({ slot }, at) => slot === (hits[at - 1]?.slot ?? slot) + 1) &&
    !all.some((charge) => !held.has(charge) && alike(charge.amount, seed.amount))
  )
}

function judged(stream: Stream, words: ReadonlyMap<string, Word>): Stream {
  const told = chargesOf(stream).map((charge) => words.get(keyOf(charge)))
  const at = told.findLastIndex((word) => word?.source === 'user')
  const word = told[at]
  return word?.source === 'user' && (word.billed !== 'once' || at > 0)
    ? { ...stream, proof: word }
    : stream
}

export function streams(charges: readonly Charge[], words: ReadonlyMap<string, Word>): Stream[] {
  const all = charges.toSorted((a, b) => a.day - b.day || keyOf(a).localeCompare(keyOf(b)))
  const free = new Set(all)
  const take = ({ hits }: Segment) => {
    for (const { charge } of hits) free.delete(charge)
  }
  const told = (source: Word['source']) =>
    all.toReversed().flatMap((charge) => {
      const word = words.get(keyOf(charge))
      return word?.source === source && word.billed && word.billed !== 'once'
        ? { charge, period: word.billed }
        : []
    })
  const found: Segment[] = []
  for (const { charge, period } of told('user')) {
    const held = hold([...free], charge, period)
    if (!held) continue
    found.push(held)
    take(held)
  }
  const passes: Omit<Hunt, 'among'>[] = [
    { fits: any, whole: true },
    { fits: alike },
    { fits: loose, steps: true },
  ]
  for (const pass of passes) {
    const next = () => search([...free], { among: dated, ...pass })
    for (let segment = next(); segment; segment = next()) {
      found.push(segment)
      take(segment)
    }
  }
  const joined: Stream['segments'][] = []
  for (const segment of found.sort((a, b) => a.hits[0].charge.day - b.hits[0].charge.day)) {
    const [{ charge }] = segment.hits
    const open = joined
      .filter((segments) => joins(last(segments), segment))
      .sort((a, b) => newest(a).day - newest(b).day)
    const own = open.findLast((segments) => alike(newest(segments).amount, charge.amount))
    const stream = own ?? open.at(-1)
    if (stream) stream.push(segment)
    else joined.push([segment])
  }
  for (const segments of joined) extend(last(segments), free)
  const result = joined.map((segments): Stream => ({ proof: { source: 'dates' }, segments }))
  for (const { charge, period } of told('ai')) {
    const guess = search([...free], { among: [period], fits: alike, seed: charge })
    if (!guess) continue
    take(guess)
    result.push({
      proof: { source: dated.includes(period) && repeats(all, charge, guess) ? 'dates' : 'ai' },
      segments: [guess],
    })
  }
  return result.map((stream) => judged(stream, words))
}

export function* dues({ segments }: Stream, from = 0): Generator<number, never> {
  const { plan, hits } = last(segments)
  for (let slot = last(hits).slot + 1; ; slot++) {
    const day = dayAt(plan, slot)
    if (day >= from) yield day
  }
}

export const due = (stream: Stream, from?: number) => dues(stream, from).next().value
