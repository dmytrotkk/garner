import { expect, test } from 'bun:test'
import { pad, toEventSelector, toHex } from 'viem'
import {
  classify,
  type Effect,
  type Held,
  listed,
  type Party,
  type Seen,
  type View,
} from './classify.ts'
import type { Call, Log, Tx } from './explorer.ts'
import { type Claim, type Known, registry } from './known.ts'
import { evidence, type Place, place, read, roles, type Tag } from './roles.ts'
import type { Address, DeploymentId, Hash } from './schema.ts'

const address = (pair: string): Address => `0x${pair.repeat(20)}`
const main = address('a1')
const cold = address('a2')
const escrow = address('a3')
const friend = address('b1')
const deposit = address('b2')
const stranger = address('b3')
const solver = address('b4')
const pool = address('c1')
const coin = address('c2')
const junk = address('c3')
const stable = address('c4')
const wrapped = address('d1')
const router = address('d2')
const distributor = address('d3')
const grants = address('d4')

const word = (value: Address | bigint) =>
  pad(typeof value === 'bigint' ? toHex(value) : value, { size: 32 })
const words = (...values: (Address | bigint)[]): Hash =>
  `0x${values.map((value) => word(value).slice(2)).join('')}`

const bounty: Claim = {
  name: 'Acme delegation bounty',
  topic: toEventSelector('Claimed(address,uint256,address,uint256)'),
  holder: 0,
  destination: 2,
  amount: 3,
  words: 4,
}
const fee: Claim = {
  name: 'Acme validator fee',
  topic: toEventSelector('FeeClaimed(uint256,address,uint256)'),
  holder: null,
  destination: 1,
  amount: 2,
  words: 3,
}

const entries: readonly Known[] = [
  { chain: 1, address: distributor, name: 'Acme staking', kind: 'staking', claims: [bounty, fee] },
  { chain: 1, address: router, name: 'Acme swap', kind: 'dex' },
  { chain: 1, address: wrapped, name: 'Wrapped coin', kind: 'wrapped' },
  { chain: 1, address: grants, name: 'Acme grants', kind: 'vesting' },
]
const known = registry(entries)

const native: DeploymentId = 'eip155:1/native'
const erc20 = (contract: Address): DeploymentId => `eip155:1/erc20:${contract}`
const transfer = toEventSelector('Transfer(address,address,uint256)')
const moved = (index: number, token: Address, from: Address, to: Address, amount: bigint): Log => ({
  index,
  address: token,
  topics: [transfer, word(from), word(to)],
  data: word(amount),
})
const claimedLog = (index: number, holder: Address, to: Address, amount: bigint): Log => ({
  index,
  address: distributor,
  topics: [bounty.topic],
  data: words(holder, 7n, to, amount),
})
const call = (index: number, from: Address, to: Address, value: bigint): Call => ({
  index,
  type: 'call',
  from,
  to,
  value,
  ok: true,
})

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
  input: '0xabcd',
  status: 'success',
  fee: 21n,
  logs: [],
  calls: [],
  ...rest,
})

const accounts = new Map([
  [main, 'main'],
  [cold, 'cold'],
])

const sought = (assetId: DeploymentId) => assetId !== erc20(junk)

const view = (
  txs: readonly Tx[],
  tagged: ReadonlyMap<Place, Tag> = new Map(),
  own: ReadonlyMap<Address, string> = accounts,
): View => {
  const reads = txs.map((each) => read(each, known))
  return {
    role: roles(own, tagged, known, evidence(reads, own, sought)),
    sought,
  }
}

type Step = Effect<Address, Held>

const effects = (
  each: Tx,
  tagged?: ReadonlyMap<Place, Tag>,
  own?: ReadonlyMap<Address, string>,
): readonly Step[] => classify(read(each, known), view([each], tagged, own))?.effects ?? []

const held = (wallet: Address, assetId: DeploymentId, quantity: bigint): Held => ({
  wallet,
  assetId,
  quantity,
})

const gas: Step = { kind: 'fee', amount: held(main, native, 21n) }
const wallet = (
  id: Address,
  role: 'candidate' | 'external' | 'unknown' = 'unknown',
): Party<Address> => ({
  kind: 'wallet',
  id,
  role,
})

test('a plain send, a receipt, a mint and a burn each read as one effect, and only a signer pays gas', () => {
  expect(effects(tx({ value: 5n, input: '0x' }))).toEqual([
    {
      kind: 'sent',
      to: wallet(friend, 'candidate'),
      amount: held(main, native, 5n),
      unsought: false,
    },
    gas,
  ])
  expect(effects(tx({ from: friend, to: main, value: 5n }))).toEqual([
    { kind: 'received', from: wallet(friend), amount: held(main, native, 5n), unsought: false },
  ])
  const zero = address('00')
  expect(effects(tx({ from: friend, logs: [moved(0, stable, zero, main, 9n)] }))).toEqual([
    {
      kind: 'received',
      from: { kind: 'nobody' },
      amount: held(main, erc20(stable), 9n),
      unsought: false,
    },
  ])
  expect(effects(tx({ to: stable, logs: [moved(0, stable, main, zero, 9n)] }))).toEqual([
    {
      kind: 'sent',
      to: { kind: 'nobody' },
      amount: held(main, erc20(stable), 9n),
      unsought: false,
    },
    gas,
  ])
  expect(effects(tx({ to: stable }))).toEqual([gas])
  expect(effects(tx({ from: friend, to: stranger, value: 5n }))).toEqual([])
})

test('a send between own accounts is a move, and a send to or from a tagged exchange is custody', () => {
  expect(effects(tx({ to: cold, value: 5n, input: '0x' }))).toEqual([
    { kind: 'move', to: cold, amount: held(main, native, 5n) },
    gas,
  ])
  const tagged = new Map<Place, Tag>([
    [place(1, deposit), { kind: 'exchange', exchange: 'Kraken' }],
  ])
  expect(effects(tx({ to: deposit, value: 5n, input: '0x' }), tagged)).toEqual([
    { kind: 'deposit', exchange: 'Kraken', at: deposit, amount: held(main, native, 5n) },
    gas,
  ])
  expect(effects(tx({ from: deposit, to: main, value: 5n }), tagged)).toEqual([
    { kind: 'withdrawal', exchange: 'Kraken', at: deposit, amount: held(main, native, 5n) },
  ])
  const external = new Map<Place, Tag>([[place(1, deposit), { kind: 'external' }]])
  expect(effects(tx({ to: deposit, value: 5n, input: '0x' }), external)).toEqual([
    {
      kind: 'sent',
      to: wallet(deposit, 'external'),
      amount: held(main, native, 5n),
      unsought: false,
    },
    gas,
  ])
})

const reward = (to: Address): Step => ({
  kind: 'reward',
  source: bounty.name,
  amount: held(to, erc20(coin), 40n),
})
const claim = (holder: Address, to: Address, rest: Partial<Tx> = {}) =>
  tx({
    to: distributor,
    logs: [moved(0, coin, distributor, to, 40n), claimedLog(1, holder, to, 40n)],
    ...rest,
  })

test('a claim is a reward of the claimant, and a second effect says where it went', () => {
  expect(effects(claim(main, main))).toEqual([reward(main), gas])
  expect(effects(claim(main, cold))).toEqual([
    reward(main),
    { kind: 'move', to: cold, amount: held(main, erc20(coin), 40n) },
    gas,
  ])
  const tagged = new Map<Place, Tag>([
    [place(1, deposit), { kind: 'exchange', exchange: 'Coinbase' }],
  ])
  expect(effects(claim(main, deposit), tagged)).toEqual([
    reward(main),
    { kind: 'deposit', exchange: 'Coinbase', at: deposit, amount: held(main, erc20(coin), 40n) },
    gas,
  ])
  expect(effects(claim(main, stranger))).toEqual([
    reward(main),
    {
      kind: 'sent',
      to: wallet(stranger, 'candidate'),
      amount: held(main, erc20(coin), 40n),
      unsought: false,
    },
    gas,
  ])
})

test("a claim through a holder contract is the holder's reward once it is an account, the signer's before", () => {
  expect(effects(claim(escrow, main))).toEqual([reward(main), gas])
  const own = new Map([...accounts, [escrow, 'escrow']])
  expect(effects(claim(escrow, main), undefined, own)).toEqual([
    reward(escrow),
    { kind: 'move', to: main, amount: held(escrow, erc20(coin), 40n) },
    gas,
  ])
  expect(effects(claim(escrow, cold, { from: friend }))).toEqual([
    {
      kind: 'received',
      from: { kind: 'known', role: 'staking', name: 'Acme staking' },
      amount: held(cold, erc20(coin), 40n),
      unsought: false,
    },
  ])
})

test('a claim that names no holder belongs to the signer, under its own name', () => {
  const logs = [
    moved(0, coin, distributor, cold, 8n),
    { index: 1, address: distributor, topics: [fee.topic], data: words(7n, cold, 8n) },
  ]
  expect(effects(tx({ to: distributor, logs }))).toEqual([
    { kind: 'reward', source: fee.name, amount: held(main, erc20(coin), 8n) },
    { kind: 'move', to: cold, amount: held(main, erc20(coin), 8n) },
    gas,
  ])
})

test('a staking contract paying without its claim event, or a claim event with no payment, is no reward', () => {
  const paid: Party<Address> = { kind: 'known', role: 'staking', name: 'Acme staking' }
  expect(effects(tx({ to: distributor, logs: [moved(0, coin, distributor, main, 40n)] }))).toEqual([
    { kind: 'received', from: paid, amount: held(main, erc20(coin), 40n), unsought: false },
    gas,
  ])
  expect(effects(tx({ to: distributor, logs: [claimedLog(0, main, main, 40n)] }))).toEqual([gas])
  const forged = { ...claimedLog(1, main, main, 40n), address: stranger }
  expect(
    effects(tx({ to: stranger, logs: [moved(0, coin, stranger, main, 40n), forged] })),
  ).toEqual([
    {
      kind: 'received',
      from: wallet(stranger),
      amount: held(main, erc20(coin), 40n),
      unsought: false,
    },
    gas,
  ])
  const short = { ...claimedLog(1, main, main, 40n), data: words(main, 7n, main) }
  expect(
    effects(tx({ to: distributor, logs: [moved(0, coin, distributor, main, 40n), short] })),
  ).toEqual([
    { kind: 'received', from: paid, amount: held(main, erc20(coin), 40n), unsought: false },
    gas,
  ])
})

const swapped = toEventSelector('Swap(address,uint256,uint256,uint256,uint256,address)')
const emitted = (index: number, emitter: Address): Log => ({
  index,
  address: emitter,
  topics: [swapped],
  data: '0x',
})

test('assets out and other assets in are one swap, netted across pools, refunds and own wallets', () => {
  const logs = [
    moved(0, coin, main, pool, 100n),
    moved(1, stable, pool, router, 30n),
    moved(2, coin, pool, main, 2n),
    moved(3, stable, router, cold, 30n),
  ]
  expect(effects(tx({ to: router, logs }))).toEqual([
    {
      kind: 'swap',
      venue: { by: 'known', role: 'dex', name: 'Acme swap' },
      sold: [held(main, erc20(coin), 98n)],
      bought: [held(cold, erc20(stable), 30n)],
    },
    gas,
  ])
})

test('the venue is the dex called, else a dex that logged, else the kind of pool, else nothing', () => {
  const legs = [moved(0, coin, main, pool, 10n), moved(1, stable, pool, main, 3n)]
  const venue = (rest: Partial<Tx>) => {
    const [first] = effects(tx({ to: stranger, logs: legs, ...rest }))
    return first?.kind === 'swap' ? first.venue : undefined
  }
  expect(venue({ to: router })).toEqual({ by: 'known', role: 'dex', name: 'Acme swap' })
  expect(venue({ logs: [...legs, emitted(2, pool), emitted(3, router)] })).toEqual({
    by: 'known',
    role: 'dex',
    name: 'Acme swap',
  })
  expect(venue({ logs: [...legs, emitted(2, pool)] })).toEqual({ by: 'event', pool: 'v2' })
  expect(venue({ to: distributor })).toBeNull()
  expect(venue({})).toBeNull()
})

test('a swap a solver signed has no fee, and a wrap names the wrapped token', () => {
  const settled = tx({
    from: solver,
    to: router,
    logs: [moved(0, coin, main, router, 10n)],
    calls: [call(0, router, main, 3n)],
  })
  expect(effects(settled)).toEqual([
    {
      kind: 'swap',
      venue: { by: 'known', role: 'dex', name: 'Acme swap' },
      sold: [held(main, erc20(coin), 10n)],
      bought: [held(main, native, 3n)],
    },
  ])
  const minted = {
    index: 0,
    address: wrapped,
    topics: [toEventSelector('Deposit(address,uint256)'), word(main)],
    data: word(5n),
  }
  expect(effects(tx({ to: wrapped, value: 5n, logs: [minted] }))).toEqual([
    {
      kind: 'swap',
      venue: { by: 'known', role: 'wrapped', name: 'Wrapped coin' },
      sold: [held(main, native, 5n)],
      bought: [held(main, erc20(wrapped), 5n)],
    },
    gas,
  ])
  const unwrapped = tx({
    to: router,
    logs: [moved(0, coin, main, pool, 10n), moved(1, wrapped, pool, router, 3n)],
    calls: [call(0, router, main, 3n)],
  })
  expect(effects(unwrapped)[0]).toMatchObject({
    venue: { by: 'known', role: 'dex', name: 'Acme swap' },
  })
})

test('the same asset out and back is no swap: each send stays its own effect', () => {
  const logs = [moved(0, coin, main, pool, 10n), moved(1, coin, pool, cold, 10n)]
  expect(effects(tx({ to: pool, logs }))).toEqual([
    { kind: 'sent', to: wallet(pool), amount: held(main, erc20(coin), 10n), unsought: false },
    { kind: 'received', from: wallet(pool), amount: held(cold, erc20(coin), 10n), unsought: false },
    gas,
  ])
})

test('a token nobody asked for is unsought until an own account signs for it', () => {
  const airdrop = tx({ from: stranger, to: junk, logs: [moved(0, junk, stranger, main, 1000n)] })
  expect(effects(airdrop)).toEqual([
    {
      kind: 'received',
      from: wallet(stranger),
      amount: held(main, erc20(junk), 1000n),
      unsought: true,
    },
  ])
  const input: Hash = `0xa9059cbb${word(friend).slice(2)}${word(1n).slice(2)}`
  expect(effects(tx({ to: junk, input, logs: [moved(0, junk, main, friend, 1n)] }))).toEqual([
    {
      kind: 'sent',
      to: wallet(friend, 'candidate'),
      amount: held(main, erc20(junk), 1n),
      unsought: false,
    },
    gas,
  ])
  const dust = tx({ from: stranger, to: coin, logs: [moved(0, coin, stranger, main, 1n)] })
  expect(effects(dust)).toMatchObject([{ kind: 'received', unsought: false }])
})

test('effects do not depend on the order transactions are read in', () => {
  const all = [
    tx({ value: 5n, input: '0x' }),
    tx({ from: friend, to: main, value: 2n }),
    claim(main, stranger),
    tx({ to: cold, value: 1n, input: '0x' }),
  ]
  const events = (order: readonly Tx[]) =>
    order
      .map((each) => classify(read(each, known), view(order)))
      .toSorted((a, b) => (a?.time ?? 0) - (b?.time ?? 0))
  expect(events(all.toReversed())).toEqual(events(all))
  expect(events(all)[1]?.effects).toEqual([
    {
      kind: 'received',
      from: wallet(friend, 'candidate'),
      amount: held(main, native, 2n),
      unsought: false,
    },
  ])
})

test('a transaction that was only listed reads from its hits, and a hit between own accounts once', () => {
  const touch = (accountId: string, at: Address, hits: Seen['hits']): Seen => ({
    chain: 1,
    hash: `0x${'9'.repeat(64)}`,
    block: 5,
    time: 5000,
    signed: false,
    accountId,
    wallet: at,
    hits,
  })
  const hit = (peer: Address | null, assetId: DeploymentId, quantity: bigint) => ({
    peer,
    assetId,
    quantity,
    decimals: 18,
  })
  const seen = view([])
  expect(
    listed(
      [
        touch('main', main, [hit(stranger, erc20(junk), 7n), hit(cold, erc20(junk), -3n)]),
        touch('cold', cold, [hit(main, erc20(junk), 3n), hit(null, erc20(coin), 1n)]),
      ],
      seen,
    )?.effects,
  ).toEqual([
    {
      kind: 'received',
      from: wallet(stranger),
      amount: held(main, erc20(junk), 7n),
      unsought: true,
    },
    { kind: 'move', to: cold, amount: held(main, erc20(junk), 3n) },
    {
      kind: 'received',
      from: { kind: 'nobody' },
      amount: held(cold, erc20(coin), 1n),
      unsought: false,
    },
  ])
  expect(listed([touch('main', main, [])], seen)).toBeNull()
  expect(listed([touch('main', main, [hit(cold, erc20(junk), 3n)])], seen)?.effects).toEqual([
    { kind: 'move', to: main, amount: held(cold, erc20(junk), 3n) },
  ])
  const signed = { ...touch('main', main, [hit(friend, erc20(junk), -3n)]), signed: true }
  expect(listed([signed], seen)?.effects).toEqual([
    { kind: 'sent', to: wallet(friend), amount: held(main, erc20(junk), 3n), unsought: false },
  ])
})
