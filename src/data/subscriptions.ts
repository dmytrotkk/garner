import { dayMs } from '../core/format.ts'
import { hash } from '../core/id.ts'
import { type Assignable, categories } from './categories.ts'
import type { Db } from './db.ts'
import { keywords } from './keywords.ts'
import { keyOf, type Movement, type MovementKey, movements, paired, partyOf } from './ledger.ts'
import type { MerchantKind } from './merchants.ts'
import {
  type AssetId,
  type BillingRow,
  type CategoryType,
  type Day,
  dayOf,
  type LabelRow,
  type PlanType,
  q,
  type Source,
} from './schema.ts'
import { filed, spends, type Valuation, valuation, valuer } from './spending.ts'
import {
  type Billing,
  type Charge,
  chargesOf,
  dayAt,
  due,
  dues,
  last,
  type Period,
  periods,
  reach,
  reachOf,
  type Segment,
  type Stream,
  streams,
  type UserWord,
  type Word,
  wordBy,
} from './streams.ts'
import { daysOf, max, min } from './transfers.ts'

type Charges = readonly [Charge, ...Charge[]]
type Payee = { merchantId: string } | { party: string }
type Step = { day: Day; amount: bigint }

type Price =
  | { state: 'fixed'; amount: bigint }
  | { state: 'stepped'; steps: readonly [Step, ...Step[]] }
  | { state: 'varies'; typical: bigint; low: bigint; high: bigint }

type Life =
  | { state: 'running'; next: Day }
  | { state: 'late'; due: Day }
  | { state: 'ended' }
  | { state: 'cancelled'; lapsed: boolean }
  | { state: 'once' }

export type Subscription = {
  payee: Payee
  assetId: AssetId
  period: Period
  proof: Stream['proof']['source']
  dated: boolean
  by: Source | null
  life: Life
  cancelledOn: Day | null
  price: Price
  charges: Charges
  missed: readonly Day[]
  coming: readonly Day[]
  value: number | undefined
  yearly: number | undefined
}

type Words = ReadonlyMap<string, Word>
type Label = Pick<LabelRow, 'name' | 'type'>
type Labels = ReadonlyMap<string, Label>
type Types = ReadonlyMap<string, CategoryType>
type Business = { id: string; name: string; kind: MerchantKind }

const overdue = 30
const silent = 90
export const soon = 30
const ahead = 366
const times = { week: 52, month: 12 }

export const yearlyOf = (value: number, period: Period) =>
  (value * times[periods[period].unit]) / periods[period].every

export const toDay = (day: number) => dayOf(day * dayMs)

const wordOf = ({ billed, cancelledOn, source }: BillingRow): Word =>
  billed === 'once' ? { source, billed } : { source, billed, cancelledOn }

const stored = q.selectFrom('billing').selectAll()
const told = (rows: readonly BillingRow[]): Words =>
  new Map(rows.map((row) => [keyOf(row), wordOf(row)]))

export const words = async (db: Db) => told(await db.read(stored))

export const labels = async (db: Db): Promise<Labels> =>
  new Map((await db.read(q.selectFrom('label').selectAll())).map((row) => [keyOf(row), row]))

export const payable = (row: Movement): row is Assignable =>
  row.kind !== 'trade' && row.party !== '' && row.quantity < 0n && !paired(row)

const payeeOf = ({ identity, party }: Assignable): Payee =>
  identity.state === 'linked' ? { merchantId: identity.merchantId } : { party }

const chargeOf = (row: Assignable): Charge => ({
  accountId: row.accountId,
  ref: row.ref,
  day: daysOf(row.paidAt ?? row.time),
  amount: (row.kind === 'transfer' ? row.fee : 0n) - row.quantity,
})

const spentOf = (types: Types) => (row: Assignable) =>
  spends(row, types.get(filed(row))) &&
  !(row.kind === 'transfer' && row.transfer.state === 'proposed')

function endsOf(rows: readonly Movement[]) {
  const ends = new Map<string, number>()
  for (const { accountId, time } of rows)
    ends.set(accountId, Math.max(ends.get(accountId) ?? 0, daysOf(time)))
  return ends
}

const payees = (rows: readonly Movement[]) =>
  Map.groupBy(rows.filter(payable), (row) => JSON.stringify([payeeOf(row), row.assetId])).values()

type Detected = { stream: Stream; dated: boolean }
export type Kept = Map<string, readonly Detected[]>

function detect(charges: readonly Charge[], own: ReadonlySet<string>, words: Words): Detected[] {
  const found = streams(charges, words)
  const alone = charges.some((charge) => words.has(keyOf(charge)))
    ? streams(charges, new Map())
    : found
  return found
    .filter(
      (stream) =>
        stream.proof.source === 'user' ||
        chargesOf(stream).some((charge) => own.has(keyOf(charge))),
    )
    .map((stream) => {
      const mine = new Set(chargesOf(stream))
      const dated = alone.some(
        (other) =>
          other.segments[0].plan.period === stream.segments[0].plan.period &&
          chargesOf(other).some((charge) => mine.has(charge)),
      )
      return { stream, dated }
    })
}

function detected(rows: readonly Movement[], words: Words, types: Types, kept: Kept = new Map()) {
  const spent = spentOf(types)
  const before = new Map(kept)
  kept.clear()
  return [...payees(rows)].flatMap((paid) => {
    const said = (row: Assignable) => {
      const word = words.get(keyOf(row))
      return word?.source === 'user' ? word.billed : undefined
    }
    const own = new Set(paid.filter((row) => said(row) || spent(row)).map(keyOf))
    const held = paid.some((row) => (said(row) ?? 'once') !== 'once')
    const charges = paid.filter((row) => held || own.has(keyOf(row))).map(chargeOf)
    const [row] = paid
    if (!row) return []
    const key = JSON.stringify(
      charges.map((charge) => {
        const id = keyOf(charge)
        return [id, charge.day, String(charge.amount), own.has(id), words.get(id)]
      }),
    )
    const found = before.get(key) ?? detect(charges, own, words)
    kept.set(key, found)
    return found.map((each) => ({ payee: payeeOf(row), assetId: row.assetId, ...each }))
  })
}

function priceOf(charges: Charges): Price {
  const [first, ...rest] = charges
  const changes = rest.filter(({ amount }, at) => amount !== charges[at]?.amount)
  if (!changes.length) return { state: 'fixed', amount: first.amount }
  const settled = rest
    .slice(0, -1)
    .every(({ amount }, at) => amount === charges[at]?.amount || amount === charges[at + 2]?.amount)
  const step = ({ day, amount }: Charge) => ({ day: toDay(day), amount })
  if (settled) return { state: 'stepped', steps: [step(first), ...changes.map(step)] }
  const amounts = charges.map(({ amount }) => amount).sort((a, b) => Number(a - b))
  return {
    state: 'varies',
    typical: amounts[amounts.length >> 1] ?? first.amount,
    low: amounts.reduce(min),
    high: amounts.reduce(max),
  }
}

export const latest = (price: Price) =>
  price.state === 'fixed'
    ? price.amount
    : price.state === 'stepped'
      ? last(price.steps).amount
      : price.typical

const missedIn = ({ plan, hits }: Segment) => {
  const held = new Set(hits.map(({ slot }) => slot))
  const [{ slot: from }] = hits
  return Array.from({ length: last(hits).slot - from }, (_, at) => from + at)
    .filter((slot) => !held.has(slot))
    .map((slot) => toDay(dayAt(plan, slot)))
}

export function subscriptions(
  rows: readonly Movement[],
  words: Words,
  context: Valuation,
  now = Date.now(),
  kept?: Kept,
): Subscription[] {
  const worth = valuer(context)
  const ends = endsOf(rows)
  const newest = Math.max(...ends.values())
  const today = daysOf(now)
  const lifeOf = (stream: Stream, period: Period, cancelledOn: Day | null): Life => {
    const { accountId, day } = last(chargesOf(stream))
    const first = due(stream)
    const behind = (ends.get(accountId) ?? newest) - first
    const lapsed = behind > reachOf(period)
    if (cancelledOn && day <= daysOf(Date.parse(cancelledOn)) + reach)
      return { state: 'cancelled', lapsed }
    if (behind > overdue || newest - first > silent) return { state: 'ended' }
    return lapsed
      ? { state: 'late', due: toDay(first) }
      : { state: 'running', next: toDay(due(stream, today - reachOf(period))) }
  }
  const comingOf = (stream: Stream, period: Period) => {
    const end = ends.get(last(chargesOf(stream)).accountId) ?? newest
    return dues(stream, today - reachOf(period))
      .take(ahead)
      .filter((day) => day < today + ahead && (day >= today || day <= end))
      .map(toDay)
      .toArray()
  }
  return detected(rows, words, context.types, kept).flatMap(({ payee, assetId, stream, dated }) => {
    const { proof, segments } = stream
    const word = proof.source === 'user' ? proof : wordBy(stream, words, 'ai')
    if (word?.source === 'user' && word.billed === 'once') return []
    const { period } = segments[0].plan
    const cancelledOn = word?.billed === 'once' ? null : (word?.cancelledOn ?? null)
    const life: Life =
      word?.billed === 'once' ? { state: 'once' } : lifeOf(stream, period, cancelledOn)
    const charges = chargesOf(stream)
    const price = priceOf(charges)
    const value = worth(assetId, now)(latest(price))
    return {
      payee,
      assetId,
      period,
      proof: proof.source,
      dated,
      by: word?.source ?? null,
      life,
      cancelledOn,
      price,
      charges,
      missed: segments.flatMap(missedIn),
      coming: life.state === 'running' ? comingOf(stream, period) : [],
      value,
      yearly: value === undefined ? undefined : yearlyOf(value, period),
    }
  })
}

type Group = PlanType | 'ended' | 'once'

export type Plan = {
  key: string
  row: Assignable
  subscription: Subscription
  name: string | null
  guess: PlanType
  type: PlanType
  group: Group
}

const billers: ReadonlySet<MerchantKind> = new Set([
  'telecom',
  'utility',
  'insurer',
  'bank',
  'lender',
  'government',
  'school',
])

const groupOf = (type: PlanType, { life }: Subscription): Group =>
  life.state === 'once'
    ? 'once'
    : life.state === 'ended' || life.state === 'cancelled'
      ? 'ended'
      : type

function labelOf(charges: readonly MovementKey[], labels: Labels): Label {
  const own = charges.flatMap((charge) => labels.get(keyOf(charge)) ?? [])
  return {
    name: own.findLast(({ name }) => name)?.name ?? null,
    type: own.findLast(({ type }) => type)?.type ?? null,
  }
}

export function plans(
  rows: readonly Movement[],
  words: Words,
  labels: Labels,
  context: Valuation,
  merchants: readonly Business[],
  now = Date.now(),
  kept?: Kept,
): Plan[] {
  const kinds = new Map(merchants.map(({ id, kind }) => [id, kind]))
  const guessOf = ({ identity }: Assignable): PlanType => {
    if (identity.state === 'open') return 'subscription'
    const kind = identity.state === 'linked' && kinds.get(identity.merchantId)
    return !kind || billers.has(kind) ? 'bill' : 'subscription'
  }
  const found = subscriptions(rows, words, context, now, kept)
  const byCharge = new Map(found.map((each) => [keyOf(last(each.charges)), each]))
  return rows.flatMap((row): Plan[] => {
    const key = keyOf(row)
    const subscription = byCharge.get(key)
    if (row.kind === 'trade' || !subscription) return []
    const guess = guessOf(row)
    const { name, type: chosen } = labelOf(subscription.charges, labels)
    const type = chosen ?? guess
    return [{ key, row, subscription, name, guess, type, group: groupOf(type, subscription) }]
  })
}

function relabel(charges: readonly MovementKey[], held: Labels, change: Partial<Label> = {}) {
  const next = { ...labelOf(charges, held), ...change }
  return charges.map(({ accountId, ref }) =>
    next.name || next.type
      ? q
          .insertInto('label')
          .values({ accountId, ref, ...next })
          .onConflict((oc) => oc.columns(['accountId', 'ref']).doUpdateSet(next))
      : q.deleteFrom('label').where('accountId', '=', accountId).where('ref', '=', ref),
  )
}

export const renamePlan = async (db: Db, { subscription }: Plan, name: string) =>
  db.write(...relabel(subscription.charges, await labels(db), { name: name.trim() || null }))

export const otherType = ({ type }: Plan): PlanType => (type === 'bill' ? 'subscription' : 'bill')

export async function movePlan(db: Db, plan: Plan) {
  const type = otherType(plan)
  const change = { type: type === plan.guess ? null : type }
  await db.write(...relabel(plan.subscription.charges, await labels(db), change))
}

type Unsettled = { row: Assignable; charge: Charge }

const renewing: ReadonlySet<MerchantKind> = new Set([
  'gym',
  'streaming',
  'games',
  'media',
  'software',
  'telecom',
  'utility',
  'insurer',
  'bank',
  'lender',
  'school',
  'charity',
  'services',
  'marketplace',
  'delivery',
  'transit',
  'parking',
])

const renewals: ReadonlySet<string> = new Set([
  ...keywords.repeat,
  'anual',
  'annual',
  'anuidade',
  'renovacao',
  'renewal',
  'prime',
  'quota',
])

const stores = ['apple com bill', 'itunes', 'google play']

const shown = 60
const shortest = 3

const renewal = (word: string) => renewals.has(word) || renewals.has(word.replace(/s$/, ''))

function loose(rows: readonly Movement[], words: Words, types: Types): Unsettled[] {
  const spent = spentOf(types)
  const held = new Set(
    detected(rows, words, types).flatMap(({ stream }) => chargesOf(stream).map(keyOf)),
  )
  return rows.filter(payable).flatMap((row) => {
    const key = keyOf(row)
    return spent(row) && !held.has(key) && words.get(key)?.source !== 'user'
      ? [{ row, charge: chargeOf(row) }]
      : []
  })
}

export function unsettled(
  rows: readonly Movement[],
  words: Words,
  { types }: Valuation,
  merchants: readonly Business[],
  find = '',
) {
  const named = new Map(merchants.map((merchant) => [merchant.id, merchant]))
  const ends = endsOf(rows)
  const sought = [...new Set(partyOf(find).split(' ').filter(Boolean))].map(
    (word) => ` ${word}${word.length < shortest ? ' ' : ''}`,
  )
  const fits = ({ row, charge }: Unsettled) => {
    const merchant =
      row.identity.state === 'linked' ? named.get(row.identity.merchantId) : undefined
    const known = ` ${partyOf(merchant?.name ?? null)} ${row.party} `
    if (sought.length) return sought.filter((word) => known.includes(word)).length
    const renews =
      (merchant && renewing.has(merchant.kind)) ||
      row.party.split(' ').some(renewal) ||
      stores.some((store) => ` ${row.party} `.includes(` ${store} `))
    return renews && (ends.get(row.accountId) ?? 0) - charge.day < ahead + reach ? 1 : 0
  }
  const found = loose(rows, words, types)
    .filter((each) => sought.length > 0 || !words.has(keyOf(each.row)))
    .map((each) => ({ each, score: fits(each) }))
    .filter(({ score }) => score > 0)
    .toSorted((a, b) => b.score - a.score || b.each.charge.day - a.each.charge.day)
    .map(({ each }) => each)
  const charges = found.slice(0, shown)
  return { charges, left: found.length - charges.length }
}

export type Said = { written: MovementKey | null; replaced: readonly BillingRow[] }

const unsay = ({ accountId, ref }: MovementKey) =>
  q.deleteFrom('billing').where('accountId', '=', accountId).where('ref', '=', ref)

export const undo = (db: Db, { written, replaced }: Said) =>
  db.write(
    ...[...(written ? [written] : []), ...replaced].map(unsay),
    ...(replaced.length ? [q.insertInto('billing').values(replaced)] : []),
  )

export async function say(
  db: Db,
  rows: readonly Movement[],
  key: MovementKey,
  word: UserWord | null,
): Promise<Said> {
  const [said, list, given] = await Promise.all([db.read(stored), categories(db), labels(db)])
  const types = new Map(list.map(({ id, type }) => [id, type]))
  const near = [...payees(rows)]
    .filter((group) => group.some((row) => keyOf(row) === keyOf(key)))
    .flat()
  const holding = (words: Words, key: MovementKey) =>
    detected(near, words, types)
      .map(({ stream }) => chargesOf(stream))
      .find((charges) => charges.some((charge) => keyOf(charge) === keyOf(key)))
  if (!near.length) throw new Error('This movement cannot be a subscription.')
  const before = told(said)
  const held = holding(before, key)
  const { accountId, ref } = held ? last(held) : key
  const written = { accountId, ref }
  const after = word && holding(new Map([...before, [keyOf(written), word]]), written)
  const among = new Set([written, ...(held ?? []), ...(after ?? [])].map(keyOf))
  const replaced = said.filter((row) => {
    if (!among.has(keyOf(row))) return false
    if (!word) return row.source === 'user'
    return row.source === 'ai' || keyOf(row) === keyOf(written) || row.billed !== word.billed
  })
  await db.write(
    ...replaced.map(unsay),
    ...relabel(held ?? [], given),
    ...(word
      ? [
          q
            .insertInto('billing')
            .values({ ...written, ...word })
            .onConflict((oc) =>
              oc.columns(['accountId', 'ref']).doUpdateSet({ cancelledOn: null, ...word }),
            ),
        ]
      : []),
  )
  return { written: word && written, replaced }
}

export const idOf = (key: MovementKey) => hash(keyOf(key))

export const skips = ['unknown', 'repeated', 'answered', 'period'] as const

type Suggestion = {
  id: string
  billed?: Period | 'once' | undefined
  cancelledOn?: Day | null | undefined
}

type Target = { key: MovementKey; plan: Subscription | null }

const wordOn = (
  { plan }: Target,
  { billed = plan?.period, cancelledOn = plan?.cancelledOn ?? null }: Suggestion,
): Billing | null => {
  if (billed === 'once') return { billed }
  if (!billed || (plan?.proof === 'dates' && billed !== plan.period)) return null
  return { billed, cancelledOn }
}

export async function suggest(db: Db, answers: readonly Suggestion[], now = Date.now()) {
  const rows = await movements(db)
  const [said, context, given] = await Promise.all([
    db.read(stored),
    valuation(db, rows),
    labels(db),
  ])
  const known = told(said)
  const targets = new Map(
    await Promise.all(
      [
        ...subscriptions(rows, known, context, now).map((plan) => ({
          key: last(plan.charges),
          plan,
        })),
        ...loose(rows, known, context.types).map(({ charge }) => ({ key: charge, plan: null })),
      ].map(async ({ key: { accountId, ref }, plan }) => {
        const target: Target = { key: { accountId, ref }, plan }
        return [await idOf(target.key), target] as const
      }),
    ),
  )
  const paidBy = new Map(
    [...payees(rows)].flatMap((paid) => paid.map((row) => [keyOf(row), paid] as const)),
  )
  const written = new Map<string, { row: BillingRow; charges: readonly MovementKey[] }>()
  const skipped: { id: string; reason: (typeof skips)[number] }[] = []
  const after = () => {
    const kept = [...written.values()]
    const cleared = new Set(kept.flatMap(({ charges }) => charges.map(keyOf)))
    const words: Words = new Map([
      ...[...known].filter(([key, word]) => word.source === 'user' || !cleared.has(key)),
      ...kept.map(({ row }) => [keyOf(row), wordOf(row)] as const),
    ])
    return { cleared, words }
  }
  const hidden = (paid: readonly Movement[]) => {
    const own = new Set(paid.map(keyOf))
    const shown = new Set(
      subscriptions(paid, after().words, context, now).flatMap(({ charges }) => charges.map(keyOf)),
    )
    return [...written].some(
      ([key, { row }]) => own.has(key) && row.billed !== 'once' && !shown.has(key),
    )
  }
  for (const answer of answers) {
    const target = targets.get(answer.id)
    const skip = (reason: (typeof skips)[number]) => skipped.push({ id: answer.id, reason })
    if (!target) {
      skip('unknown')
      continue
    }
    const key = keyOf(target.key)
    const charges = target.plan?.charges ?? [target.key]
    const word = wordOn(target, answer)
    if (written.has(key)) skip('repeated')
    else if (charges.some((charge) => known.get(keyOf(charge))?.source === 'user')) skip('answered')
    else if (!word) skip('period')
    else {
      written.set(key, {
        row: { ...target.key, cancelledOn: null, ...word, source: 'ai' },
        charges,
      })
      if (hidden(paidBy.get(key) ?? [])) {
        written.delete(key)
        skip('answered')
      }
    }
  }
  const { cleared } = after()
  if (written.size)
    await db.write(
      ...said
        .filter((row) => row.source === 'ai' && cleared.has(keyOf(row)))
        .map((row) => unsay(row).where('source', '=', 'ai')),
      ...[...written.values()].flatMap(({ charges }) => relabel(charges, given)),
      q
        .insertInto('billing')
        .values([...written.values()].map(({ row }) => row))
        .onConflict((oc) => oc.columns(['accountId', 'ref']).doNothing()),
    )
  return { saved: written.size, skipped }
}
