import { sql } from 'kysely'
import { isAddress, parseUnits } from 'viem'
import { short } from '../core/format.ts'
import { uuidv7 } from '../core/id.ts'
import { orphans } from './crawl.ts'
import type { Db } from './db.ts'
import { institutionOf, looksIn } from './imports.ts'
import { known } from './known.ts'
import { look } from './looks.ts'
import {
  type Account,
  type Address,
  addAssets,
  type CanonicalId,
  coin,
  dayOf,
  type EvmAccount,
  exists,
  type Institution,
  type ManualAccount,
  q,
  scale,
} from './schema.ts'
import { currencies, fiat } from './settings.ts'

const held = q
  .selectFrom('balance')
  .select('assetId')
  .union(q.selectFrom('entry').select('assetId'))
const kept = q.selectFrom('asset').select('canonical').where('id', 'in', held)

const read = sql<CanonicalId>`(select 'coingecko:' || coin from token where id in (
  select hit.value ->> 'assetId' from touch, json_each(touch.hits) as hit
  union select 'eip155:' || chain || '/native' from touch
  union select wrap.value ->> 'id' from touch
    join json_each(${JSON.stringify(known.wraps)}) as wrap on wrap.value ->> 'chain' = touch.chain))`

const registered = [...known.tokens.values()].map(({ id }) => id)

const prune = [
  q.deleteFrom('import').where(institutionOf, 'is', null),
  q
    .deleteFrom('price')
    .where('assetId', 'not in', kept)
    .where('assetId', 'not in', read)
    .where('assetId', 'not in', registered)
    .where('assetId', 'not like', 'fiat:%'),
  q
    .deleteFrom('asset')
    .where('id', 'not in', held)
    .where('id', 'not in', kept)
    .where('id', 'not in', read)
    .where('id', 'not in', registered)
    .where('id', 'not like', 'fiat:%'),
  orphans,
]

function named(name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Enter a name.')
  return trimmed
}

export type Table = 'institution' | 'account'

export async function createInstitution(
  db: Db,
  name: string,
  now = Date.now(),
): Promise<Institution> {
  const institution = { id: uuidv7(now), name: named(name), updatedAt: now }
  await db.write(q.insertInto('institution').values(institution))
  return institution
}

export async function rename(db: Db, table: Table, id: string, name: string, now = Date.now()) {
  const stored = named(name)
  await exists(db, table, id)
  await db.write(q.updateTable(table).set({ name: stored, updatedAt: now }).where('id', '=', id))
  return { id, name: stored }
}

export async function remove(db: Db, table: Table, id: string) {
  await exists(db, table, id)
  await db.write(q.deleteFrom(table).where('id', '=', id), ...prune)
}

async function fresh(db: Db, institutionId: string, name: string, now: number) {
  const taken = await db.read(looksIn(institutionId))
  return { id: uuidv7(now), institutionId, name, ...look(taken, Math.random), updatedAt: now }
}

async function insert<Added extends Account>(db: Db, account: Added) {
  await db.write(q.insertInto('account').values(account))
  return account
}

export async function createEvmAccount(
  db: Db,
  institutionId: string,
  input: string,
  name = '',
  now = Date.now(),
): Promise<EvmAccount> {
  const typed = input.trim()
  if (!isAddress(typed)) throw new Error('Enter a valid EVM address.')
  const address = typed.toLowerCase() as Address
  await exists(db, 'institution', institutionId)
  if ((await db.read(q.selectFrom('account').select('id').where('address', '=', address))).length)
    throw new Error('This account is already added.')
  return insert(db, {
    ...(await fresh(db, institutionId, name.trim() || short(address), now)),
    kind: 'evm',
    address,
  })
}

export async function createManualAccount(
  db: Db,
  institutionId: string,
  name: string,
  now = Date.now(),
): Promise<ManualAccount> {
  const trimmed = named(name)
  await exists(db, 'institution', institutionId)
  return insert(db, {
    ...(await fresh(db, institutionId, trimmed, now)),
    kind: 'manual',
    address: null,
  })
}

const holding = (accountId: string, assetId: CanonicalId, quantity: string, now: number) =>
  q
    .insertInto('balance')
    .values({ accountId, assetId, day: dayOf(now), time: now, quantity })
    .onConflict((oc) =>
      oc.columns(['accountId', 'assetId', 'day']).doUpdateSet({ time: now, quantity }),
    )

const sinceDay = (since: string, now: number) => {
  const time = Date.parse(`${since}T12:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(time) || since > dayOf(now))
    throw new Error('Choose a day up to today.')
  return Math.min(time, now)
}

export async function setHolding(
  db: Db,
  accountId: string,
  assetId: CanonicalId,
  amount: string,
  since?: string,
  now = Date.now(),
) {
  const text = amount.trim()
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) throw new Error('Enter an amount, like 0.5.')
  const at = since ? sinceDay(since, now) : now
  const quantity = parseUnits(text, scale).toString()
  await exists(db, 'account', accountId)
  const [token] = await db.read(
    q.selectFrom('token').select(['symbol', 'name']).where('id', '=', assetId),
  )
  const cash = currencies.find((currency) => assetId === `fiat:${currency}`)
  const asset = cash ? fiat(cash) : token && coin(assetId, token.symbol.toUpperCase(), token.name)
  if (!asset) await exists(db, 'asset', assetId)
  await db.write(
    ...(asset ? [addAssets(asset)] : []),
    holding(accountId, assetId, quantity, at),
    ...(at < now ? [holding(accountId, assetId, quantity, now)] : []),
  )
}
