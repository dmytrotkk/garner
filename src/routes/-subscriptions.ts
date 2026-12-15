import { dayMs } from '../core/format.ts'
import type { Assignable } from '../data/categories.ts'
import { keyOf } from '../data/ledger.ts'
import type { MerchantKind } from '../data/merchants.ts'
import { type Day, monthOf } from '../data/schema.ts'
import { last, type Period, periods, reachOf } from '../data/streams.ts'
import { latest, type Subscription, subscriptions } from '../data/subscriptions.ts'
import { daysOf } from '../data/transfers.ts'
import type { Route } from './__root.tsx'
import { type Party, parties } from './-parties.ts'

type Data = Pick<(typeof Route)['types']['loaderData'], 'rows' | 'words' | 'context' | 'merchants'>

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

export type Line = {
  key: string
  row: Assignable
  party: Party
  subscription: Subscription
  bill: boolean
}

type Groups = Record<'subscriptions' | 'bills' | 'possible' | 'ended', readonly Line[]>

const billers: ReadonlySet<MerchantKind> = new Set([
  'telecom',
  'utility',
  'insurer',
  'bank',
  'lender',
  'government',
  'school',
])

export function grouped(
  { rows, words, context, merchants }: Data,
  now: number,
  partyOf = parties(merchants),
): Groups {
  const kinds = new Map(merchants.map(({ id, kind }) => [id, kind]))
  const billOf = ({ identity }: Assignable) => {
    if (identity.state === 'open') return false
    const kind = identity.state === 'linked' && kinds.get(identity.merchantId)
    return !kind || billers.has(kind)
  }
  const groupOf = ({ bill, subscription: { life, proof } }: Line): keyof Groups => {
    if (life.state === 'ended' || life.state === 'cancelled') return 'ended'
    if (proof === 'ai') return 'possible'
    return bill ? 'bills' : 'subscriptions'
  }
  const found = subscriptions(rows, words, context, now)
  const byCharge = new Map(found.map((each) => [keyOf(last(each.charges)), each]))
  const lines = rows.flatMap((row): Line[] => {
    const key = keyOf(row)
    const subscription = byCharge.get(key)
    return row.kind !== 'trade' && subscription
      ? [{ key, row, party: partyOf(row), subscription, bill: billOf(row) }]
      : []
  })
  const {
    subscriptions: own = [],
    bills = [],
    possible = [],
    ended = [],
  } = Object.groupBy(lines, groupOf)
  return { subscriptions: own, bills, possible, ended }
}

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
  const count =
    (Number(today.slice(0, 4)) - first.getUTCFullYear()) * 12 +
    Number(today.slice(5, 7)) -
    first.getUTCMonth()
  return { months: Array.from({ length: count }, (_, index) => spend(index)), next: spend(count) }
}

export const estimated = (
  { subscriptions, ended }: Pick<Groups, 'subscriptions' | 'ended'>,
  today: Day,
) =>
  estimateOf(
    [...subscriptions, ...ended]
      .filter(({ bill }) => !bill)
      .flatMap(({ subscription }) => spansOf(subscription)),
    today,
  )
