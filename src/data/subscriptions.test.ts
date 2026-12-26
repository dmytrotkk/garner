import { expect, test } from 'bun:test'
import { parseUnits } from 'viem'
import { account, coin, institution, migrated } from '../../host/fresh.ts'
import { categories, choose, clearAi } from './categories.ts'
import { applyImport, plan, read, removeImport } from './imports.ts'
import { type MovementKey, movements } from './ledger.ts'
import { createMerchant, identify, merchants } from './merchants.ts'
import { type Day, dayOf, q, type Schema, type Source } from './schema.ts'
import type { Period, UserWord } from './streams.ts'
import {
  idOf,
  type Kept,
  labels,
  movePlan,
  plans,
  renamePlan,
  say,
  subscriptions,
  suggest,
  undo,
  unsettled,
  words,
} from './subscriptions.ts'
import { decide } from './transfers.ts'

const monthly = (billed: Period = 'month', cancelledOn: Day | null = null): UserWord => ({
  source: 'user',
  billed,
  cancelledOn,
})
const once: UserWord = { source: 'user', billed: 'once' }
const of = (accountId: string, day: Day, memo = 'Radio') => ({ accountId, ref: `${day} ${memo}` })
const paid = (day: Day, amount = '-9.99', memo = 'Radio', accountId = 'card'): Schema['entry'] => ({
  ...of(accountId, day, memo),
  leg: 'amount',
  time: Date.parse(day) + 43_200_000,
  paidAt: null,
  kind: 'transfer',
  assetId: 'fiat:EUR',
  quantity: String(parseUnits(amount, 18)),
  peer: null,
  memo,
})
const year = [
  '2026-01-12',
  '2026-02-12',
  '2026-03-12',
  '2026-04-12',
  '2026-05-12',
  '2026-06-12',
] as const
const days = year.slice(0, 4)
const twelveFrom = (month: number) =>
  Array.from({ length: 12 }, (_, at) => dayOf(Date.UTC(2026, month - 1 + at, 12)))

async function open(...rows: Schema['entry'][]) {
  const db = await migrated()
  await db.write(
    q.insertInto('institution').values(institution('bank')),
    q.insertInto('account').values([account('card', 'bank'), account('joint', 'bank')]),
    q.insertInto('asset').values(coin('fiat:EUR', 'EUR')),
    ...(rows.length ? [q.insertInto('entry').values(rows)] : []),
  )
  const context = async () => ({
    currency: 'EUR' as const,
    types: new Map((await categories(db)).map(({ id, type }) => [id, type])),
    prices: [],
  })
  const list = async (today: Day = '2026-07-01') =>
    subscriptions(await movements(db), await words(db), await context(), Date.parse(today))
  const pending = async (find?: string) => {
    const { charges, left } = unsettled(
      await movements(db),
      await words(db),
      await context(),
      await merchants(db),
      find,
    )
    return { memos: charges.map(({ row }) => row.memo), left }
  }
  const brief = async () =>
    (await list()).map(({ period, proof, life, charges }) => [
      period,
      proof,
      life.state,
      charges.map(({ day }) => dayOf(day * 86_400_000)).join(' '),
    ])
  const ai = (
    key: MovementKey,
    billed: Schema['billing']['billed'],
    cancelledOn: Day | null = null,
  ) =>
    db.write(
      q.deleteFrom('billing').where('accountId', '=', key.accountId).where('ref', '=', key.ref),
      q.insertInto('billing').values({ ...key, billed, cancelledOn, source: 'ai' }),
    )
  const said = () =>
    db.read(q.selectFrom('billing').select(['ref', 'billed', 'source']).orderBy('ref'))
  return { db, context, list, brief, pending, ai, said }
}

test('a subscription has its payee, price, yearly cost and empty slots, and the bank fee stays out of the price', async () => {
  const rows = days.map((day) => paid(day))
  const { list } = await open(
    ...rows,
    paid('2026-06-12'),
    { ...paid('2026-06-12', '-0.50'), leg: 'fee', kind: 'fee' },
    paid('2026-06-20', '-3', 'Shop'),
  )
  const amount = parseUnits('9.99', 18)
  expect(await list()).toMatchObject([
    {
      payee: { party: 'radio' },
      assetId: 'fiat:EUR',
      period: 'month',
      proof: 'dates',
      life: { state: 'running', next: '2026-07-12' },
      cancelledOn: null,
      price: { state: 'fixed', amount },
      charges: [...days, '2026-06-12' as const].map((day) => ({
        ...of('card', day),
        day: Date.parse(day) / 86_400_000,
        amount,
      })),
      missed: ['2026-05-12'],
      coming: twelveFrom(7),
      value: expect.closeTo(9.99, 6),
      yearly: expect.closeTo(119.88, 6),
    },
  ])
})

test('a price is stepped when every price between the first and the last held for two charges, else it varies', async () => {
  const priced = async (...amounts: string[]) => {
    const { list } = await open(
      ...year.slice(0, amounts.length).map((day, at) => paid(day, `-${amounts[at]}`)),
    )
    return (await list()).map(({ price, yearly }) => [price, Math.round((yearly ?? 0) * 100)])
  }
  const e = (amount: string) => parseUnits(amount, 18)
  expect(await priced('9.99', '9.99', '9.99', '10.49', '10.49', '10.99')).toEqual([
    [
      {
        state: 'stepped',
        steps: [
          { day: '2026-01-12', amount: e('9.99') },
          { day: '2026-04-12', amount: e('10.49') },
          { day: '2026-06-12', amount: e('10.99') },
        ],
      },
      13188,
    ],
  ])
  expect(await priced('61', '52', '40', '44', '47')).toEqual([
    [{ state: 'varies', typical: e('47'), low: e('40'), high: e('61') }, 56400],
  ])
})

test('a weekly price counts 52 times a year, a quarterly one 4 times', async () => {
  const { db, list } = await open(paid('2026-01-12', '-10'))
  for (const [billed, yearly] of [
    ['week', 520],
    ['four weeks', 130],
    ['quarter', 40],
    ['year', 10],
  ] as const) {
    await say(db, await movements(db), of('card', '2026-01-12'), monthly(billed))
    expect((await list()).map((found) => [found.period, found.yearly])).toEqual([[billed, yearly]])
  }
})

test('life follows the statement of the account, and the newest statement of any account for a card gone quiet', async () => {
  const until = async (day: Day, accountId = 'card') =>
    (
      await (
        await open(...days.map((day) => paid(day)), paid(day, '-3', 'Shop', accountId))
      ).list('2026-05-15')
    ).map(({ life }) => life)
  expect(await until('2026-05-15')).toEqual([{ state: 'running', next: '2026-05-12' }])
  expect(await until('2026-05-16')).toEqual([{ state: 'late', due: '2026-05-12' }])
  expect(await until('2026-06-11')).toEqual([{ state: 'late', due: '2026-05-12' }])
  expect(await until('2026-06-12')).toEqual([{ state: 'ended' }])
  expect(await until('2026-08-10', 'joint')).toEqual([{ state: 'running', next: '2026-05-12' }])
  expect(await until('2026-08-11', 'joint')).toEqual([{ state: 'ended' }])
})

test('the next charge is the first date of the plan from today on, with the days a charge may come late', async () => {
  const { list } = await open(...days.map((day) => paid(day)))
  const next = async (today: Day) => (await list(today)).map(({ life }) => life)
  expect(await next('2026-04-12')).toEqual([{ state: 'running', next: '2026-05-12' }])
  expect(await next('2026-05-15')).toEqual([{ state: 'running', next: '2026-05-12' }])
  expect(await next('2026-05-16')).toEqual([{ state: 'running', next: '2026-06-12' }])
  expect(await next('2027-01-20')).toEqual([{ state: 'running', next: '2027-02-12' }])
})

test('what is coming holds every charge of the next year, and a date gone by only while the statement proves it unpaid', async () => {
  const coming = async (today: Day, ...rows: Schema['entry'][]) =>
    (await (await open(...days.map((day) => paid(day)), ...rows)).list(today)).flatMap(
      ({ coming }) => coming,
    )
  expect(await coming('2026-04-12')).toEqual(twelveFrom(5))
  expect(await coming('2026-05-14')).toEqual(twelveFrom(6))
  expect(await coming('2026-05-14', paid('2026-05-13', '-3', 'Shop'))).toEqual([
    '2026-05-12',
    ...twelveFrom(6),
  ])
  expect(await coming('2026-05-16', paid('2026-05-16', '-3', 'Shop'))).toEqual([])
  const weekly = await open(paid('2026-06-22'), paid('2026-06-29'))
  await say(weekly.db, await movements(weekly.db), of('card', '2026-06-29'), monthly('week'))
  expect((await weekly.list())[0]?.coming.slice(0, 4)).toEqual([
    '2026-07-06',
    '2026-07-13',
    '2026-07-20',
    '2026-07-27',
  ])
})

test('a cancelled one stays cancelled through a charge booked 3 days later and lives again after that, whoever cancelled it', async () => {
  const state = async (cancelledOn: Day, by: Source) => {
    const { db, list, ai } = await open(...days.map((day) => paid(day)))
    const key = of('card', '2026-03-12')
    await (by === 'user'
      ? say(db, await movements(db), key, monthly('month', cancelledOn))
      : ai(key, 'month', cancelledOn))
    return (await list()).map(({ by, life, cancelledOn }) => [by, life.state, cancelledOn])
  }
  for (const by of ['user', 'ai'] as const) {
    expect(await state('2026-04-09', by)).toEqual([[by, 'cancelled', '2026-04-09']])
    expect(await state('2026-04-08', by)).toEqual([[by, 'running', '2026-04-08']])
  }
})

test('a charge counts on the day the card was used, where the bank prints it', async () => {
  const booked = ['2026-01-13', '2026-02-16', '2026-03-12'] as const
  const { brief, db } = await open(...booked.map((day) => paid(day)))
  expect(await brief()).toEqual([])
  for (const [at, day] of booked.entries())
    await db.write(
      q
        .updateTable('entry')
        .set({ paidAt: Date.parse(days[at] ?? day) })
        .where('ref', '=', of('card', day).ref),
    )
  expect(await brief()).toEqual([['month', 'dates', 'running', days.slice(0, 3).join(' ')]])
})

test('money back, own transfers and what may be one stay out, and a user period keeps a payee filed as a transfer', async () => {
  const { db, brief } = await open(
    ...days.map((day) => paid(day, '-250', 'Loan')),
    ...days.map((day) => paid(day, '12', 'Employer')),
    ...days.map((day) => paid(day, '-100', 'Pocket')),
    ...days.map((day) => paid(day, '99', 'Pocket', 'joint')),
  )
  const loans = ['month', 'dates', 'running', days.join(' ')]
  expect(await brief()).toEqual([loans])
  for (const day of days)
    await decide(db, { ...of('card', day, 'Pocket'), leg: 'amount' }, { state: 'external' })
  expect(await brief()).toEqual([loans, loans])
  for (const day of days)
    await decide(
      db,
      { ...of('card', day, 'Pocket'), leg: 'amount' },
      { state: 'paired', with: { ...of('joint', day, 'Pocket'), leg: 'amount' } },
    )
  expect(await brief()).toEqual([loans])
  const between = (await categories(db)).find(({ type }) => type === 'transfer')
  for (const day of days) await choose(db, of('card', day, 'Loan'), between?.id ?? '')
  expect(await brief()).toEqual([])
  await say(db, await movements(db), of('card', '2026-02-12', 'Loan'), monthly())
  expect(await brief()).toEqual([['month', 'user', 'running', days.join(' ')]])
})

test('an answer is written on the newest charge of its stream, takes its AI words, says what it replaced, and can be taken back', async () => {
  const { db, brief, ai, said } = await open(...days.map((day) => paid(day)))
  const proven = ['month', 'dates', 'running', days.join(' ')]
  const newest = of('card', '2026-04-12')
  const first = of('card', '2026-01-12')
  const aside = { ref: first.ref, billed: 'once' as const, source: 'ai' as const }
  await ai(newest, 'year')
  await ai(first, 'once')
  expect(await say(db, await movements(db), first, once)).toEqual({
    written: newest,
    replaced: [
      { ...first, billed: 'once', cancelledOn: null, source: 'ai' },
      { ...newest, billed: 'year', cancelledOn: null, source: 'ai' },
    ],
  })
  expect(await said()).toEqual([{ ref: newest.ref, billed: 'once', source: 'user' }])
  expect(await brief()).toEqual([])
  expect(await say(db, await movements(db), of('card', '2026-02-12'), monthly())).toMatchObject({
    written: newest,
    replaced: [{ ...newest, billed: 'once' }],
  })
  expect(await brief()).toEqual([['month', 'user', 'running', days.join(' ')]])
  await ai(first, 'once')
  expect(await say(db, await movements(db), of('card', '2026-02-12'), null)).toMatchObject({
    written: null,
    replaced: [{ ...newest, billed: 'month' }],
  })
  expect(await brief()).toEqual([proven])
  expect(await said()).toEqual([aside])
})

test('another period on a proven plan leaves the rest as a second one until the first is said again', async () => {
  const { db, brief } = await open(...days.map((day) => paid(day)))
  const newest = of('card', '2026-04-12')
  await say(db, await movements(db), newest, monthly('year'))
  expect((await brief()).map(([period]) => period).toSorted()).toEqual(['month', 'year'])
  await say(db, await movements(db), newest, monthly())
  expect(await brief()).toEqual([['month', 'user', 'running', days.join(' ')]])
})

test('a period the dates give without any answer stays dated through answers, one only said is not', async () => {
  const { db, list } = await open(
    ...days.map((day) => paid(day)),
    paid('2026-03-20', '-89', 'Domain'),
  )
  const radio = of('card', '2026-04-12')
  const dated = async () =>
    (await list()).map(({ period, proof, dated }) => [period, proof, dated]).toSorted()
  expect(await dated()).toEqual([['month', 'dates', true]])
  await say(db, await movements(db), of('card', '2026-03-20', 'Domain'), monthly('year'))
  for (const word of [monthly('month', '2026-04-20'), monthly()]) {
    await say(db, await movements(db), radio, word)
    expect(await dated()).toEqual([
      ['month', 'user', true],
      ['year', 'user', false],
    ])
  }
})

test('a period the dates got wrong is set on the newest charge and the rest dismissed', async () => {
  const { db, brief, list } = await open(...days.map((day) => paid(day)))
  await say(db, await movements(db), of('card', '2026-04-12'), monthly('year'))
  expect((await list()).map(({ period, dated }) => [period, dated]).toSorted()).toEqual([
    ['month', true],
    ['year', false],
  ])
  await say(db, await movements(db), of('card', '2026-03-12'), once)
  expect(await brief()).toEqual([['year', 'user', 'running', '2026-04-12']])
})

test('undo puts the words of a stream back as they were before the answer', async () => {
  const { db, ai } = await open(...days.map((day) => paid(day)))
  const rows = () => db.read(q.selectFrom('billing').selectAll().orderBy('ref'))
  await say(db, await movements(db), of('card', '2026-04-12'), monthly('month', '2026-04-20'))
  await ai(of('card', '2026-01-12'), 'year')
  await ai(of('card', '2026-02-12'), 'once')
  const before = await rows()
  expect(before).toHaveLength(3)
  for (const word of [once, monthly('year'), null]) {
    await undo(db, await say(db, await movements(db), of('card', '2026-01-12'), word))
    expect(await rows()).toEqual(before)
  }
  const said = await say(db, await movements(db), of('card', '2026-01-12'), once)
  await say(db, await movements(db), of('card', '2026-01-12'), monthly())
  await undo(db, said)
  expect(await rows()).toEqual(before)
})

test('an answer removes the AI words of its stream and the user words that say otherwise, and no others', async () => {
  const bills = days.map((day, at) => paid(day, `-${40 + at * 9}`))
  const { db, brief, ai, said } = await open(
    ...bills,
    paid('2026-03-20', '-300'),
    paid('2026-01-20', '-30', 'Gym'),
  )
  const gym = { ref: '2026-01-20 Gym', billed: 'year' as const, source: 'user' as const }
  await say(db, await movements(db), of('card', '2026-01-20', 'Gym'), monthly('year'))
  const [first, older, , newest] = days.map((day) => of('card', day))
  if (!first || !older || !newest) throw new Error('four bills')
  await ai(first, 'once')
  expect(await say(db, await movements(db), older, monthly())).toEqual({
    written: older,
    replaced: [{ ...first, billed: 'once', cancelledOn: null, source: 'ai' }],
  })
  expect(await say(db, await movements(db), older, monthly('month', '2026-04-20'))).toEqual({
    written: newest,
    replaced: [],
  })
  const bill = { source: 'user' as const, billed: 'month' as const }
  expect(await said()).toEqual([gym, { ref: older.ref, ...bill }, { ref: newest.ref, ...bill }])
  expect((await say(db, await movements(db), older, once)).replaced).toHaveLength(2)
  expect(await brief()).toEqual([['year', 'user', 'running', '2026-01-20']])
  expect(await said()).toEqual([gym, { ref: newest.ref, billed: 'once', source: 'user' }])
  await say(db, await movements(db), newest, null)
  expect(await said()).toEqual([gym])
})

test('a period said on an older charge wins over the once on a newer one it takes in', async () => {
  const { db, brief } = await open(paid('2025-03-05', '-40'), paid('2026-03-08', '-40'))
  await say(db, await movements(db), of('card', '2026-03-08'), once)
  expect(
    await say(db, await movements(db), of('card', '2025-03-05'), monthly('year')),
  ).toMatchObject({
    written: of('card', '2025-03-05'),
    replaced: [{ ...of('card', '2026-03-08'), billed: 'once' }],
  })
  expect(await brief()).toEqual([['year', 'user', 'running', '2025-03-05 2026-03-08']])
})

test('a confirmed payee brings none of its money filed as a transfer along, and an AI guess brings none back', async () => {
  const later = ['2026-01-20', '2026-02-20', '2026-03-20', '2026-04-20'] as const
  const { db, brief, ai } = await open(
    ...days.map((day) => paid(day)),
    ...later.map((day) => paid(day, '-100')),
  )
  const between = (await categories(db)).find(({ type }) => type === 'transfer')
  for (const day of later) await choose(db, of('card', day), between?.id ?? '')
  await ai(of('card', '2026-04-20'), 'year')
  const proven = [['month', 'dates', 'running', days.join(' ')]]
  expect(await brief()).toEqual(proven)
  await say(db, await movements(db), of('card', '2026-04-12'), monthly())
  expect(await brief()).toEqual([['month', 'user', 'running', days.join(' ')]])
  await say(db, await movements(db), of('card', '2026-04-12'), once)
  for (const day of days) await choose(db, of('card', day), between?.id ?? '')
  expect(await brief()).toEqual([])
})

test('a dismissed stream stays hidden when the charge that says so may be a transfer', async () => {
  const { brief, db } = await open(...days.map((day) => paid(day, '-100')))
  await say(db, await movements(db), of('card', '2026-04-12'), once)
  await db.write(q.insertInto('entry').values(paid('2026-04-12', '99', 'Radio', 'joint')))
  expect(await brief()).toEqual([])
})

test('charges in two currencies never make one subscription', async () => {
  const { db, brief } = await open(...days.slice(0, 2).map((day) => paid(day)))
  await db.write(
    q.insertInto('asset').values(coin('fiat:USD', 'USD')),
    q
      .insertInto('entry')
      .values(days.slice(2).map((day) => ({ ...paid(day), assetId: 'fiat:USD' as const }))),
  )
  expect(await brief()).toEqual([])
})

test('only an outgoing payment with a payee can be a subscription', async () => {
  const { db, said } = await open(
    paid('2026-01-12', '5'),
    paid('2026-01-13', '-5', '2024'),
    { ...paid('2026-01-14'), kind: 'trade' },
    paid('2026-01-16', '-70', 'Pocket'),
    paid('2026-01-16', '70', 'Pocket', 'joint'),
    paid('2026-01-17'),
  )
  const refused = [
    of('card', '2026-01-12'),
    of('card', '2026-01-13', '2024'),
    of('card', '2026-01-14'),
    of('card', '2026-01-15'),
    of('card', '2026-01-16', 'Pocket'),
  ]
  for (const key of refused)
    await expect(say(db, await movements(db), key, once)).rejects.toThrow(
      'This movement cannot be a subscription.',
    )
  expect(await said()).toEqual([])
})

test('an AI guess has a proof of its own, stays as ended after its period passed in silence, and goes with the AI answers', async () => {
  const single = paid('2026-01-12', '-49', 'Cloud')
  const { db, brief, ai, said } = await open(single, paid('2026-06-20', '-3', 'Shop'))
  const key = of('card', '2026-01-12', 'Cloud')
  await ai(key, 'year')
  expect(await brief()).toEqual([['year', 'ai', 'running', '2026-01-12']])
  await db.write(q.updateTable('billing').set({ billed: 'month' }))
  expect(await brief()).toEqual([['month', 'ai', 'ended', '2026-01-12']])
  await ai(of('card', '2026-06-20', 'Shop'), 'once')
  await say(db, await movements(db), of('card', '2026-06-20', 'Shop'), once)
  await clearAi(db)
  expect(await said()).toEqual([{ ref: '2026-06-20 Shop', billed: 'once', source: 'user' }])
})

test('words outlive a new file, an older file, a removed and returned file, a new price and a merchant', async () => {
  const header =
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance'
  const file = (name: string, rows: readonly (readonly [Day, string, string])[], from: number) => {
    let balance = from
    const lines = rows.map(([day, memo, amount]) => {
      balance -= Number(amount)
      return `Card Payment,Current,${day} 10:00:00,${day} 18:00:00,${memo},-${amount},0.00,EUR,COMPLETED,${balance.toFixed(2)}`
    })
    return { name, text: `${[header, ...lines].join('\n')}\n` }
  }
  const spring = file(
    'spring.csv',
    [
      ['2026-03-12', 'Gym Lda', '20.00'],
      ['2026-04-14', 'Gym Lda', '31.00'],
    ],
    500,
  )
  const summer = file(
    'summer.csv',
    [
      ['2026-05-13', 'Gym Lda', '24.00'],
      ['2026-06-12', 'New Gym', '24.00'],
    ],
    449,
  )
  const winter = file('winter.csv', [['2026-02-12', 'Gym Lda', '26.00']], 526)
  const { db, brief } = await open()
  const load = async (doc: typeof spring) => {
    const { draft, route } = await read(db, [doc])
    await applyImport(db, plan(draft, route))
  }
  await load(spring)
  expect(await brief()).toEqual([])
  const [newest] = await movements(db)
  if (!newest) throw new Error('no movement')
  await say(db, await movements(db), newest, monthly())
  const held = (...days: Day[]) => [['month', 'user', 'running', days.join(' ')]]
  expect(await brief()).toEqual(held('2026-03-12', '2026-04-14'))
  await load(summer)
  expect(await brief()).toEqual(held('2026-03-12', '2026-04-14', '2026-05-13'))
  await load(winter)
  expect(await brief()).toEqual(held('2026-02-12', '2026-03-12', '2026-04-14', '2026-05-13'))
  const gym = await createMerchant(db, { name: 'Gym', kind: 'gym' })
  await identify(db, 'gym lda', gym.id)
  await identify(db, 'new gym', gym.id)
  const all = held('2026-02-12', '2026-03-12', '2026-04-14', '2026-05-13', '2026-06-12')
  expect(await brief()).toEqual(all)
  const [first] = await db.read(
    q.selectFrom('import').select('id').where('name', '=', 'spring.csv'),
  )
  await removeImport(db, first?.id ?? '')
  expect(await brief()).toEqual([])
  await load(spring)
  expect(await brief()).toEqual(all)
})

test('an AI word decides a plan the dates found and never one the user answered', async () => {
  const { db, list, ai } = await open(
    ...days.map((day) => paid(day)),
    paid('2026-03-05', '-49', 'Cloud'),
    paid('2026-04-05', '-49', 'Cloud'),
  )
  await say(db, await movements(db), of('card', '2026-03-05', 'Cloud'), monthly())
  const shown = async () =>
    (await list()).map(({ payee, period, proof, by, life, cancelledOn, yearly }) => [
      'party' in payee && payee.party,
      period,
      proof,
      by,
      life.state,
      cancelledOn,
      Math.round(yearly ?? 0),
    ])
  const cloud = ['cloud', 'month', 'user', 'user', 'running', null, 588]
  const plain = ['radio', 'month', 'dates', null, 'running', null, 120]
  expect(await shown()).toEqual([plain, cloud])
  const radio = of('card', '2026-04-12')
  await ai(radio, 'once')
  await ai(of('card', '2026-04-05', 'Cloud'), 'year')
  expect(await shown()).toEqual([['radio', 'month', 'dates', 'ai', 'once', null, 120], cloud])
  await db.write(q.deleteFrom('billing').where('ref', '=', radio.ref))
  await ai(of('card', '2026-01-12'), 'once')
  expect(await shown()).toEqual([plain, cloud])
  await ai(radio, 'year', '2026-04-20')
  expect(await shown()).toEqual([
    ['radio', 'month', 'dates', 'ai', 'cancelled', '2026-04-20', 120],
    cloud,
  ])
  await ai(radio, 'year')
  expect(await shown()).toEqual([['radio', 'month', 'dates', 'ai', 'running', null, 120], cloud])
})

test('unsettled charges are the outgoing ones nobody spoke of that can renew, or are billed by an app store, or match what is sought', async () => {
  const { db, ai, pending } = await open(
    ...days.map((day) => paid(day)),
    paid('2026-04-02', '-12.99', 'Stream Co'),
    paid('2026-04-03', '-30', 'Corner Shop'),
    paid('2026-03-15', '-50', 'Quota casa'),
    paid('2026-03-01', '-60', 'Quota anual clube'),
    paid('2026-03-20', '-25', 'Quotas socio clube'),
    paid('2026-02-20', '-5', 'Primark'),
    paid('2026-02-11', '-20', 'APPLE.COM/BILL'),
    paid('2026-02-01', '-8', 'Gym membership'),
    paid('2026-02-02', '40', 'Gym membership'),
    paid('2026-01-30', '-14.99', 'Amazon Prime'),
    paid('2025-03-01', '-11.99', 'Stream Co'),
  )
  for (const [party, name, kind] of [
    ['radio', 'Radio One', 'streaming'],
    ['stream co', 'Stream Co', 'streaming'],
    ['corner shop', 'Corner Shop', 'shop'],
    ['apple com bill', 'Apple', 'shop'],
  ] as const)
    await identify(db, party, (await createMerchant(db, { name, kind })).id)
  const between = (await categories(db)).find(({ type }) => type === 'transfer')
  await choose(db, of('card', '2026-03-15', 'Quota casa'), between?.id ?? '')
  await ai(of('card', '2026-02-01', 'Gym membership'), 'once')
  const renewing = {
    memos: [
      'Stream Co',
      'Quotas socio clube',
      'Quota anual clube',
      'APPLE.COM/BILL',
      'Amazon Prime',
    ],
    left: 0,
  }
  expect(await pending()).toEqual(renewing)
  expect(await pending('!!')).toEqual(renewing)
  expect(await pending('co')).toEqual({ memos: ['Stream Co', 'Stream Co'], left: 0 })
  expect(await pending('cor')).toEqual({ memos: ['Corner Shop'], left: 0 })
  expect(await pending('gym')).toEqual({ memos: ['Gym membership'], left: 0 })
  expect(await pending('Stream Co Premium')).toEqual({ memos: ['Stream Co', 'Stream Co'], left: 0 })
  expect(await pending('quota anual')).toEqual({
    memos: ['Quota anual clube', 'Quotas socio clube'],
    left: 0,
  })
  expect(await pending('one')).toEqual({ memos: [], left: 0 })
})

test('unsettled lists 60 charges at most, newest first, and counts the rest', async () => {
  const letter = (at: number) => String.fromCharCode(97 + at)
  const { pending } = await open(
    ...Array.from({ length: 62 }, (_, at) =>
      paid(dayOf(Date.UTC(2026, 0, 1 + at)), '-10', `Quota ${letter(at >> 4)}${letter(at & 15)}`),
    ),
  )
  const { memos, left } = await pending()
  expect([memos.length, memos[0], left]).toEqual([60, 'Quota dn', 2])
})

test('suggest writes the AI word on a plan or a charge, never on the user', async () => {
  const { db, list, said } = await open(
    ...days.map((day) => paid(day)),
    paid('2026-04-01', '-30', 'Gym'),
    paid('2026-03-05', '-49', 'Cloud'),
    paid('2026-04-05', '-49', 'Cloud'),
  )
  await say(db, await movements(db), of('card', '2026-04-01', 'Gym'), monthly())
  const radio = await idOf(of('card', '2026-04-12'))
  const gym = await idOf(of('card', '2026-04-01', 'Gym'))
  const cloud = await idOf(of('card', '2026-04-05', 'Cloud'))
  const shown = async () =>
    (await list()).map(({ payee, period, proof, by, life, yearly }) => [
      'party' in payee && payee.party,
      period,
      proof,
      by,
      life.state,
      Math.round(yearly ?? 0),
    ])
  const user = { ref: '2026-04-01 Gym', billed: 'month', source: 'user' } as const
  expect(
    await suggest(db, [
      { id: 'f00d', billed: 'year' },
      { id: gym, billed: 'year' },
      { id: radio, billed: 'year' },
      { id: cloud },
    ]),
  ).toEqual({
    saved: 0,
    skipped: [
      { id: 'f00d', reason: 'unknown' },
      { id: gym, reason: 'answered' },
      { id: radio, reason: 'period' },
      { id: cloud, reason: 'period' },
    ],
  })
  expect(await said()).toEqual([user])
  expect(
    await suggest(db, [
      { id: radio, billed: 'once', cancelledOn: '2026-04-20' },
      { id: radio, billed: 'month' },
    ]),
  ).toEqual({ saved: 1, skipped: [{ id: radio, reason: 'repeated' }] })
  expect(await shown()).toEqual([
    ['radio', 'month', 'dates', 'ai', 'once', 120],
    ['gym', 'month', 'user', 'user', 'running', 360],
  ])
  expect(await suggest(db, [{ id: radio, cancelledOn: '2026-04-20' }])).toEqual({
    saved: 1,
    skipped: [],
  })
  expect((await list())[0]).toMatchObject({
    by: 'ai',
    life: { state: 'cancelled' },
    cancelledOn: '2026-04-20',
  })
  await suggest(db, [{ id: radio, billed: 'month', cancelledOn: null }])
  await suggest(db, [{ id: cloud, billed: 'month' }])
  expect(await shown()).toEqual([
    ['radio', 'month', 'dates', 'ai', 'running', 120],
    ['cloud', 'month', 'ai', 'ai', 'running', 588],
    ['gym', 'month', 'user', 'user', 'running', 360],
  ])
  expect(await said()).toEqual([
    user,
    { ref: '2026-04-05 Cloud', billed: 'month', source: 'ai' },
    { ref: '2026-04-12 Radio', billed: 'month', source: 'ai' },
  ])
  await suggest(db, [{ id: cloud, billed: 'once' }])
  expect((await shown()).map(([party]) => party)).toEqual(['radio', 'gym'])
  await db.write(
    q
      .insertInto('billing')
      .values({ ...of('card', '2026-02-12'), billed: 'month', cancelledOn: null, source: 'user' }),
  )
  expect(await suggest(db, [{ id: radio, cancelledOn: '2026-04-20' }])).toEqual({
    saved: 0,
    skipped: [{ id: radio, reason: 'answered' }],
  })
})

test('a lone charge the AI answers becomes a plan that takes its cancel day, ends after its period passed and takes a new answer', async () => {
  const { db, list, pending } = await shelf(
    paid('2026-02-01', '-12.99', 'Stream membership'),
    paid('2026-06-30', '-3', 'Shop'),
  )
  const id = await idOf(of('card', '2026-02-01', 'Stream membership'))
  expect((await pending()).memos).toEqual(['Stream membership'])
  const grouped = async () =>
    (await list()).map(({ group, subscription: { period, by, life } }) => [
      group,
      period,
      by,
      life.state,
    ])
  expect(await suggest(db, [{ id, billed: 'month', cancelledOn: '2026-03-01' }])).toEqual({
    saved: 1,
    skipped: [],
  })
  expect(await grouped()).toEqual([['ended', 'month', 'ai', 'cancelled']])
  expect(await suggest(db, [{ id, cancelledOn: null }])).toEqual({ saved: 1, skipped: [] })
  expect(await grouped()).toEqual([['ended', 'month', 'ai', 'ended']])
})

test('an answer the user already turned down through a newer charge is skipped, not saved and hidden', async () => {
  const { db, list, pending, said } = await open(
    paid('2026-02-01', '-12.99', 'Stream membership'),
    paid('2026-03-01', '-12.99', 'Stream membership'),
    paid('2026-06-30', '-3', 'Shop'),
  )
  const feb = await idOf(of('card', '2026-02-01', 'Stream membership'))
  const mar = await idOf(of('card', '2026-03-01', 'Stream membership'))
  await suggest(db, [{ id: mar, billed: 'year' }])
  await say(db, await movements(db), of('card', '2026-03-01', 'Stream membership'), once)
  expect((await pending()).memos).toEqual(['Stream membership'])
  expect(await suggest(db, [{ id: feb, billed: 'month' }])).toEqual({
    saved: 0,
    skipped: [{ id: feb, reason: 'answered' }],
  })
  expect(await list()).toEqual([])
  expect(await said()).toEqual([
    { ref: '2026-03-01 Stream membership', billed: 'once', source: 'user' },
  ])
})

test('in one call each answer is judged on its own payee in order, so a hidden one neither saves nor blocks another', async () => {
  const days = ['2026-01-10', '2026-03-12', '2026-04-14'] as const
  const { db, brief } = await open(
    ...days.map((day) => paid(day)),
    paid('2026-06-30', '-3', 'Shop'),
  )
  const jan = await idOf(of('card', '2026-01-10'))
  const mar = await idOf(of('card', '2026-03-12'))
  await say(db, await movements(db), of('card', '2026-04-14'), once)
  expect(
    await suggest(db, [
      { id: mar, billed: 'month' },
      { id: jan, billed: 'month' },
      { id: jan, billed: 'year' },
    ]),
  ).toEqual({
    saved: 1,
    skipped: [
      { id: mar, reason: 'answered' },
      { id: jan, reason: 'answered' },
    ],
  })
  expect(await brief()).toEqual([['year', 'ai', 'running', '2026-01-10']])
})

test('a new period for a guess replaces the word it grew from, so it stays one plan', async () => {
  const { db, ai, brief } = await open(
    paid('2026-03-05', '-49', 'Cloud'),
    paid('2026-04-05', '-49', 'Cloud'),
  )
  await ai(of('card', '2026-03-05', 'Cloud'), 'month')
  expect(await brief()).toEqual([['month', 'ai', 'running', '2026-03-05 2026-04-05']])
  const id = await idOf(of('card', '2026-04-05', 'Cloud'))
  expect(await suggest(db, [{ id, billed: 'quarter' }])).toEqual({ saved: 1, skipped: [] })
  expect(await brief()).toEqual([['quarter', 'ai', 'running', '2026-04-05']])
})

test('kept streams match a fresh reading after every change, and only a changed payee is read again', async () => {
  const { db, context, ai } = await open(
    ...days.map((day) => paid(day)),
    ...days.map((day) => paid(day, '-9.99', 'Gym Lda')),
    ...days.map((day) => paid(day, '-5', 'Cloud')),
    paid('2026-06-20', '-3', 'Shop'),
  )
  const kept: Kept = new Map()
  const now = Date.parse('2026-07-01')
  const read = async () => {
    const input = [await movements(db), await words(db), await context()] as const
    const found = subscriptions(...input, now, kept)
    expect(found).toEqual(subscriptions(...input, now))
    return new Map(found.map(({ payee, charges }) => [JSON.stringify(payee), charges[0]]))
  }
  const answer = async (day: Day, memo: string, word: UserWord) =>
    say(db, await movements(db), of('card', day, memo), word)
  const file = async (day: Day, memo: string) => {
    const between = (await categories(db)).find(({ type }) => type === 'transfer')
    await choose(db, of('card', day, memo), between?.id ?? '')
  }
  const set = (ref: string, values: Partial<Schema['entry']>) =>
    db.write(q.updateTable('entry').set(values).where('ref', '=', ref))
  const named = (party: string) => JSON.stringify({ party })
  const [radio, gym, cloud] = [named('radio'), named('gym lda'), named('cloud')] as const
  const changes: readonly (readonly [string, () => Promise<unknown>])[] = [
    [radio, () => db.write(q.insertInto('entry').values(paid('2026-05-12')))],
    [radio, () => answer('2026-05-12', 'Radio', monthly())],
    [radio, () => answer('2026-05-12', 'Radio', monthly('month', '2026-06-01'))],
    [radio, () => set('2026-05-12 Radio', { paidAt: Date.parse('2026-05-11') })],
    [radio, () => set('2026-05-12 Radio', { quantity: String(parseUnits('-10.49', 18)) })],
    [radio, () => file('2026-02-12', 'Radio')],
    [gym, () => ai(of('card', '2026-04-12', 'Gym Lda'), 'month', '2026-05-01')],
    [gym, () => answer('2026-04-12', 'Gym Lda', monthly('month', '2026-05-01'))],
    [gym, () => answer('2026-04-12', 'Gym Lda', monthly('year', '2026-05-01'))],
    [gym, () => ai(of('card', '2026-04-12', 'Gym Lda'), 'once')],
    [gym, () => db.write(q.deleteFrom('entry').where('ref', '=', '2026-01-12 Gym Lda'))],
    [cloud, () => Promise.all(days.map((day) => file(day, 'Cloud')))],
  ]
  let before = await read()
  expect(before.size).toBe(3)
  for (const [changed, change] of changes) {
    await change()
    const after = await read()
    for (const payee of [radio, gym, cloud])
      if (payee !== changed) expect(after.get(payee)).toBe(before.get(payee))
    expect(after.get(changed)).not.toBe(before.get(changed))
    before = after
  }
  const merchant = await createMerchant(db, { name: 'Gym', kind: 'gym' })
  await identify(db, 'gym lda', merchant.id)
  expect((await read()).get(JSON.stringify({ merchantId: merchant.id }))).toBe(before.get(gym))
  subscriptions([], await words(db), await context(), now, kept)
  expect(kept.size).toBe(0)
})

async function shelf(...rows: Schema['entry'][]) {
  const opened = await open(...rows)
  const { db, context } = opened
  const list = async () =>
    plans(
      await movements(db),
      await words(db),
      await labels(db),
      await context(),
      await merchants(db),
      Date.parse('2026-07-01'),
    )
  const plan = async (at = 0) => {
    const found = (await list())[at]
    if (!found) throw new Error('a plan')
    return found
  }
  const brief = async () => (await list()).map(({ name, type, group }) => [name, type, group])
  const stored = () => db.read(q.selectFrom('label').select(['ref', 'name', 'type']).orderBy('ref'))
  return { ...opened, list, plan, brief, stored }
}

test('a name and a type stay with their plan through new charges, a cancel and a dismissal taken back', async () => {
  const { db, plan, brief, stored, ai } = await shelf(...days.map((day) => paid(day)))
  await renamePlan(db, await plan(), '  Night radio ')
  await movePlan(db, await plan())
  const label = { name: 'Night radio', type: 'bill' as const }
  expect(await stored()).toEqual(days.map((day) => ({ ref: `${day} Radio`, ...label })))
  await db.write(
    q.insertInto('entry').values([paid('2026-05-12', '-11.99'), paid('2026-06-12', '-11.99')]),
  )
  const named = [['Night radio', 'bill', 'bill']]
  expect(await brief()).toEqual(named)
  const key = of('card', '2026-06-12')
  await say(db, await movements(db), key, monthly('month', '2026-06-20'))
  expect(await brief()).toEqual([['Night radio', 'bill', 'ended']])
  await say(db, await movements(db), key, monthly())
  const said = await say(db, await movements(db), key, once)
  expect(await brief()).toEqual([])
  await undo(db, said)
  expect(await brief()).toEqual(named)
  await say(db, await movements(db), key, null)
  await ai(key, 'once')
  await clearAi(db)
  expect(await brief()).toEqual(named)
  await renamePlan(db, await plan(), 'Late radio')
  expect(await stored()).toEqual(
    [...days, '2026-05-12', '2026-06-12'].map((day) => ({
      ref: `${day} Radio`,
      ...label,
      name: 'Late radio',
    })),
  )
})

test('an empty name brings the payee back and moving back leaves the type to the guess', async () => {
  const { db, plan, brief, stored } = await shelf(...days.map((day) => paid(day)))
  await movePlan(db, await plan())
  await renamePlan(db, await plan(), 'Night radio')
  await movePlan(db, await plan())
  expect(await stored()).toEqual(
    days.map((day) => ({ ref: `${day} Radio`, name: 'Night radio', type: null })),
  )
  await renamePlan(db, await plan(), ' ')
  expect(await stored()).toEqual([])
  await identify(db, 'radio', null)
  expect(await brief()).toEqual([[null, 'bill', 'bill']])
  await movePlan(db, await plan())
  const { id } = await createMerchant(db, { name: 'Radio One', kind: 'streaming' })
  await identify(db, 'radio', id)
  expect(await brief()).toEqual([[null, 'subscription', 'subscription']])
  await movePlan(db, await plan())
  expect(await brief()).toEqual([[null, 'bill', 'bill']])
  expect(await stored()).toEqual(
    days.map((day) => ({ ref: `${day} Radio`, name: null, type: 'bill' })),
  )
})

test('a label outlives a period that leaves its charges out and a charge that leaves its plan', async () => {
  const named = [['Night radio', 'bill', 'bill']]
  const asked = await shelf(paid('2026-04-12'))
  await asked.ai(of('card', '2026-04-12'), 'month')
  await renamePlan(asked.db, await asked.plan(), 'Night radio')
  await movePlan(asked.db, await asked.plan())
  await asked.db.write(q.insertInto('entry').values(paid('2026-05-12')))
  const id = await idOf(of('card', '2026-05-12'))
  expect(await suggest(asked.db, [{ id, billed: 'year' }], Date.parse('2026-07-01'))).toEqual({
    saved: 1,
    skipped: [],
  })
  expect((await asked.plan()).subscription.charges).toHaveLength(1)
  expect(await asked.brief()).toEqual(named)

  const told = await shelf(paid('2026-04-12'))
  const last = of('card', '2026-05-12')
  await say(told.db, await movements(told.db), of('card', '2026-04-12'), monthly())
  await renamePlan(told.db, await told.plan(), 'Night radio')
  await movePlan(told.db, await told.plan())
  await told.db.write(q.insertInto('entry').values(paid('2026-05-12')))
  await say(told.db, await movements(told.db), last, monthly('quarter'))
  expect((await told.plan()).subscription.charges).toHaveLength(1)
  expect(await told.brief()).toEqual(named)

  const early = await shelf(...days.map((day) => paid(day)), paid('2026-05-10', '-12.99'))
  await renamePlan(early.db, await early.plan(), 'Night radio')
  await movePlan(early.db, await early.plan())
  await early.db.write(q.insertInto('entry').values([paid('2026-05-12'), paid('2026-06-12')]))
  const { charges } = (await early.plan()).subscription
  expect(charges.map(({ ref }) => ref)).not.toContain('2026-05-10 Radio')
  expect(await early.brief()).toEqual(named)
})

test('two plans of one payee are named apart, and once they are one its newest name counts until it is cleared', async () => {
  const other = ['2026-01-25', '2026-02-25', '2026-03-25', '2026-04-25'] as const
  const { db, plan, brief, stored } = await shelf(
    ...days.map((day) => paid(day)),
    ...other.map((day) => paid(day, '-3')),
  )
  await renamePlan(db, await plan(0), 'Archive')
  expect(await brief()).toEqual([
    ['Archive', 'subscription', 'subscription'],
    [null, 'subscription', 'subscription'],
  ])
  await db.write(
    q.deleteFrom('entry').where(
      'ref',
      'in',
      other.map((day) => of('card', day).ref),
    ),
    q.insertInto('label').values([
      { ...of('card', '2026-01-12'), name: 'First', type: 'bill' },
      { ...of('card', '2026-03-12'), name: 'Second', type: null },
    ]),
  )
  expect(await brief()).toEqual([['Second', 'bill', 'bill']])
  await renamePlan(db, await plan(), '')
  expect(await brief()).toEqual([[null, 'bill', 'bill']])
  expect(await stored()).toEqual(
    [
      ...days.map((day) => ({ ref: `${day} Radio`, name: null, type: 'bill' as const })),
      ...other.map((day) => ({ ref: `${day} Radio`, name: 'Archive', type: null })),
    ].toSorted((a, b) => a.ref.localeCompare(b.ref)),
  )
})
