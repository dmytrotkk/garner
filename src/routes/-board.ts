import { type LinkProps, notFound } from '@tanstack/react-router'
import { dayMs, sentence, short } from '../core/format.ts'
import { crawls, signedAt } from '../data/crawl.ts'
import type { Db } from '../data/db.ts'
import { flows, type Proposal } from '../data/flows.ts'
import { closes, type Point, worths } from '../data/history.ts'
import { importedAt } from '../data/imports.ts'
import { type Movement, type Span, uncategorized } from '../data/ledger.ts'
import { feeFlags } from '../data/query.ts'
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
import { last, type Period, periods } from '../data/streams.ts'
import { type Subscription, soon, toDay } from '../data/subscriptions.ts'
import type { Valued } from '../data/values.ts'
import { sumOf } from '../ui/charts/layer.ts'
import type { Glyph } from '../ui/glyph.tsx'
import { type Hue, hues } from '../ui/hues.ts'
import { hueOf, type Paint } from '../ui/mesh-card.tsx'
import type { Route } from './__root.tsx'
import { faceOf, glyphOf } from './-institutions.tsx'
import { recent } from './-movements.tsx'
import { faint, lead, linked, readable, type Step, said, worth } from './-onchain.tsx'
import { type Party, parties } from './-parties.ts'
import { type Estimate, estimated, grouping, type Line } from './-subscriptions.ts'
import { monthsIn, quoted, trailing } from './-tile.tsx'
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

export type Plan = {
  key: string
  kind: 'subscription' | 'bill'
  party: Party
  categoryId: string
  period: Period
  varies: boolean
  value: number
  monthly: number
  days: readonly Day[]
  change: { day: Day; from: number; charges: readonly { day: Day; value: number }[] } | null
}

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

export type Board = {
  scope: 'all' | 'crypto'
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
  hues: Hues
  transfers: { count: number; slips: readonly Slip[] }
  movements: { count: number; latest: readonly Loose[] }
  plans: readonly Plan[]
  estimate: Estimate | null
  fees: readonly Cost[]
  late: Late | null
  chain: Chain
}

export const between = 'between'

const behind = 30
const year = 365
const opening = '03'

export const isLate = (through: Day, today: Day) =>
  Date.parse(today) - Date.parse(through) > behind * dayMs

export function monthsOf(
  entries: readonly Entry[],
  through: Day,
  recurring: ReadonlySet<string>,
): readonly Month[] {
  const first = entries[0]?.day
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
    const whole = index < all.length - 1 && (index > 0 || first.slice(8) <= opening)
    return { key, whole, in: came, out: went, fixed, categories }
  })
}

type Item = { id: string | null; count: number; value: number }

export const cents = (value: number) => Math.round(value * 100)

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
) {
  const seen = new Map<string, number>()
  for (const row of rows)
    if (isCash(row.assetId))
      seen.set(row.accountId, Math.max(seen.get(row.accountId) ?? 0, row.time))
  const [most] = institutions
    .flatMap(({ id, name, fiat, accounts }) => {
      const newest = Math.max(...accounts.map((account) => seen.get(account.id) ?? 0))
      const known = Math.max(newest, imported.get(id) ?? 0)
      return newest > 0 && Math.abs(fiat) >= 0.01 && isLate(dayOf(known), today)
        ? [{ id, name, fiat, through: dayOf(newest) }]
        : []
    })
    .sort((a, b) => Math.abs(b.fiat) - Math.abs(a.fiat))
  return (
    most && {
      name: most.name,
      through: most.through,
      link: {
        to: '/institutions/$institutionId',
        params: { institutionId: most.id },
      } satisfies LinkProps,
    }
  )
}

type Priced = Pick<Held, 'id' | 'symbol' | 'amount'> & { value: number | null }

const heldBy =
  ({ closes, byCoin }: Pick<Extra, 'closes' | 'byCoin'>) =>
  ({ id, symbol, amount, value }: Priced): readonly Held[] =>
    value !== null && value > 0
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

function movesOf({ rows, context }: Data, partyOf: (row: Deed['row']) => Party) {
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
  partyOf: (row: Deed['row']) => Party,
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

const changeOf = ({ price, charges, value }: Subscription, today: Day): Plan['change'] => {
  if (price.state !== 'stepped' || !value) return null
  const [, ...changes] = price.steps
  const before =
    price.steps[changes.findIndex(({ day }) => Date.parse(today) - Date.parse(day) <= year * dayMs)]
  const { day, amount } = last(price.steps)
  const worth = (paid: bigint) => (value * Number(paid)) / Number(amount)
  return before && before.amount !== amount
    ? {
        day,
        from: worth(before.amount),
        charges: charges.map((charge) => ({
          day: toDay(charge.day),
          value: worth(charge.amount),
        })),
      }
    : null
}

const planOf =
  (today: Day) =>
  ({ key, row, party, subscription, bill }: Line): Plan[] => {
    const { period, price, value, yearly, coming } = subscription
    return value && yearly
      ? [
          {
            key,
            kind: bill ? 'bill' : 'subscription',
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

function costsOf(
  { rows, context, institutions }: Data,
  partyOf: (row: Deed['row']) => Party,
): readonly Cost[] {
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

type Shared = Pick<
  Board,
  'currency' | 'today' | 'through' | 'points' | 'holdings' | 'accounts' | 'hops' | 'hues'
>

function sharedOf(
  data: Data,
  extra: Extra,
  now: number,
  partyOf: (row: Deed['row']) => Party,
): Shared {
  const { rows, context, holdings } = data
  const newest = rows.reduce((most, { time }) => Math.max(most, time), 0)
  const accounts = accountsOf(data, extra, partyOf)
  const hops = hopsOf(data)
  return {
    currency: context.currency,
    today: dayOf(now),
    through: dayOf(newest ? Math.min(newest, now) : now),
    points: extra.points,
    holdings: holdings.flatMap(heldBy(extra)),
    accounts,
    hops,
    hues: huesOf({ accounts, hops }),
  }
}

export function boardOf(data: Data, extra: Extra, now: number): Board {
  const { rows, context, institutions, proposed } = data
  const {
    groups: { subscriptions: own, bills, ended },
    partyOf,
  } = grouping(data, now)
  const recurring = new Set(
    [...own, ...bills, ...ended].flatMap(({ subscription: { assetId, charges } }) =>
      charges.map((charge) => keyOf({ ...charge, assetId })),
    ),
  )
  const entries = deeds(rows, context).map(
    ({ row, ...deed }): Entry => ({
      ...deed,
      key: keyOf(row),
      day: dayOf(row.time),
      party: partyOf(row),
    }),
  )
  const shared = sharedOf(data, extra, now, partyOf)
  const { today, through } = shared
  const open = rows.filter((row) => row.kind !== 'trade').filter(uncategorized)
  const places = new Map(
    institutions.flatMap(({ name, accounts }) =>
      accounts.map((account) => [account.id, { institution: name, account: account.name }]),
    ),
  )
  const named = (accountId: string) => {
    const { institution = '', account = '' } = places.get(accountId) ?? {}
    return prefixed(institution, account)
  }
  return {
    ...shared,
    scope: 'all',
    entries,
    months: monthsOf(entries, through, recurring),
    places: institutions.flatMap((institution) => {
      const { value, crypto, fiat } = institution
      return value > 0 ? [placeOf(institution, crypto > fiat ? 'crypto' : 'cash', value)] : []
    }),
    transfers: {
      count: proposed.length,
      slips: proposed
        .slice(0, 3)
        .map((proposal) => ({ ...proposal, from: named(proposal.from), to: named(proposal.to) })),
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
    plans: [...bills, ...own].flatMap(planOf(today)),
    estimate: estimated({ subscriptions: own, ended }, today),
    fees: costsOf(data, partyOf),
    late: lateOf(rows, institutions, extra.imported, today) ?? null,
    chain: { state: 'none' },
  }
}

const coinsOnly = (points: readonly Point[]) => {
  const start = points.findIndex(({ crypto }) => crypto !== 0)
  return start < 0 ? [] : points.slice(start).map(({ day, crypto }) => ({ day, crypto, cash: 0 }))
}

export const isCoin = ({ id }: Held) => !isCash(id)

const address = ({ print }: Purse) => (print && 'address' in print ? print : null)

export function cryptoBoardOf(data: Data, extra: Extra, now: number): Board {
  const shared = sharedOf(data, extra, now, parties(data.merchants))
  const accounts = shared.accounts
    .flatMap((account): Purse[] => {
      const holdings = account.holdings.filter(isCoin)
      const points = coinsOnly(account.points)
      const value = sumOf(holdings)
      return holdings.length || points.length
        ? [{ ...account, value, holdings, points, unknown: [], moves: [], print: address(account) }]
        : []
    })
    .sort((a, b) => b.value - a.value)
  return {
    ...shared,
    scope: 'crypto',
    points: coinsOnly(shared.points),
    entries: [],
    months: [],
    holdings: shared.holdings.filter(isCoin),
    accounts,
    places: data.institutions.flatMap((institution) => {
      const value = sumOf(accounts.filter(({ place }) => place === institution.id))
      return value > 0 ? [placeOf(institution, 'crypto', value)] : []
    }),
    transfers: { count: 0, slips: [] },
    movements: { count: 0, latest: [] },
    plans: [],
    estimate: null,
    fees: [],
    late: null,
    chain: { state: 'none' },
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
  const [{ loaderData }, { points, byAccount, byCoin, unknown }, imported] = await Promise.all([
    parent,
    worths(db),
    importedAt(db),
  ])
  if (!loaderData) throw notFound()
  const ids = loaderData.holdings.map(({ id }) => id)
  const coins = ids.filter((id) => !isCash(id)).slice(0, priced)
  return {
    points,
    byAccount,
    byCoin,
    unknown,
    imported,
    closes: await closes(db, [...ids.filter(isCash), ...coins], loaderData.context.currency),
  }
}

export async function chainedOf(db: Db, parent: Parameters<typeof extraOf>[1]) {
  const [extra, onchain] = await Promise.all([extraOf(db, parent), onchainOf(db)])
  return { ...extra, onchain }
}
