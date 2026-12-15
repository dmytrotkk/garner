import { dayMs } from '../core/format.ts'
import { type Assignable, categories } from './categories.ts'
import type { Db } from './db.ts'
import { keyOf, type Movement, type MovementKey, movements, paired } from './ledger.ts'
import { type AssetId, type BillingRow, type CategoryType, type Day, dayOf, q } from './schema.ts'
import { filed, spends, type Valuation, valuer } from './spending.ts'
import {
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

export type Subscription = {
  payee: Payee
  assetId: AssetId
  period: Period
  proof: Stream['proof']['source']
  dated: boolean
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

const overdue = 30
const silent = 90
export const soon = 30
const ahead = 366
const times = { week: 52, month: 12 }

export const yearlyOf = (value: number, period: Period) =>
  (value * times[periods[period].unit]) / periods[period].every

export const toDay = (day: number) => dayOf(day * dayMs)

const wordOf = ({ billed, cancelledOn, source }: BillingRow): Word =>
  source === 'ai' || billed === null
    ? { source: 'ai', billed }
    : billed === 'once'
      ? { source, billed }
      : { source, billed, cancelledOn }

const stored = q.selectFrom('billing').selectAll()
const told = (rows: readonly BillingRow[]): Words =>
  new Map(rows.map((row) => [keyOf(row), wordOf(row)]))

export const words = async (db: Db) => told(await db.read(stored))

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

function detected(
  rows: readonly Movement[],
  words: Words,
  types: ReadonlyMap<string, CategoryType>,
) {
  const spent = (row: Assignable) =>
    spends(row, types.get(filed(row))) &&
    !(row.kind === 'transfer' && row.transfer.state === 'proposed')
  const payees = Map.groupBy(rows.filter(payable), (row) =>
    JSON.stringify([payeeOf(row), row.assetId]),
  )
  return [...payees.values()].flatMap((paid) => {
    const said = (row: Assignable) => {
      const word = words.get(keyOf(row))
      return word?.source === 'user' ? word.billed : undefined
    }
    const own = new Set(paid.filter((row) => said(row) || spent(row)).map(keyOf))
    const held = paid.some((row) => (said(row) ?? 'once') !== 'once')
    const charges = paid.filter((row) => held || own.has(keyOf(row))).map(chargeOf)
    const [row] = paid
    if (!row) return []
    const found = streams(charges, words)
    const alone = paid.some((each) => words.has(keyOf(each))) ? streams(charges, new Map()) : found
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
        return { payee: payeeOf(row), assetId: row.assetId, stream, dated }
      })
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
): Subscription[] {
  const worth = valuer(context)
  const ends = new Map<string, number>()
  for (const { accountId, time } of rows)
    ends.set(accountId, Math.max(ends.get(accountId) ?? 0, daysOf(time)))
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
  return detected(rows, words, context.types).flatMap(({ payee, assetId, stream, dated }) => {
    const { proof, segments } = stream
    if ('billed' in proof && proof.billed === 'once') return []
    const { period } = segments[0].plan
    const cancelledOn = 'cancelledOn' in proof ? proof.cancelledOn : null
    const life = lifeOf(stream, period, cancelledOn)
    if (proof.source === 'ai' && life.state === 'ended') return []
    const charges = chargesOf(stream)
    const price = priceOf(charges)
    const value = worth(assetId, now)(latest(price))
    return {
      payee,
      assetId,
      period,
      proof: proof.source,
      dated,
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

export type Said = { written: MovementKey | null; replaced: readonly BillingRow[] }

const unsay = ({ accountId, ref }: MovementKey) =>
  q.deleteFrom('billing').where('accountId', '=', accountId).where('ref', '=', ref)

export const undo = (db: Db, { written, replaced }: Said) =>
  db.write(
    ...[...(written ? [written] : []), ...replaced].map(unsay),
    ...(replaced.length ? [q.insertInto('billing').values(replaced)] : []),
  )

export async function say(db: Db, key: MovementKey, word: UserWord | null): Promise<Said> {
  const [rows, said, list] = await Promise.all([
    movements(db, { all: true }),
    db.read(stored),
    categories(db),
  ])
  const types = new Map(list.map(({ id, type }) => [id, type]))
  const holding = (words: Words, key: MovementKey) =>
    detected(rows, words, types)
      .map(({ stream }) => chargesOf(stream))
      .find((charges) => charges.some((charge) => keyOf(charge) === keyOf(key)))
  if (!rows.some((row) => keyOf(row) === keyOf(key) && payable(row)))
    throw new Error('This movement cannot be a subscription.')
  const before = told(said)
  const held = holding(before, key)
  const { accountId, ref } = held ? last(held) : key
  const written = { accountId, ref }
  const after = word && holding(new Map([...before, [keyOf(written), word]]), written)
  const among = new Set([written, ...(held ?? []), ...(after ?? [])].map(keyOf))
  const replaced = said.filter((row) => {
    if (!among.has(keyOf(row))) return false
    if (!word) return row.source === 'user'
    return keyOf(row) === keyOf(written) || (row.billed !== null && row.billed !== word.billed)
  })
  await db.write(
    ...replaced.map(unsay),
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
