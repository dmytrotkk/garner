import { expect, test } from 'bun:test'
import { account, coin, institution, migrated, moved } from '../../host/fresh.ts'
import { day } from '../core/format.ts'
import { movements } from '../data/ledger.ts'
import { createMerchant, identify, merchants } from '../data/merchants.ts'
import { type Day, monthOf, q } from '../data/schema.ts'
import { valuation } from '../data/spending.ts'
import { labels, movePlan, renamePlan, say, words } from '../data/subscriptions.ts'
import { daysOf } from '../data/transfers.ts'
import { cents } from './-board.ts'
import { byAi, type Estimate, estimated, estimateOf, grouped, monthlyOf } from './-subscriptions.ts'

const days = ['2026-01-12', '2026-02-12', '2026-03-12', '2026-04-12'] as const
const now = Date.parse('2026-04-20')
const ten = `-10${'0'.repeat(18)}`

const paid = (day: Day, memo: string, quantity = ten) => ({
  ...moved('card', 'fiat:EUR', day, quantity, memo),
  ref: `${day} ${memo}`,
})

type Paid = ReturnType<typeof paid>

const monthly = (...payees: string[]) =>
  payees.flatMap((memo) => days.map((day) => paid(day, memo)))

async function open(...entries: Paid[]) {
  const db = await migrated()
  await db.write(
    q.insertInto('institution').values(institution('bank')),
    q.insertInto('account').values(account('card', 'bank')),
    q.insertInto('asset').values(coin('fiat:EUR', 'EUR')),
    q.insertInto('price').values({ assetId: 'fiat:EUR', day: '2026-01-01', usd: 1.25 }),
    q.insertInto('entry').values(entries),
  )
  const groups = async () => {
    const rows = await movements(db)
    return grouped(
      {
        rows,
        words: await words(db),
        labels: await labels(db),
        context: await valuation(db, rows),
        merchants: await merchants(db),
      },
      now,
    )
  }
  const names = async () =>
    Object.fromEntries(
      Object.entries(await groups()).map(([group, lines]) => [
        group,
        lines.map(({ party }) => party.name).toSorted(),
      ]),
    )
  return { db, groups, names }
}

test('a biller and a person are bills, a payee nobody named yet is a subscription', async () => {
  const { db, names } = await open(...monthly('Radio', 'Grid', 'Landlord', 'Unknown'))
  const link = async (party: string, name: string, kind: string) =>
    identify(db, party, (await createMerchant(db, { name, kind })).id)
  await link('radio', 'Radio One', 'streaming')
  await link('grid', 'Power Grid', 'utility')
  await identify(db, 'landlord', null)
  expect(await names()).toEqual({
    subscriptions: ['Radio One', 'Unknown'],
    bills: ['Landlord', 'Power Grid'],
    ended: [],
    once: [],
  })
})

const key = (day: Day, memo: string) => ({ accountId: 'card', ref: `${day} ${memo}` })

async function guessed() {
  const opened = await open(...monthly('Radio', 'Landlord'), paid('2026-03-20', 'Domain'))
  const { db } = opened
  await identify(db, 'landlord', null)
  await db.write(
    q
      .insertInto('billing')
      .values({ ...key('2026-03-20', 'Domain'), billed: 'year', source: 'ai' }),
  )
  await say(db, await movements(db), key('2026-04-12', 'Landlord'), {
    source: 'user',
    billed: 'month',
    cancelledOn: '2026-04-15',
  })
  return opened
}

test('an AI find is a subscription, a cancelled one ended and an AI once apart, whoever is paid', async () => {
  const { db, names } = await guessed()
  expect(await names()).toEqual({
    subscriptions: ['Domain', 'Radio'],
    bills: [],
    ended: ['Landlord'],
    once: [],
  })
  await db.write(
    q.insertInto('billing').values({ ...key('2026-04-12', 'Radio'), billed: 'once', source: 'ai' }),
  )
  expect(await names()).toEqual({
    subscriptions: ['Domain'],
    bills: [],
    ended: ['Landlord'],
    once: ['Radio'],
  })
})

test('a plan names what the AI decided of it', () => {
  const plan = {
    proof: 'dates',
    by: null,
    life: { state: 'running', next: '2026-12-12' },
    cancelledOn: null,
  } as const
  const cancelled = { state: 'cancelled', lapsed: false } as const
  const dec3 = `Cancelled by AI on ${day(Date.parse('2026-12-03'))}`
  expect(byAi(plan)).toBeNull()
  expect(byAi({ ...plan, by: 'ai' })).toBeNull()
  expect(byAi({ ...plan, proof: 'ai', by: 'ai' })).toBe('Found by AI')
  expect(byAi({ ...plan, by: 'ai', life: { state: 'once' } })).toBe('Not recurring by AI')
  expect(byAi({ ...plan, by: 'ai', life: cancelled, cancelledOn: '2026-12-03' })).toBe(dec3)
  expect(byAi({ ...plan, proof: 'ai', by: 'ai', cancelledOn: '2026-12-03' })).toBe(dec3)
  expect(byAi({ ...plan, by: 'user', life: cancelled, cancelledOn: '2026-12-03' })).toBeNull()
})

test('a plan the user named and moved shows so, with its payee beside it, and counts where it went', async () => {
  const { db, groups, names } = await open(...monthly('Radio', 'Landlord'))
  await identify(db, 'landlord', null)
  const [rent] = (await groups()).bills
  if (!rent) throw new Error('a bill')
  await movePlan(db, rent)
  await renamePlan(db, rent, 'Studio')
  expect(await names()).toEqual({
    subscriptions: ['Radio', 'Studio'],
    bills: [],
    ended: [],
    once: [],
  })
  const found = await groups()
  const studio = found.subscriptions.find(({ party }) => party.name === 'Studio')
  expect(studio).toMatchObject({ paidTo: 'Landlord', party: { ...rent.party, name: 'Studio' } })
  near(
    estimated(found, '2026-04-20'),
    [...radio, 12.5].map((value) => value * 2),
  )
})

test('a month is a twelfth of the yearly cost in the display currency', async () => {
  const { groups } = await open(...monthly('Radio', 'Unknown'))
  expect(monthlyOf((await groups()).subscriptions)).toBeCloseTo(25)
})

const near = (
  estimate: Estimate | null,
  values: readonly number[],
  from: readonly [year: number, month: number] = [2026, 0],
) =>
  expect(
    (estimate ? [...estimate.months, estimate.next] : []).map(({ key, value }) => [
      key,
      cents(value),
    ]),
  ).toEqual(
    values.map((value, index) => [monthOf(Date.UTC(from[0], from[1] + index, 1)), cents(value)]),
  )

test('a month counts each plan by the days it ran, and next month what still runs', () => {
  const day = (text: Day) => daysOf(Date.parse(text))
  expect(estimateOf([], '2026-04-20')).toBeNull()
  near(
    estimateOf(
      [
        { from: day('2026-01-01'), to: Infinity, monthly: 10 },
        { from: day('2026-02-01'), to: day('2027-02-01'), monthly: 10 },
        { from: day('2026-03-01'), to: day('2026-04-16'), monthly: 30 },
      ],
      '2026-04-20',
    ),
    [10, 20, 50, 35, 20],
  )
})

const radio = [(12.5 * 20) / 31, 12.5, 12.5, 12.5]

const month = (cancelledOn: Day | null) =>
  ({ source: 'user', billed: 'month', cancelledOn }) as const

test('the estimate leaves out bills, counts what the AI found and drops a cancelled plan from its day', async () => {
  const { db, groups } = await guessed()
  const estimate = async () => estimated(await groups(), '2026-04-20')
  const domain = 12.5 / 12
  const start = [...radio.slice(0, 2), 12.5 + 12.5 / 31]
  near(await estimate(), [...start, 12.5 + domain, 12.5 + domain])
  await say(db, await movements(db), key('2026-04-12', 'Radio'), month('2026-04-15'))
  near(await estimate(), [...start, (12.5 * 14) / 30 + domain, domain])
})

test('a cancelled plan counts until its day, unless its statements show a charge missed first', async () => {
  const { db, groups } = await open(...monthly('Radio').slice(0, 3))
  const estimate = async () => estimated(await groups(), '2026-04-20')
  await db.write(
    q.insertInto('account').values(account('cash', 'bank')),
    q
      .insertInto('entry')
      .values({ ...moved('cash', 'fiat:EUR', '2026-07-20', ten, 'Shop'), ref: 'cash' }),
  )
  await say(db, await movements(db), key('2026-03-12', 'Radio'), month('2026-04-15'))
  near(await estimate(), [...radio.slice(0, 3), (12.5 * 14) / 30, 0])
  await db.write(q.insertInto('entry').values(paid('2026-04-20', 'Shop')))
  near(await estimate(), [...radio.slice(0, 3), (12.5 * 10.4375) / 30, 0])
})

test('a plan charged after its cancel day runs again', async () => {
  const { db, groups } = await open(...monthly('Radio'))
  await say(db, await movements(db), key('2026-03-12', 'Radio'), month('2026-03-15'))
  const { subscriptions } = await groups()
  expect(subscriptions.map(({ subscription }) => subscription.cancelledOn)).toEqual(['2026-03-15'])
  near(estimated({ subscriptions, ended: [] }, '2026-04-20'), [...radio, 12.5])
})

test('an ended plan stops one period after its last charge, cancelled later or not', async () => {
  const { db, groups } = await open(...monthly('Radio'), paid('2026-06-20', 'Shop'))
  const ended = [...radio, (12.5 * 11.4375) / 31, 0, 0]
  near(estimated(await groups(), '2026-06-25'), ended)
  await say(db, await movements(db), key('2026-04-12', 'Radio'), month('2026-06-25'))
  near(estimated(await groups(), '2026-06-25'), ended)
})

test('a yearly plan is a twelfth of its price in every month it pays for', async () => {
  const { groups } = await open(
    ...monthly('Radio'),
    paid('2025-03-20', 'Domain'),
    paid('2026-03-20', 'Domain'),
  )
  const domain = [(12.5 / 12) * (12 / 31), ...Array(14).fill(12.5 / 12)]
  near(
    estimated(await groups(), '2026-04-20'),
    [...Array(10).fill(0), ...radio, 12.5].map((value, index) => value + (domain[index] ?? 0)),
    [2025, 2],
  )
})

test('each charge counts at its own price', async () => {
  const more = `-108${'0'.repeat(17)}`
  const { groups } = await open(
    ...days.map((day, index) => paid(day, 'Radio', index < 2 ? ten : more)),
  )
  near(estimated(await groups(), '2026-04-20'), [
    (12.5 * 20) / 31,
    12.5,
    (12.5 * 11 + 13.5 * 20) / 31,
    13.5,
    13.5,
  ])
})

test('a charge late within its reach leaves no dip, a missed one leaves a gap', async () => {
  const late = await open(
    ...(['2026-01-12', '2026-02-15', '2026-03-12', '2026-04-12'] as const).map((day) =>
      paid(day, 'Radio'),
    ),
  )
  await say(late.db, await movements(late.db), key('2026-04-12', 'Radio'), month(null))
  near(estimated(await late.groups(), '2026-04-20'), [...radio, 12.5])
  const missed = await open(
    ...(['2026-01-12', '2026-02-12', '2026-04-12', '2026-05-12', '2026-06-12'] as const).map(
      (day) => paid(day, 'Radio'),
    ),
  )
  const gap = [(12.5 * 21.4375) / 31, (12.5 * 19) / 30]
  near(estimated(await missed.groups(), '2026-06-20'), [
    ...radio.slice(0, 2),
    ...gap,
    12.5,
    12.5,
    12.5,
  ])
})

test('a weekly plan is 52 weeks over twelve months, a missed week a gap', async () => {
  const weeks = ['01-05', '01-12', '01-19', '02-02', '02-09', '02-16', '02-23'] as const
  const { db, groups } = await open(...weeks.map((day) => paid(`2026-${day}`, 'Gym')))
  await say(db, await movements(db), key('2026-02-23', 'Gym'), {
    source: 'user',
    billed: 'week',
    cancelledOn: null,
  })
  const rate = (12.5 * 52) / 12
  near(estimated(await groups(), '2026-02-25'), [(rate * 25) / 31, (rate * 27) / 28, rate])
})
