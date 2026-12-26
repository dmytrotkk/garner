import { dayMs, units } from '../core/format.ts'
import type { Db } from './db.ts'
import { ledger, unknownOf } from './ledger.ts'
import { type AssetId, type CanonicalId, type Day, dayOf, type Price, q } from './schema.ts'
import { type Currency, display, settings } from './settings.ts'

type Held = { canonical: CanonicalId; units: number }

type Row = Held & { accountId: string; assetId: AssetId; day: Day }

export async function closings(db: Db, institutionId?: string) {
  const [lines, assets] = await Promise.all([
    ledger(db, institutionId),
    db.read(q.selectFrom('asset').select(['id', 'canonical', 'decimals'])),
  ])
  const coins = new Map(assets.map(({ id, ...coin }) => [id, coin]))
  const rows = lines
    .flatMap(({ accountId, assetId, closings }) => {
      const coin = coins.get(assetId)
      if (!coin) return []
      return closings.map(({ day, quantity }) => ({
        accountId,
        assetId,
        day,
        canonical: coin.canonical,
        units: units(quantity, coin.decimals),
      }))
    })
    .sort((a, b) => a.day.localeCompare(b.day))
  return { lines, rows }
}

export const prices = (ids: Iterable<CanonicalId>) =>
  q
    .selectFrom('price')
    .select(['assetId', 'day', 'usd'])
    .where('assetId', 'in', [...new Set(ids)])
    .orderBy('day')

export function* walk(rows: readonly Row[], to: Day, from?: Day): Generator<[Day, Held[]]> {
  const first = rows[0]
  if (!first) return
  const byDay = Map.groupBy(rows, ({ day }) => day)
  const open = new Map<string, Held>()
  const start = from && from < first.day ? from : first.day
  for (let time = Date.parse(start); time <= Date.parse(to); time += dayMs) {
    const day = dayOf(time)
    for (const { accountId, assetId, canonical, units } of byDay.get(day) ?? [])
      open.set(`${accountId} ${assetId}`, { canonical, units })
    yield [day, [...open.values()]]
  }
}

export function carry(rows: readonly Price[]) {
  const usd = new Map<CanonicalId, number>()
  let next = 0
  return (day: Day) => {
    for (let row = rows[next]; row && row.day <= day; row = rows[++next])
      usd.set(row.assetId, row.usd)
    return usd
  }
}

type Scope = { institutionId?: string | undefined }

export type Point = { day: Day; crypto: number; cash: number }

export const totalAt = ({ crypto, cash }: Point) => crypto + cash

async function priced(db: Db, { institutionId }: Scope) {
  const [{ lines, rows }, { currency }] = await Promise.all([
    closings(db, institutionId),
    settings(db).then((stored) => display(db, stored.currency)),
  ])
  const canonicals = rows.map(({ canonical }) => canonical)
  const list = await db.read(prices([`fiat:${currency}`, ...canonicals]))
  return { lines, rows, currency, list }
}

type Priced = Awaited<ReturnType<typeof priced>>

const pointsOf = ({ rows, currency, list }: Priced, now: number) => {
  const fiat: CanonicalId = `fiat:${currency}`
  const at = carry(list)
  return walk(rows, dayOf(now))
    .flatMap(([day, held]): Point[] => {
      const usd = at(day)
      const rate = currency === 'USD' ? 1 : usd.get(fiat)
      if (!rate) return []
      const sums = { crypto: 0, cash: 0 }
      for (const { canonical, units } of held)
        sums[canonical.startsWith('fiat:') ? 'cash' : 'crypto'] += units * (usd.get(canonical) ?? 0)
      return [{ day, crypto: sums.crypto / rate, cash: sums.cash / rate }]
    })
    .toArray()
}

function byCoinOf({ rows, currency, list }: Priced, now: number) {
  const fiat: CanonicalId = `fiat:${currency}`
  const at = carry(list)
  const coins = new Map<CanonicalId, Point[]>()
  for (const [day, held] of walk(rows, dayOf(now))) {
    const usd = at(day)
    const rate = currency === 'USD' ? 1 : usd.get(fiat)
    if (!rate) continue
    const sums = new Map<CanonicalId, number>()
    for (const { canonical, units } of held)
      if (!canonical.startsWith('fiat:'))
        sums.set(canonical, (sums.get(canonical) ?? 0) + units * (usd.get(canonical) ?? 0))
    for (const [id, value] of sums) {
      const own = coins.get(id) ?? []
      own.push({ day, crypto: value / rate, cash: 0 })
      coins.set(id, own)
    }
  }
  return coins
}

export async function worths(db: Db, now = Date.now()) {
  const found = await priced(db, {})
  const today = dayOf(now)
  const each = Map.groupBy(found.rows, ({ accountId }) => accountId)
  return {
    points: pointsOf(found, now),
    unknown: unknownOf(found.lines, today),
    unknownCash: unknownOf(
      found.lines.filter(({ assetId }) => assetId.startsWith('fiat:')),
      today,
    ),
    byAccount: new Map([...each].map(([id, rows]) => [id, pointsOf({ ...found, rows }, now)])),
    byCoin: byCoinOf(found, now),
  }
}

export async function history(db: Db, scope: Scope, now = Date.now()) {
  const found = await priced(db, scope)
  return {
    currency: found.currency,
    points: pointsOf(found, now).map((point) => ({ day: point.day, value: totalAt(point) })),
  }
}

const gap = 7 * dayMs

const startOf = (own: readonly Price[]) =>
  own.findLast(({ day }, index) => {
    const before = own[index - 1]
    return !before || Date.parse(day) - Date.parse(before.day) > gap
  })?.day

export async function closes(
  db: Db,
  ids: readonly CanonicalId[],
  currency: Currency,
  now = Date.now(),
): Promise<ReadonlyMap<CanonicalId, readonly number[]>> {
  const fiat: CanonicalId = `fiat:${currency}`
  const rows = await db.read(prices([fiat, ...ids]))
  const at = carry(rows)
  const own = Map.groupBy(rows, ({ assetId }) => assetId)
  const series = ids.map((id) => ({
    id,
    since: startOf(own.get(id) ?? []),
    values: [] as number[],
  }))
  for (let time = Date.parse(rows[0]?.day ?? dayOf(now)); time <= now; time += dayMs) {
    const day = dayOf(time)
    const usd = at(day)
    const rate = currency === 'USD' ? 1 : usd.get(fiat)
    for (const { id, since, values } of series) {
      const price = usd.get(id)
      if (rate && price !== undefined && since && day >= since) values.push(price / rate)
    }
  }
  return new Map(series.map(({ id, values }) => [id, values]))
}
