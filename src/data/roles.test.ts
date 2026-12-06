import { expect, test } from 'bun:test'
import { pad, toEventSelector, toHex } from 'viem'
import { account, institution, migrated } from '../../host/fresh.ts'
import { crawls } from './crawl.ts'
import type { Log, Tx } from './explorer.ts'
import { type Claim, registry } from './known.ts'
import { adopt, evidence, place, read, roles, strip, tag, tags, untag } from './roles.ts'
import { type Address, type DeploymentId, type Hash, q } from './schema.ts'

const address = (pair: string): Address => `0x${pair.repeat(20)}`
const main = address('a1')
const cold = address('a2')
const friend = address('b1')
const sender = address('b2')
const holder = address('b3')
const pool = address('c1')
const coin = address('c2')
const router = address('d2')
const distributor = address('d3')

const word = (value: Address | bigint) =>
  pad(typeof value === 'bigint' ? toHex(value) : value, { size: 32 })
const transfer = toEventSelector('Transfer(address,address,uint256)')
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
  { chain: 1, address: router, name: 'Acme swap', kind: 'dex' },
])

const moved = (index: number, from: Address, to: Address, amount: bigint): Log => ({
  index,
  address: coin,
  topics: [transfer, word(from), word(to)],
  data: word(amount),
})
const claimed = (by: Address, to: Address): Log[] => [
  moved(0, distributor, to, 40n),
  {
    index: 1,
    address: distributor,
    topics: [bounty.topic],
    data: `0x${[by, 7n, to, 40n].map((value) => word(value).slice(2)).join('')}` as Hash,
  },
]

let count = 0
const tx = (rest: Partial<Tx> = {}): Tx => ({
  chain: 1,
  hash: `0x${(++count).toString(16).padStart(64, '0')}`,
  block: count,
  position: 0,
  time: count * 1000,
  from: main,
  to: friend,
  created: null,
  value: 0n,
  input: '0x',
  status: 'success',
  fee: 21n,
  logs: [],
  calls: [],
  ...rest,
})

const own = new Set([main, cold])
const junk: DeploymentId = `eip155:1/erc20:${address('c9')}`
const sought = (assetId: DeploymentId) => assetId !== junk
const found = (...txs: Tx[]) =>
  Object.fromEntries(
    evidence(
      txs.map((each) => read(each, known)),
      own,
      sought,
    ),
  )
const calling = (selector: string, to: Address, amount: bigint): Hash =>
  `0x${selector}${word(to).slice(2)}${word(amount).slice(2)}`
const transferring = (to: Address, amount: bigint) => calling('a9059cbb', to, amount)

test('an address an own account chose to pay is evidence, counted, and more once it pays back', () => {
  const token = tx({
    to: coin,
    input: transferring(friend, 9n),
    logs: [moved(0, main, friend, 9n)],
  })
  expect(found(tx({ value: 5n }), token)).toEqual({
    [place(1, friend)]: [{ kind: 'paid', by: main, times: 2 }],
  })
  expect(found(tx({ value: 5n }), tx({ from: friend, to: cold, value: 1n }))).toEqual({
    [place(1, friend)]: [{ kind: 'paid', by: main, times: 1 }, { kind: 'returned' }],
  })
  expect(found(tx({ from: friend, to: cold, value: 1n }), tx({ value: 5n }))).toEqual({
    [place(1, friend)]: [{ kind: 'paid', by: main, times: 1 }],
  })
})

test('nobody can write themselves in: a sender, a contract call, a pool and a pulled token give nothing', () => {
  expect(found(tx({ from: sender, to: main, value: 5n }))).toEqual({})
  expect(found(tx({ to: router, value: 5n, input: '0xabcd' }))).toEqual({})
  expect(found(tx({ to: router, input: '0xabcd', logs: [moved(0, main, pool, 9n)] }))).toEqual({})
  expect(
    found(tx({ from: sender, to: coin, input: '0x23b872dd', logs: [moved(0, main, sender, 3n)] })),
  ).toEqual({})
  expect(found(tx({ to: cold, value: 5n }))).toEqual({})
})

test('a token transfer counts only as the call the account made, to the address it named', () => {
  const approved = tx({
    to: coin,
    input: calling('095ea7b3', router, 9n),
    logs: [moved(0, main, friend, 1n)],
  })
  const taxed = tx({
    to: coin,
    input: transferring(friend, 100n),
    logs: [moved(0, main, friend, 95n), moved(1, main, sender, 5n)],
  })
  expect(found(approved)).toEqual({})
  expect(found(taxed)).toEqual({ [place(1, friend)]: [{ kind: 'paid', by: main, times: 1 }] })
})

test('a token nobody asked for cannot say an address paid back', () => {
  const fake: Log = { ...moved(0, friend, main, 1n), address: address('c9') }
  expect(found(tx({ value: 5n }), tx({ from: sender, to: address('c9'), logs: [fake] }))).toEqual({
    [place(1, friend)]: [{ kind: 'paid', by: main, times: 1 }],
  })
})

test('a claim names both ends: who an own claim paid, and whose claim paid an own account', () => {
  expect(found(tx({ to: distributor, input: '0xabcd', logs: claimed(main, friend) }))).toEqual({
    [place(1, friend)]: [{ kind: 'claimed', by: main }],
  })
  expect(
    found(tx({ from: sender, to: distributor, input: '0xabcd', logs: claimed(holder, cold) })),
  ).toEqual({
    [place(1, holder)]: [{ kind: 'claimant', to: cold }],
    [place(1, sender)]: [{ kind: 'claimant', to: cold }],
  })
  expect(found(tx({ to: distributor, input: '0xabcd', logs: claimed(holder, main) }))).toEqual({
    [place(1, holder)]: [{ kind: 'claimant', to: main }],
  })
  expect(
    found(tx({ from: sender, to: distributor, input: '0xabcd', logs: claimed(holder, friend) })),
  ).toEqual({})
})

test('a role is the account, then the answer, then the registry, then the evidence', () => {
  const paid = evidence(
    [read(tx({ value: 5n }), known), read(tx({ to: router, value: 5n }), known)],
    own,
    sought,
  )
  const accounts = new Map([[main, 'main']])
  const role = roles(
    accounts,
    new Map([
      [place(1, main), { kind: 'external' }],
      [place(1, distributor), { kind: 'exchange', exchange: 'Kraken' }],
    ]),
    known,
    paid,
  )
  expect(role(1, main)).toEqual({ kind: 'own', accountId: 'main' })
  expect(role(1, distributor)).toEqual({ kind: 'exchange', exchange: 'Kraken' })
  expect(role(1, router)).toMatchObject({ kind: 'known', known: { name: 'Acme swap' } })
  expect(role(1, friend)).toEqual({
    kind: 'candidate',
    evidence: [{ kind: 'paid', by: main, times: 1 }],
  })
  expect(role(1, sender)).toEqual({ kind: 'unknown' })
  expect(role(10, router)).toEqual({ kind: 'unknown' })
})

test('an answer is stored per chain and address, replaced whole, and forgotten', async () => {
  const db = await migrated()
  await db.write(
    tag(1, friend, { kind: 'exchange', exchange: 'Coinbase' }),
    tag(1, sender, { kind: 'external' }),
  )
  await db.write(
    tag(1, friend, { kind: 'external' }),
    tag(10, friend, { kind: 'exchange', exchange: 'Other' }),
  )
  expect(Object.fromEntries(await tags(db))).toEqual({
    [place(1, friend)]: { kind: 'external' },
    [place(1, sender)]: { kind: 'external' },
    [place(10, friend)]: { kind: 'exchange', exchange: 'Other' },
  })
  await db.write(untag(1, friend))
  expect([...(await tags(db)).keys()]).toEqual([place(1, sender), place(10, friend)])
})

test('adopting an account includes it on every chain asked and forgets what was answered about its address', async () => {
  const db = await migrated()
  await db.write(
    q.insertInto('institution').values(institution('i')),
    q.insertInto('account').values(account('a', 'i', friend)),
    tag(1, friend, { kind: 'external' }),
    tag(10, friend, { kind: 'exchange', exchange: 'Kraken' }),
    tag(1, sender, { kind: 'external' }),
  )
  await db.write(...adopt('a', friend, [1, 10]))
  expect(await crawls(db)).toEqual([
    { accountId: 'a', chain: 1, state: 'listing', from: 0 },
    { accountId: 'a', chain: 10, state: 'listing', from: 0 },
  ])
  expect([...(await tags(db)).keys()]).toEqual([place(1, sender)])
  await db.write(tag(10, sender, { kind: 'external' }), strip(sender))
  expect(await tags(db)).toEqual(new Map())
  expect(await crawls(db)).toHaveLength(2)
})
