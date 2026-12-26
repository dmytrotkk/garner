import { type LinkProps, notFound } from '@tanstack/react-router'
import { dayMs, monthShort, plural, sentence, short } from '../core/format.ts'
import type { CategoryRow, MerchantRow } from '../data/categories.ts'
import { crawls, signedAt } from '../data/crawl.ts'
import type { Db } from '../data/db.ts'
import { flows, type Proposal } from '../data/flows.ts'
import { closes, type Point, worths } from '../data/history.ts'
import { importedAt } from '../data/imports.ts'
import { type Movement, type Span, scoped, uncategorized } from '../data/ledger.ts'
import { feeFlags, inMonths, isMonthEnd, named, parse, undated } from '../data/query.ts'
import { type Reading, reading } from '../data/reading.ts'
import { type Address, type AssetId, type CanonicalId, type Day, dayOf } from '../data/schema.ts'
import type { Currency } from '../data/settings.ts'
import {
  type Deed,
  deeds,
  type Fee,
  fees,
  filed,
  internal,
  totalsOf,
  valuer,
} from '../data/spending.ts'
import { last, type Period, periods, reach } from '../data/streams.ts'
import { latest, type Subscription, soon, toDay } from '../data/subscriptions.ts'
import type { Valued } from '../data/values.ts'
import { sumOf } from '../ui/charts/layer.ts'
import type { Glyph } from '../ui/glyph.tsx'
import { type Hue, hues } from '../ui/hues.ts'
import { hueOf, type Paint } from '../ui/mesh-card.tsx'
import type { Route } from './__root.tsx'
import { faceOf, glyphOf } from './-institutions.tsx'
import { linked as merchantOf, recent } from './-movements.tsx'
import { faint, lead, linked, readable, type Step, said, worth } from './-onchain.tsx'
import { type Party, type PartyOf, parties } from './-parties.ts'
import { matching } from './-search.tsx'
import { type Estimate, estimated, type Groups, grouping, type Line } from './-subscriptions.ts'
import { monthsIn, quoted, startOf, trailing, year } from './-tile.tsx'
import type { Cover } from './-trend-card.tsx'

export type Entry = Pick<Deed, 'kind' | 'categoryId' | 'value'> & {
  key: string
  day: Day
  party: Party
}

export type Month = {
  key: string
  whole: boolean
  in: number
  out: number
  fixed: number
  categories: ReadonlyMap<string, number>
}

export type Held = {
  id: CanonicalId
  symbol: string
  amount: number
  value: number
  closes: readonly number[]
  points: readonly Point[]
  link: LinkProps
}

export type Place = {
  key: string
  name: string
  kind: 'crypto' | 'cash'
  value: number
  glyph: Glyph
  link: LinkProps
}

export type Purse = Pick<Place, 'key' | 'name' | 'value' | 'glyph' | 'link'> & {
  label: string
  place: string
  paint: Paint
  print: { assetId: AssetId; quantity: bigint } | { address: string } | null
  points: readonly Point[]
  unknown: readonly Span[]
  moves: readonly Entry[]
  holdings: readonly Held[]
}

export type Slip = Pick<Proposal, 'time' | 'arrived' | 'assetId' | 'sent' | 'received'> & {
  from: string
  to: string
}

type Loose = { key: string; party: Party; assetId: AssetId; quantity: bigint }

export type DayValue = { day: Day; value: number }

export type Plan = {
  key: string
  kind: Line['type']
  party: Party
  categoryId: string
  period: Period
  varies: boolean
  value: number
  monthly: number
  days: readonly Day[]
  change: { day: Day; from: number; charges: readonly DayValue[] } | null
}

export type Check = Pick<Plan, 'party' | 'categoryId' | 'value'> & {
  charges: readonly DayValue[]
} & ({ state: 'charged'; from: Day } | { state: 'late'; due: Day; varies: boolean })

export type Due = Plan & { days: readonly [Day, ...Day[]] }

export type Cost = {
  day: Day
  kind: Fee['kind']
  value: number
  source: {
    name: string
    query: string
    place: string
    glyph: Glyph
    home: LinkProps
  }
}

export type Hop = { from: string; to: string; day: Day; value: number }

type Late = { name: string; link: LinkProps; through: Day }

type Hues = { accounts: ReadonlyMap<string, Hue>; places: ReadonlyMap<string, Hue> }

export type Happened = {
  key: string
  kind: Step['kind']
  said: string
  amounts: readonly Valued[]
  into: readonly Valued[]
  wallet: string
  time: number
  value: number | null
}

type Asked = { address: Address; by: string }

export type Chain =
  | { state: 'none' }
  | { state: 'unread' }
  | {
      state: 'read'
      latest: readonly Happened[]
      days: ReadonlyMap<Day, number>
      asked: readonly Asked[]
    }

type Flow = 'spent' | 'received'

export type Booked = Entry & Pick<Deed['row'], 'memo' | 'assetId' | 'quantity'> & { said: string }

type Share = { id: string; value: number; party?: Party }

type Page = { id: string; categoryId: string; flow: Flow; among: readonly Share[] }

type Focus = { from: Day; within: string } & (
  | { on: 'search'; query: string }
  | (Page & { on: 'category'; query: string })
  | (Page & { on: 'merchant'; booked: readonly Booked[] })
)

export type Board = {
  scope: 'all' | 'crypto' | 'cash'
  currency: Currency
  today: Day
  through: Day
  points: readonly Point[]
  entries: readonly Entry[]
  months: readonly Month[]
  holdings: readonly Held[]
  places: readonly Place[]
  accounts: readonly Purse[]
  hops: readonly Hop[]
  deals: readonly DayValue[]
  hues: Hues
  transfers: { count: number; slips: readonly Slip[] }
  movements: { count: number; latest: readonly Loose[] }
  plans: readonly Plan[]
  checks: readonly Check[]
  estimate: Estimate | null
  fees: readonly Cost[]
  late: readonly Late[]
  chain: Chain
  focus: Focus | null
}

export const pageOf = ({ focus }: Pick<Board, 'focus'>) =>
  focus && focus.on !== 'search' ? focus : null

export const flowOf = (board: Pick<Board, 'focus'>): Flow => pageOf(board)?.flow ?? 'spent'

const toward = (flow: Flow, { kind, value }: Pick<Deed, 'kind' | 'value'>) =>
  (kind === 'received') === (flow === 'received') ? (kind === 'received' ? value : -value) : 0

export const counted = (board: Pick<Board, 'entries' | 'focus'>): readonly Entry[] =>
  board.entries.flatMap((entry) => {
    const value = toward(flowOf(board), entry)
    return value ? [{ ...entry, value }] : []
  })

export const between = 'between'

const behind = 30
export const yearDays = 365
const opening = '03'

const covers = (key: string, first: Day) =>
  key > first.slice(0, 7) || (first.startsWith(key) && first.slice(8) <= opening)

export const isLate = (through: Day, today: Day) =>
  Date.parse(today) - Date.parse(through) > behind * dayMs

export function monthsOf(
  entries: readonly Entry[],
  through: Day,
  recurring: ReadonlySet<string>,
  first = entries[0]?.day,
): readonly Month[] {
  if (!first) return []
  const byMonth = Map.groupBy(entries, ({ day }) => day.slice(0, 7))
  return trailing(through, monthsIn(first, through)).map((key, index, all) => {
    const categories = new Map<string, number>()
    let [came, went, fixed] = [0, 0, 0]
    for (const { key: id, kind, categoryId, value } of byMonth.get(key) ?? []) {
      if (kind === 'received') came += value
      else {
        went -= value
        if (recurring.has(id)) fixed -= value
        categories.set(categoryId, (categories.get(categoryId) ?? 0) - value)
      }
    }
    const over = index < all.length - 1 || isMonthEnd(through)
    const whole = over && covers(key, first)
    return { key, whole, in: came, out: went, fixed, categories }
  })
}

type Item = { id: string | null; count: number; value: number }

export const cents = (value: number) => Math.round(value * 100) || 0
export const rounded = (value: number) => cents(value) / 100

export function billOf(
  { key, out, categories }: Month,
  entries: readonly Entry[],
  room: number,
): readonly Item[] {
  const paid = Map.groupBy(
    entries.filter(({ kind, day, value }) => kind === 'spent' && value < 0 && day.startsWith(key)),
    ({ categoryId }) => categoryId,
  )
  const items = [...categories]
    .map(([id, value]) => ({ id, count: paid.get(id)?.length ?? 0, value: cents(value) }))
    .filter(({ value }) => value !== 0)
    .sort((a, b) => b.value - a.value)
  const shown = items.slice(0, Math.min(items.length, room) - 1)
  const rest = items.slice(shown.length)
  const [last] = rest
  if (!last) return []
  const id = rest.length > 1 ? null : last.id
  const count = rest.reduce((sum, item) => sum + item.count, 0)
  const value = shown.reduce((left, item) => left - item.value, cents(out))
  return [...shown, { id, count, value }].map((item) => ({ ...item, value: item.value / 100 }))
}

type Data = Pick<
  (typeof Route)['types']['loaderData'],
  | 'rows'
  | 'words'
  | 'labels'
  | 'context'
  | 'institutions'
  | 'holdings'
  | 'merchants'
  | 'byCategory'
  | 'proposed'
>

type Extra = {
  points: readonly Point[]
  byAccount: ReadonlyMap<string, readonly Point[]>
  byCoin: ReadonlyMap<CanonicalId, readonly Point[]>
  unknown: ReadonlyMap<string, readonly Span[]>
  unknownCash: ReadonlyMap<string, readonly Span[]>
  closes: ReadonlyMap<CanonicalId, readonly number[]>
  imported: ReadonlyMap<string | null, number>
}

const keyOf = ({ accountId, ref, assetId }: Pick<Movement, 'accountId' | 'ref' | 'assetId'>) =>
  `${accountId} ${ref} ${assetId}`

const isCash = (id: string) => id.startsWith('fiat:')

function lateOf(
  rows: readonly Movement[],
  institutions: Data['institutions'],
  imported: Extra['imported'],
  today: Day,
): readonly Late[] {
  const seen = new Map<string, number>()
  for (const row of rows)
    if (isCash(row.assetId))
      seen.set(row.accountId, Math.max(seen.get(row.accountId) ?? 0, row.time))
  return institutions
    .flatMap(({ id, name, fiat, accounts }) => {
      const newest = Math.max(...accounts.map((account) => seen.get(account.id) ?? 0))
      const known = Math.max(newest, imported.get(id) ?? 0)
      return newest > 0 && Math.abs(fiat) >= 0.01 && isLate(dayOf(known), today)
        ? [{ id, name, fiat, through: dayOf(newest) }]
        : []
    })
    .sort((a, b) => Math.abs(b.fiat) - Math.abs(a.fiat))
    .map(({ id, name, through }) => ({
      name,
      through,
      link: { to: '/institutions/$institutionId', params: { institutionId: id } },
    }))
}

type Priced = Pick<Held, 'id' | 'symbol' | 'amount'> & { value: number | null }

const heldBy =
  ({ closes, byCoin }: Pick<Extra, 'closes' | 'byCoin'>, counts = (value: number) => value > 0) =>
  ({ id, symbol, amount, value }: Priced): readonly Held[] =>
    value !== null && counts(value)
      ? [
          {
            id,
            symbol,
            amount,
            value,
            closes: closes.get(id) ?? [],
            points: byCoin.get(id) ?? [],
            link: { to: '/assets/$assetId', params: { assetId: id } },
          },
        ]
      : []

const merged = (positions: readonly Priced[]): readonly Priced[] =>
  [...Map.groupBy(positions, ({ id }) => id).values()].flatMap((group) => {
    const add = (key: 'amount' | 'value') => group.reduce((all, each) => all + (each[key] ?? 0), 0)
    return group
      .slice(0, 1)
      .map((first) => ({ ...first, amount: add('amount'), value: add('value') }))
  })

function movesOf({ rows, context }: Data, partyOf: PartyOf) {
  const worth = valuer(context)
  const all = rows
    .toSorted((a, b) => a.time - b.time)
    .flatMap((row): (Entry & { accountId: string })[] => {
      if (row.kind === 'trade') return []
      const value = worth(row.assetId, row.time)(row.quantity)
      const chosen = filed(row)
      const inner = internal(row, context.types.get(chosen))
      return value
        ? [
            {
              accountId: row.accountId,
              key: keyOf(row),
              day: dayOf(row.time),
              party: partyOf(row),
              kind: value > 0 ? 'received' : 'spent',
              categoryId: chosen || (inner ? between : ''),
              value,
            },
          ]
        : []
    })
  return Map.groupBy(all, ({ accountId }) => accountId)
}

const prefixed = (institution: string, account: string) =>
  account.startsWith(institution) ? account : `${institution} ${account}`

function accountsOf(
  data: Data,
  { byAccount, unknown, closes }: Pick<Extra, 'byAccount' | 'unknown' | 'closes'>,
  partyOf: PartyOf,
): readonly Purse[] {
  const { rows, context, institutions, byCategory } = data
  const moves = movesOf(data, partyOf)
  const mine = Map.groupBy(rows, ({ accountId }) => accountId)
  return institutions
    .flatMap(({ id: place, name: institution, accounts }) =>
      accounts.map((account): Purse => {
        const { id, name, value, palette, emblem, positions } = account
        const own = mine.get(id) ?? []
        const slices = recent(byCategory, totalsOf(own, context), own)
        const [only, ...others] = positions
        return {
          key: id,
          name: accounts.length > 1 ? prefixed(institution, name) : institution,
          label: name,
          place,
          value,
          glyph: faceOf(institution, emblem),
          paint: slices.length ? { slices } : { palette },
          print:
            account.kind === 'evm'
              ? { address: account.address }
              : only?.id.startsWith('fiat:') &&
                  !others.length &&
                  only.id !== `fiat:${context.currency}`
                ? { assetId: only.assetId, quantity: only.quantity }
                : null,
          points: byAccount.get(id) ?? [],
          unknown: unknown.get(id) ?? [],
          moves: moves.get(id) ?? [],
          holdings: merged(positions)
            .flatMap(heldBy({ closes, byCoin: new Map() }))
            .toSorted((a, b) => b.value - a.value),
          link: { to: '/accounts/$accountId', params: { accountId: id } },
        }
      }),
    )
    .filter(({ value, moves }) => value !== 0 || moves.length > 0)
    .sort((a, b) => b.value - a.value)
}

const paidBy = ({ price, charges }: Subscription, value: number): readonly DayValue[] =>
  charges.map(({ day, amount }) => ({
    day: toDay(day),
    value: (value * Number(amount)) / Number(latest(price)),
  }))

type Steps = Extract<Subscription['price'], { state: 'stepped' }>['steps']

export const yearAgo = (steps: Steps, today: Day) => {
  const [, ...changes] = steps
  const before =
    steps[changes.findIndex(({ day }) => Date.parse(today) - Date.parse(day) <= yearDays * dayMs)]
  return before?.amount === last(steps).amount ? undefined : before
}

const changeOf = (subscription: Subscription, today: Day): Plan['change'] => {
  const { price, value } = subscription
  if (price.state !== 'stepped' || !value) return null
  const before = yearAgo(price.steps, today)
  const { day, amount } = last(price.steps)
  return before
    ? {
        day,
        from: (value * Number(before.amount)) / Number(amount),
        charges: paidBy(subscription, value),
      }
    : null
}

const planOf =
  (today: Day) =>
  ({ key, row, party, subscription, type }: Line): Plan[] => {
    const { period, price, value, yearly, coming } = subscription
    return value && yearly
      ? [
          {
            key,
            kind: type,
            party,
            categoryId: filed(row),
            period,
            varies: price.state === 'varies',
            value,
            monthly: yearly / 12,
            days: coming,
            change: changeOf(subscription, today),
          },
        ]
      : []
  }

const checkOf = ({ row, party, subscription }: Line): Check[] => {
  const { life, cancelledOn, price, value } = subscription
  if (!value) return []
  const charges = paidBy(subscription, value)
  const own = { party, categoryId: filed(row), charges }
  if (cancelledOn) {
    const end = dayOf(Date.parse(cancelledOn) + reach * dayMs)
    const after = charges.filter(({ day }) => day > end)
    const [first] = after
    return first ? [{ ...own, state: 'charged', from: first.day, value: sumOf(after) }] : []
  }
  return life.state === 'late'
    ? [{ ...own, state: 'late', due: life.due, varies: price.state === 'varies', value }]
    : []
}

const rankOf = (check: Check) => (check.state === 'charged' ? -check.value : Date.parse(check.due))

function plannedOf(
  { subscriptions, bills, ended }: Groups,
  today: Day,
): Pick<Board, 'plans' | 'checks' | 'estimate'> {
  const lines = [...bills, ...subscriptions]
  return {
    plans: lines.flatMap(planOf(today)),
    checks: lines.flatMap(checkOf).sort((a, b) => rankOf(a) - rankOf(b)),
    estimate: estimated({ subscriptions, ended }, today),
  }
}

const dueBy = (plans: readonly Plan[], end: string) =>
  plans
    .flatMap((plan): Due[] => {
      const [next, ...later] = plan.days.filter((day) => day <= end)
      return next ? [{ ...plan, days: [next, ...later] }] : []
    })
    .sort((a, b) => a.days[0].localeCompare(b.days[0]) || b.value - a.value)

type Planned = Pick<Board, 'plans' | 'today'>

export const dueOf = ({ plans, today }: Planned) =>
  dueBy(plans, dayOf(Date.parse(today) + soon * dayMs))

const isRare = ({ period }: Plan) => periods[period].unit === 'month' && periods[period].every > 2

export const monthsAhead = (today: Day) =>
  trailing(dayOf(Date.UTC(Number(today.slice(0, 4)) + 1, Number(today.slice(5, 7)) - 2, 1)), 12)

export const renewalsOf = ({ plans, today }: Planned) =>
  dueBy(plans.filter(isRare), `${monthsAhead(today).at(-1)}-31`)

function costsOf({ rows, context, institutions }: Data, partyOf: PartyOf): readonly Cost[] {
  const homes = new Map(
    institutions.flatMap((institution) => institution.accounts.map(({ id }) => [id, institution])),
  )
  return fees(rows, context).flatMap(({ row, kind, value }): Cost[] => {
    const bank = homes.get(row.accountId)
    if (!bank) return []
    const flag = feeFlags[kind]
    const party = kind === 'charge' && row.kind !== 'trade' ? partyOf(row) : undefined
    return [
      {
        day: dayOf(row.time),
        kind,
        value,
        source: {
          name: party?.name ?? sentence(flag),
          query: party ? `${flag} ${quoted(party.words)}` : flag,
          place: bank.name,
          glyph: glyphOf(bank),
          home: { to: '/institutions/$institutionId', params: { institutionId: bank.id } },
        },
      },
    ]
  })
}

const hopsOf = ({ rows, context }: Data): readonly Hop[] => {
  const worth = valuer(context)
  return flows(rows)
    .toSorted((a, b) => a.time - b.time)
    .flatMap((flow): Hop[] => {
      if (flow.state !== 'internal') return []
      const { from, to, time, sent } = flow
      const value = worth(sent.assetId, time)(sent.quantity)
      return value ? [{ from, to, day: dayOf(time), value }] : []
    })
}

const spaced: readonly Hue[] = [
  'blue',
  'orange',
  'purple',
  'mint',
  'pink',
  'yellow',
  'cyan',
  'lime',
]

const reserved: readonly Hue[] = ['gray', 'red']

const alike = (a: Hue, b: Hue) => Math.abs(hues.indexOf(a) - hues.indexOf(b)) < 2

export function huesOf({ accounts, hops }: Pick<Board, 'accounts' | 'hops'>): Hues {
  const moving = new Set(hops.flatMap(({ from, to }) => [from, to]))
  const taken = new Map<Purse, Hue>()
  const clear = (account: Purse) => (hue: Hue) =>
    !reserved.includes(hue) &&
    [...taken].every(
      ([other, each]) =>
        each !== hue &&
        !(
          alike(each, hue) &&
          (other.place === account.place || (moving.has(other.key) && moving.has(account.key)))
        ),
    )
  const sorted = accounts.toSorted((a, b) => a.key.localeCompare(b.key))
  for (const account of sorted) {
    const own = hueOf(account.paint)
    if (clear(account)(own)) taken.set(account, own)
  }
  for (const account of sorted) {
    if (taken.has(account)) continue
    const used = [...reserved, ...taken.values()]
    const hue =
      spaced.find(clear(account)) ??
      hues.find((each) => !used.includes(each)) ??
      hueOf(account.paint)
    taken.set(account, hue)
  }
  const own = new Map([...taken].map(([{ key }, hue]) => [key, hue]))
  const first = accounts
    .toSorted((a, b) => b.key.localeCompare(a.key))
    .map(({ key, place }): [string, Hue] => [place, own.get(key) ?? 'gray'])
  return { accounts: own, places: new Map(first) }
}

export const colored = ({ accounts, hues }: Pick<Board, 'accounts' | 'hues'>) =>
  accounts.map((account) => ({ ...account, hue: hues.accounts.get(account.key) ?? 'gray' }))

export const coverOn = (
  accounts: readonly Pick<Purse, 'name' | 'unknown'>[],
  days: readonly Day[],
): Cover[] =>
  days.map((day) => {
    const missing = accounts.filter(({ unknown }) =>
      unknown.some(({ from, to }) => day > from && day <= to),
    )
    if (!missing.length) return { state: 'full' }
    if (missing.length === accounts.length) return { state: 'none' }
    return { state: 'part', missing: missing.map(({ name }) => name) }
  })

const placeOf = (
  institution: Data['institutions'][number],
  kind: Place['kind'],
  value: number,
) => ({
  key: institution.id,
  name: institution.name,
  kind,
  value,
  glyph: glyphOf(institution),
  link: { to: '/institutions/$institutionId', params: { institutionId: institution.id } } as const,
})

function throughOf(rows: Data['rows'], now: number) {
  const newest = rows.reduce((most, { time }) => Math.max(most, time), 0)
  return dayOf(newest ? Math.min(newest, now) : now)
}

type Shared = Pick<
  Board,
  'currency' | 'today' | 'through' | 'points' | 'holdings' | 'accounts' | 'hops' | 'hues'
>

function sharedOf(data: Data, extra: Extra, now: number, partyOf: PartyOf): Shared {
  const { rows, context, holdings } = data
  const accounts = accountsOf(data, extra, partyOf)
  const hops = hopsOf(data)
  return {
    currency: context.currency,
    today: dayOf(now),
    through: throughOf(rows, now),
    points: extra.points,
    holdings: holdings.flatMap(heldBy(extra)),
    accounts,
    hops,
    hues: huesOf({ accounts, hops }),
  }
}

const entryOf =
  (partyOf: PartyOf) =>
  ({ row, ...deed }: Deed): Entry => ({
    ...deed,
    key: keyOf(row),
    day: dayOf(row.time),
    party: partyOf(row),
  })

function waitingOf(
  { rows, institutions, proposed }: Data,
  partyOf: PartyOf,
): Pick<Board, 'transfers' | 'movements'> {
  const open = rows.filter((row) => row.kind !== 'trade').filter(uncategorized)
  const places = new Map(
    institutions.flatMap(({ name, accounts }) =>
      accounts.map((account) => [account.id, { institution: name, account: account.name }]),
    ),
  )
  const nameOf = (accountId: string) => {
    const { institution = '', account = '' } = places.get(accountId) ?? {}
    return prefixed(institution, account)
  }
  return {
    transfers: {
      count: proposed.length,
      slips: proposed
        .slice(0, 3)
        .map((proposal) => ({ ...proposal, from: nameOf(proposal.from), to: nameOf(proposal.to) })),
    },
    movements: {
      count: open.length,
      latest: open.slice(0, 3).map((row) => ({
        key: keyOf(row),
        party: partyOf(row),
        assetId: row.assetId,
        quantity: row.quantity,
      })),
    },
  }
}

export function boardOf(data: Data, extra: Extra, now: number): Board {
  const { rows, context, institutions } = data
  const { groups, partyOf } = grouping(data, now)
  const recurring = new Set(
    [...groups.subscriptions, ...groups.bills, ...groups.ended].flatMap(
      ({ subscription: { assetId, charges } }) =>
        charges.map((charge) => keyOf({ ...charge, assetId })),
    ),
  )
  const entries = deeds(rows, context).map(entryOf(partyOf))
  const shared = sharedOf(data, extra, now, partyOf)
  const { today, through } = shared
  return {
    ...bare,
    ...shared,
    ...waitingOf(data, partyOf),
    entries,
    months: monthsOf(entries, through, recurring),
    places: institutions.flatMap((institution) => {
      const { value, crypto, fiat } = institution
      return value > 0 ? [placeOf(institution, crypto > fiat ? 'crypto' : 'cash', value)] : []
    }),
    ...plannedOf(groups, today),
    fees: costsOf(data, partyOf),
    late: lateOf(rows, institutions, extra.imported, today),
  }
}

const bare = {
  scope: 'all',
  points: [],
  entries: [],
  months: [],
  holdings: [],
  places: [],
  accounts: [],
  hops: [],
  deals: [],
  hues: { accounts: new Map(), places: new Map() },
  transfers: { count: 0, slips: [] },
  movements: { count: 0, latest: [] },
  plans: [],
  checks: [],
  estimate: null,
  fees: [],
  late: [],
  chain: { state: 'none' },
  focus: null,
} satisfies Partial<Board>

function narrowed(data: Data, keep: (row: Movement) => boolean, today: Day, to = today) {
  const { groups, partyOf } = grouping(data, Date.parse(today))
  const all = deeds(data.rows, data.context)
  const through = throughOf(data.rows, Math.min(Date.parse(today), Date.parse(to)))
  const entries = all
    .filter(({ row }) => keep(row) && dayOf(row.time) <= through)
    .map(entryOf(partyOf))
  const board: Board = {
    ...bare,
    currency: data.context.currency,
    today,
    through,
    entries,
    months: monthsOf(entries, through, new Set(), all[0] && dayOf(all[0].row.time)),
    plans: [...groups.bills, ...groups.subscriptions]
      .filter(({ row }) => keep(row))
      .flatMap(planOf(today)),
  }
  return { board, all, partyOf }
}

const deedsIn = (all: readonly Deed[], flow: Flow, from: Day, through: Day): readonly Deed[] =>
  all.flatMap((deed) => {
    const [day, value] = [dayOf(deed.row.time), toward(flow, deed)]
    return value && day >= from && day <= through ? [{ ...deed, value }] : []
  })

export function recurringBoardOf(data: Data, now: number): Board {
  const today = dayOf(now)
  return {
    ...bare,
    ...plannedOf(grouping(data, now).groups, today),
    currency: data.context.currency,
    today,
    through: throughOf(data.rows, now),
  }
}

const yearTo = (through: Day) => dayOf(startOf(trailing(through, year)[0] ?? ''))

export const spanned = (months: readonly Month[]) =>
  `in ${plural(Math.min(year, months.length), 'month')}`

const startedOn = (months: readonly Month[], first: Day) =>
  months.map((month) => ({ ...month, whole: month.whole && covers(month.key, first) }))

export function foundOf(data: Data, input: string, today: Day): Board | null {
  const { words, facets } = parse(input, today)
  if (!words.length && !facets.length) {
    const { board, partyOf } = narrowed(data, () => true, today)
    return { ...board, ...waitingOf(data, partyOf) }
  }
  const [period, ...others] = facets.filter((facet) => facet.kind === 'period')
  if (others.length || (period && !inMonths(period, today))) return null
  const query = undated(input, today)
  const { rows, total } = matching(data, parse(query, today))
  const ahead = ({ time }: Movement) => dayOf(time) > today && !(period && dayOf(time) > period.to)
  if (total.label !== 'Spent' || rows.some(ahead)) return null
  const found = new Set<Movement>(rows)
  const { board } = narrowed(data, (row) => found.has(row), today, period?.to)
  const first = board.entries[0]?.day ?? today
  const from = period?.from ?? first
  const since = yearTo(board.through)
  if (!board.entries.some(({ day }) => day >= from && day >= since)) return null
  return {
    ...board,
    months: startedOn(board.months, first),
    focus: {
      on: 'search',
      query,
      from,
      within: period ? named(period) : `since ${monthShort(Date.parse(from))} ${from.slice(0, 4)}`,
    },
  }
}

export function categoryBoardOf(
  data: Data,
  { id, name, type }: Pick<CategoryRow, 'id' | 'name' | 'type'>,
  today: Day,
): Board | null {
  if (type === 'transfer') return null
  const flow = type === 'income' ? 'received' : 'spent'
  const { board, all } = narrowed(data, (row) => filed(row) === id, today)
  const { through, months, entries } = board
  const from = yearTo(through)
  if (!entries.some(({ day }) => day >= from)) return null
  const among = Map.groupBy(deedsIn(all, flow, from, through), ({ categoryId }) => categoryId)
  return {
    ...board,
    focus: {
      on: 'category',
      query: flow === 'spent' ? `spent ${quoted(name)}` : quoted(name),
      from,
      within: spanned(months),
      id,
      categoryId: id,
      flow,
      among: [...among].map(([id, own]) => ({ id, value: sumOf(own) })),
    },
  }
}

export function mainFlowOf(rows: Data['rows'], context: Data['context']) {
  const all = deeds(rows, context)
  const sum = (flow: Flow) => all.reduce((total, deed) => total + toward(flow, deed), 0)
  const [spent, received] = [sum('spent'), sum('received')]
  return received > Math.max(0, spent)
    ? ({ flow: 'received', total: rounded(received) } as const)
    : ({ flow: 'spent', total: rounded(spent) } as const)
}

const few = 3

export function merchantBoardOf(
  data: Data,
  { id, categoryId, flow }: Pick<MerchantRow, 'id' | 'categoryId'> & { flow: Flow },
  today: Day,
): Board | null {
  const { board, all, partyOf } = narrowed(data, (row) => merchantOf(row) === id, today)
  const { through, months, entries } = board
  const from = yearTo(through)
  const payments = deedsIn(all, flow, from, through).filter(({ kind }) => kind !== 'fee')
  const booked = payments
    .filter(({ row }) => partyOf(row).key === id)
    .map((deed): Booked => {
      const { party: said, memo, assetId, quantity } = deed.row
      return { ...entryOf(partyOf)(deed), said, memo, assetId, quantity }
    })
  const paid = booked.filter(({ value }) => value > 0)
  if (paid.length < few || cents(sumOf(booked)) <= 0) return null
  const among = Map.groupBy(
    payments.filter((deed) => !categoryId || deed.categoryId === categoryId),
    ({ row }) => partyOf(row),
  )
  const opened = entries.find((entry) => entry.kind !== 'fee' && toward(flow, entry) > 0)
  const first = opened?.day ?? today
  return {
    ...board,
    months: startedOn(months, first),
    focus: {
      on: 'merchant',
      from,
      within: spanned(months.filter(({ key }) => key >= first.slice(0, 7))),
      id,
      categoryId: categoryId ?? '',
      flow,
      among: [...among].map(([party, own]) => ({ id: party.key, party, value: sumOf(own) })),
      booked,
    },
  }
}

const only = (kind: Place['kind'], points: readonly Point[]): readonly Point[] => {
  const start = points.findIndex((point) => point[kind] !== 0)
  return start < 0
    ? []
    : points.slice(start).map((point) => ({ ...point, crypto: 0, cash: 0, [kind]: point[kind] }))
}

export const isCoin = ({ id }: Held) => !isCash(id)

const address = ({ print }: Purse) => (print && 'address' in print ? print : null)

export function cryptoBoardOf(data: Data, extra: Extra, now: number): Board {
  const shared = sharedOf(data, extra, now, parties(data.merchants))
  const accounts = shared.accounts
    .flatMap((account): Purse[] => {
      const holdings = account.holdings.filter(isCoin)
      const points = only('crypto', account.points)
      const value = sumOf(holdings)
      return holdings.length || points.length
        ? [{ ...account, value, holdings, points, unknown: [], moves: [], print: address(account) }]
        : []
    })
    .sort((a, b) => b.value - a.value)
  return {
    ...bare,
    ...shared,
    scope: 'crypto',
    points: only('crypto', shared.points),
    holdings: shared.holdings.filter(isCoin),
    accounts,
    places: data.institutions.flatMap((institution) => {
      const value = sumOf(accounts.filter(({ place }) => place === institution.id))
      return value > 0 ? [placeOf(institution, 'crypto', value)] : []
    }),
  }
}

const dealsOf = ({ rows, context }: Data): Board['deals'] => {
  const worth = valuer(context)
  const deal = ({ accountId, ref }: Movement) => `${accountId} ${ref}`
  const trades = rows.filter(({ kind }) => kind === 'trade').toSorted((a, b) => a.time - b.time)
  const coined = new Set(trades.filter(({ assetId }) => !isCash(assetId)).map(deal))
  return trades.flatMap((row) => {
    const value = isCash(row.assetId) && worth(row.assetId, row.time)(row.quantity)
    return value && coined.has(deal(row)) ? [{ day: dayOf(row.time), value }] : []
  })
}

export function cashBoardOf(data: Data, extra: Extra, now: number): Board {
  const { groups, partyOf } = grouping(data, now)
  const shared = sharedOf(data, extra, now, partyOf)
  const own = { ...data, rows: scoped(data.rows, { cash: true }) }
  const through = throughOf(own.rows, now)
  const moves = movesOf(own, partyOf)
  const entries = deeds(own.rows, data.context).map(entryOf(partyOf))
  const cash = new Map(
    data.institutions.flatMap(({ accounts }) => accounts.map(({ id, fiat }) => [id, fiat])),
  )
  const accounts = shared.accounts
    .map((account) => ({
      ...account,
      value: cash.get(account.key) ?? 0,
      holdings: account.holdings.filter((held) => !isCoin(held)),
      points: only('cash', account.points),
      unknown: extra.unknownCash.get(account.key) ?? [],
      moves: moves.get(account.key) ?? [],
    }))
    .filter(({ value, moves }) => value !== 0 || moves.length > 0)
    .sort((a, b) => b.value - a.value)
  return {
    ...bare,
    ...shared,
    scope: 'cash',
    through,
    points: only('cash', shared.points),
    holdings: data.holdings
      .filter(({ id }) => isCash(id))
      .flatMap(heldBy(extra, (value) => cents(value) !== 0)),
    accounts,
    hops: hopsOf(own),
    deals: dealsOf(data),
    entries,
    months: monthsOf(entries, through, new Set()),
    plans: [...groups.bills, ...groups.subscriptions]
      .filter(({ row }) => isCash(row.assetId))
      .flatMap(planOf(shared.today)),
    fees: costsOf(own, partyOf),
    late: lateOf(own.rows, data.institutions, extra.imported, shared.today),
  }
}

const priced = 10

type Onchain = { read: Reading; signed: readonly number[]; listed: boolean } | null

const onchainOf = async (db: Db): Promise<Onchain> => {
  const all = await crawls(db)
  if (!all.length) return null
  const [read, signed] = await Promise.all([reading(db), signedAt(db)])
  return { read, signed, listed: all.some(({ state }) => state === 'listed') }
}

export function chainOf({ institutions }: Pick<Data, 'institutions'>, onchain: Onchain): Chain {
  const accounts = institutions.flatMap(({ accounts }) => accounts)
  if (!onchain?.listed && !onchain?.read.events.length)
    return accounts.some((account) => account.kind === 'evm' && readable(account.address))
      ? { state: 'unread' }
      : { state: 'none' }
  const names = new Map(
    accounts.flatMap(({ address, name }) => (address ? [[address, name] as const] : [])),
  )
  const name = (address: Address) => names.get(address) ?? short(address)
  const latest = onchain.read.events.flatMap(({ chain, hash, time, effects }) =>
    effects.flatMap((effect, index): Happened[] =>
      faint(effect)
        ? []
        : [
            {
              key: `${chain}:${hash}:${index}`,
              kind: effect.kind,
              said: said(effect, name),
              amounts: effect.kind === 'swap' ? effect.sold : [effect.amount],
              into: effect.kind === 'swap' ? effect.bought : [],
              wallet: name(lead(effect).wallet),
              time,
              value: worth(effect),
            },
          ],
    ),
  )
  const asked = onchain.read.candidates
    .filter(
      ({ address }, index, all) => all.findIndex((each) => each.address === address) === index,
    )
    .map(({ address, evidence }) => {
      const own = linked(evidence)
      return { address, by: own ? name(own) : '' }
    })
  const days = new Map<Day, number>()
  for (const time of onchain.signed) days.set(dayOf(time), (days.get(dayOf(time)) ?? 0) + 1)
  return { state: 'read', latest, days, asked }
}

export async function extraOf(
  db: Db,
  parent: Promise<{ loaderData?: Pick<Data, 'context' | 'holdings'> | undefined }>,
): Promise<Extra> {
  const [{ loaderData }, history, imported] = await Promise.all([
    parent,
    worths(db),
    importedAt(db),
  ])
  if (!loaderData) throw notFound()
  const ids = loaderData.holdings.map(({ id }) => id)
  const coins = ids.filter((id) => !isCash(id)).slice(0, priced)
  return {
    ...history,
    imported,
    closes: await closes(db, [...ids.filter(isCash), ...coins], loaderData.context.currency),
  }
}

export async function chainedOf(db: Db, parent: Parameters<typeof extraOf>[1]) {
  const [extra, onchain] = await Promise.all([extraOf(db, parent), onchainOf(db)])
  return { ...extra, onchain }
}
