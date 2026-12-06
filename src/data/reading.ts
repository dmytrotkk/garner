import { sql } from 'kysely'
import { holes, mismatched } from './check.ts'
import { classify, listed, revalued, type Seen } from './classify.ts'
import { crawls, touches, txs, wanted } from './crawl.ts'
import type { Db } from './db.ts'
import { native } from './explorer.ts'
import { prices } from './history.ts'
import { known } from './known.ts'
import { evidence, placed, read, roles, tags } from './roles.ts'
import { type AssetId, type DeploymentId, q } from './schema.ts'
import { settings } from './settings.ts'
import { type Coin, needs, quotes, valuer } from './values.ts'

export async function reading(db: Db, registry = known) {
  const [accounts, tagged, seen, loaded, all, { currency }] = await Promise.all([
    db.read(q.selectFrom('account').select(['id', 'address'])),
    tags(db),
    touches(db),
    txs(db),
    crawls(db),
    settings(db),
  ])
  const addresses = new Map(
    accounts.flatMap(({ id, address }) => (address ? [[id, address] as const] : [])),
  )
  const accounted = new Set(addresses.values())
  const included = all.flatMap((crawl) => {
    const wallet = addresses.get(crawl.accountId)
    return wallet && !registry.at(crawl.chain, wallet) ? [{ crawl, wallet }] : []
  })
  const own = new Map(included.map(({ crawl, wallet }) => [wallet, crawl.accountId]))
  const wallets = new Map(included.map(({ crawl, wallet }) => [crawl.accountId, wallet]))
  const chains = [...new Set(included.map(({ crawl }) => crawl.chain))]
  const natives = chains.map(native)
  const wraps = new Map(registry.wraps.map(({ chain, id }) => [chain, id]))
  const listing = await db.read(
    q
      .selectFrom('token')
      .select(['id', 'coin', 'symbol', 'name'])
      .where((eb) =>
        eb.or([
          eb('id', 'in', [...natives, ...wraps.values()]),
          eb(
            'id',
            'in',
            sql<AssetId>`(select hit.value ->> 'assetId' from touch, json_each(touch.hits) as hit)`,
          ),
        ]),
      ),
  )
  const coins = new Map<DeploymentId, Coin>([
    ...registry.tokens,
    ...listing.map(
      ({ id, coin, symbol, name }) =>
        [
          id as DeploymentId,
          { id: `coingecko:${coin}`, symbol: symbol.toUpperCase(), name },
        ] as const,
    ),
  ])
  const decimals = new Map<DeploymentId, number>([
    ...seen.flatMap(({ hits }) => hits.map((hit) => [hit.assetId, hit.decimals] as const)),
    ...[...natives, ...wraps.values()].map((id) => [id, 18] as const),
    ...[...registry.tokens].map(([id, listed]) => [id, listed.decimals] as const),
  ])

  const key = ({ chain, hash }: { chain: number; hash: string }) => `${chain} ${hash}`
  const reads = loaded.map((tx) => read(tx, registry))
  const byHash = new Map(reads.map((each) => [key(each.tx), each]))
  const mine = seen.flatMap((touch): Seen[] => {
    const wallet = wallets.get(touch.accountId)
    return wallet ? [{ ...touch, wallet }] : []
  })
  const bare = mine.filter((touch) => !byHash.has(key(touch)))
  const named = new Set<DeploymentId>([...coins.keys(), ...natives])
  const moved = new Set([
    ...reads.flatMap(({ tx, sends }) =>
      own.has(tx.from)
        ? sends.flatMap(({ leg, from, assetId }) =>
            leg !== 'gas' && from && own.has(from) ? [assetId] : [],
          )
        : [],
    ),
    ...bare.flatMap(({ signed, hits }) =>
      signed ? hits.flatMap(({ quantity, assetId }) => (quantity < 0n ? [assetId] : [])) : [],
    ),
  ])
  const sought = (assetId: DeploymentId) => named.has(assetId) || moved.has(assetId)
  const found = evidence(reads, own, sought)
  const role = roles(own, tagged, registry, found)
  const view = { role, sought }
  const raw = [
    ...reads.flatMap((each) => classify(each, view) ?? []),
    ...[...Map.groupBy(bare, key).values()].flatMap(([first, ...rest]) =>
      first ? (listed([first, ...rest], view) ?? []) : [],
    ),
  ]

  const facts = { decimals, coins }
  const stored = await db.read(
    prices([`fiat:${currency}`, ...[...coins.values()].map(({ id }) => id)]),
  )
  const worth = valuer(facts, quotes(stored, currency))
  const waiting = new Set(
    bare.filter((touch) => wanted(touch, named)).map(({ accountId }) => accountId),
  )
  return {
    currency,
    events: raw
      .map((event) => revalued(event, worth(event.time)))
      .toSorted((a, b) => b.time - a.time),
    candidates: [...found.keys()].flatMap((at) => {
      const [chain, address] = placed(at)
      const found = role(chain, address)
      return found.kind === 'candidate' && !accounted.has(address)
        ? [{ chain, address, evidence: found.evidence }]
        : []
    }),
    holes: holes(
      included.map(({ crawl }) => crawl),
      wallets,
      reads,
      waiting,
    ).map(({ wallet, assetId, held, read }) => ({
      over: held > read,
      amount: worth(0)({
        wallet,
        assetId,
        quantity: held > read ? held - read : read - held,
      }),
    })),
    mismatched: mine.filter((touch) => {
      const each = byHash.get(key(touch))
      return each && mismatched(touch, each, wraps.get(touch.chain) ?? null)
    }).length,
    wanted: needs(raw, facts),
  }
}

export type Reading = Awaited<ReturnType<typeof reading>>
