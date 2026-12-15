import { dayMs, units } from '../core/format.ts'
import { amounts, type Event, type Held } from './classify.ts'
import type { Db } from './db.ts'
import { usdPerDay } from './frankfurter.ts'
import { prices } from './history.ts'
import type { Fetch } from './host.ts'
import { chart } from './llama.ts'
import {
  addAssets,
  type CanonicalId,
  coin,
  type Day,
  type DeploymentId,
  dayOf,
  type Price,
  quote,
} from './schema.ts'
import { type Currency, fiat } from './settings.ts'

export type Coin = { id: CanonicalId; symbol: string; name: string }

export const coinOf = ({
  coin,
  symbol,
  name,
}: {
  coin: string
  symbol: string
  name: string
}): Coin => ({
  id: `coingecko:${coin}`,
  symbol: symbol.toUpperCase(),
  name,
})

type Facts = {
  decimals: ReadonlyMap<DeploymentId, number>
  coins: ReadonlyMap<DeploymentId, Coin>
}

export type Valued = Held & { amount: number | null; symbol: string | null; value: number | null }

const reach = 5 * dayMs

export function quotes(rows: readonly Price[], currency: Currency) {
  const usd = new Map(rows.map((row) => [`${row.assetId} ${row.day}`, row.usd]))
  const rates = rows.filter(({ assetId }) => assetId === fiat(currency).id)
  const known = new Map<Day, number | undefined>()
  const rate = (at: Day) => {
    if (currency === 'USD') return 1
    if (!known.has(at)) {
      const since = dayOf(Date.parse(at) - reach)
      known.set(at, rates.findLast((row) => row.day <= at && row.day >= since)?.usd)
    }
    return known.get(at)
  }
  return (id: CanonicalId, at: Day) => {
    const price = usd.get(`${id} ${at}`)
    const per = rate(at)
    return price === undefined || !per ? undefined : price / per
  }
}

export const valuer =
  ({ decimals, coins }: Facts, price: ReturnType<typeof quotes>) =>
  (time: number) =>
  (held: Held): Valued => {
    const scale = decimals.get(held.assetId)
    const listed = coins.get(held.assetId)
    const amount = scale === undefined ? null : units(held.quantity, scale)
    const each = listed && price(listed.id, dayOf(time))
    return {
      ...held,
      amount,
      symbol: listed?.symbol ?? null,
      value: amount === null || each === undefined ? null : amount * each,
    }
  }

export const needs = (events: readonly Event[], { coins }: Facts) =>
  events.flatMap(({ time, effects }) =>
    effects.flatMap(amounts).flatMap(({ assetId }) => {
      const listed = coins.get(assetId)
      return listed ? [{ coin: listed, day: dayOf(time) }] : []
    }),
  )

const asked = new WeakMap<Db, Set<string>>()

export async function fill(
  db: Db,
  fetch: Fetch,
  wanted: ReturnType<typeof needs>,
  currency: Currency,
  now = Date.now(),
  progress: (done: number, total: number) => void = () => undefined,
) {
  const seen = asked.get(db) ?? new Set<string>()
  asked.set(db, seen)
  const money = fiat(currency)
  const yesterday = dayOf(now - dayMs)
  const end = (year: string) => [`${year}-12-31` as Day, yesterday].toSorted()[0] ?? yesterday
  const past = wanted.filter((need) => need.day <= yesterday)
  const stored = await db.read(prices([money.id, ...past.map((need) => need.coin.id)]))
  const have = new Set(stored.map((row) => `${row.assetId} ${row.day}`))
  const keep = async (asset: ReturnType<typeof coin>, rows: [Day, number][]) => {
    const fresh = rows.filter(([at]) => !have.has(`${asset.id} ${at}`))
    await db.write(
      addAssets(asset),
      quote(fresh.map(([at, usd]) => ({ assetId: asset.id, day: at, usd }))),
    )
    for (const [at] of fresh) have.add(`${asset.id} ${at}`)
  }

  const rated = (at: Day) =>
    Array.from({ length: reach / dayMs + 1 }, (_, back) =>
      dayOf(Date.parse(at) - back * dayMs),
    ).some((each) => have.has(`${money.id} ${each}`))
  const bare = [...new Set(past.map((need) => need.day))]
    .filter((at) => currency !== 'USD' && !rated(at) && !seen.has(`${money.id} ${at}`))
    .toSorted()
  const [first, last] = [bare[0], bare.at(-1)]
  const gaps = Map.groupBy(
    past.filter(
      ({ coin: { id }, day: at }) => !have.has(`${id} ${at}`) && !seen.has(`${id} ${at}`),
    ),
    ({ coin: { id }, day: at }) => `${id} ${at.slice(0, 4)}`,
  )
  const total = (first && last ? 1 : 0) + gaps.size
  let done = 0
  progress(done, total)
  if (first && last) {
    const from = dayOf(Date.parse(`${first.slice(0, 4)}-01-01`) - reach)
    const rows = await usdPerDay(fetch, currency, from, end(last.slice(0, 4))).catch(() => null)
    if (rows) {
      await keep(money, rows)
      for (const at of bare) if (!rated(at)) seen.add(`${money.id} ${at}`)
    }
    done += 1
    progress(done, total)
  }

  for (const [key, group] of gaps) {
    const [{ coin: listed } = {}] = group
    const year = key.slice(-4)
    if (!listed) continue
    const rows = await chart(fetch, listed.id, `${year}-01-01` as Day, end(year)).catch(() => null)
    if (!rows) return
    await keep(coin(listed.id, listed.symbol, listed.name), rows)
    for (const { day: at } of group)
      if (!have.has(`${listed.id} ${at}`)) seen.add(`${listed.id} ${at}`)
    done += 1
    progress(done, total)
  }
}
