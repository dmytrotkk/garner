import { expect, test } from 'bun:test'
import { migrated } from '../../host/fresh.ts'
import type { Held } from './classify.ts'
import type { Fetch } from './host.ts'
import { type Address, type Day, type DeploymentId, type Price, q, quote } from './schema.ts'
import { type Coin, fill, quotes, valuer } from './values.ts'

const wallet: Address = `0x${'a1'.repeat(20)}`
const native: DeploymentId = 'eip155:1/native'
const token: DeploymentId = `eip155:1/erc20:0x${'c2'.repeat(20)}`
const junk: DeploymentId = `eip155:1/erc20:0x${'c3'.repeat(20)}`
const ether: Coin = { id: 'coingecko:ethereum', symbol: 'ETH', name: 'Ethereum' }
const acme: Coin = { id: 'coingecko:acme', symbol: 'ACME', name: 'Acme' }
const facts = {
  decimals: new Map([
    [native, 18],
    [token, 6],
    [junk, 0],
  ]),
  coins: new Map([
    [native, ether],
    [token, acme],
  ]),
}
const at = (day: Day) => Date.parse(`${day}T15:00:00Z`)
const held = (assetId: DeploymentId, quantity: bigint): Held => ({ wallet, assetId, quantity })

const rows: Price[] = [
  { assetId: 'coingecko:ethereum', day: '2024-03-08', usd: 2000 },
  { assetId: 'coingecko:ethereum', day: '2024-03-10', usd: 2200 },
  { assetId: 'fiat:EUR', day: '2024-03-08', usd: 1.1 },
]

test('an amount is worth its coin on that very day, or nothing', () => {
  const worth = valuer(facts, quotes(rows, 'USD'))
  expect(worth(at('2024-03-08'))(held(native, 5n * 10n ** 17n))).toEqual({
    wallet,
    assetId: native,
    quantity: 5n * 10n ** 17n,
    amount: 0.5,
    symbol: 'ETH',
    value: 1000,
  })
  expect(worth(at('2024-03-09'))(held(native, 10n ** 18n)).value).toBeNull()
  expect(worth(at('2024-03-08'))(held(token, 2_500_000n))).toMatchObject({
    amount: 2.5,
    symbol: 'ACME',
    value: null,
  })
  expect(worth(at('2024-03-08'))(held(junk, 7n))).toMatchObject({
    amount: 7,
    symbol: null,
    value: null,
  })
  const unknown: DeploymentId = `eip155:1/erc20:0x${'c4'.repeat(20)}`
  expect(worth(at('2024-03-08'))(held(unknown, 7n))).toMatchObject({ amount: null, value: null })
})

test('the display currency takes the rate of that day or the last business day before it', () => {
  const worth = valuer(facts, quotes(rows, 'EUR'))
  const one = held(native, 10n ** 18n)
  expect(worth(at('2024-03-08'))(one).value).toBeCloseTo(2000 / 1.1)
  expect(worth(at('2024-03-10'))(one).value).toBeCloseTo(2200 / 1.1)
  const late = [...rows, { assetId: 'coingecko:ethereum', day: '2024-03-20', usd: 2300 } as Price]
  expect(valuer(facts, quotes(late, 'EUR'))(at('2024-03-20'))(one).value).toBeNull()
})

function served() {
  const asked: string[] = []
  const fetch: Fetch = async (provider, path) => {
    asked.push(`${provider} ${path}`)
    if (provider === 'llama') {
      const id = /^\/chart\/([^?]+)\?/.exec(path)?.[1] ?? ''
      const prices = id === acme.id ? [] : [{ timestamp: at('2023-06-01') / 1000, price: 1800 }]
      return { coins: { [id]: { prices } } }
    }
    return { rates: { '2023-05-31': { USD: 1.07 }, '2023-06-01': { USD: 1.08 } } }
  }
  return { fetch, asked }
}

test('missing days are asked a whole year a coin, once, and stored with the coin', async () => {
  const db = await migrated()
  const { fetch, asked } = served()
  const now = at('2024-02-10')
  const wanted = [
    { coin: ether, day: '2023-06-01' as Day },
    { coin: ether, day: '2023-07-04' as Day },
    { coin: acme, day: '2024-01-05' as Day },
    { coin: ether, day: '2024-02-10' as Day },
  ]
  await fill(db, fetch, wanted, 'USD', now)
  expect(asked).toEqual([
    'llama /chart/coingecko:ethereum?start=1672574400&span=365&period=1d',
    'llama /chart/coingecko:acme?start=1704110400&span=40&period=1d',
  ])
  expect(await db.read(q.selectFrom('price').select(['assetId', 'day', 'usd']))).toEqual([
    { assetId: 'coingecko:ethereum', day: '2023-06-01', usd: 1800 },
  ])
  await fill(db, fetch, wanted, 'USD', now)
  expect(asked).toHaveLength(2)
  await fill(db, fetch, wanted, 'USD', now + 86_400_000)
  expect(asked.slice(2)).toEqual([
    'llama /chart/coingecko:ethereum?start=1704110400&span=41&period=1d',
  ])
})

test('rates for a display currency are asked once for the days that lack one', async () => {
  const db = await migrated()
  const { fetch, asked } = served()
  const wanted = [
    { coin: ether, day: '2023-06-01' as Day },
    { coin: ether, day: '2023-06-03' as Day },
  ]
  await fill(db, fetch, wanted, 'EUR', at('2024-02-10'))
  expect(asked.filter((line) => line.startsWith('frankfurter'))).toEqual([
    'frankfurter /2022-12-27..2023-12-31?base=EUR&symbols=USD',
  ])
  expect(
    await db.read(
      q.selectFrom('price').select(['day', 'usd']).where('assetId', '=', 'fiat:EUR').orderBy('day'),
    ),
  ).toEqual([
    { day: '2023-05-31', usd: 1.07 },
    { day: '2023-06-01', usd: 1.08 },
  ])
  await fill(db, fetch, wanted, 'EUR', at('2024-02-10'))
  expect(asked.filter((line) => line.startsWith('frankfurter'))).toHaveLength(1)
})

test('a filled year leaves stored days as they were, and a day it answers is not remembered as open', async () => {
  const db = await migrated()
  const { fetch, asked } = served()
  const wanted = [{ coin: ether, day: '2023-06-01' as Day }]
  await db.write(
    q.insertInto('asset').values({
      id: ether.id,
      canonical: ether.id,
      symbol: 'ETH',
      name: 'Ethereum',
      decimals: 18,
    }),
  )
  await db.write(quote([{ assetId: ether.id, day: '2023-06-01', usd: 1700 }]))
  await fill(
    db,
    fetch,
    [...wanted, { coin: ether, day: '2023-06-02' as Day }],
    'USD',
    at('2024-02-10'),
  )
  expect(await db.read(q.selectFrom('price').select(['day', 'usd']))).toEqual([
    { day: '2023-06-01', usd: 1700 },
  ])
  await db.write(q.deleteFrom('price'))
  await fill(db, fetch, wanted, 'USD', at('2024-02-10'))
  expect(asked).toHaveLength(2)
  expect(await db.read(q.selectFrom('price').select(['day', 'usd']))).toEqual([
    { day: '2023-06-01', usd: 1800 },
  ])
})

test('a chart that fails ends the charts of this run, after the rates were asked', async () => {
  const db = await migrated()
  const asked: string[] = []
  const fetch: Fetch = async (provider, path) => {
    asked.push(provider)
    if (provider === 'llama') throw new Error(`refused ${path}`)
    return { rates: { '2023-06-01': { USD: 1.08 } } }
  }
  const wanted = [
    { coin: ether, day: '2023-06-01' as Day },
    { coin: acme, day: '2023-06-01' as Day },
  ]
  await fill(db, fetch, wanted, 'EUR', at('2024-02-10'))
  expect(asked).toEqual(['frankfurter', 'llama'])
  expect(await db.read(q.selectFrom('price').select('assetId'))).toEqual([{ assetId: 'fiat:EUR' }])
  await fill(db, fetch, wanted, 'EUR', at('2024-02-10'))
  expect(asked).toEqual(['frankfurter', 'llama', 'llama'])
})
