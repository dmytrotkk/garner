import { expect, test } from 'bun:test'
import { pad, toEventSelector, toHex } from 'viem'
import { account, institution, migrated } from '../../host/fresh.ts'
import type { Effect } from './classify.ts'
import { include, keep, type Listing, land } from './crawl.ts'
import { overview } from './discovery.ts'
import type { Log, Touch, Tx } from './explorer.ts'
import { type Claim, registry } from './known.ts'
import { reading } from './reading.ts'
import { tag } from './roles.ts'
import { type Address, type DeploymentId, type Hash, q, quote } from './schema.ts'
import type { Valued } from './values.ts'

const address = (pair: string): Address => `0x${pair.repeat(20)}`
const main = address('a1')
const cold = address('a2')
const friend = address('b1')
const deposit = address('b2')
const coin = address('c2')
const junk = address('c3')
const distributor = address('d3')
const native: DeploymentId = 'eip155:1/native'
const acme: DeploymentId = `eip155:1/erc20:${coin}`
const spam: DeploymentId = `eip155:1/erc20:${junk}`

const bounty: Claim = {
  name: 'Acme delegation bounty',
  topic: toEventSelector('Claimed(address,uint256,address,uint256)'),
  holder: 0,
  destination: 2,
  amount: 3,
  words: 4,
}
const known = registry([
  { chain: 1, address: distributor, name: 'Acme staking', kind: 'staking', claims: [bounty] },
])

const word = (value: Address | bigint) =>
  pad(typeof value === 'bigint' ? toHex(value) : value, { size: 32 })
const moved = (index: number, from: Address, to: Address, amount: bigint): Log => ({
  index,
  address: coin,
  topics: [toEventSelector('Transfer(address,address,uint256)'), word(from), word(to)],
  data: word(amount),
})
const claimed = (index: number, holder: Address, to: Address, amount: bigint): Log => ({
  index,
  address: distributor,
  topics: [bounty.topic],
  data: `0x${[holder, 7n, to, amount].map((value) => word(value).slice(2)).join('')}` as Hash,
})

const day = Date.parse('2024-03-08T12:00:00Z')
const hash = (index: number): Hash => `0x${index.toString(16).padStart(64, '0')}`
const tx = (index: number, rest: Partial<Tx>): Tx => ({
  chain: 1,
  hash: hash(index),
  block: index,
  position: 0,
  time: day + index,
  from: main,
  to: friend,
  created: null,
  value: 0n,
  input: '0x',
  status: 'success',
  fee: 10n ** 15n,
  logs: [],
  calls: [],
  ...rest,
})
const touch = (index: number, signed: boolean, hits: Touch['hits']): Touch => ({
  hash: hash(index),
  block: index,
  time: day + index,
  signed,
  hits,
})
const hit = (peer: Address | null, assetId: DeploymentId, quantity: bigint, decimals = 18) => ({
  peer,
  assetId,
  quantity,
  decimals,
})
const listing = (accountId: string): Listing => ({
  accountId,
  chain: 1,
  state: 'listing',
  from: 0,
})

async function seeded() {
  const db = await migrated()
  await db.write(
    q.insertInto('institution').values(institution('i')),
    q.insertInto('account').values([account('main', 'i', main), account('cold', 'i', cold)]),
    q.insertInto('token').values([
      { id: native, coin: 'ethereum', symbol: 'eth', name: 'Ethereum', rank: 1, seenAt: 1 },
      { id: acme, coin: 'acme', symbol: 'acme', name: 'Acme', rank: 2, seenAt: 1 },
    ]),
    q.insertInto('asset').values({
      id: 'coingecko:acme',
      canonical: 'coingecko:acme',
      symbol: 'ACME',
      name: 'Acme',
      decimals: 18,
    }),
    include('main', [1]),
    include('cold', [1]),
  )
  await db.write(quote([{ assetId: 'coingecko:acme', day: '2024-03-08', usd: 0.5 }]))
  return db
}

test('the page reads events, candidates, holes and mismatches from the rows alone', async () => {
  const db = await seeded()
  const pay = 2n * 10n ** 18n
  const claim = 40n * 10n ** 18n
  const settle = (held: Record<string, string>) => ({ type: 'settle', through: 9, held }) as const
  await db.write(
    ...land(listing('main'), settle({ [native]: '0', [acme]: '0' }), [
      touch(1, true, [hit(friend, native, -pay)]),
      touch(2, true, []),
      touch(3, false, [hit(friend, spam, 500n, 0)]),
      touch(4, true, [hit(deposit, native, -pay)]),
    ]),
  )
  await db.write(
    ...land(listing('cold'), settle({ [native]: '0', [acme]: claim.toString() }), [
      touch(2, false, [hit(distributor, acme, claim)]),
    ]),
  )
  await db.write(
    keep(tx(1, { value: pay })),
    keep(
      tx(2, {
        to: distributor,
        input: '0xabcd',
        logs: [moved(0, distributor, cold, claim), claimed(1, main, cold, claim)],
      }),
    ),
    keep(tx(4, { to: deposit, value: pay + 1n })),
    tag(1, deposit, { kind: 'exchange', exchange: 'Kraken' }),
  )
  const read = await reading(db, known)
  const fee: Effect<Address, Valued> = {
    kind: 'fee',
    amount: {
      wallet: main,
      assetId: native,
      quantity: 10n ** 15n,
      amount: 0.001,
      symbol: 'ETH',
      value: null,
    },
  }
  expect(read.currency).toBe('USD')
  expect(read.events.map(({ hash, effects }) => [hash, effects])).toEqual([
    [
      hash(4),
      [
        {
          kind: 'deposit',
          exchange: 'Kraken',
          at: deposit,
          amount: {
            wallet: main,
            assetId: native,
            quantity: pay + 1n,
            amount: 2,
            symbol: 'ETH',
            value: null,
          },
        },
        fee,
      ],
    ],
    [
      hash(3),
      [
        {
          kind: 'received',
          from: { kind: 'wallet', id: friend, role: 'candidate' },
          amount: {
            wallet: main,
            assetId: spam,
            quantity: 500n,
            amount: 500,
            symbol: null,
            value: null,
          },
          unsought: true,
        },
      ],
    ],
    [
      hash(2),
      [
        {
          kind: 'reward',
          source: bounty.name,
          amount: {
            wallet: main,
            assetId: acme,
            quantity: claim,
            amount: 40,
            symbol: 'ACME',
            value: 20,
          },
        },
        {
          kind: 'move',
          to: cold,
          amount: {
            wallet: main,
            assetId: acme,
            quantity: claim,
            amount: 40,
            symbol: 'ACME',
            value: 20,
          },
        },
        fee,
      ],
    ],
    [
      hash(1),
      [
        {
          kind: 'sent',
          to: { kind: 'wallet', id: friend, role: 'candidate' },
          amount: {
            wallet: main,
            assetId: native,
            quantity: pay,
            amount: 2,
            symbol: 'ETH',
            value: null,
          },
          unsought: false,
        },
        fee,
      ],
    ],
  ])
  expect(read.candidates).toEqual([
    { chain: 1, address: friend, evidence: [{ kind: 'paid', by: main, times: 1 }] },
  ])
  expect(read.holes).toEqual([
    {
      over: true,
      amount: {
        wallet: main,
        assetId: native,
        quantity: 2n * pay + 1n + 3n * 10n ** 15n,
        amount: 4.003,
        symbol: 'ETH',
        value: null,
      },
    },
  ])
  expect(read.mismatched).toBe(1)
  expect(read.wanted).toContainEqual({
    coin: { id: 'coingecko:acme', symbol: 'ACME', name: 'Acme' },
    day: '2024-03-08',
  })
})

test('a wallet is not checked against its balance while a transaction it needs is not loaded', async () => {
  const db = await seeded()
  await db.write(
    ...land(listing('main'), { type: 'settle', through: 9, held: { [native]: '5' } }, [
      touch(1, true, []),
    ]),
  )
  expect((await reading(db, known)).holes).toEqual([])
  await db.write(keep(tx(1, { fee: 0n })))
  expect((await reading(db, known)).holes).toHaveLength(1)
})

test('a database with nothing included reads as nothing', async () => {
  expect(await reading(await migrated(), known)).toEqual({
    currency: 'USD',
    events: [],
    candidates: [],
    holes: [],
    mismatched: 0,
    wanted: [],
  })
})

test('a coin the registry lists needs no coin list: a claim a stranger made for an own wallet is loaded, sought and priced', async () => {
  const db = await seeded()
  const listed = registry([
    { chain: 1, address: distributor, name: 'Acme staking', kind: 'staking', claims: [bounty] },
    {
      chain: 1,
      address: coin,
      name: 'Acme',
      kind: 'token',
      coin: 'acme',
      symbol: 'ACME',
      decimals: 18,
    },
  ])
  const claim = 40n * 10n ** 18n
  await db.write(
    q.deleteFrom('token'),
    ...land(listing('main'), { type: 'batch', through: 9 }, [
      touch(2, false, [hit(distributor, acme, claim)]),
    ]),
  )
  expect((await overview(db, known)).work).toMatchObject({ kind: 'list' })
  await db.write(q.updateTable('crawl').set({ state: 'listed', held: '{}' }))
  expect((await overview(db, known)).work).toBeNull()
  expect((await overview(db, listed)).work).toMatchObject({ kind: 'load' })
  await db.write(
    keep(
      tx(2, {
        from: friend,
        to: distributor,
        input: '0xabcd',
        logs: [moved(0, distributor, main, claim), claimed(1, friend, main, claim)],
      }),
    ),
  )
  const read = await reading(db, listed)
  expect(read.events.map(({ effects }) => effects)).toEqual([
    [
      {
        kind: 'received',
        from: { kind: 'known', role: 'staking', name: 'Acme staking' },
        amount: {
          wallet: main,
          assetId: acme,
          quantity: claim,
          amount: 40,
          symbol: 'ACME',
          value: 20,
        },
        unsought: false,
      },
    ],
  ])
  expect(read.candidates).toEqual([
    { chain: 1, address: friend, evidence: [{ kind: 'claimant', to: main }] },
  ])
})

test('a wallet is checked against the sends up to the block its own balance was read at', async () => {
  const db = await seeded()
  const fee = 10n ** 15n
  await db.write(
    ...land(listing('main'), { type: 'settle', through: 9, held: { [native]: '0' } }, []),
    ...land(
      listing('cold'),
      { type: 'settle', through: 20, held: { [native]: (5n - fee).toString() } },
      [touch(5, false, [hit(friend, native, 10n)]), touch(15, true, [hit(main, native, -5n)])],
    ),
  )
  await db.write(
    keep(tx(5, { from: friend, to: cold, value: 10n })),
    keep(tx(15, { from: cold, to: main, value: 5n })),
  )
  expect((await reading(db, known)).holes).toEqual([])
  await db.write(q.updateTable('crawl').set({ block: 20 }).where('accountId', '=', 'main'))
  expect((await reading(db, known)).holes).toMatchObject([
    { over: false, amount: { wallet: main } },
  ])
})

test('an account is own only once it is included, whoever made it', async () => {
  const db = await seeded()
  await db.write(
    q.deleteFrom('crawl').where('accountId', '=', 'cold'),
    ...land(listing('main'), { type: 'batch', through: 9 }, [
      touch(1, true, [hit(cold, native, -5n)]),
      touch(3, false, [hit(cold, spam, 6n, 0)]),
    ]),
  )
  await db.write(keep(tx(1, { to: cold, value: 5n })))
  const before = await reading(db, known)
  expect(before.candidates).toEqual([])
  expect(before.events.map(({ effects }) => effects.map(({ kind }) => kind))).toEqual([
    ['received'],
    ['sent', 'fee'],
  ])
  await db.write(include('cold', [1]))
  const after = await reading(db, known)
  expect(after.candidates).toEqual([])
  expect(after.events.map(({ effects }) => effects.map(({ kind }) => kind))).toEqual([
    ['move'],
    ['move', 'fee'],
  ])
})

test('an address that is an account, included or not, is nothing to confirm', async () => {
  const db = await seeded()
  await db.write(
    q.deleteFrom('crawl').where('accountId', '=', 'cold'),
    ...land(listing('main'), { type: 'batch', through: 9 }, [
      touch(1, true, [hit(cold, native, -5n)]),
      touch(2, true, [hit(friend, native, -5n)]),
    ]),
  )
  await db.write(keep(tx(1, { to: cold, value: 5n })), keep(tx(2, { value: 5n })))
  expect((await reading(db, known)).candidates.map(({ address }) => address)).toEqual([friend])
})

test('an included account whose address the registry knows is not read as own', async () => {
  const db = await seeded()
  await db.write(
    q.insertInto('account').values(account('oops', 'i', distributor)),
    include('oops', [1]),
    ...land(listing('main'), { type: 'batch', through: 9 }, [
      touch(1, true, [hit(distributor, native, -5n)]),
    ]),
  )
  await db.write(keep(tx(1, { to: distributor, value: 5n })))
  expect((await reading(db, known)).events[0]?.effects[0]).toMatchObject({
    kind: 'sent',
    to: { kind: 'known', name: 'Acme staking' },
  })
  expect((await overview(db, known)).crawls.map(({ accountId }) => accountId)).toEqual([
    'cold',
    'main',
  ])
})

test('the native coin needs no coin list: a receipt is loaded, sought and checked', async () => {
  const db = await seeded()
  await db.write(
    q.deleteFrom('token'),
    q.deleteFrom('crawl').where('accountId', '=', 'cold'),
    ...land(listing('main'), { type: 'settle', through: 9, held: { [native]: '7' } }, [
      touch(1, false, [hit(friend, native, 7n)]),
    ]),
  )
  expect((await overview(db, known)).work).toMatchObject({ kind: 'load' })
  expect((await reading(db, known)).holes).toEqual([])
  await db.write(keep(tx(1, { from: friend, to: main, value: 7n })))
  const read = await reading(db, known)
  expect(read.holes).toEqual([])
  expect(read.events[0]?.effects).toMatchObject([{ kind: 'received', unsought: false }])
})
