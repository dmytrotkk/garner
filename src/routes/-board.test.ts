import { expect, test } from 'bun:test'
import { parseUnits } from 'viem'
import { account, coin, held, institution, migrated, moved } from '../../host/fresh.ts'
import { categories, categorize, pending, setRule } from '../data/categories.ts'
import { include, keep, land } from '../data/crawl.ts'
import type { Touch, Tx } from '../data/explorer.ts'
import { proposals } from '../data/flows.ts'
import { closes, worths } from '../data/history.ts'
import { movements } from '../data/ledger.ts'
import { createMerchant, identify, merchants } from '../data/merchants.ts'
import { portfolio } from '../data/portfolio.ts'
import { parse } from '../data/query.ts'
import { type Address, type Day, dayOf, type Hash, q } from '../data/schema.ts'
import { setSetting } from '../data/settings.ts'
import { totalsOf, valuation } from '../data/spending.ts'
import { say, words } from '../data/subscriptions.ts'
import { decide } from '../data/transfers.ts'
import {
  between,
  billOf,
  boardOf,
  cents,
  chainedOf,
  chainOf,
  coverOn,
  cryptoBoardOf,
  dueOf,
  monthsAhead,
  renewalsOf,
} from './-board.ts'
import { matching } from './-search.tsx'
import { grouped, monthlyOf } from './-subscriptions.ts'

const eth = coin('coingecko:ethereum', 'ETH')
const now = Date.parse('2026-04-10T12:00:00Z')
const wei = (amount: string) => parseUnits(amount, 18).toString()

async function owned() {
  const db = await migrated()
  const entry = (accountId: string, day: Day, amount: string, memo: string) =>
    moved(accountId, 'fiat:EUR', day, wei(amount), memo)
  await db.write(
    q.insertInto('asset').values([coin('fiat:EUR', 'EUR'), eth]),
    q.insertInto('price').values([
      { assetId: 'fiat:EUR', day: '2026-01-01', usd: 1.25 },
      { assetId: 'fiat:EUR', day: '2026-02-27', usd: 1.25 },
      { assetId: eth.id, day: '2026-03-01', usd: 2000 },
      { assetId: eth.id, day: '2026-04-05', usd: 2000 },
      { assetId: eth.id, day: '2026-04-09', usd: 2500 },
    ]),
    setSetting('currency', 'EUR'),
  )
  await db.write(
    q
      .insertInto('institution')
      .values([institution('vault'), institution('bank', 'Bank'), institution('card')]),
    q
      .insertInto('account')
      .values([account('cold', 'vault'), account('current', 'bank'), account('spare', 'card')]),
    q.insertInto('balance').values(held('cold', eth.id, '2026-03-01', wei('1'))),
    q
      .insertInto('entry')
      .values([
        entry('current', '2026-01-02', '1000', 'Payroll'),
        entry('current', '2026-01-05', '-40', 'Shop'),
        entry('current', '2026-02-06', '10', 'Shop'),
        entry('current', '2026-02-07', '-100', 'Out'),
        entry('spare', '2026-02-08', '99', 'In'),
        entry('current', '2026-03-03', '-25', 'Kiosk'),
        entry('current', '2026-03-04', '-60', 'Sent'),
        entry('spare', '2026-03-05', '60', 'Got'),
      ]),
  )
  const id = async (name: string) =>
    (await categories(db)).find((category) => category.name === name)?.id ?? ''
  await setRule(db, 'shop', await id('Groceries'))
  await setRule(db, 'payroll', await id('Salary'))
  await identify(db, 'shop', (await createMerchant(db, { name: 'Corner', kind: 'shop' })).id)
  const load = async (imported: ReadonlyMap<string, number> = new Map()) => {
    const [rows, overview, businesses, history, sorted] = await Promise.all([
      movements(db),
      portfolio(db),
      merchants(db),
      worths(db, now),
      categories(db),
    ])
    const context = await valuation(db, rows)
    const series = await closes(db, [eth.id], context.currency, now)
    const data = {
      ...overview,
      rows,
      words: await words(db),
      context,
      merchants: businesses,
      byCategory: new Map(sorted.map((category) => [category.id, category])),
      proposed: proposals(rows),
    }
    const extra = { ...history, closes: series, imported }
    const total = (q: string) => matching(data, parse(q, dayOf(now))).total
    const { onchain } = await chainedOf(db, Promise.resolve({ loaderData: data }))
    return {
      ...boardOf(data, extra, now),
      onchain: chainOf(data, onchain),
      crypto: cryptoBoardOf(data, extra, now),
      groups: grouped(data, now),
      total,
    }
  }
  return { db, load }
}

test('the crypto board holds only coins, their places, accounts and line, and no movements', async () => {
  const { load } = await owned()
  const { scope, accounts, hues, crypto } = await load()
  expect([scope, crypto.scope]).toEqual(['all', 'crypto'])
  expect(crypto.holdings.map(({ symbol, value }) => [symbol, value])).toEqual([['ETH', 2500]])
  expect(crypto.places.map(({ key, kind, value }) => [key, kind, value])).toEqual([
    ['vault', 'crypto', 2500],
  ])
  expect(crypto.accounts.map(({ key, value, holdings }) => [key, value, holdings.length])).toEqual([
    ['cold', 2500, 1],
  ])
  expect(crypto.points.every(({ cash }) => cash === 0)).toBe(true)
  expect([crypto.points[0]?.day, crypto.points.at(-1)?.crypto]).toEqual(['2026-03-01', 2000])
  expect(crypto.accounts[0]?.points[0]?.day).toBe('2026-03-01')
  expect(crypto.accounts[0]?.paint).toEqual(accounts.find(({ key }) => key === 'cold')?.paint)
  expect(crypto.hues).toEqual(hues)
  expect(crypto.entries).toEqual([])
  const [eth] = crypto.holdings
  expect(eth?.points[0]?.day).toBe('2026-03-01')
  expect(eth?.points.at(-1)).toEqual(crypto.points.at(-1))
  expect(crypto.accounts[0]?.holdings[0]?.points).toEqual([])
})

test('the crypto board keeps an institution whose debt outweighs its coins, and prints no cash', async () => {
  const { db, load } = await owned()
  await db.write(
    q.insertInto('asset').values(coin('fiat:USD', 'USD')),
    q.insertInto('price').values({ assetId: 'fiat:USD', day: '2026-01-01', usd: 1 }),
    q.insertInto('institution').values([institution('rev'), institution('old')]),
    q
      .insertInto('account')
      .values([account('rev-coin', 'rev'), account('rev-card', 'rev'), account('past', 'old')]),
    q
      .insertInto('balance')
      .values([
        held('rev-coin', eth.id, '2026-03-01', wei('0.1')),
        held('past', eth.id, '2026-03-01', wei('1')),
        held('past', eth.id, '2026-04-01', '0'),
      ]),
    q
      .insertInto('entry')
      .values([
        moved('rev-card', 'fiat:EUR', '2026-03-02', wei('-1000'), 'Card'),
        moved('past', 'fiat:USD', '2026-01-02', wei('50'), 'Pay'),
      ]),
  )
  const { places, accounts, crypto } = await load()
  const sum = (list: readonly { value: number }[]) =>
    list.reduce((all, { value }) => all + value, 0)
  expect(places.some(({ key }) => key === 'rev')).toBe(false)
  expect(crypto.places.find(({ key }) => key === 'rev')?.value).toBe(250)
  expect(sum(crypto.places)).toBe(sum(crypto.accounts))
  expect(accounts.find(({ key }) => key === 'past')?.print).toMatchObject({ assetId: 'fiat:USD' })
  expect(crypto.accounts.find(({ key }) => key === 'past')?.print).toBeNull()
})

test('tiles add up to the months of the spending page, in the display currency, hidden fees included', async () => {
  const { db, load } = await owned()
  for (const { key, with: peer } of proposals(await movements(db)))
    await decide(db, key, { state: 'paired', with: peer })
  const { currency, months: list, entries } = await load()
  const rows = await movements(db)
  const totals = totalsOf(rows, await valuation(db, rows))
  expect(currency).toBe('EUR')
  expect(list.map(({ key, whole }) => [key, whole])).toEqual([
    ['2026-01', true],
    ['2026-02', true],
    ['2026-03', false],
  ])
  for (const { key, out, categories } of list) {
    expect(out).toBeCloseTo(totals[key]?.spent ?? -1)
    expect(Object.fromEntries(categories)).toEqual(totals[key]?.categories ?? {})
  }
  expect(entries.filter(({ kind }) => kind === 'fee').map(({ value }) => value)).toEqual([-1])
  expect(entries.map(({ party }) => party.name)).toContain('Corner')
})

test('net worth splits into crypto and cash, prices follow the display currency', async () => {
  const { load } = await owned()
  const { points, holdings, places, through } = await load()
  expect(through).toBe('2026-03-05')
  expect(points.at(-1)).toEqual({ day: '2026-04-10', crypto: 2000, cash: 944 })
  const own = holdings.find(({ symbol }) => symbol === 'ETH')
  expect([own?.closes.length, own?.closes[0], own?.closes.at(-1)]).toEqual([6, 1600, 2000])
  expect(places.map(({ name, kind }) => `${name} ${kind}`)).toEqual([
    'Bank cash',
    'card cash',
    'vault crypto',
  ])
})

test('waiting tiles count what their links open, and a fresh import is never late', async () => {
  const { load } = await owned()
  const board = await load()
  expect(board.transfers.count).toBe(2)
  expect(board.transfers.slips[0]?.from).toBe('Bank current')
  expect(board.movements.count).toBe(5)
  expect(board.late?.name).toBe('Bank')
  expect((await load(new Map([['bank', now]]))).late?.name).toBe('card')
})

test('what waits for a category keeps what the AI was unsure of and leaves out a transfer between accounts', async () => {
  const { db, load } = await owned()
  const counts = async () => [
    (await load()).movements.count,
    pending(await movements(db)).movements,
  ]
  expect(await counts()).toEqual([5, 5])
  await categorize(db, [{ party: 'kiosk', category: null }])
  expect(await counts()).toEqual([5, 4])
  for (const { key, with: peer } of proposals(await movements(db)))
    await decide(db, key, { state: 'paired', with: peer })
  expect(await counts()).toEqual([1, 0])
})

test('account cards hold what each account holds, transfers between your own accounts included', async () => {
  const { db, load } = await owned()
  for (const { key, with: peer } of proposals(await movements(db)))
    await decide(db, key, { state: 'paired', with: peer })
  const { accounts, points } = await load()
  expect(accounts.map(({ name, value }) => [name, Math.round(value * 100) / 100])).toEqual([
    ['vault', 2500],
    ['Bank', 981.25],
    ['card', 198.75],
  ])
  for (const key of ['crypto', 'cash'] as const)
    expect(accounts.reduce((all, own) => all + (own.points.at(-1)?.[key] ?? 0), 0)).toBe(
      points.at(-1)?.[key] ?? -1,
    )
  const [vault, bank, card] = accounts
  expect([vault?.moves, bank?.holdings.map(({ symbol }) => symbol)]).toEqual([[], ['EUR']])
  expect(card?.moves.map(({ value, categoryId }) => [value, categoryId])).toEqual([
    [99, between],
    [60, between],
  ])
})

const paying = (on: string, memo: string, amounts: readonly string[]) =>
  amounts.map((amount, at) => {
    const day = `2026-0${at + 4 - amounts.length}-${on}` as Day
    return { ...moved('current', 'fiat:EUR', day, wei(amount), memo), ref: `${day} ${memo}` }
  })

test('money between accounts is what was sent, on its day, and only once confirmed', async () => {
  const { db, load } = await owned()
  expect((await load()).hops).toEqual([])
  for (const { key, with: peer } of proposals(await movements(db)))
    await decide(db, key, { state: 'paired', with: peer })
  const { hops, accounts } = await load()
  expect(hops).toEqual([
    { from: 'current', to: 'spare', day: '2026-02-07', value: 100 },
    { from: 'current', to: 'spare', day: '2026-03-04', value: 60 },
  ])
  expect(accounts.map(({ key }) => key)).toEqual(expect.arrayContaining(['current', 'spare']))
})

test('what is coming up is what the totals of the Subscriptions page count, soonest first', async () => {
  const { db, load } = await owned()
  await db.write(
    q
      .insertInto('entry')
      .values([
        ...paying('20', 'Radio', ['-9', '-9', '-9']),
        ...paying('12', 'Gym', ['-30', '-30', '-30']),
        ...paying('15', 'Paper', ['-5', '-5', '-5']),
      ]),
  )
  await say(
    db,
    await movements(db),
    { accountId: 'current', ref: '2026-03-15 Paper' },
    { source: 'user', billed: 'month', cancelledOn: '2026-03-16' },
  )
  const board = await load()
  expect(dueOf(board).map(({ party, value, days }) => [party.name, value, days])).toEqual([
    ['Gym', 30, ['2026-04-12']],
    ['Radio', 9, ['2026-04-20']],
  ])
})

test('renewals are what is paid a few times a year, through the month before this one next year', async () => {
  const { db, load } = await owned()
  await db.write(
    q
      .insertInto('entry')
      .values([
        ...paying('20', 'Radio', ['-9', '-9', '-9']),
        ...paying('17', 'Domain', ['-24']),
        ...paying('30', 'Insurance', ['-60']),
        ...paying('02', 'Pass', ['-48']),
      ]),
  )
  for (const [ref, billed] of [
    ['2026-03-17 Domain', 'year'],
    ['2026-03-30 Insurance', 'quarter'],
    ['2026-03-02 Pass', 'half year'],
  ] as const)
    await say(
      db,
      await movements(db),
      { accountId: 'current', ref },
      { source: 'user', billed, cancelledOn: null },
    )
  const board = await load()
  expect(monthsAhead(board.today)).toHaveLength(12)
  expect([monthsAhead(board.today)[0], monthsAhead(board.today)[11]]).toEqual([
    '2026-04',
    '2027-03',
  ])
  expect(renewalsOf(board).map(({ party, days }) => [party.name, days])).toEqual([
    ['Insurance', ['2026-06-30', '2026-09-30', '2026-12-30', '2027-03-30']],
    ['Pass', ['2026-09-02', '2027-03-02']],
    ['Domain', ['2027-03-17']],
  ])
})

test('fees count each movement once, by what they were paid for, with tax on income left out', async () => {
  const { db, load } = await owned()
  const row = (ref: string, day: Day, amount: string, memo: string) => ({
    ...moved('current', 'fiat:EUR', day, wei(amount), memo),
    ref,
  })
  const fee = (ref: string, day: Day, amount: string, memo: string) => ({
    ...row(ref, day, amount, memo),
    leg: 'fee',
    kind: 'fee' as const,
  })
  const extra = [
    fee('card', '2026-03-01', '-2', 'Card fee'),
    row('upkeep', '2026-03-02', '-5', 'Upkeep'),
    row('back', '2026-03-03', '1', 'Upkeep'),
    row('wire', '2026-03-04', '-200', 'Landlord'),
    fee('wire', '2026-03-04', '-3', 'Landlord'),
    { ...row('swap', '2026-03-05', '-400', 'Exchanged'), kind: 'trade' as const },
    fee('swap', '2026-03-05', '-4', 'Exchanged'),
    { ...row('interest', '2026-03-05', '10', 'Interest'), kind: 'income' as const },
    fee('interest', '2026-03-05', '-6', 'Interest'),
    { ...row('away', '2026-03-06', '-70', 'Sent to Bank'), accountId: 'spare' },
    { ...fee('away', '2026-03-06', '-0.5', 'Sent to Bank'), accountId: 'spare' },
    { ...fee('other', '2026-03-07', '-7', 'Card fee'), accountId: 'spare' },
  ]
  await db.write(q.insertInto('entry').values(extra))
  const category = (await categories(db)).find(({ name }) => name === 'Fees')?.id ?? ''
  await setRule(db, 'upkeep', category)
  for (const { key, with: peer } of proposals(await movements(db)))
    await decide(db, key, { state: 'paired', with: peer })
  const { fees, total } = await load()
  expect(
    fees.map(({ day, kind, value, source }) => [day, kind, value, source.name]).sort(),
  ).toEqual([
    ['2026-02-07', 'transfer', 1, 'Transfer fees'],
    ['2026-03-01', 'charge', 2, 'Card fee'],
    ['2026-03-02', 'charge', 5, 'Upkeep'],
    ['2026-03-03', 'charge', -1, 'Upkeep'],
    ['2026-03-04', 'payment', 3, 'Payment fees'],
    ['2026-03-05', 'exchange', 4, 'Exchange fees'],
    ['2026-03-06', 'payment', 0.5, 'Payment fees'],
    ['2026-03-07', 'charge', 7, 'Card fee'],
  ])
  for (const { source } of fees)
    expect([source.query, total(source.query)]).toEqual([
      source.query,
      {
        label: 'Fees',
        amount: fees
          .filter((fee) => fee.source.query === source.query)
          .reduce((sum, { value }) => sum + value, 0),
      },
    ])
  expect(total('fees')).toEqual({ label: 'Fees', amount: 21.5 })
  expect(total('fees march')).toEqual({ label: 'Fees', amount: 20.5 })
})

test('a fee is valued at the rate of its own day', async () => {
  const { db, load } = await owned()
  const charge = (day: Day) => ({
    ...moved('current', 'fiat:EUR', day, wei('-2'), 'Card fee'),
    kind: 'fee' as const,
  })
  await db.write(
    setSetting('currency', 'USD'),
    q.insertInto('price').values({ assetId: 'fiat:EUR', day: '2026-03-04', usd: 1.5 }),
    q.insertInto('entry').values([charge('2026-03-01'), charge('2026-03-05')]),
  )
  const { fees } = await load()
  expect(fees.map(({ day, value }) => [day, value])).toEqual([
    ['2026-03-01', 2.5],
    ['2026-03-05', 3],
  ])
})

test('subscriptions and bills add up to a month of the Subscriptions page, a yearly one included', async () => {
  const { db, load } = await owned()
  await db.write(
    q
      .insertInto('entry')
      .values([
        ...paying('20', 'Radio', ['-9', '-9', '-9']),
        ...paying('03', 'Power', ['-30', '-30', '-30']),
        ...paying('17', 'Domain', ['-24']),
      ]),
  )
  await identify(db, 'power', (await createMerchant(db, { name: 'Grid', kind: 'utility' })).id)
  await say(
    db,
    await movements(db),
    { accountId: 'current', ref: '2026-03-17 Domain' },
    { source: 'user', billed: 'year', cancelledOn: null },
  )
  const { plans, groups } = await load()
  expect(plans.map(({ kind, party, monthly }) => [kind, party.name, monthly])).toEqual([
    ['bill', 'Grid', 30],
    ['subscription', 'Radio', 9],
    ['subscription', 'Domain', 2],
  ])
  expect(plans.reduce((sum, { monthly }) => sum + monthly, 0)).toBeCloseTo(
    monthlyOf([...groups.subscriptions, ...groups.bills]),
  )
})

test('a new price is told from the one before it, a steady one is not', async () => {
  const { db, load } = await owned()
  await db.write(
    q
      .insertInto('entry')
      .values([
        ...paying('20', 'Radio', ['-9', '-9', '-12']),
        ...paying('12', 'Gym', ['-30', '-30', '-30']),
      ]),
  )
  const { plans } = await load()
  expect(plans.map(({ party, value, change }) => [party.name, value, change])).toEqual([
    [
      'Radio',
      12,
      {
        day: '2026-03-20',
        from: 9,
        charges: [
          { day: '2026-01-20', value: 9 },
          { day: '2026-02-20', value: 9 },
          { day: '2026-03-20', value: 12 },
        ],
      },
    ],
    ['Gym', 30, null],
  ])
})

test('the fixed part of a month and the estimate keep what has since been cancelled', async () => {
  const { db, load } = await owned()
  await db.write(q.insertInto('entry').values(paying('15', 'Paper', ['-5', '-5', '-5'])))
  await say(
    db,
    await movements(db),
    { accountId: 'current', ref: '2026-03-15 Paper' },
    { source: 'user', billed: 'month', cancelledOn: '2026-03-16' },
  )
  const { plans, months: list, estimate } = await load()
  expect(plans).toEqual([])
  expect(list.map(({ key, fixed }) => [key, fixed])).toEqual([
    ['2026-01', 5],
    ['2026-02', 5],
    ['2026-03', 5],
  ])
  const spends = estimate ? [...estimate.months, estimate.next] : []
  expect(spends.map(({ key, value }) => [key, Math.round(value * 100)])).toEqual([
    ['2026-01', Math.round((500 * 17) / 31)],
    ['2026-02', 500],
    ['2026-03', Math.round((500 * 15) / 31)],
    ['2026-04', 0],
    ['2026-05', 0],
  ])
})

test('the lines of a monthly receipt add up to its total to the cent, the rest folded into one', async () => {
  const { db, load } = await owned()
  await db.write(
    setSetting('currency', 'USD'),
    q
      .insertInto('entry')
      .values([
        moved('current', 'fiat:EUR', '2026-02-10', wei('-3.34'), 'Cafe'),
        moved('current', 'fiat:EUR', '2026-02-11', wei('-3.33'), 'Cafe'),
        moved('current', 'fiat:EUR', '2026-02-12', wei('-7.79'), 'Cinema'),
        moved('current', 'fiat:EUR', '2026-02-13', wei('-1.11'), 'Bus'),
        moved('current', 'fiat:EUR', '2026-02-14', wei('-2.23'), 'Pills'),
      ]),
  )
  const named = new Map((await categories(db)).map(({ name, id }) => [name, id]))
  const sorts = { cafe: 'Eating out', cinema: 'Entertainment', bus: 'Transport', pills: 'Health' }
  for (const [party, name] of Object.entries(sorts)) await setRule(db, party, named.get(name) ?? '')
  const { months: list, entries } = await load()
  const bill = list.find(({ key }) => key === '2026-02')
  if (!bill) throw new Error('February is missing')
  const apart = [...bill.categories.values()].reduce((sum, value) => sum + cents(value), 0)
  expect(apart).toBe(cents(bill.out) + 1)
  for (const room of [3, 8]) {
    const items = billOf(bill, entries, room)
    expect(items.reduce((sum, { value }) => sum + cents(value), 0)).toBe(cents(bill.out))
    expect(items.every(({ value }) => value === cents(value) / 100)).toBe(true)
  }
  const folded = billOf(bill, entries, 3)
  expect(folded.map(({ id }) => id)).toEqual(['', named.get('Entertainment') ?? '', null])
  const eating = billOf(bill, entries, 8).find(({ id }) => id === named.get('Eating out'))
  expect(eating).toMatchObject({ count: 2, value: 8.34 })
  expect(billOf({ ...bill, out: 0, categories: new Map() }, entries, 8)).toEqual([])
})

test('on chain, Crypto invites while a wallet is unread, then shows what was read', async () => {
  const { db, load } = await owned()
  const main: Address = `0x${'a1'.repeat(20)}`
  const friend: Address = `0x${'b1'.repeat(20)}`
  const junk: Address = `0x${'c3'.repeat(20)}`
  const sent = Date.parse('2026-04-05T12:00:00Z')
  const pay = 10n ** 18n
  const hash = (index: number): Hash => `0x${index.toString(16).padStart(64, '0')}`
  const touch = (index: number, signed: boolean, hits: Touch['hits']): Touch => ({
    hash: hash(index),
    block: index,
    time: sent + index,
    signed,
    hits,
  })
  const tx = (index: number): Tx => ({
    chain: 1,
    hash: hash(index),
    block: index,
    position: 0,
    time: sent + index,
    from: main,
    to: friend,
    created: null,
    value: pay,
    input: '0x',
    status: 'success',
    fee: 10n ** 15n,
    logs: [],
    calls: [],
  })
  expect((await load()).onchain).toEqual({ state: 'none' })
  await db.write(
    q.insertInto('account').values(account('main', 'vault', main)),
    q.insertInto('token').values({
      id: 'eip155:1/native',
      coin: 'ethereum',
      symbol: 'eth',
      name: 'Ethereum',
      rank: 1,
      seenAt: 1,
    }),
  )
  expect((await load()).onchain).toEqual({ state: 'unread' })
  await db.write(
    include('main', [1]),
    q.insertInto('price').values({ assetId: 'fiat:EUR', day: '2026-04-05', usd: 1.25 }),
  )
  expect((await load()).onchain).toEqual({ state: 'unread' })
  await db.write(
    ...land(
      { accountId: 'main', chain: 1, state: 'listing', from: 0 },
      { type: 'settle', through: 9, held: { 'eip155:1/native': '0' } },
      [
        touch(1, true, [
          { peer: friend, assetId: 'eip155:1/native', quantity: -pay, decimals: 18 },
        ]),
        touch(2, true, [
          { peer: friend, assetId: 'eip155:1/native', quantity: -pay, decimals: 18 },
        ]),
        touch(3, false, [
          { peer: junk, assetId: `eip155:1/erc20:${junk}`, quantity: 500n, decimals: 0 },
        ]),
      ],
    ),
    keep(tx(1)),
    keep(tx(2)),
  )
  const { onchain } = await load()
  if (onchain.state !== 'read') throw new Error(onchain.state)
  expect(
    onchain.latest.map(({ said, wallet, value, amounts }) => [
      said,
      wallet,
      value,
      amounts[0]?.symbol,
    ]),
  ).toEqual([
    ['Sent to 0xb1b1…b1b1', 'main', 1600, 'ETH'],
    ['Sent to 0xb1b1…b1b1', 'main', 1600, 'ETH'],
  ])
  expect([...onchain.days]).toEqual([['2026-04-05', 2]])
  expect(onchain.asked).toEqual([{ address: friend, by: 'main' }])
})

test('a wallet read to nothing but unsought tokens is read, with nothing to show', async () => {
  const { db, load } = await owned()
  const main: Address = `0x${'a1'.repeat(20)}`
  const junk: Address = `0x${'c3'.repeat(20)}`
  await db.write(
    q.insertInto('account').values(account('main', 'vault', main)),
    include('main', [1]),
  )
  await db.write(
    ...land(
      { accountId: 'main', chain: 1, state: 'listing', from: 0 },
      { type: 'settle', through: 9, held: {} },
      [
        {
          hash: `0x${'1'.padStart(64, '0')}`,
          block: 1,
          time: Date.parse('2026-04-05T12:00:00Z'),
          signed: false,
          hits: [{ peer: junk, assetId: `eip155:1/erc20:${junk}`, quantity: 500n, decimals: 0 }],
        },
      ],
    ),
  )
  const { onchain } = await load()
  expect(onchain).toEqual({ state: 'read', latest: [], days: new Map(), asked: [] })
})

test('a day is covered when every account has data, partly when some do, and not when none do', () => {
  const bank = { name: 'Bank', unknown: [{ from: '2026-03-01' as Day, to: '2026-03-31' as Day }] }
  const card = { name: 'Card', unknown: [{ from: '2026-03-15' as Day, to: '2026-03-31' as Day }] }
  const wallet = { name: 'Wallet', unknown: [] }
  const days: Day[] = ['2026-03-01', '2026-03-10', '2026-03-20']
  expect(coverOn([bank, card], days)).toEqual([
    { state: 'full' },
    { state: 'part', missing: ['Bank'] },
    { state: 'none' },
  ])
  expect(coverOn([bank, card, wallet], days).map(({ state }) => state)).toEqual([
    'full',
    'part',
    'part',
  ])
})
