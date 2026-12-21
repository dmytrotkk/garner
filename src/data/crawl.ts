import { sql } from 'kysely'
import type { Db } from './db.ts'
import type { Hit, Touch, Tx } from './explorer.ts'
import { bind, type CrawlRow, type DeploymentId, q, type TouchRow, type TxRow } from './schema.ts'

type Balances = Readonly<Record<DeploymentId, string>>

type Place = { accountId: string; chain: number }

export type Listing = Place & { state: 'listing'; from: number }

export type Crawl = Listing | (Place & { state: 'listed'; through: number; held: Balances })

type Landing =
  | { type: 'batch'; through: number }
  | { type: 'settle'; through: number; held: Balances }

type Event = Landing | { type: 'again' }

export function next(crawl: Crawl, event: Event): Crawl {
  const { accountId, chain } = crawl
  if (crawl.state === 'listing' && event.type === 'batch')
    return { accountId, chain, state: 'listing', from: event.through + 1 }
  if (crawl.state === 'listing' && event.type === 'settle')
    return { accountId, chain, state: 'listed', through: event.through, held: event.held }
  if (crawl.state === 'listed' && event.type === 'again')
    return { accountId, chain, state: 'listing', from: crawl.through + 1 }
  return crawl
}

const crawlOf = ({ accountId, chain, state, block, held }: CrawlRow): Crawl =>
  state === 'listed' && held
    ? { accountId, chain, state, through: block, held: JSON.parse(held) }
    : { accountId, chain, state: 'listing', from: block }

const rowOf = (crawl: Crawl): CrawlRow =>
  crawl.state === 'listing'
    ? {
        accountId: crawl.accountId,
        chain: crawl.chain,
        state: 'listing',
        block: crawl.from,
        held: null,
      }
    : {
        accountId: crawl.accountId,
        chain: crawl.chain,
        state: 'listed',
        block: crawl.through,
        held: JSON.stringify(crawl.held),
      }

export const crawls = async (db: Db) =>
  (await db.read(q.selectFrom('crawl').selectAll().orderBy('accountId').orderBy('chain'))).map(
    crawlOf,
  )

export async function standing(db: Db, accountId: string) {
  const [rows, [{ read = 0 } = {}]] = await Promise.all([
    db.read(q.selectFrom('crawl').select('chain').where('accountId', '=', accountId)),
    db.read(
      q
        .selectFrom('touch')
        .innerJoin('tx', (join) =>
          join.onRef('tx.chain', '=', 'touch.chain').onRef('tx.hash', '=', 'touch.hash'),
        )
        .select((eb) => eb.fn.countAll<number>().as('read'))
        .where('touch.accountId', '=', accountId),
    ),
  ])
  return { included: rows.length > 0, read }
}

export const include = (accountId: string, chains: readonly number[]) =>
  q
    .insertInto('crawl')
    .values(chains.map((chain) => rowOf({ accountId, chain, state: 'listing', from: 0 })))
    .onConflict((oc) => oc.doNothing())

const at = ({ accountId, chain }: Place) =>
  q.updateTable('crawl').where('accountId', '=', accountId).where('chain', '=', chain)

export const relist = (crawl: Crawl) => {
  const { state, block, held } = rowOf(next(crawl, { type: 'again' }))
  return at(crawl).set({ state, block, held }).where('state', '=', 'listed')
}

const stored = ({ hits, signed, ...touch }: Touch) => ({
  ...touch,
  signed: Number(signed),
  hits: hits.map((hit) => ({ ...hit, quantity: hit.quantity.toString() })),
})

export function land(crawl: Listing, event: Landing, touches: readonly Touch[]) {
  const { state, block, held } = rowOf(next(crawl, event))
  return [
    bind(sql`insert into touch (chain, hash, accountId, block, time, signed, hits)
      select crawl.chain, j.value ->> 'hash', crawl.accountId, j.value ->> 'block',
        j.value ->> 'time', j.value ->> 'signed', j.value -> 'hits'
      from json_each(${JSON.stringify(touches.map(stored))}) as j
      join crawl on crawl.accountId = ${crawl.accountId} and crawl.chain = ${crawl.chain}
        and crawl.state = 'listing' and crawl.block = ${crawl.from}
      where true
      on conflict do nothing`),
    at(crawl)
      .set({ state, block, held })
      .where('state', '=', 'listing')
      .where('block', '=', crawl.from),
  ]
}

export type Touched = Touch & Place

export const wanted = ({ signed, hits }: Touch, coins: { has: (id: DeploymentId) => boolean }) =>
  signed || hits.some(({ assetId }) => coins.has(assetId))

const touchOf = ({ hits, signed, ...row }: TouchRow): Touched => ({
  ...row,
  signed: signed === 1,
  hits: (JSON.parse(hits) as (Omit<Hit, 'quantity'> & { quantity: string })[]).map((hit) => ({
    ...hit,
    quantity: BigInt(hit.quantity),
  })),
})

export const touches = async (db: Db) =>
  (await db.read(q.selectFrom('touch').selectAll().orderBy('block').orderBy('hash'))).map(touchOf)

export const signedAt = async (db: Db) =>
  (await db.read(q.selectFrom('touch').select('time').where('signed', '=', 1))).map(
    ({ time }) => time,
  )

export const unloaded = async (db: Db) =>
  (
    await db.read(
      q
        .selectFrom('touch')
        .selectAll('touch')
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom('tx')
                .select('tx.hash')
                .whereRef('tx.chain', '=', 'touch.chain')
                .whereRef('tx.hash', '=', 'touch.hash'),
            ),
          ),
        )
        .orderBy('touch.block')
        .orderBy('touch.hash'),
    )
  ).map(touchOf)

export const keep = (tx: Tx) =>
  bind(sql`insert into tx (chain, hash, block, position, time, sender, target, created, value,
      input, status, fee, logs, calls)
    select ${tx.chain}, ${tx.hash}, ${tx.block}, ${tx.position}, ${tx.time}, ${tx.from}, ${tx.to},
      ${tx.created}, ${tx.value.toString()}, ${tx.input}, ${tx.status}, ${tx.fee.toString()},
      ${JSON.stringify(tx.logs)},
      ${JSON.stringify(tx.calls.map((call) => ({ ...call, value: call.value.toString() })))}
    where exists (select 1 from touch where chain = ${tx.chain} and hash = ${tx.hash})
    on conflict do nothing`)

const txOf = ({ sender, target, value, fee, logs, calls, ...row }: TxRow): Tx => ({
  ...row,
  from: sender,
  to: target,
  value: BigInt(value),
  fee: BigInt(fee),
  logs: JSON.parse(logs),
  calls: (JSON.parse(calls) as (Omit<Tx['calls'][number], 'value'> & { value: string })[]).map(
    (call) => ({ ...call, value: BigInt(call.value) }),
  ),
})

export const txs = async (db: Db) =>
  (await db.read(q.selectFrom('tx').selectAll().orderBy('block').orderBy('position'))).map(txOf)

export const orphans = q
  .deleteFrom('tx')
  .where(({ not, exists, selectFrom }) =>
    not(
      exists(
        selectFrom('touch')
          .select('touch.hash')
          .whereRef('touch.chain', '=', 'tx.chain')
          .whereRef('touch.hash', '=', 'tx.hash'),
      ),
    ),
  )

export const exclude = (accountId: string) => [
  q.deleteFrom('crawl').where('accountId', '=', accountId),
  q.deleteFrom('touch').where('accountId', '=', accountId),
  orphans,
]
