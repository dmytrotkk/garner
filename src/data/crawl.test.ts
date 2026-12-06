import { expect, test } from 'bun:test'
import { account, institution, migrated } from '../../host/fresh.ts'
import { createEvmAccount, remove } from './accounts.ts'
import {
  type Crawl,
  crawls,
  exclude,
  include,
  keep,
  land,
  next,
  relist,
  standing,
  unloaded,
} from './crawl.ts'
import type { Db } from './db.ts'
import type { Touch, Tx } from './explorer.ts'
import { known } from './known.ts'
import { type Address, type DeploymentId, type Hash, q, quote } from './schema.ts'

const address = (digit: string): Address => `0x${digit.repeat(40)}`
const hash = (digit: string): Hash => `0x${digit.repeat(64)}`
const native: DeploymentId = 'eip155:1/native'

const touch = (digit: string, block: number, signed = true): Touch => ({
  hash: hash(digit),
  block,
  time: block * 1000,
  signed,
  hits: [{ peer: address('f'), assetId: native, quantity: -5n, decimals: 18 }],
})

const tx = (digit: string): Tx => ({
  chain: 1,
  hash: hash(digit),
  block: 10,
  position: 2,
  time: 10_000,
  from: address('a'),
  to: address('f'),
  created: null,
  value: 5n,
  input: '0x',
  status: 'success',
  fee: 21n,
  logs: [{ index: 0, address: address('c'), topics: [hash('e')], data: '0x' }],
  calls: [{ index: 1, type: 'call', from: address('f'), to: address('a'), value: 3n, ok: true }],
})

async function seeded() {
  const db = await migrated()
  await db.write(
    q.insertInto('institution').values(institution('i')),
    q
      .insertInto('account')
      .values([account('a', 'i', address('a')), account('b', 'i', address('b'))]),
    include('a', [1]),
  )
  return db
}

const listing: Crawl = { accountId: 'a', chain: 1, state: 'listing', from: 0 }
const other: Crawl = { ...listing, accountId: 'b' }
const listed: Crawl = {
  accountId: 'a',
  chain: 1,
  state: 'listed',
  through: 40,
  held: { [native]: '7' },
}

test('a crawl lists batch by batch, settles with its balances, and lists again only from there', () => {
  expect(next(listing, { type: 'batch', through: 20 })).toEqual({ ...listing, from: 21 })
  expect(next(listing, { type: 'settle', through: 40, held: { [native]: '7' } })).toEqual(listed)
  expect(next(listed, { type: 'again' })).toEqual({ ...listing, from: 41 })
  expect(next(listing, { type: 'again' })).toBe(listing)
  expect(next(listed, { type: 'batch', through: 50 })).toBe(listed)
  expect(next(listed, { type: 'settle', through: 50, held: {} })).toBe(listed)
})

test('adding an account includes nothing: only an explicit include writes a crawl row', async () => {
  const db = await seeded()
  await createEvmAccount(db, 'i', address('9'))
  expect(await crawls(db)).toEqual([listing])
  await db.write(include('a', [1]))
  expect(await crawls(db)).toEqual([listing])
})

test('a batch lands its touches and the new position in one write, and a stale batch writes nothing', async () => {
  const db = await seeded()
  await db.write(...land(listing, { type: 'batch', through: 20 }, [touch('1', 10), touch('2', 20)]))
  expect(await crawls(db)).toEqual([{ ...listing, from: 21 }])
  expect((await unloaded(db)).map(({ hash, accountId }) => [hash, accountId])).toEqual([
    [hash('1'), 'a'],
    [hash('2'), 'a'],
  ])

  await db.write(...land(listing, { type: 'batch', through: 30 }, [touch('3', 30)]))
  expect(await crawls(db)).toEqual([{ ...listing, from: 21 }])
  expect(await unloaded(db)).toHaveLength(2)

  const later = { ...listing, from: 21 }
  await db.write(...land(later, { type: 'settle', through: 40, held: { [native]: '7' } }, []))
  expect(await crawls(db)).toEqual([listed])
  await db.write(relist(listed))
  expect(await crawls(db)).toEqual([{ ...listing, from: 41 }])
})

test('a touch round-trips with its hits, and a loaded transaction leaves the work list', async () => {
  const db = await seeded()
  const unsigned = touch('2', 20, false)
  await db.write(...land(listing, { type: 'batch', through: 20 }, [touch('1', 10), unsigned]))
  expect(await unloaded(db)).toEqual([
    { ...touch('1', 10), accountId: 'a', chain: 1 },
    { ...unsigned, accountId: 'a', chain: 1 },
  ])
  await db.write(keep(tx('1')), keep(tx('1')), keep(tx('7')))
  expect((await unloaded(db)).map(({ hash }) => hash)).toEqual([hash('2')])
  expect(await db.read(q.selectFrom('tx').select(['hash', 'value', 'fee', 'target']))).toEqual([
    { hash: hash('1'), value: '5', fee: '21', target: address('f') },
  ])
})

const forgotten = async (forget: (db: Db) => Promise<unknown>) => {
  const db = await seeded()
  await db.write(include('b', [1]))
  await db.write(...land(listing, { type: 'batch', through: 20 }, [touch('1', 10), touch('2', 20)]))
  await db.write(...land(other, { type: 'batch', through: 20 }, [touch('2', 20)]))
  await db.write(keep(tx('1')), keep(tx('2')))
  await forget(db)
  expect((await crawls(db)).map(({ accountId }) => accountId)).toEqual(['b'])
  expect(await db.read(q.selectFrom('touch').select(['hash', 'accountId']))).toEqual([
    { hash: hash('2'), accountId: 'b' },
  ])
  expect(await db.read(q.selectFrom('tx').select('hash'))).toEqual([{ hash: hash('2') }])
  return db
}

test('removing an account leaves nothing of it, and keeps a transaction another account touches', async () => {
  await forgotten((db) => remove(db, 'account', 'a'))
})

test('leaving an account out forgets what was read for it and keeps the account', async () => {
  const db = await forgotten((store) => store.write(...exclude('a')))
  expect(await db.read(q.selectFrom('account').select('id').orderBy('id'))).toEqual([
    { id: 'a' },
    { id: 'b' },
  ])
})

test('removing an account keeps the prices of coins another account still touches', async () => {
  const db = await seeded()
  await db.write(include('b', [1]))
  const coin = (id: string) => ({
    id: `coingecko:${id}` as const,
    canonical: `coingecko:${id}` as const,
    symbol: id,
    name: id,
    decimals: 18,
  })
  const token = (id: DeploymentId, name: string) => ({
    id,
    coin: name,
    symbol: name,
    name,
    rank: 1,
    seenAt: 1,
  })
  const paid = (digit: string, assetId: DeploymentId): Touch => ({
    ...touch(digit, 10, false),
    hits: [{ peer: address('f'), assetId, quantity: 5n, decimals: 18 }],
  })
  const gone: DeploymentId = `eip155:1/erc20:${address('c')}`
  const stays: DeploymentId = `eip155:1/erc20:${address('d')}`
  await db.write(
    q
      .insertInto('token')
      .values([token(native, 'ether'), token(gone, 'gone'), token(stays, 'stays')]),
    q.insertInto('asset').values([coin('ether'), coin('gone'), coin('stays')]),
    ...land(listing, { type: 'batch', through: 20 }, [paid('1', gone)]),
    ...land(other, { type: 'batch', through: 20 }, [paid('2', stays)]),
  )
  await db.write(
    quote(
      (['ether', 'gone', 'stays'] as const).map((id) => ({
        assetId: `coingecko:${id}` as const,
        day: '2024-01-01' as const,
        usd: 1,
      })),
    ),
  )
  await remove(db, 'account', 'a')
  expect(await db.read(q.selectFrom('price').select('assetId').orderBy('assetId'))).toEqual([
    { assetId: 'coingecko:ether' },
    { assetId: 'coingecko:stays' },
  ])
  expect(await db.read(q.selectFrom('asset').select('id').orderBy('id'))).toEqual([
    { id: 'coingecko:ether' },
    { id: 'coingecko:stays' },
  ])
})

test('removing an account keeps the wrapped coin a remaining chain still prices', async () => {
  const db = await seeded()
  await db.write(include('b', [1]))
  const [wrap] = known.wraps
  if (!wrap) throw new Error('no wrapped token')
  const row = {
    id: 'coingecko:weth',
    canonical: 'coingecko:weth',
    symbol: 'WETH',
    name: 'WETH',
  } as const
  await db.write(
    q
      .insertInto('token')
      .values({ id: wrap.id, coin: 'weth', symbol: 'weth', name: 'WETH', rank: 1, seenAt: 1 }),
    q.insertInto('asset').values({ ...row, decimals: 18 }),
    ...land(listing, { type: 'batch', through: 20 }, [touch('1', 10)]),
    ...land(other, { type: 'batch', through: 20 }, [touch('2', 20)]),
  )
  await db.write(quote([{ assetId: row.id, day: '2024-01-01', usd: 1 }]))
  await remove(db, 'account', 'a')
  expect(await db.read(q.selectFrom('price').select('assetId'))).toEqual([{ assetId: row.id }])
  await remove(db, 'account', 'b')
  expect(await db.read(q.selectFrom('price').select('assetId'))).toEqual([])
})

test("an account's standing says whether it is included and how many of its transactions were read", async () => {
  const db = await seeded()
  expect(await standing(db, 'b')).toEqual({ included: false, read: 0 })
  expect(await standing(db, 'a')).toEqual({ included: true, read: 0 })
  await db.write(...land(listing, { type: 'batch', through: 20 }, [touch('1', 10), touch('2', 20)]))
  await db.write(keep(tx('1')))
  expect(await standing(db, 'a')).toEqual({ included: true, read: 1 })
})
