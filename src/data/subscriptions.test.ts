import { expect, test } from 'bun:test'
import { parseUnits } from 'viem'
import { account, coin, institution, migrated } from '../../host/fresh.ts'
import { categories, choose, clearAi } from './categories.ts'
import { applyImport, plan, read, removeImport } from './imports.ts'
import { type MovementKey, movements } from './ledger.ts'
import { createMerchant, identify } from './merchants.ts'
import { type Day, dayOf, q, type Schema } from './schema.ts'
import type { Period, UserWord } from './streams.ts'
import { say, subscriptions, undo, words } from './subscriptions.ts'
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
  const list = async (today: Day = '2026-07-01') => {
    const types = new Map((await categories(db)).map(({ id, type }) => [id, type]))
    return subscriptions(
      await movements(db, { all: true }),
      await words(db),
      { currency: 'EUR', types, prices: [] },
      Date.parse(today),
    )
  }
  const brief = async () =>
    (await list()).map(({ period, proof, life, charges }) => [
      period,
      proof,
      life.state,
      charges.map(({ day }) => dayOf(day * 86_400_000)).join(' '),
    ])
  const ai = (key: MovementKey, billed: Schema['billing']['billed']) =>
    db.write(q.insertInto('billing').values({ ...key, billed, source: 'ai' }))
  const said = () =>
    db.read(q.selectFrom('billing').select(['ref', 'billed', 'source']).orderBy('ref'))
  return { db, list, brief, ai, said }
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
    await say(db, of('card', '2026-01-12'), monthly(billed))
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
  await say(weekly.db, of('card', '2026-06-29'), monthly('week'))
  expect((await weekly.list())[0]?.coming.slice(0, 4)).toEqual([
    '2026-07-06',
    '2026-07-13',
    '2026-07-20',
    '2026-07-27',
  ])
})

test('a cancelled one stays cancelled through a charge booked 3 days later and lives again after that', async () => {
  const state = async (cancelledOn: Day) => {
    const { db, list } = await open(...days.map((day) => paid(day)))
    await say(db, of('card', '2026-03-12'), monthly('month', cancelledOn))
    return (await list()).map(({ life, cancelledOn }) => [life.state, cancelledOn])
  }
  expect(await state('2026-04-09')).toEqual([['cancelled', '2026-04-09']])
  expect(await state('2026-04-08')).toEqual([['running', '2026-04-08']])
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
  await say(db, of('card', '2026-02-12', 'Loan'), monthly())
  expect(await brief()).toEqual([['month', 'user', 'running', days.join(' ')]])
})

test('an answer is written on the newest charge of its stream, says what it wrote and replaced, and can be taken back', async () => {
  const { db, brief, ai, said } = await open(...days.map((day) => paid(day)))
  const proven = ['month', 'dates', 'running', days.join(' ')]
  const newest = of('card', '2026-04-12')
  const unsure = { ref: of('card', '2026-01-12').ref, billed: null, source: 'ai' as const }
  await ai(newest, 'year')
  await ai(of('card', '2026-01-12'), null)
  expect(await say(db, of('card', '2026-01-12'), once)).toEqual({
    written: newest,
    replaced: [{ ...newest, billed: 'year', cancelledOn: null, source: 'ai' }],
  })
  expect(await said()).toEqual([unsure, { ref: newest.ref, billed: 'once', source: 'user' }])
  expect(await brief()).toEqual([])
  expect(await say(db, of('card', '2026-02-12'), monthly())).toMatchObject({
    written: newest,
    replaced: [{ ...newest, billed: 'once' }],
  })
  expect(await brief()).toEqual([['month', 'user', 'running', days.join(' ')]])
  expect(await say(db, of('card', '2026-02-12'), null)).toMatchObject({
    written: null,
    replaced: [{ ...newest, billed: 'month' }],
  })
  expect(await brief()).toEqual([proven])
  expect(await said()).toEqual([unsure])
})

test('another period on a proven plan leaves the rest as a second one until the first is said again', async () => {
  const { db, brief } = await open(...days.map((day) => paid(day)))
  const newest = of('card', '2026-04-12')
  await say(db, newest, monthly('year'))
  expect((await brief()).map(([period]) => period).toSorted()).toEqual(['month', 'year'])
  await say(db, newest, monthly())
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
  await say(db, of('card', '2026-03-20', 'Domain'), monthly('year'))
  for (const word of [monthly('month', '2026-04-20'), monthly()]) {
    await say(db, radio, word)
    expect(await dated()).toEqual([
      ['month', 'user', true],
      ['year', 'user', false],
    ])
  }
})

test('a period the dates got wrong is set on the newest charge and the rest dismissed', async () => {
  const { db, brief, list } = await open(...days.map((day) => paid(day)))
  await say(db, of('card', '2026-04-12'), monthly('year'))
  expect((await list()).map(({ period, dated }) => [period, dated]).toSorted()).toEqual([
    ['month', true],
    ['year', false],
  ])
  await say(db, of('card', '2026-03-12'), once)
  expect(await brief()).toEqual([['year', 'user', 'running', '2026-04-12']])
})

test('undo puts the words of a stream back as they were before the answer', async () => {
  const { db, ai } = await open(...days.map((day) => paid(day)))
  const rows = () => db.read(q.selectFrom('billing').selectAll().orderBy('ref'))
  await ai(of('card', '2026-01-12'), 'year')
  await ai(of('card', '2026-02-12'), null)
  await say(db, of('card', '2026-04-12'), monthly('month', '2026-04-20'))
  const before = await rows()
  for (const word of [once, monthly('year'), null]) {
    await undo(db, await say(db, of('card', '2026-01-12'), word))
    expect(await rows()).toEqual(before)
  }
  const said = await say(db, of('card', '2026-01-12'), once)
  await say(db, of('card', '2026-01-12'), monthly())
  await undo(db, said)
  expect(await rows()).toEqual(before)
})

test('an answer removes the words of its stream that say otherwise and no others', async () => {
  const bills = days.map((day, at) => paid(day, `-${40 + at * 9}`))
  const { db, brief, ai, said } = await open(
    ...bills,
    paid('2026-03-20', '-300'),
    paid('2026-01-20', '-30', 'Gym'),
  )
  const gym = { ref: '2026-01-20 Gym', billed: 'year' as const, source: 'user' as const }
  await say(db, of('card', '2026-01-20', 'Gym'), monthly('year'))
  const [first, older, , newest] = days.map((day) => of('card', day))
  if (!first || !older || !newest) throw new Error('four bills')
  await ai(first, null)
  expect(await say(db, older, monthly())).toEqual({ written: older, replaced: [] })
  expect(await say(db, older, monthly('month', '2026-04-20'))).toEqual({
    written: newest,
    replaced: [],
  })
  const bill = { source: 'user' as const, billed: 'month' as const }
  const unsure = { ref: first.ref, billed: null, source: 'ai' as const }
  expect(await said()).toEqual([
    unsure,
    gym,
    { ref: older.ref, ...bill },
    { ref: newest.ref, ...bill },
  ])
  expect((await say(db, older, once)).replaced).toHaveLength(2)
  expect(await brief()).toEqual([['year', 'user', 'running', '2026-01-20']])
  expect(await said()).toEqual([unsure, gym, { ref: newest.ref, billed: 'once', source: 'user' }])
  await say(db, newest, null)
  expect(await said()).toEqual([unsure, gym])
})

test('a period said on an older charge wins over the once on a newer one it takes in', async () => {
  const { db, brief } = await open(paid('2025-03-05', '-40'), paid('2026-03-08', '-40'))
  await say(db, of('card', '2026-03-08'), once)
  expect(await say(db, of('card', '2025-03-05'), monthly('year'))).toMatchObject({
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
  await say(db, of('card', '2026-04-12'), monthly())
  expect(await brief()).toEqual([['month', 'user', 'running', days.join(' ')]])
  await say(db, of('card', '2026-04-12'), once)
  for (const day of days) await choose(db, of('card', day), between?.id ?? '')
  expect(await brief()).toEqual([])
})

test('a dismissed stream stays hidden when the charge that says so may be a transfer', async () => {
  const { brief, db } = await open(...days.map((day) => paid(day, '-100')))
  await say(db, of('card', '2026-04-12'), once)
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
  )
  const refused = [
    of('card', '2026-01-12'),
    of('card', '2026-01-13', '2024'),
    of('card', '2026-01-14'),
    of('card', '2026-01-15'),
    of('card', '2026-01-16', 'Pocket'),
  ]
  for (const key of refused)
    await expect(say(db, key, once)).rejects.toThrow('This movement cannot be a subscription.')
  expect(await said()).toEqual([])
})

test('an AI guess is listed apart, leaves when its period passed in silence, and goes with the AI answers', async () => {
  const single = paid('2026-01-12', '-49', 'Cloud')
  const { db, brief, ai, said } = await open(single, paid('2026-06-20', '-3', 'Shop'))
  const key = of('card', '2026-01-12', 'Cloud')
  await ai(key, 'year')
  expect(await brief()).toEqual([['year', 'ai', 'running', '2026-01-12']])
  await db.write(q.updateTable('billing').set({ billed: 'month' }))
  expect(await brief()).toEqual([])
  await ai(of('card', '2026-06-20', 'Shop'), null)
  await say(db, of('card', '2026-06-20', 'Shop'), once)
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
  const [newest] = await movements(db, { all: true })
  if (!newest) throw new Error('no movement')
  await say(db, newest, monthly())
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
