import { expect, test } from 'bun:test'
import { account, institution, migrated } from '../../host/fresh.ts'
import { type Crawl, crawls, exclude, include, keep, land, type Touched, txs } from './crawl.ts'
import type { Db } from './db.ts'
import {
  cancel,
  discover,
  type Found,
  type Job,
  job,
  next,
  overview,
  type Run,
  upcoming,
} from './discovery.ts'
import type { Batch, Explorer, Touch, Tx } from './explorer.ts'
import type { Fetch } from './host.ts'
import { registry } from './known.ts'
import { type Address, type DeploymentId, type Hash, q } from './schema.ts'

const address = (digit: string): Address => `0x${digit.repeat(40)}`
const hash = (digit: string): Hash => `0x${digit.repeat(64)}`
const native: DeploymentId = 'eip155:1/native'
const coin: DeploymentId = `eip155:1/erc20:${address('c')}`
const unsought: DeploymentId = `eip155:1/erc20:${address('d')}`

const hit = { peer: address('f'), assetId: native, quantity: 5n, decimals: 18 }

const touch = (
  digit: string,
  block: number,
  signed: boolean,
  assetId: DeploymentId = native,
): Touch => ({
  hash: hash(digit),
  block,
  time: block * 1000,
  signed,
  hits: [{ ...hit, assetId }],
})

const tx = ({ hash, block, time }: Touch): Tx => ({
  chain: 1,
  hash,
  block,
  position: 0,
  time,
  from: address('a'),
  to: address('f'),
  created: null,
  value: 0n,
  input: '0x',
  status: 'success',
  fee: 1n,
  logs: [],
  calls: [],
})

type Sent = Parameters<typeof next>[1]

const refusal = 'Routescan refused the request.'

const row = (digit: string): Found => ({
  id: `1 ${hash(digit)} a`,
  tx: `1 ${hash(digit)}`,
  accountId: 'a',
  time: 0,
  moves: [],
})

const fresh: Run = {
  phase: 'listing',
  accountId: null,
  list: 0,
  found: 0,
  done: 0,
  total: 0,
  priced: 0,
  prices: 0,
  feed: [],
  loaded: new Set(),
  skipped: [],
}

const working: Run = { ...fresh, phase: 'loading', list: 1, done: 2, total: 9 }
const began: Job = { state: 'running', ...fresh }
const loading: Job = { state: 'running', ...working }
const stopping: Job = { state: 'stopping', ...working }

const others: readonly Sent[] = [
  { type: 'list', accountId: 'a', share: 0.5 },
  { type: 'find', count: 1, found: [row('1')], loaded: [] },
  { type: 'load', found: row('1'), total: 1 },
  { type: 'loaded', tx: row('1').tx },
  { type: 'skip', hash: hash('1') },
  { type: 'price', done: 1, total: 2 },
  { type: 'cancel' },
  { type: 'finish' },
  { type: 'fail', error: 'again' },
]

test('a job starts only at rest, and at rest ignores everything else', () => {
  const rests: readonly Job[] = [
    { state: 'idle', last: null },
    { state: 'idle', last: working },
    { state: 'stopped', last: working },
    { state: 'failed', error: refusal, last: working },
  ]
  for (const rest of rests) {
    expect(next(rest, { type: 'start' })).toEqual(began)
    for (const event of others) expect(next(rest, event)).toBe(rest)
  }
})

test('a running job follows its phases, and its listing share never moves back', () => {
  const listing = next(began, { type: 'list', accountId: 'a', share: 0.5 })
  expect(listing).toEqual({ ...began, accountId: 'a', list: 0.5 })
  expect(next(listing, { type: 'list', accountId: 'b', share: 0.2 })).toEqual({
    ...began,
    accountId: 'b',
    list: 0.5,
  })
  const load = next(listing, { type: 'load', found: row('1'), total: 3 })
  const pending = {
    state: 'running' as const,
    ...fresh,
    accountId: 'a',
    phase: 'loading' as const,
    list: 1,
    total: 3,
    feed: [row('1')],
  }
  expect(load).toEqual(pending)
  expect(next(load, { type: 'price', done: 1, total: 4 })).toEqual({
    ...pending,
    phase: 'pricing',
    priced: 1,
    prices: 4,
  })
})

test('the feed keeps the latest six rows once each, in place, and marks what loaded', () => {
  const rows = ['1', '2', '3', '4', '5', '6', '7'].map(row)
  const found = next(began, { type: 'find', count: 40, found: rows, loaded: [row('7').tx] })
  expect(found).toEqual({
    ...began,
    found: 40,
    feed: rows.slice(1),
    loaded: new Set([row('7').tx]),
  })
  const load = next(found, { type: 'load', found: row('3'), total: 5 })
  const pending = {
    state: 'running' as const,
    ...fresh,
    phase: 'loading' as const,
    list: 1,
    found: 40,
    total: 5,
    feed: rows.slice(1),
    loaded: new Set([row('7').tx]),
  }
  expect(load).toEqual(pending)
  expect(next(load, { type: 'loaded', tx: row('3').tx })).toEqual({
    ...pending,
    done: 1,
    loaded: new Set([row('7').tx, row('3').tx]),
  })
  expect(next(load, { type: 'load', found: row('8'), total: 5 })).toEqual({
    ...pending,
    feed: [...rows.slice(2), row('8')],
  })
})

test('a running job counts skips, stops, fails, and finishes idle only when nothing was skipped', () => {
  const skipped = next(loading, { type: 'skip', hash: hash('1') })
  expect(next(loading, { type: 'start' })).toBe(loading)
  expect(skipped).toEqual({ ...loading, done: 3, skipped: [hash('1')] })
  expect(next(loading, { type: 'cancel' })).toEqual(stopping)
  expect(next(loading, { type: 'fail', error: refusal })).toEqual({
    state: 'failed',
    error: refusal,
    last: working,
  })
  expect(next(loading, { type: 'finish' })).toEqual({ state: 'idle', last: working })
  expect(next(skipped, { type: 'finish' })).toEqual({
    state: 'failed',
    error: '1 transaction could not be read.',
    last: { ...working, done: 3, skipped: [hash('1')] },
  })
})

test('a stopping job keeps what lands in flight, ignores the rest, and rests stopped', () => {
  for (const event of others.filter(
    ({ type }) => !['find', 'loaded', 'skip', 'finish', 'fail'].includes(type),
  ))
    expect(next(stopping, event)).toBe(stopping)
  expect(next(stopping, { type: 'start' })).toBe(stopping)
  expect(next(stopping, { type: 'loaded', tx: row('1').tx })).toEqual({
    ...stopping,
    done: 3,
    loaded: new Set([row('1').tx]),
  })
  expect(next(stopping, { type: 'finish' })).toEqual({ state: 'stopped', last: working })
  expect(next(stopping, { type: 'fail', error: 'late' })).toEqual({
    state: 'stopped',
    last: working,
  })
})

const listing: Crawl = { accountId: 'a', chain: 1, state: 'listing', from: 0 }
const listed: Crawl = { accountId: 'b', chain: 1, state: 'listed', through: 40, held: {} }
const mine = (accountId: string, value: Touch): Touched => ({ ...value, accountId, chain: 1 })

test('listing comes before loading', () => {
  const unloaded = [mine('b', touch('1', 10, true))]
  expect(upcoming({ crawls: [listed, listing], unloaded, coins: new Set() }, [])).toEqual({
    kind: 'list',
    crawl: listing,
  })
})

test('only what the account signed or a known coin moved is loaded, once, and never a skipped one', () => {
  const signed = mine('b', touch('1', 10, true, unsought))
  const known = mine('b', touch('2', 20, false, coin))
  const view = {
    crawls: [listed],
    unloaded: [
      signed,
      mine('a', touch('1', 10, false, unsought)),
      known,
      mine('b', touch('3', 30, false, unsought)),
    ],
    coins: new Set([coin]),
  }
  expect(upcoming(view, [])).toEqual({ kind: 'load', chain: 1, touches: [signed, known] })
  expect(upcoming(view, [hash('1')])).toEqual({ kind: 'load', chain: 1, touches: [known] })
  expect(upcoming(view, [hash('1'), hash('2')])).toBeNull()
  expect(upcoming({ ...view, unloaded: [] }, [])).toBeNull()
})

const fetch: Fetch = async () => null

function scripted(
  batches: readonly Batch[],
  load = async (value: Touch) => tx(value) as Tx | null,
) {
  const froms: number[] = []
  const states: Job[] = []
  const asked: (readonly DeploymentId[])[] = []
  const explorer: Explorer = {
    id: 'routescan',
    chains: [1],
    pace: 0,
    async list(_fetch, _chain, _address, from) {
      states.push(job())
      const batch = batches[froms.push(from) - 1]
      if (!batch) throw new Error(refusal)
      return batch
    },
    load: (_fetch, _chain, value) => load(value),
    async held(_fetch, _chain, _address, assetIds, block) {
      asked.push(assetIds)
      return new Map(assetIds.map((id, index) => [id, BigInt(block + index)]))
    },
  }
  return { explorer, froms, asked, states }
}

async function seeded() {
  const db = await migrated()
  await db.write(
    q.insertInto('institution').values(institution('i')),
    q.insertInto('account').values(account('a', 'i', address('a'))),
    q
      .insertInto('token')
      .values({ id: coin, coin: 'acme', symbol: 'acme', name: 'Acme', rank: 1, seenAt: 1 }),
    include('a', [1]),
  )
  return db
}

const loaded = async (db: Db) => (await txs(db)).map(({ hash }) => hash)

test('a run lists to the head, loads what matters, holds the balances there and ends idle', async () => {
  const db = await seeded()
  const { explorer, froms, asked, states } = scripted([
    {
      touches: [touch('1', 10, true), touch('2', 20, false, coin), touch('3', 20, false, unsought)],
      through: 20,
      head: 40,
      more: true,
    },
    { touches: [], through: 40, head: 40, more: false },
  ])
  await discover(db, fetch, explorer, async () => states.push(job()))
  expect(states[2]).toMatchObject({ state: 'running', phase: 'pricing' })
  const end = job()
  expect(states[1]).toMatchObject({
    state: 'running',
    phase: 'listing',
    accountId: 'a',
    list: 21 / 41,
    found: 2,
  })
  expect(end.state === 'idle' && end.last).toMatchObject({
    phase: 'pricing',
    list: 1,
    found: 2,
    done: 2,
    total: 2,
  })
  expect(end.state === 'idle' && end.last?.feed.map(({ tx, moves }) => [tx, moves])).toEqual([
    [`1 ${hash('1')}`, []],
    [`1 ${hash('2')}`, [{ coin: 'coingecko:acme', symbol: 'ACME', amount: 5e-18 }]],
  ])
  expect(end.state === 'idle' && end.last?.loaded).toEqual(
    new Set([`1 ${hash('1')}`, `1 ${hash('2')}`]),
  )
  expect(froms).toEqual([0, 21])
  expect(asked).toEqual([[native, coin]])
  expect(await crawls(db)).toEqual([
    {
      accountId: 'a',
      chain: 1,
      state: 'listed',
      through: 40,
      held: { [native]: '40', [coin]: '41' },
    },
  ])
  expect(await loaded(db)).toEqual([hash('1'), hash('2')])
})

test('a refusal fails the run where it stands, and the next run resumes from there', async () => {
  const db = await seeded()
  await discover(
    db,
    fetch,
    scripted([{ touches: [touch('1', 10, true)], through: 20, head: 40, more: true }]).explorer,
  )
  expect(job()).toMatchObject({
    state: 'failed',
    error: refusal,
    last: { phase: 'listing', list: 21 / 41 },
  })
  expect(await crawls(db)).toEqual([{ ...listing, from: 21 }])
  expect(await loaded(db)).toEqual([])

  const resumed = scripted([{ touches: [], through: 40, head: 40, more: false }])
  await discover(db, fetch, resumed.explorer)
  expect(job().state).toBe('idle')
  expect(resumed.froms).toEqual([21])
  expect(await loaded(db)).toEqual([hash('1')])
})

test('a transaction that cannot be read is skipped and tried again, and never stands before newer blocks', async () => {
  const db = await seeded()
  const unread = { state: 'failed', error: '1 transaction could not be read.' }
  const odd = async (value: Touch) => (value.hash === hash('1') ? null : tx(value))
  const batch = {
    touches: [touch('1', 10, true), touch('2', 20, true)],
    through: 40,
    head: 40,
    more: false,
  }
  await discover(db, fetch, scripted([batch], odd).explorer)
  expect(job()).toMatchObject({
    ...unread,
    last: { phase: 'loading', done: 2, total: 2, skipped: [hash('1')] },
  })
  expect(await loaded(db)).toEqual([hash('2')])

  const newer = scripted(
    [{ touches: [touch('3', 50, true)], through: 60, head: 60, more: false }],
    odd,
  )
  await discover(db, fetch, newer.explorer)
  expect(job()).toMatchObject(unread)
  expect(newer.froms).toEqual([41])
  expect(await loaded(db)).toEqual([hash('2'), hash('3')])

  const again = scripted([{ touches: [], through: 60, head: 60, more: false }])
  await discover(db, fetch, again.explorer)
  expect(job().state).toBe('idle')
  expect(again.froms).toEqual([61])
  expect(await loaded(db)).toEqual([hash('1'), hash('2'), hash('3')])
})

test('Stop lets the transaction in flight land and loads no more, and a run under way ignores Discover', async () => {
  const db = await seeded()
  const tried: Hash[] = []
  const { explorer, froms } = scripted(
    [{ touches: [touch('1', 10, true), touch('2', 20, true)], through: 40, head: 40, more: false }],
    async (value) => {
      tried.push(value.hash)
      await discover(db, fetch, explorer)
      cancel()
      expect(job().state).toBe('stopping')
      return tx(value)
    },
  )
  await discover(db, fetch, explorer)
  expect(job().state).toBe('stopped')
  expect(froms).toEqual([0])
  expect(tried).toEqual([hash('1')])
  expect(await loaded(db)).toEqual([hash('1')])
})

test('Discover on a finished crawl lists only the blocks after it', async () => {
  const db = await seeded()
  await discover(
    db,
    fetch,
    scripted([{ touches: [touch('1', 10, true)], through: 40, head: 40, more: false }]).explorer,
  )
  const later = scripted([{ touches: [touch('2', 50, true)], through: 60, head: 60, more: false }])
  await discover(db, fetch, later.explorer)
  expect(job().state).toBe('idle')
  expect(later.froms).toEqual([41])
  expect(later.asked).toEqual([[native]])
  expect(await crawls(db)).toEqual([
    { accountId: 'a', chain: 1, state: 'listed', through: 60, held: { [native]: '60' } },
  ])
  expect(await loaded(db)).toEqual([hash('1'), hash('2')])
})

test('a Discover that lists a newly included account also catches the others up', async () => {
  const db = await seeded()
  await discover(
    db,
    fetch,
    scripted([{ touches: [], through: 40, head: 40, more: false }]).explorer,
  )
  await db.write(q.insertInto('account').values(account('b', 'i', address('b'))), include('b', [1]))
  const { explorer, froms } = scripted([
    { touches: [touch('1', 30, true)], through: 50, head: 50, more: false },
    { touches: [], through: 50, head: 50, more: false },
  ])
  await discover(db, fetch, explorer)
  expect(job().state).toBe('idle')
  expect(froms).toEqual([0, 41])
  expect((await crawls(db)).map(({ accountId, state }) => [accountId, state])).toEqual([
    ['a', 'listed'],
    ['b', 'listed'],
  ])
})

test('what is left to do is read from the rows: counts, and the next piece of work', async () => {
  const db = await seeded()
  await db.write(...land(listing, { type: 'batch', through: 20 }, [touch('1', 10, true)]))
  await db.write(keep(tx(touch('1', 10, true))))
  expect(await overview(db)).toEqual({
    crawls: [{ ...listing, from: 21 }],
    loaded: 1,
    work: { kind: 'list', crawl: { ...listing, from: 21 } },
  })
})

test('a transaction whose account was left out mid-run is not asked for, and the rest goes on', async () => {
  const db = await seeded()
  await db.write(q.insertInto('account').values(account('b', 'i', address('b'))), include('b', [1]))
  const tried: Hash[] = []
  const { explorer } = scripted(
    [
      { touches: [touch('1', 10, true), touch('2', 20, true)], through: 40, head: 40, more: false },
      { touches: [touch('3', 30, true)], through: 40, head: 40, more: false },
    ],
    async (value) => {
      tried.push(value.hash)
      if (tried.length === 1) await db.write(...exclude('a'))
      return tx(value)
    },
  )
  await discover(db, fetch, explorer)
  expect(job().state).toBe('idle')
  expect(tried).toEqual([hash('1'), hash('3')])
  expect(await loaded(db)).toEqual([hash('3')])
})

test('an included account whose address the registry knows is passed over', async () => {
  const db = await seeded()
  const router = registry([{ chain: 1, address: address('a'), name: 'Acme swap', kind: 'dex' }])
  const { explorer, froms } = scripted([])
  await discover(db, fetch, explorer, undefined, router)
  expect(job().state).toBe('idle')
  expect(froms).toEqual([])
  expect((await overview(db, router)).crawls).toEqual([])
})

test('Stop during the price fill sends no further request', async () => {
  const db = await seeded()
  await db.write(
    q.updateTable('token').set({ id: native }).where('id', '=', coin),
    ...land(listing, { type: 'settle', through: 40, held: {} }, [
      { ...touch('1', 10, true), time: Date.parse('2022-03-01') },
      { ...touch('2', 20, true), time: Date.parse('2023-03-01') },
    ]),
  )
  const asked: string[] = []
  const priced: Fetch = async (provider, path) => {
    asked.push(`${provider} ${path}`)
    cancel()
    return { coins: {} }
  }
  await discover(
    db,
    priced,
    scripted([{ touches: [], through: 40, head: 40, more: false }]).explorer,
  )
  expect(job().state).toBe('stopped')
  expect(asked).toHaveLength(1)
})
