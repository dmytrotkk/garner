import { day, dayMs } from '../core/format.ts'
import { type Day, dayOf, monthOf } from '../data/schema.ts'
import { type Period, periods, reachOf } from '../data/streams.ts'
import { type Kept, latest, type Plan, plans, type Subscription } from '../data/subscriptions.ts'
import { daysOf } from '../data/transfers.ts'
import type { Route } from './__root.tsx'
import { type Party, type PartyOf, parties } from './-parties.ts'
import { monthsIn } from './-tile.tsx'

type Data = Pick<
  (typeof Route)['types']['loaderData'],
  'rows' | 'words' | 'labels' | 'context' | 'merchants'
>

export const periodLabels: Readonly<Record<Period, string>> = {
  week: 'Weekly',
  'two weeks': 'Every 2 weeks',
  'four weeks': 'Every 4 weeks',
  month: 'Monthly',
  'two months': 'Every 2 months',
  quarter: 'Quarterly',
  'half year': 'Every 6 months',
  year: 'Yearly',
}

export const byAi = ({
  proof,
  by,
  life,
  cancelledOn,
}: Pick<Subscription, 'proof' | 'by' | 'life' | 'cancelledOn'>) =>
  life.state === 'once'
    ? 'Not recurring by AI'
    : by === 'ai' && cancelledOn
      ? `Cancelled by AI on ${day(Date.parse(cancelledOn))}`
      : proof === 'ai'
        ? 'Found by AI'
        : null

export type Line = Plan & { party: Party; paidTo: string }

export type Groups = Record<'subscriptions' | 'bills' | 'ended' | 'once', readonly Line[]>

type Grouping = { day: Day; groups: Groups; partyOf: PartyOf }

const groupings = new WeakMap<Data['rows'], Grouping>()
const kept: Kept = new Map()

export function grouping(data: Data, now: number): Grouping {
  const { rows, words, labels, context, merchants } = data
  const day = dayOf(now)
  const known = groupings.get(rows)
  if (known?.day === day) return known
  const partyOf = parties(merchants)
  const lines = plans(rows, words, labels, context, merchants, now, kept).map((plan) => {
    const party = partyOf(plan.row)
    return { ...plan, party: { ...party, name: plan.name ?? party.name }, paidTo: party.name }
  })
  const {
    subscription = [],
    bill = [],
    ended = [],
    once = [],
  } = Object.groupBy(lines, ({ group }) => group)
  const found = {
    day,
    groups: { subscriptions: subscription, bills: bill, ended, once },
    partyOf,
  }
  groupings.set(rows, found)
  return found
}

export const grouped = (data: Data, now: number) => grouping(data, now).groups

export const monthlyOf = (lines: readonly Line[]) =>
  lines.reduce((total, { subscription: { yearly = 0 } }) => total + yearly, 0) / 12

export type Span = { from: number; to: number; monthly: number }
type Spend = { key: string; value: number }
export type Estimate = { months: readonly Spend[]; next: Spend }

const lengthOf = ({ unit, every }: (typeof periods)[Period]) =>
  every * (unit === 'week' ? 7 : 365.25 / 12)

function spansOf({ charges, period, life, cancelledOn, price, yearly = 0 }: Subscription) {
  const stop =
    life.state === 'cancelled' && cancelledOn ? daysOf(Date.parse(cancelledOn)) : Infinity
  const length = lengthOf(periods[period])
  const longest = length + 2 * (reachOf(period) + 1)
  return charges.map(({ day, amount }, at): Span => {
    const next = charges[at + 1]?.day
    const to =
      next !== undefined
        ? Math.min(next, day + longest)
        : life.state === 'ended' || (life.state === 'cancelled' && life.lapsed)
          ? day + length
          : Infinity
    return {
      from: day,
      to: Math.min(to, stop),
      monthly: (yearly / 12) * (Number(amount) / Number(latest(price))),
    }
  })
}

export function estimateOf(spans: readonly Span[], today: Day): Estimate | null {
  if (!spans.length) return null
  const first = new Date(Math.min(...spans.map(({ from }) => from)) * dayMs)
  const at = (index: number) => Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + index, 1)
  const spend = (index: number): Spend => {
    const [from, to] = [daysOf(at(index)), daysOf(at(index + 1))]
    const covered = (span: Span) => Math.max(0, Math.min(span.to, to) - Math.max(span.from, from))
    const value = spans.reduce((sum, span) => sum + (span.monthly * covered(span)) / (to - from), 0)
    return { key: monthOf(at(index)), value }
  }
  const count = monthsIn(dayOf(first.getTime()), today)
  return { months: Array.from({ length: count }, (_, index) => spend(index)), next: spend(count) }
}

export const estimated = (
  { subscriptions, ended }: Pick<Groups, 'subscriptions' | 'ended'>,
  today: Day,
) =>
  estimateOf(
    [...subscriptions, ...ended]
      .filter(({ type }) => type === 'subscription')
      .flatMap(({ subscription }) => spansOf(subscription)),
    today,
  )
