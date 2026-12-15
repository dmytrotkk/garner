import type { LinkProps } from '@tanstack/react-router'
import { dayMs, sentence } from '../core/format.ts'
import { flows, type Proposal } from '../data/flows.ts'
import type { Point } from '../data/history.ts'
import { type Movement, uncategorized } from '../data/ledger.ts'
import { feeFlags } from '../data/query.ts'
import { type AssetId, type CanonicalId, type Day, dayOf } from '../data/schema.ts'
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
import type { Glyph } from '../ui/glyph.tsx'
import type { Paint } from '../ui/mesh-card.tsx'
import type { Route } from './__root.tsx'
import { faceOf, glyphOf } from './-institutions.tsx'
import { recent } from './-movements.tsx'
import { type Party, parties } from './-parties.ts'
import { type Estimate, estimated, grouped, type Line } from './-subscriptions.ts'
import { quoted, trailing } from './-tile.tsx'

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

export type Board = {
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
  transfers: { count: number; slips: readonly Slip[] }
  movements: { count: number; latest: readonly Loose[] }
  plans: readonly Plan[]
  estimate: Estimate | null
  fees: readonly Cost[]
  late: Late | null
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
  const apart = (day: Day) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7))
  return trailing(through, apart(through) - apart(first) + 1).map((key, index, all) => {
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
  closes: ReadonlyMap<CanonicalId, readonly number[]>
  imported: ReadonlyMap<string | null, number>
}

const keyOf = ({ accountId, ref, assetId }: Pick<Movement, 'accountId' | 'ref' | 'assetId'>) =>
  `${accountId} ${ref} ${assetId}`

const isCash = ({ assetId }: Movement) => assetId.startsWith('fiat:')

function lateOf(
  rows: readonly Movement[],
  institutions: Data['institutions'],
  imported: Extra['imported'],
  today: Day,
) {
  const seen = new Map<string, number>()
  for (const row of rows)
    if (isCash(row)) seen.set(row.accountId, Math.max(seen.get(row.accountId) ?? 0, row.time))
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
  (closes: Extra['closes']) =>
  ({ id, symbol, amount, value }: Priced): readonly Held[] =>
    value !== null && value > 0
      ? [
          {
            id,
            symbol,
            amount,
            value,
            closes: closes.get(id) ?? [],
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
  { byAccount, closes }: Pick<Extra, 'byAccount' | 'closes'>,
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
          moves: moves.get(id) ?? [],
          holdings: merged(positions).flatMap(heldBy(closes)),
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

export function boardOf(data: Data, extra: Extra, now: number): Board {
  const { points, closes, imported } = extra
  const { rows, context, institutions, holdings, merchants, proposed } = data
  const today = dayOf(now)
  const partyOf = parties(merchants)
  const { subscriptions: own, bills, ended } = grouped(data, now, partyOf)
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
  const newest = rows.reduce((most, { time }) => Math.max(most, time), 0)
  const through = dayOf(newest ? Math.min(newest, now) : now)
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
    currency: context.currency,
    today,
    through,
    points,
    entries,
    months: monthsOf(entries, through, recurring),
    holdings: holdings.flatMap(heldBy(closes)),
    accounts: accountsOf(data, extra, partyOf),
    places: institutions.flatMap((institution) => {
      const { id, name, value, crypto, fiat } = institution
      return value > 0
        ? [
            {
              key: id,
              name,
              kind: crypto > fiat ? 'crypto' : 'cash',
              value,
              glyph: glyphOf(institution),
              link: { to: '/institutions/$institutionId', params: { institutionId: id } },
            },
          ]
        : []
    }),
    hops: hopsOf(data),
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
    late: lateOf(rows, institutions, imported, today) ?? null,
  }
}
