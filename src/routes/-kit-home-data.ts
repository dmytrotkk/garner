import { Wallet01Icon } from '@hugeicons/core-free-icons'
import type { LinkProps } from '@tanstack/react-router'
import { parseUnits } from 'viem'
import { dayMs, short } from '../core/format.ts'
import { feeFlags } from '../data/query.ts'
import { type Address, type CanonicalId, type Day, dayOf, scale } from '../data/schema.ts'
import { type Period, periods } from '../data/streams.ts'
import { yearlyOf } from '../data/subscriptions.ts'
import { daysOf } from '../data/transfers.ts'
import type { Valued } from '../data/values.ts'
import { sumOf } from '../ui/charts/layer.ts'
import { emblemIcons } from '../ui/looks.ts'
import { markOf } from '../ui/marks.ts'
import type { Paint } from '../ui/mesh-card.tsx'
import {
  type Board,
  between,
  type Chain,
  type Check,
  type Cost,
  type Entry,
  type Happened,
  type Held,
  type Hop,
  huesOf,
  isLate,
  monthsOf,
  type Place,
  type Plan,
  type Purse,
  type Slip,
} from './-board.ts'
import type { Party } from './-parties.ts'
import { estimateOf, type Span } from './-subscriptions.ts'
import { find, quoted } from './-tile.tsx'

const now = Date.UTC(2026, 11, 12)
const start = Date.UTC(2025, 10, 1)
const depth = 730

const categories = {
  housing: '01a1095c-3402-7ca5-9a3b-6e110121a9f6',
  groceries: '01a1095c-3400-7246-bbf1-f832badb9efa',
  eating: '01a1095c-3401-74f5-b7af-a2d682a08380',
  shopping: '01a1095c-3406-7ca7-adb0-8a9e90ed7783',
  travel: '01a1095c-3405-7375-9a86-1d549655de2c',
  transport: '01a1095c-3404-731f-9202-7ee3dc230a97',
  utilities: '01a1095c-3403-773b-8e83-a658d2af7412',
  fun: '01a1095c-3409-7bdc-92fd-7e5eb932a086',
  health: '01a1095c-3407-7032-80dc-37905958bc31',
  software: '01a1095c-340a-71b5-aed5-1a3a61b6e530',
  salary: '01a1095c-3411-751f-919f-4aac9ff70133',
  freelance: '01a10e82-9000-704f-82d9-69195abb1930',
  rental: '01a10e82-9002-7f83-870b-d5944529bfc1',
  interest: '01a10e82-9001-714d-b9a2-a8e0e8d31c79',
  received: '01a1095c-3412-7372-98f3-a1de4e5a2fe1',
} as const

type CategoryId = keyof typeof categories

type Row = { day: Day; name: string; categoryId: CategoryId; value: number }

const random = (seed: number) => {
  let state = seed
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return state / 2_147_483_647
  }
}

type Habit = Pick<Row, 'categoryId'> & {
  names: readonly [string, ...string[]]
  low: number
  high: number
  every: number
}

const habits: readonly Habit[] = [
  {
    categoryId: 'groceries',
    names: ['Corner market', 'Green grocer'],
    low: 14,
    high: 78,
    every: 2.4,
  },
  {
    categoryId: 'eating',
    names: ['Taqueria', 'Bakery', 'Pizzeria'],
    low: 9,
    high: 52,
    every: 3,
  },
  {
    categoryId: 'transport',
    names: ['Metro', 'Taxi'],
    low: 2,
    high: 16,
    every: 2,
  },
  {
    categoryId: 'shopping',
    names: ['Bookshop', 'Hardware store'],
    low: 28,
    high: 170,
    every: 9,
  },
  { categoryId: 'fun', names: ['Cinema', 'Concert'], low: 11, high: 44, every: 7 },
  { categoryId: 'health', names: ['Pharmacy'], low: 12, high: 80, every: 17 },
]

type Bill = Omit<Row, 'day'> & {
  kind: Plan['kind']
  period: Period
  next: Day
  was?: { value: number; until: Day }
  sway?: number
}

const bills: readonly Bill[] = [
  {
    name: 'Rent',
    kind: 'bill',
    categoryId: 'housing',
    value: 1_180,
    period: 'month',
    next: '2027-01-01',
  },
  {
    name: 'Electricity',
    kind: 'bill',
    categoryId: 'utilities',
    value: 84.1,
    period: 'month',
    next: '2027-01-05',
    sway: 24,
  },
  {
    name: 'Phone',
    kind: 'bill',
    categoryId: 'utilities',
    value: 19,
    period: 'month',
    next: '2026-12-21',
    was: { value: 22, until: '2026-05-01' },
  },
  {
    name: 'Home insurance',
    kind: 'bill',
    categoryId: 'housing',
    value: 96,
    period: 'quarter',
    next: '2027-01-05',
    was: { value: 88, until: '2026-04-01' },
  },
  {
    name: 'Climbing gym',
    kind: 'subscription',
    categoryId: 'health',
    value: 12.5,
    period: 'week',
    next: '2026-12-14',
  },
  {
    name: 'Cloud storage',
    kind: 'subscription',
    categoryId: 'software',
    value: 24,
    period: 'month',
    next: '2027-01-09',
    was: { value: 18, until: '2026-09-01' },
  },
  {
    name: 'Language course',
    kind: 'subscription',
    categoryId: 'fun',
    value: 14.5,
    period: 'month',
    next: '2027-01-02',
  },
  {
    name: 'Music',
    kind: 'subscription',
    categoryId: 'fun',
    value: 10.99,
    period: 'month',
    next: '2026-12-17',
    was: { value: 9.99, until: '2026-07-01' },
  },
  {
    name: 'Magazine',
    kind: 'subscription',
    categoryId: 'fun',
    value: 7.5,
    period: 'month',
    next: '2026-12-23',
  },
  {
    name: 'Domain name',
    kind: 'subscription',
    categoryId: 'software',
    value: 14.8,
    period: 'year',
    next: '2026-12-29',
  },
  {
    name: 'Car insurance',
    kind: 'bill',
    categoryId: 'transport',
    value: 214,
    period: 'half year',
    next: '2027-03-12',
  },
  {
    name: 'Password manager',
    kind: 'subscription',
    categoryId: 'software',
    value: 35.88,
    period: 'year',
    next: '2027-02-18',
  },
  {
    name: 'Museum pass',
    kind: 'subscription',
    categoryId: 'fun',
    value: 62,
    period: 'year',
    next: '2027-05-06',
  },
  {
    name: 'Travel insurance',
    kind: 'bill',
    categoryId: 'travel',
    value: 148,
    period: 'year',
    next: '2027-06-21',
  },
]

const datesOf = ({ period, next }: Bill) => {
  const { unit, every } = periods[period]
  const first = new Date(next)
  const at = (count: number) =>
    unit === 'week'
      ? first.getTime() + count * every * 7 * dayMs
      : Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + count * every, first.getUTCDate())
  return Array.from({ length: 120 }, (_, index) => at(index - 60))
    .filter((time) => time >= start && time < now + 365 * dayMs)
    .map(dayOf)
}

const priceOn = ({ value, was, sway = 0 }: Bill, day: Day) =>
  was && day < was.until
    ? was.value
    : Math.round((value + sway * Math.cos(Number(day.slice(5, 7)))) * 100) / 100

const paid = bills.flatMap((bill) =>
  datesOf(bill).map(
    (day): Row => ({
      day,
      name: bill.name,
      categoryId: bill.categoryId,
      value: -priceOn(bill, day),
    }),
  ),
)

const trips = [Date.UTC(2026, 1, 13), Date.UTC(2026, 7, 4)]

const spends = () => {
  const next = random(20_261)
  return Array.from(
    { length: (now - start) / dayMs + 1 },
    (_, index) => start + index * dayMs,
  ).flatMap((time): Row[] => {
    const day = dayOf(time)
    const date = new Date(time).getUTCDate()
    const bought = habits.flatMap(({ names, low, high, categoryId, every }): Row[] => {
      const due = next() < 1 / every
      const value = -Math.round((low + next() * (high - low)) * 100) / 100
      const name = names[Math.floor(next() * names.length)] ?? names[0]
      return due ? [{ day, name, categoryId, value }] : []
    })
    const away = trips.some((trip) => time >= trip && time < trip + 6 * dayMs)
    return [
      ...(away
        ? [
            {
              day,
              name: 'Guesthouse',
              categoryId: 'travel' as const,
              value: -Math.round(90 + next() * 90),
            },
          ]
        : []),
      ...(date === 25
        ? [
            {
              day,
              name: 'Salary',
              categoryId: 'salary' as const,
              value: 3_640,
            },
          ]
        : []),
      ...(date === 14 && new Date(time).getUTCMonth() % 2 === 1
        ? [
            {
              day,
              name: 'Workshop fee',
              categoryId: 'freelance' as const,
              value: Math.round(500 + next() * 700),
            },
          ]
        : []),
      ...bought,
    ]
  })
}

const extras: readonly (Omit<Row, 'day'> & { on: string })[] = [
  { on: '03', name: 'Tenant', categoryId: 'rental', value: 720 },
  { on: '18', name: 'Flea market', categoryId: 'received', value: 135 },
  { on: '20', name: 'Design project', categoryId: 'freelance', value: 1_280 },
  { on: '28', name: 'Savings interest', categoryId: 'interest', value: 64.2 },
]

const path = (seed: number, last: number, sway: number, drift: number) => {
  const next = random(seed)
  let level = 0
  const walk = Array.from({ length: depth }, (_, index) => {
    level += (next() - 0.5) * sway + drift + Math.sin(index / 47 + seed) * sway * 0.12
    return Math.exp(level)
  })
  const scale = last / (walk.at(-1) ?? 1)
  return walk.map((value) => value * scale)
}

const coins = [
  { id: 'coingecko:ethereum', symbol: 'ETH', amount: 6.2, prices: path(11, 3_120, 0.07, 0.0012) },
  { id: 'coingecko:bitcoin', symbol: 'BTC', amount: 0.21, prices: path(5, 71_400, 0.045, 0.001) },
  { id: 'coingecko:tether', symbol: 'USDT', amount: 4_200, prices: path(3, 1, 0.0006, 0) },
] as const

const euro = { id: 'fiat:EUR', symbol: 'EUR', prices: path(8, 1.16, 0.006, 0.0001) } as const

const opening = 7_400

const days = Array.from({ length: depth }, (_, index) => dayOf(now - (depth - 1 - index) * dayMs))

const today = dayOf(now)

const all = [...spends(), ...paid.filter(({ day }) => day <= today)].sort((a, b) =>
  a.day.localeCompare(b.day),
)

const worthOf = (index: number) =>
  coins.reduce((sum, { amount, prices }) => sum + amount * (prices[index] ?? 0), 0)

const toAsset = (id: CanonicalId): LinkProps => ({
  to: '/assets/$assetId',
  params: { assetId: id },
})

type Own = Pick<Held, 'id' | 'symbol' | 'amount'> & { prices: readonly number[] }

const holding = ({ id, symbol, amount, prices }: Own): Held => ({
  id,
  symbol,
  amount,
  value: amount * (prices.at(-1) ?? 0),
  closes: prices,
  points: [],
  link: toAsset(id),
})

const priced = (own: Own): Held => ({
  ...holding(own),
  points: days.map((day, index) => ({
    day,
    crypto: own.amount * (own.prices[index] ?? 0),
    cash: 0,
  })),
})

const several = [
  ...all,
  ...days
    .filter((day) => day >= dayOf(start))
    .flatMap((day) =>
      extras.filter(({ on }) => day.endsWith(`-${on}`)).map(({ on, ...row }) => ({ ...row, day })),
    ),
].sort((a, b) => a.day.localeCompare(b.day))

const balances = (rows: readonly Row[]) => {
  const byDay = Map.groupBy(rows, ({ day }) => day)
  let balance = opening
  return days.map((day) => {
    balance += sumOf(byDay.get(day) ?? [])
    return balance
  })
}

const toKit = (entry: string): LinkProps => ({ to: '/kit/$entry', params: { entry } })

const shares = {
  crypto: [
    ['Main wallet', 0.82],
    ['Travel wallet', 0.18],
  ],
  cash: [
    ['Santander', 0.71],
    ['Revolut', 0.29],
  ],
} as const

const split = (kind: Place['kind'], value: number): readonly Place[] =>
  shares[kind].map(([name, share]) => {
    const mark = markOf(name)
    return {
      key: name,
      name,
      kind,
      value: value * share,
      glyph: mark ? { mark } : Wallet01Icon,
      link: { to: kind === 'cash' ? '/fiat' : '/crypto' },
    }
  })

const partyOf = (name: string): Party => ({
  key: name,
  name,
  words: name,
  link: find(quoted(name)),
})

const loose = [
  ['Kiosk 24', '-6.4'],
  ['Novalux', '-38.9'],
  ['Orbita', '-112'],
] as const

const transfer = {
  time: Date.UTC(2026, 11, 11),
  arrived: Date.UTC(2026, 11, 11),
  assetId: 'fiat:EUR',
  sent: parseUnits('1000', scale),
  received: parseUnits('1000', scale),
  from: 'Revolut EUR',
  to: 'Santander EUR',
} satisfies Slip

const slips: readonly Slip[] = [
  transfer,
  { ...transfer, sent: parseUnits('250', scale), received: parseUnits('248.5', scale) },
  { ...transfer, from: 'Santander EUR', to: 'Revolut EUR' },
]

const wallets = [
  {
    key: 'main',
    name: 'Main wallet',
    palette: 'cobalt',
    emblem: 'mountain',
    address: '0x4f2a9c1e7b3d5a6088c2e1f09d7b3a5c6e8f1d3b',
    share: 0.82,
  },
  {
    key: 'travel',
    name: 'Travel wallet',
    palette: 'sunset',
    emblem: 'island',
    address: '0x91d07be4a2c65f3880b1e7d49ac3f25e60d8b7c4',
    share: 0.18,
  },
] as const

const spending: Paint = {
  slices: [
    { hue: 'indigo', value: 14_160 },
    { hue: 'lime', value: 6_700 },
    { hue: 'orange', value: 3_650 },
    { hue: 'amber', value: 1_900 },
    { hue: 'teal', value: 1_600 },
  ],
}

const savings = '20'

const saved = (seen: readonly Row[], sign: 1 | -1): readonly Entry[] =>
  [...new Set(seen.map(({ day }) => day))]
    .filter((day) => day.endsWith(`-${savings}`))
    .map((day) => ({
      key: `savings ${day}`,
      day,
      party: partyOf(sign > 0 ? 'From Current' : 'To Savings'),
      kind: sign > 0 ? 'received' : 'spent',
      categoryId: between,
      value: sign * 200,
    }))

const banked = (cash: number) => ({
  assetId: 'fiat:EUR' as const,
  quantity: parseUnits((cash / 1.16).toFixed(2), scale),
})

const walletsOf = (coin: readonly number[]): readonly Purse[] =>
  wallets.map(({ key, name, palette, emblem, address, share }) => ({
    key,
    name,
    label: name,
    place: name,
    value: (coin.at(-1) ?? 0) * share,
    glyph: emblemIcons[emblem],
    paint: { palette },
    print: { address },
    points: days.map((day, index) => ({ day, crypto: (coin[index] ?? 0) * share, cash: 0 })),
    unknown: [],
    moves: [],
    holdings: coins.map((each) => holding({ ...each, amount: each.amount * share })),
    link: { to: '/crypto' },
  }))

const hop = (from: string, to: string, value: number) => (day: Day) => ({ from, to, day, value })

const monthly = (on: number, every = 1) =>
  Array.from({ length: 14 }, (_, index) => dayOf(Date.UTC(2025, 10 + index, on))).filter(
    (day, index) => index % every === 0 && day <= today,
  )

const hopsOf = (seen: readonly Row[]): readonly Hop[] => [
  ...saved(seen, 1).map(({ day, value }) => ({ from: 'Santander', to: 'Revolut', day, value })),
  ...monthly(14, 4).map(hop('Revolut', 'Santander', 350)),
]

const banksOf = (
  through: Day,
  cash: readonly number[],
  seen: readonly Row[],
  entries: readonly Entry[],
): readonly Purse[] =>
  (
    [
      ['Santander', 'Current', spending, 0.71, [...entries, ...saved(seen, -1)]],
      ['Revolut', 'Savings', { palette: 'lagoon' }, 0.29, saved(seen, 1)],
    ] as const
  ).map(([bank, label, paint, share, moves]) => {
    const mark = markOf(bank)
    const value = (cash.at(-1) ?? 0) * share
    return {
      key: bank,
      name: bank,
      label,
      place: bank,
      value,
      glyph: mark ? { mark } : Wallet01Icon,
      paint,
      print: banked(value),
      points: days.map((day, index) => ({ day, crypto: 0, cash: (cash[index] ?? 0) * share })),
      unknown: through < today ? [{ from: through, to: today }] : [],
      moves: moves.toSorted((a, b) => a.day.localeCompare(b.day)),
      holdings: [],
      link: { to: '/fiat' },
    }
  })

const recurring: ReadonlySet<string> = new Set(bills.map(({ name }) => name))

const plans = bills.map((bill): Plan => {
  const { name, kind, categoryId, value, period, was, sway } = bill
  const dates = datesOf(bill)
  return {
    key: name,
    kind,
    party: partyOf(name),
    categoryId: categories[categoryId],
    period,
    varies: sway !== undefined,
    value,
    monthly: yearlyOf(value, period) / 12,
    days: dates.filter((day) => day > today),
    change: was
      ? {
          day: dates.find((day) => day >= was.until) ?? was.until,
          from: was.value,
          charges: dates
            .filter((day) => day <= today)
            .map((day) => ({ day, value: priceOn(bill, day) })),
        }
      : null,
  }
})

const months = monthly(1).slice(-9)
const paying = (value: number, days: readonly Day[]) => days.map((day) => ({ day, value }))

const checks: readonly Check[] = [
  {
    party: partyOf('Video club'),
    categoryId: categories.fun,
    charges: paying(11.5, months),
    state: 'charged',
    from: months.at(-2) ?? today,
    value: 23,
  },
  {
    party: partyOf('News app'),
    categoryId: categories.software,
    charges: paying(6, months.slice(0, -1)),
    state: 'late',
    due: months.at(-1) ?? today,
    varies: false,
    value: 6,
  },
]

const estimate = estimateOf(
  bills
    .filter(({ kind }) => kind === 'subscription')
    .flatMap((bill) => {
      const dates = datesOf(bill)
        .filter((day) => day <= today)
        .map((day) => ({ day, from: daysOf(Date.parse(day)) }))
      return dates.map(
        ({ day, from }, index): Span => ({
          from,
          to: dates[index + 1]?.from ?? Infinity,
          monthly: yearlyOf(priceOn(bill, day), bill.period) / 12,
        }),
      )
    }),
  today,
)

const tolls = [
  { kind: 'charge', name: 'Account fee', place: 'Santander', every: 1, on: 2, value: 5.2 },
  { kind: 'exchange', name: 'Exchange fees', place: 'Revolut', every: 2, on: 9, value: 7.4 },
  { kind: 'payment', name: 'Payment fees', place: 'Revolut', every: 3, on: 16, value: 3.5 },
  { kind: 'transfer', name: 'Transfer fees', place: 'Santander', every: 4, on: 23, value: 1.5 },
  { kind: 'charge', name: 'Card fee', place: 'Santander', every: 12, on: 11, value: 18 },
] as const

const costsOf = (through: Day): readonly Cost[] => {
  const next = random(812)
  return tolls.flatMap(({ kind, name, place, every, on, value }) => {
    const mark = markOf(place)
    const source = {
      name,
      query: kind === 'charge' ? `${feeFlags[kind]} ${quoted(name)}` : feeFlags[kind],
      place,
      glyph: mark ? { mark } : Wallet01Icon,
      home: { to: '/fiat' } as const,
    }
    return Array.from({ length: 14 }, (_, index) => dayOf(Date.UTC(2025, 10 + index, on)))
      .filter((day, index) => index % every === every - 1 && day <= through)
      .map((day) => {
        const swing = kind === 'charge' ? 1 : 0.5 + next() * 2
        return { day, kind, value: Math.round(value * swing * 100) / 100, source }
      })
  })
}

type Parts = { crypto: boolean; through: Day | null; rows?: readonly Row[] }

function build({ crypto, through, rows = all }: Parts): Board {
  const seen = through ? rows.filter(({ day }) => day <= through) : []
  const cash = through ? balances(seen) : []
  const coin = crypto ? days.map((_, index) => worthOf(index)) : []
  const parties = new Map(seen.map(({ name }) => [name, partyOf(name)]))
  const entries = seen.map(
    ({ day, name, categoryId, value }, index): Entry => ({
      key: String(index),
      day,
      party: parties.get(name) ?? partyOf(name),
      kind: value > 0 ? 'received' : 'spent',
      categoryId: categories[categoryId],
      value,
    }),
  )
  const last = through ?? today
  const purses = [
    ...(crypto ? walletsOf(coin) : []),
    ...(through ? banksOf(through, cash, seen, entries) : []),
  ].sort((a, b) => b.value - a.value)
  const hops = hopsOf(seen)
  return {
    scope: 'all',
    currency: 'USD',
    today,
    through: last,
    points: days.map((day, index) => ({ day, crypto: coin[index] ?? 0, cash: cash[index] ?? 0 })),
    entries,
    months: monthsOf(
      entries,
      last,
      new Set(entries.filter(({ party }) => recurring.has(party.name)).map(({ key }) => key)),
    ),
    holdings: [
      ...(crypto ? coins.map(holding) : []),
      ...(through
        ? [holding({ ...euro, amount: (cash.at(-1) ?? 0) / (euro.prices.at(-1) ?? 1) })]
        : []),
    ].sort((a, b) => b.value - a.value),
    places: [
      ...(crypto ? split('crypto', coin.at(-1) ?? 0) : []),
      ...(through ? split('cash', cash.at(-1) ?? 0) : []),
    ].sort((a, b) => b.value - a.value),
    accounts: purses,
    hops,
    deals: [],
    hues: huesOf({ accounts: purses, hops }),
    transfers: through && crypto ? { count: 3, slips } : { count: 0, slips: [] },
    movements: through
      ? {
          count: 14,
          latest: loose.map(([name, value]) => ({
            key: name,
            party: partyOf(name),
            assetId: 'fiat:EUR',
            quantity: parseUnits(value, scale),
          })),
        }
      : { count: 0, latest: [] },
    plans: through ? plans : [],
    checks: through ? checks : [],
    estimate: through ? estimate : null,
    fees: through ? costsOf(through) : [],
    late: isLate(last, today)
      ? [{ name: 'Santander', through: last, link: toKit('paper-import') }]
      : [],
    chain: { state: 'none' },
    focus: null,
  }
}

const many = [
  ['ETH', 25_809],
  ['EUR', 6_008],
  ['BTC', 3_850],
  ['USDC', 2_116],
  ['USDT', 1_312],
  ['LINK', 846],
  ['ARB', 677],
  ['UNI', 508],
  ['AAVE', 381],
  ['GNO', 296],
  ['OP', 212],
  ['LDO', 169],
  ['ENS', 84],
  ['PEPE', 42],
] as const

const full = build({ crypto: true, through: today })

export const tail: Board = {
  ...full,
  holdings: many.map(([symbol, value]) =>
    holding({
      id:
        [...coins, euro].find((each) => each.symbol === symbol)?.id ??
        `coingecko:${symbol.toLowerCase()}`,
      symbol,
      amount: value,
      prices: [1],
    }),
  ),
}

const others = [
  ['Holiday fund', 'sand', 'palm', 3_240, 180],
  ['Trading account', 'grape', 'bolt', 2_615.4, -412.2],
  ['Joint account for the house and garden', 'forest', 'leaf', 1_904.12, 350],
  ['Old wallet', 'steel', 'moon', 86.5, -3.1],
  ['Credit card', 'ember', 'star', -312.75, -96.3],
] as const

const everyAccount = [
  ...full.accounts,
  ...others.map(
    ([name, palette, emblem, value, change]): Purse => ({
      key: name,
      name,
      label: name,
      place: 'Revolut',
      value,
      glyph: emblemIcons[emblem],
      paint: { palette },
      print: null,
      points: days.map((day, index) => {
        const left = days.length - 1 - index
        const moved = (change * Math.min(left, 30)) / 30
        return { day, crypto: 0, cash: value - moved + value * 0.12 * Math.sin(left / 23) }
      }),
      unknown: [],
      moves: [],
      holdings: [],
      link: { to: '/fiat' },
    }),
  ),
].sort((a, b) => b.value - a.value)

const everyHop = [
  ...full.hops,
  ...monthly(2).map(hop('Santander', 'Joint account for the house and garden', 410)),
  ...monthly(3).map(hop('Santander', 'Holiday fund', 150)),
  ...monthly(5, 3).map(hop('Revolut', 'Trading account', 320)),
  ...monthly(8, 2).map(hop('Trading account', 'main', 260)),
  ...monthly(16).map(hop('Revolut', 'Credit card', 96.3)),
  ...monthly(19, 5).map(hop('Holiday fund', 'Revolut', 480)),
  ...monthly(22).map(hop('Revolut', 'Old wallet', 6.5)),
]

export const purses: Board = {
  ...full,
  accounts: everyAccount,
  hops: everyHop,
  hues: huesOf({ accounts: everyAccount, hops: everyHop }),
}

export const incomes = build({ crypto: true, through: today, rows: several })

const fake = (pair: string): Address => `0x${pair.repeat(20)}`

const [main, travel] = wallets

const lot = (wallet: Address, symbol: string, amount: number, value: number): Valued => ({
  wallet,
  assetId: symbol === 'ETH' ? 'eip155:1/native' : `eip155:1/erc20:${symbol.toLowerCase()}`,
  quantity: 0n,
  amount,
  symbol,
  value,
})

const ago = (count: number) => now - count * dayMs - 5 * 3_600_000

const moved = (
  key: Happened['kind'],
  said: string,
  { address, name }: (typeof wallets)[number],
  [symbol, amount, value]: readonly [string, number, number],
  count: number,
  into: readonly Valued[] = [],
): Happened => ({
  key,
  kind: key,
  said,
  amounts: [lot(address, symbol, amount, value)],
  into,
  wallet: name,
  time: ago(count),
  value: into.reduce((sum, each) => sum + (each.value ?? 0), 0) || value,
})

const signing = random(29)

const onchain: Chain = {
  state: 'read',
  latest: [
    moved('swap', 'Swap on Uniswap', main, ['ETH', 0.8, 2_496], 1, [
      lot(main.address, 'USDC', 2_480, 2_480),
    ]),
    moved('withdrawal', 'Withdrawal from Kraken', main, ['ETH', 1.5, 4_680], 4),
    moved('move', 'Move to Travel wallet', main, ['USDT', 300, 300], 9),
    moved('reward', 'Reward, Aave incentives', travel, ['AAVE', 0.42, 79.8], 15),
    moved('sent', `Sent to ${short(fake('2b'))}`, main, ['ETH', 0.1, 312], 22),
    moved('received', `Received from ${short(fake('3c'))}`, travel, ['USDT', 120, 120], 30),
    moved('deposit', 'Deposit at Coinbase', travel, ['ETH', 0.5, 1_560], 41),
  ],
  days: new Map(
    days
      .slice(-371)
      .flatMap((day): [Day, number][] =>
        signing() < 0.2 ? [[day, 1 + Math.floor(signing() * 4)]] : [],
      ),
  ),
  asked: [
    { address: fake('5d'), by: main.name },
    { address: fake('6e'), by: travel.name },
  ],
}

const walletsOnly = build({ crypto: true, through: null })
const banksOnly = build({ crypto: false, through: today })

const page: Board = { ...walletsOnly, scope: 'crypto', holdings: coins.map(priced) }

export const samples = {
  full,
  wallets: walletsOnly,
  banks: banksOnly,
  stale: build({ crypto: true, through: '2026-10-06' }),
  chain: { ...page, chain: onchain },
  unread: { ...page, chain: { state: 'unread' } },
  cash: { ...banksOnly, scope: 'cash' },
} satisfies Record<string, Board>
