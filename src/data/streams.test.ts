import { expect, test } from 'bun:test'
import { parseUnits } from 'viem'
import { keyOf } from './ledger.ts'
import { type Day, dayOf } from './schema.ts'
import { type Charge, chargesOf, due, type Period, streams, type Word } from './streams.ts'
import { daysOf } from './transfers.ts'

const charge = (day: Day, amount = '9.99', accountId = 'card'): Charge => ({
  accountId,
  ref: `${day} ${amount}`,
  day: daysOf(Date.parse(day)),
  amount: parseUnits(amount, 18),
})
const at = (amount: string, ...days: Day[]) => days.map((day) => charge(day, amount))
const none: ReadonlyMap<string, Word> = new Map()
const named = (day: number) => dayOf(day * 86_400_000)
const found = (charges: readonly Charge[], words = none) =>
  streams(charges, words).map((stream) => ({
    period: stream.segments[0].plan.period,
    charges: chargesOf(stream).map(({ ref }) => ref),
    due: named(due(stream)),
  }))
const one = (period: Period, charges: readonly Charge[], next: Day) => [
  { period, charges: charges.map(({ ref }) => ref), due: next },
]

test('three charges on one date are monthly, two are not', () => {
  const monthly = at('9.99', '2026-01-12', '2026-02-12', '2026-03-12')
  expect(found(monthly)).toEqual(one('month', monthly, '2026-04-12'))
  expect(found(monthly.slice(1))).toEqual([])
  expect(found([])).toEqual([])
})

test('dates moved by a weekend need four charges, a run of Mondays six', () => {
  const weekend = at('30', '2026-01-12', '2026-02-10', '2026-03-10', '2026-04-10')
  expect(found(weekend)).toEqual(one('month', weekend, '2026-05-10'))
  expect(found(weekend.slice(0, 3))).toEqual([])
  const mondays = at(
    '30',
    '2026-01-05',
    '2026-02-02',
    '2026-03-02',
    '2026-04-06',
    '2026-05-04',
    '2026-06-01',
  )
  expect(found(mondays)).toMatchObject([{ period: 'month' }])
  expect(found(mondays.slice(1))).toEqual([])
})

test('a plan on the last days falls on the last day of a short month, leap years included', () => {
  const end = at('9.99', '2026-01-31', '2026-02-28', '2026-03-31')
  expect(found(end)).toEqual(one('month', end, '2026-04-30'))
  const short = at('9.99', '2026-02-28', '2026-03-30', '2026-04-30')
  expect(found(short)).toEqual(one('month', short, '2026-05-30'))
  const leap = at('9.99', '2027-12-31', '2028-01-31', '2028-02-29')
  expect(found(leap)).toEqual(one('month', leap, '2028-03-31'))
  const moved = at('9.99', '2026-01-31', '2026-03-02', '2026-03-31', '2026-04-30')
  expect(found(moved)).toEqual(one('month', moved, '2026-05-31'))
  const yearly = at('49', '2028-02-29', '2029-02-28')
  expect(found(yearly)).toEqual(one('year', yearly, '2030-02-28'))
})

test('two charges a year apart are yearly while nothing else there has that price', () => {
  const yearly = at('49', '2025-03-08', '2026-03-08')
  expect(found([...yearly, charge('2025-09-20', '12')])).toEqual(one('year', yearly, '2027-03-08'))
  expect(found([...yearly, charge('2025-09-20', '49')])).toEqual([])
  expect(found(at('49', '2025-03-08', '2026-03-09'))).toEqual([])
})

test('longer periods need three charges on one date', () => {
  const second = at('20', '2026-01-15', '2026-03-15', '2026-05-15')
  expect(found(second)).toEqual(one('two months', second, '2026-07-15'))
  const quarter = at('60', '2026-01-15', '2026-04-15', '2026-07-15')
  expect(found(quarter)).toEqual(one('quarter', quarter, '2026-10-15'))
  const half = at('90', '2025-01-15', '2025-07-15', '2026-01-15')
  expect(found(half)).toEqual(one('half year', half, '2026-07-15'))
})

test('a missed month stays inside, a lone charge far away stays out', () => {
  const kept = at('9.99', '2026-01-12', '2026-02-12', '2026-04-12', '2026-05-12')
  expect(found([charge('2025-06-12'), ...kept])).toEqual(one('month', kept, '2026-06-12'))
})

test('a price may move with the exchange rate, and a metered bill freely while it is alone', () => {
  const foreign = [
    charge('2026-01-12', '9.80'),
    charge('2026-02-12', '10.05'),
    charge('2026-03-12', '9.92'),
    charge('2026-04-12', '10.31'),
  ]
  expect(found([...foreign, charge('2026-03-12', '30')])).toEqual(
    one('month', foreign, '2026-05-12'),
  )
  const metered = [
    charge('2026-01-12', '41.20'),
    charge('2026-02-12', '88.10'),
    charge('2026-03-12', '63.75'),
  ]
  expect(found(metered)).toEqual(one('month', metered, '2026-04-12'))
  expect(found([...metered, charge('2026-03-25', '5')])).toEqual([])
  expect(found([charge('2025-03-12', '5'), ...metered])).toEqual([])
})

test('a new price joins at its first charge, with another purchase beside it', () => {
  const old = at('9.99', '2026-01-12', '2026-02-12', '2026-03-12', '2026-04-12')
  const risen = charge('2026-05-12', '12.49')
  const beside = [
    charge('2026-05-12', '5'),
    charge('2026-05-12', '30'),
    charge('2026-05-15', '11.50'),
  ]
  expect(found([...old, ...beside, risen])).toEqual(one('month', [...old, risen], '2026-06-12'))
  expect(found([...old, ...beside])).toEqual(one('month', old, '2026-05-12'))
  const later = at('12.49', '2026-05-12', '2026-06-12', '2026-07-12')
  expect(found([...old, ...beside, ...later.slice(0, 2)])).toEqual(
    one('month', [...old, ...later.slice(0, 2)], '2026-07-12'),
  )
  expect(found([...old, ...beside, ...later])).toEqual(
    one('month', [...old, ...later], '2026-08-12'),
  )
})

test('of two purchases on one date the nearer price is taken', () => {
  const own = at('9.99', '2026-01-12', '2026-02-12', '2026-03-12', '2026-04-12')
  expect(found([...own, charge('2026-03-12', '10.40')])).toEqual(one('month', own, '2026-05-12'))
})

test('a pause and a new billing day keep one stream', () => {
  const before = at('9.99', '2025-01-05', '2025-02-05', '2025-03-05', '2025-04-05')
  const paused = at('9.99', '2025-11-05', '2025-12-05', '2026-01-05', '2026-02-05')
  expect(found([...before, ...paused])).toEqual(one('month', [...before, ...paused], '2026-03-05'))
  const day = at('9.99', '2025-05-19', '2025-06-19', '2025-07-19', '2025-08-19')
  expect(found([...before, ...day])).toEqual(one('month', [...before, ...day], '2025-09-19'))
})

test('a price step counts with two charges at each price, also after a new billing day', () => {
  const before = at('9.99', '2025-01-20', '2025-02-20', '2025-03-20', '2025-04-20')
  const after = [
    ...at('9.99', '2025-07-03', '2025-08-03'),
    ...at('15.49', '2025-09-03', '2025-10-03'),
  ]
  expect(found(after)).toEqual(one('month', after, '2025-11-03'))
  expect(found([...before, ...after])).toEqual(one('month', [...before, ...after], '2025-11-03'))
  expect(found([...before, ...after.slice(0, 3)])).toEqual(one('month', before, '2025-05-20'))
})

test('three charges stand while nothing else there has their price, four bear one more', () => {
  const four = at('9.99', '2026-01-12', '2026-02-12', '2026-03-12', '2026-04-12')
  const other = charge('2026-03-27')
  expect(found([...four.slice(1), other])).toEqual([])
  expect(found([...four, other])).toEqual(one('month', four, '2026-05-12'))
})

test('one payee holds several streams, also at one price', () => {
  const small = at('2.99', '2026-01-03', '2026-02-03', '2026-03-03')
  const large = at('9.99', '2026-01-17', '2026-02-17', '2026-03-17')
  expect(found([...small, ...large])).toEqual([
    ...one('month', small, '2026-04-03'),
    ...one('month', large, '2026-04-17'),
  ])
  const first = at('9.99', '2026-01-03', '2026-02-03', '2026-03-03', '2026-04-03')
  const second = at('9.99', '2026-01-17', '2026-02-17', '2026-03-17', '2026-04-17')
  expect(found([...first, ...second])).toEqual([
    ...one('month', first, '2026-05-03'),
    ...one('month', second, '2026-05-17'),
  ])
})

test('a habit on one weekday and scattered purchases are no subscription', () => {
  const fridays = at(
    '10',
    '2026-01-02',
    '2026-01-16',
    '2026-01-23',
    '2026-02-13',
    '2026-02-27',
    '2026-03-06',
    '2026-03-27',
    '2026-04-10',
    '2026-04-17',
    '2026-05-08',
    '2026-05-22',
    '2026-06-05',
  )
  expect(found(fridays)).toEqual([])
  expect(found(at('10', '2026-01-04', '2026-01-29', '2026-03-11', '2026-04-02'))).toEqual([])
})

test('the order of charges never matters, and no charge is in two streams', () => {
  const charges = [
    ...at('9.99', '2026-01-03', '2026-02-03', '2026-03-03', '2026-04-03', '2026-05-03'),
    ...at('9.99', '2026-01-17', '2026-02-17', '2026-03-17', '2026-04-17', '2026-05-17'),
    ...at('30', '2026-01-10', '2026-02-10', '2026-03-10', '2026-04-11'),
    ...at('12.49', '2026-06-03', '2026-06-17'),
    ...at('9.50', '2026-02-04', '2026-03-29'),
    charge('2026-03-03', '9.99', 'other'),
  ]
  const result = streams(charges, none)
  expect(streams(charges.toReversed(), none)).toEqual(result)
  expect(
    streams(
      charges.toSorted((a, b) => Number(a.amount - b.amount)),
      none,
    ),
  ).toEqual(result)
  const held = result.flatMap(chargesOf)
  expect(new Set(held).size).toBe(held.length)
  expect(result).toHaveLength(3)
})

const told = (...words: (readonly [Charge, Word])[]) =>
  new Map(words.map(([charge, word]) => [keyOf(charge), word]))
const user = (billed: Period): Word => ({ source: 'user', billed, cancelledOn: null })
const ai = (billed: Period): Word => ({ source: 'ai', billed, cancelledOn: null })
const proofs = (charges: readonly Charge[], words: ReadonlyMap<string, Word>) =>
  streams(charges, words).map((stream) => [stream.proof.source, chargesOf(stream).length])

test('a user word holds its charge alone, and weeks come from a word only', () => {
  const single = charge('2026-03-05', '39.99')
  expect(found([single], told([single, user('year')]))).toEqual(one('year', [single], '2027-03-05'))
  const weekly = at('12', '2026-01-02', '2026-01-09', '2026-01-17', '2026-01-23', '2026-01-30')
  expect(found(weekly)).toEqual([])
  expect(found(weekly, told([weekly[2] ?? single, user('week')]))).toEqual(
    one('week', weekly, '2026-02-06'),
  )
  const paid = at('12', '2026-01-02', '2026-01-16', '2026-01-30')
  expect(found(paid, told([paid[0] ?? single, user('two weeks')]))).toEqual(
    one('two weeks', paid, '2026-02-13'),
  )
  expect(found(paid.slice(0, 1), told([paid[0] ?? single, user('four weeks')]))).toEqual(
    one('four weeks', paid.slice(0, 1), '2026-01-30'),
  )
})

test('a metered bill marked once keeps its past and next ones and leaves a far amount out', () => {
  const bills = [
    charge('2026-01-12', '61.20'),
    charge('2026-02-12', '78.40'),
    charge('2026-03-12', '66.90'),
    charge('2026-04-13', '48.10'),
    charge('2026-05-12', '41.35'),
    charge('2026-06-12', '37.80'),
    charge('2026-07-13', '44.20'),
  ]
  const fee = charge('2026-04-11', '190.00')
  const marked = told([bills[3] ?? fee, user('month')])
  expect(found([...bills, fee])).toEqual([])
  expect(found([...bills, fee], marked)).toEqual(one('month', bills, '2026-08-12'))
})

test('a marked fixed price at a busy payee takes charges at that price only', () => {
  const plan = at('9.99', '2026-01-12', '2026-02-12')
  const shop = [
    charge('2026-03-21', '24.00'),
    charge('2026-04-02', '19.00'),
    charge('2026-05-10', '15.00'),
  ]
  expect(found([...plan, ...shop], told([plan[1] ?? charge('2026-02-12'), user('month')]))).toEqual(
    one('month', plan, '2026-03-12'),
  )
})

test('the newest user word of a stream decides, and it beats the dates and the AI', () => {
  const monthly = at('9.99', '2026-01-12', '2026-02-12', '2026-03-12', '2026-04-12')
  const [first, second, third, fourth] = monthly
  if (!first || !second || !third || !fourth) throw new Error('four charges')
  const once: Word = { source: 'user', billed: 'once' }
  const proofOf = (words: ReadonlyMap<string, Word>) => streams(monthly, words)[0]?.proof
  expect(proofOf(none)).toEqual({ source: 'dates' })
  expect(proofOf(told([fourth, ai('month')]))).toEqual({ source: 'dates' })
  expect(proofOf(told([third, once]))).toEqual(once)
  expect(proofOf(told([first, once]))).toEqual({ source: 'dates' })
  expect(proofOf(told([second, user('month')], [third, once], [fourth, ai('month')]))).toEqual(once)
  const cancelled: Word = { source: 'user', billed: 'month', cancelledOn: '2026-03-20' }
  expect(proofOf(told([second, once], [third, cancelled]))).toEqual(cancelled)
})

test('a user period takes its charges first and the dates look at the rest', () => {
  const twice = at(
    '4.99',
    '2026-01-05',
    '2026-01-20',
    '2026-02-05',
    '2026-02-20',
    '2026-03-05',
    '2026-03-20',
  )
  const last = twice.at(-1) ?? charge('2026-03-20')
  expect(proofs(twice, told([last, user('month')]))).toEqual([
    ['dates', 3],
    ['user', 3],
  ])
})

test('an AI period stays a guess however its charges fall, and once makes none', () => {
  const [first, second] = at('39.99', '2025-03-03', '2026-03-05')
  if (!first || !second) throw new Error('two charges')
  const words = told([first, ai('year')])
  expect(proofs([first], words)).toEqual([['ai', 1]])
  expect(proofs([first, second], none)).toEqual([])
  expect(proofs([first, second], words)).toEqual([['ai', 2]])
  const other = charge('2025-09-20', '41.00')
  expect(proofs([first, other, second], words)).toEqual([['ai', 2]])
  const weekly = at('12', '2026-01-02', '2026-01-09')
  expect(proofs(weekly, told([weekly[0] ?? first, ai('week')]))).toEqual([['ai', 2]])
  expect(proofs([first], told([first, { source: 'ai', billed: 'once' }]))).toEqual([])
})

test('a word on a proven stream keeps every charge of it, whatever its prices', () => {
  const dated = (...amounts: string[]) =>
    ['2026-01-12', '2026-02-12', '2026-03-12', '2026-04-12', '2026-05-12']
      .slice(0, amounts.length)
      .map((day, at) => charge(day as Day, amounts[at]))
  for (const bills of [dated('10', '10', '14', '14'), dated('41', '88', '64', '75', '64')])
    expect(proofs(bills, told([bills.at(-1) ?? charge('2026-05-12'), user('month')]))).toEqual([
      ['user', bills.length],
    ])
})

test('a word never loses its own charge, takes 3 times the price at most and half of the payee at least', () => {
  const late = charge('2026-02-12')
  const gap = [...at('9.99', '2025-01-12', '2025-02-12', '2025-03-12'), late]
  expect(proofs(gap, told([late, user('month')]))).toEqual([['user', 4]])
  const bill = charge('2026-01-12', '20')
  const next = (amount: string, ...others: Charge[]) =>
    proofs([bill, charge('2026-02-12', amount), ...others], told([bill, user('month')]))
  expect(next('59')).toEqual([['user', 2]])
  expect(next('61')).toEqual([['user', 1]])
  const shop = [charge('2026-03-01', '300'), charge('2026-03-28', '310')]
  expect(next('40', ...shop)).toEqual([['user', 2]])
  expect(next('40', ...shop, charge('2026-05-20', '320'))).toEqual([['user', 1]])
})

test('a weekly charge may be one day off, not three', () => {
  const first = charge('2026-01-02', '12')
  const words = told([first, user('week')])
  expect(proofs([first, charge('2026-01-10', '12')], words)).toEqual([['user', 2]])
  expect(proofs([first, charge('2026-01-12', '12')], words)).toEqual([['user', 1]])
})

test('subscriptions marked one by one stay apart until one takes the place of the other', () => {
  const pair = (a: Charge, b: Charge, others: readonly Charge[] = [], billed: Period = 'year') =>
    proofs([a, b, ...others], told([a, user(billed)], [b, user(billed)])).length
  const dear = charge('2026-02-05', '190')
  expect(pair(charge('2026-02-03', '49'), dear)).toBe(2)
  expect(pair(charge('2026-02-03', '49'), dear, [charge('2027-02-05', '190')])).toBe(2)
  expect(pair(charge('2026-02-03', '49'), charge('2026-06-10', '49'))).toBe(2)
  const seat = at('9.99', '2026-01-03', '2026-02-03', '2026-03-03', '2026-04-03')
  const [first, ...rest] = seat
  if (!first) throw new Error('a seat')
  expect(pair(first, charge('2026-04-15'), rest, 'month')).toBe(2)
  const quarter = charge('2025-12-18', '10.99')
  const year = charge('2026-03-17', '10.99')
  expect(proofs([quarter, year], told([quarter, user('quarter')], [year, user('year')]))).toEqual([
    ['user', 1],
    ['user', 1],
  ])
})

test('a new price goes to the plan it follows, and a paused plan comes back to itself', () => {
  const small = at('5', '2025-01-03', '2025-02-03', '2025-03-03')
  const cancelled: Word = { source: 'user', billed: 'month', cancelledOn: '2025-03-10' }
  const plan = [
    ...at('10', '2025-01-03', '2025-02-03', '2025-03-03', '2025-04-03', '2025-05-03', '2025-06-03'),
    ...at('13', '2025-07-03', '2025-08-03', '2025-09-03'),
  ]
  const words = told([small[2] ?? charge('2025-03-03'), cancelled])
  expect(proofs([...small, ...plan, charge('2025-04-20', '30')], words)).toEqual([
    ['user', 3],
    ['dates', 9],
  ])
  const paused = [
    ...at('5', '2024-01-03', '2024-02-03', '2024-03-03'),
    ...at('5', '2024-08-03', '2024-09-03', '2024-10-03', '2024-11-03', '2024-12-03'),
  ]
  const between = at('10', '2024-02-03', '2024-03-03', '2024-04-03')
  expect(proofs([...paused, ...between], none).map(([, size]) => size)).toEqual([8, 3])
})

test('the least likely run wins, not the one closest to its dates', () => {
  const plan = at('12.99', '2025-03-03', '2025-09-04', '2026-03-03', '2027-03-03')
  expect(found([...plan, charge('2026-04-02', '30.90')])).toMatchObject([
    { period: 'half year', charges: plan.map(({ ref }) => ref) },
  ])
})

test('an AI guess keeps to 8%, crosses an empty slot, and never takes a charge of a stream', () => {
  const first = charge('2025-03-03', '100')
  const next = (amount: string) =>
    proofs(
      [first, charge('2025-06-20', '500'), charge('2026-03-05', amount)],
      told([first, ai('year')]),
    )
  expect(next('108')).toEqual([['ai', 2]])
  expect(next('109.50')).toEqual([['ai', 1]])
  const skipped = at('12.99', '2025-11-23', '2026-01-24')
  expect(proofs(skipped, told([skipped[0] ?? first, ai('month')]))).toEqual([['ai', 2]])
  const risen = charge('2026-05-12', '12')
  const plan = at('10', '2026-01-12', '2026-02-12', '2026-03-12', '2026-04-12')
  expect(proofs([...plan, charge('2026-02-25', '500'), risen], told([risen, ai('year')]))).toEqual([
    ['dates', 5],
  ])
})
