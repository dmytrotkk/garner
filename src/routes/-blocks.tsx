import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import {
  date,
  dayMonth,
  dayMs,
  type MoneyFormat,
  money,
  monthName,
  monthShort,
  plural,
  quantity,
  units,
} from '../core/format.ts'
import { type AssetId, type CanonicalId, type Day, dayOf, monthOf, scale } from '../data/schema.ts'
import type { Currency } from '../data/settings.ts'
import { Heat, type Square } from '../ui/charts/heat.tsx'
import { byHue, sumAt, sumOf, tone } from '../ui/charts/layer.ts'
import { type Beat, Pulse } from '../ui/charts/pulse.tsx'
import { Spark } from '../ui/charts/trend.tsx'
import { type Hue, hues as palette } from '../ui/hues.ts'
import { Row, type RowProps, Rows } from '../ui/rows.tsx'
import { Key, type Size, type StatCardProps } from '../ui/stat-card.tsx'
import { Blank, Tile } from '../ui/tile.tsx'
import { TokenIcon } from '../ui/token.tsx'
import { BarCard } from './-bar-card.tsx'
import {
  type Board,
  between,
  coverOn,
  type Entry,
  type Held,
  isCoin,
  isLate,
  type Month,
  type Slip,
} from './-board.ts'
import { Brief } from './-brief.tsx'
import { hues, icons } from './-categories.tsx'
import { root } from './-data.ts'
import type { Named } from './-keys.tsx'
import { MixCard } from './-mix-card.tsx'
import { Amount, code, Money, sum } from './-money.tsx'
import { type Print, ReceiptStack, StatementPile } from './-piles.tsx'
import { fit } from './-settle.ts'
import { Cell, find, inMonth, onDay, quoted, Shell, startOf, timeOf, trailing } from './-tile.tsx'
import { Change, TrendCard, toneOf } from './-trend-card.tsx'

export type View = { size: Size; board: Board; nth: number }

export const year = 12
const quarter = 91
const usualMonths = 6
const named = 5

export const moneyIn =
  (currency: Currency) =>
  (amount: number, format: MoneyFormat = 'full') => (
    <Money value={{ amount, currency }} format={format} />
  )

const left = ({ kind }: Entry) => kind !== 'received'
const real = ({ kind }: Entry) => kind !== 'fee'
const spentOf = (entries: readonly Entry[]) => -sumOf(entries)

export const wholeMonths = ({ months }: Board) => months.filter(({ whole }) => whole)

type ApartProps = { value: number; usual: number; currency: Currency; than?: string }

export function Apart({ value, usual, currency, than = '' }: ApartProps) {
  const over = value - usual
  return Math.abs(over) < usual / 20 ? (
    'as usual'
  ) : (
    <>
      {moneyIn(currency)(Math.abs(over), 'rough')} {over > 0 ? 'over' : 'under'}
      {than}
    </>
  )
}

export const usualOf = (board: Board) => wholeMonths(board).slice(-usualMonths)

const lengthOf = (key: string) =>
  new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5)), 0)).getUTCDate()

export function useCategories() {
  const { byCategory } = root.useLoaderData()
  return (id: string) => {
    if (id === between)
      return {
        name: 'Between your accounts',
        hue: hues.transfer,
        icon: icons.transfer,
        link: { to: '/categories' } as const,
        words: 'transfers',
      }
    const category = byCategory.get(id)
    return category
      ? {
          name: category.name,
          hue: hues[category.icon],
          icon: icons[category.icon],
          link: { to: '/categories/$categoryId', params: { categoryId: id } } as const,
          words: quoted(category.name),
        }
      : {
          name: 'No category',
          hue: 'gray' as const,
          icon: null,
          link: find('uncategorized'),
          words: 'uncategorized',
        }
  }
}

type Category = ReturnType<ReturnType<typeof useCategories>>

const leading = (list: readonly Month[]): readonly string[] => {
  const sums = new Map<string, number>()
  for (const { categories } of list)
    for (const [id, value] of categories) sums.set(id, (sums.get(id) ?? 0) + value)
  return [...sums]
    .filter(([id, value]) => id && value > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, named)
    .map(([id]) => id)
}

export const classes = { crypto: 'orange', cash: 'mint' } as const

const worths = [
  { key: 'crypto', name: 'Crypto', hue: classes.crypto, link: { to: '/crypto' } },
  { key: 'cash', name: 'Cash', hue: classes.cash, link: { to: '/fiat' } },
] as const

const layered = 5

const coinLayers = ({ points, holdings }: Board): readonly Named[] => {
  const coins = holdings.toSorted((a, b) => b.value - a.value)
  const layersOf = (named: readonly Held[]): readonly Named[] => {
    const taken = new Set<Hue>()
    const layers = named.map(({ id, symbol, link, points: own }) => {
      const held = new Map(own.map(({ day, crypto }) => [day, crypto]))
      const hue = [coinHue(id), ...spare].find((each) => !taken.has(each)) ?? 'gray'
      taken.add(hue)
      return {
        key: id,
        name: symbol,
        hue,
        link,
        values: points.map(({ day }) => held.get(day) ?? 0),
      }
    })
    const rest = points.map(({ crypto }, index) =>
      Math.max(
        0,
        layers.reduce((left, { values }) => left - (values[index] ?? 0), crypto),
      ),
    )
    return rest.some((value) => value >= 0.01)
      ? [...layers, { key: 'other', name: 'Other', hue: 'gray', values: rest }]
      : layers
  }
  const five = layersOf(coins.slice(0, layered))
  return five.length > layered ? layersOf(coins.slice(0, layered - 1)) : five
}

export function Worth({ size, board }: View) {
  const { scope, points, currency, entries, accounts } = board
  const layers =
    scope === 'crypto'
      ? coinLayers(board)
      : worths
          .filter(({ key }) => points.some((point) => point[key] !== 0))
          .map((each) => ({ ...each, values: points.map((point) => point[each.key]) }))
  return (
    <Cell size={size}>
      <TrendCard
        title={scope === 'crypto' ? 'Crypto' : 'Net worth'}
        size={size}
        currency={currency}
        link={entries.length ? find('') : { to: '/crypto' }}
        times={points.map(({ day }) => timeOf(day))}
        layers={layers}
        cover={coverOn(
          accounts,
          points.map(({ day }) => day),
        )}
        ranged
        {...(entries.length && { opens: (time) => onDay(dayOf(time)) })}
      />
    </Cell>
  )
}

const running = (entries: readonly Entry[], count: number) => {
  const days = Array.from({ length: count }, () => 0)
  for (const { day, value } of entries) {
    const at = Number(day.slice(8)) - 1
    if (at < count) days[at] = (days[at] ?? 0) - value
  }
  let total = 0
  return days.map((value) => {
    total += value
    return total
  })
}

export function Spent({ size, board }: View) {
  const { through, today, currency } = board
  const categoryOf = useCategories()
  const summed = moneyIn(currency)
  const key = through.slice(0, 7)
  const length = lengthOf(key)
  const spent = board.entries.filter(left)
  const ids = leading(board.months.slice(-1))
  const groups = Map.groupBy(
    spent.filter(({ day }) => day.startsWith(key)),
    ({ categoryId }) => (ids.includes(categoryId) ? categoryId : 'other'),
  )
  if (!groups.size) groups.set('other', [])
  const layers = [...groups]
    .map(([id, own]) => ({
      key: id,
      hue: categoryOf(id).hue,
      values: running(own, Number(through.slice(8))),
    }))
    .toSorted(byHue)
  const before = usualOf(board).map((month) => {
    const line = running(
      spent.filter(({ day }) => day.startsWith(month.key)),
      lengthOf(month.key),
    )
    return Array.from({ length }, (_, index) => line[index] ?? line.at(-1) ?? 0)
  })
  const usual = Array.from(
    { length: before.length && length },
    (_, index) => before.reduce((sum, line) => sum + (line[index] ?? 0), 0) / before.length,
  )
  const caption = (time: number | null) => {
    if (time === null && isLate(through, today)) return `up to ${dayMonth(timeOf(through))}`
    const by = time === null ? 'so far' : `by ${dayMonth(time)}`
    if (!usual.length) return by
    const index = new Date(time ?? timeOf(through)).getUTCDate() - 1
    const gap = sumAt(layers, index) - (usual[index] ?? 0)
    return (
      <>
        {summed(Math.abs(gap))} {gap > 0 ? 'over' : 'under'} usual {by}
      </>
    )
  }
  return (
    <Cell size={size}>
      <TrendCard
        title={`Spent in ${monthName(startOf(key))}`}
        link={inMonth(key, 'spent')}
        size={size}
        currency={currency}
        times={Array.from({ length }, (_, index) => startOf(key) + index * dayMs)}
        layers={layers}
        usual={usual}
        caption={caption}
        opens={(time) => onDay(dayOf(time), 'spent')}
      />
    </Cell>
  )
}

export const timesOf = (list: readonly Month[]) => list.map(({ key }) => startOf(key))

const keeping = (list: readonly Month[]): readonly Named[] => [
  { key: 'over', hue: 'red', values: list.map((each) => Math.max(0, each.out - each.in)) },
  { key: 'kept', hue: 'green', values: list.map((each) => Math.max(0, each.in - each.out)) },
  {
    key: 'spent',
    hue: 'green',
    pale: true,
    values: list.map((each) => Math.max(0, Math.min(each.in, each.out))),
  },
]

type KeptCardProps = { list: readonly Month[]; currency: Currency; size?: Size }

export function KeptCard({ list, currency, size = 'wide' }: KeptCardProps) {
  const last = list.at(-1)
  return (
    last && (
      <BarCard
        title="Kept"
        link={inMonth(last.key)}
        size={size}
        currency={currency}
        times={timesOf(list)}
        layers={keeping(list)}
        split
        figure={(index) => (list[index]?.in ?? 0) - (list[index]?.out ?? 0)}
        caption={(index) => <>, of {moneyIn(currency)(list[index]?.in ?? 0, 'compact')}</>}
        opens={(time) => inMonth(monthOf(time))}
      />
    )
  )
}

export const spanOf = (size: Size) => (size === 'small' ? 6 : year)

export function Kept({ size, board }: View) {
  return (
    <Cell size={size}>
      <KeptCard
        list={wholeMonths(board).slice(-spanOf(size))}
        currency={board.currency}
        size={size}
      />
    </Cell>
  )
}

type LabelledProps = { category: Pick<Category, 'hue' | 'icon'>; size?: 'sm' | 'md' }

export const Labelled = ({ category: { hue, icon }, size = 'md' }: LabelledProps) =>
  icon ? <Tile hue={hue} icon={icon} size={size} /> : <Blank size={size} />

export const beatsOf = (
  through: Day,
  own: readonly Pick<Entry, 'day' | 'value'>[],
  sign: 1 | -1,
): readonly Beat[] => {
  const sums = new Map<string, number>()
  for (const { day, value } of own) {
    const key = day.slice(0, 7)
    sums.set(key, (sums.get(key) ?? 0) + value * sign)
  }
  return trailing(through, year).map((key) => ({ key, value: Math.max(0, sums.get(key) ?? 0) }))
}

type MonthRowProps = Omit<RowProps, 'chart'> & {
  hue: Hue
  beats: readonly Beat[]
  words: string
  currency: Currency
  lit?: number
  leaving?: boolean
  dated?: (key: string) => string
}

export function MonthRow(props: MonthRowProps) {
  const { hue, beats, words, currency, lit, leaving, dated, detail, value, ...row } = props
  const [at, setAt] = useState<number | null>(null)
  const beat = at === null ? undefined : beats[at]
  return (
    <Row
      {...row}
      chart={
        <Pulse
          label={`${row.name} by month`}
          hue={hue}
          beats={beats}
          lit={lit}
          at={at}
          onAt={setAt}
          link={(index) => inMonth(beats[index]?.key ?? '', words)}
        />
      }
      detail={beat ? (dated?.(beat.key) ?? `in ${monthName(startOf(beat.key))}`) : detail}
      value={beat ? moneyIn(currency)(leaving ? 0 - beat.value : beat.value) : value}
    />
  )
}

const ranks = new Intl.PluralRules('en', { type: 'ordinal' })
const endings: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' }
const nth = (value: number) => `${value}${endings[ranks.select(value)] ?? 'th'}`

export function Where({ size, board }: View) {
  const { through, currency, entries, months } = board
  const categoryOf = useCategories()
  const summed = moneyIn(currency)
  const until = through.slice(8)
  const past = new Set(usualOf(board).map(({ key }) => key))
  const top = [...(months.at(-1)?.categories ?? [])]
    .filter(([, value]) => value > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, fit(size))
  return (
    <Shell
      size={size}
      title="Categories"
      link={{ to: '/categories' }}
      aside={`Each month by the ${nth(Number(until))}`}
    >
      <Rows>
        {top.map(([id, value]) => {
          const category = categoryOf(id)
          const own = entries.filter(
            (entry) => left(entry) && entry.categoryId === id && entry.day.slice(8) <= until,
          )
          const beats = beatsOf(through, own, -1)
          const usual = past.size
            ? sumOf(beats.filter(({ key }) => past.has(key))) / past.size
            : null
          return (
            <MonthRow
              key={id}
              link={category.link}
              name={category.name}
              words={category.words}
              lead={<Labelled category={category} />}
              note={usual === null ? 'The first month' : <>Usually {summed(usual, 'rough')}</>}
              hue={category.hue}
              beats={beats}
              currency={currency}
              dated={(key) =>
                `by ${dayMonth(startOf(key) + (Math.min(Number(until), lengthOf(key)) - 1) * dayMs)}`
              }
              detail={usual !== null && <Apart value={value} usual={usual} currency={currency} />}
              value={summed(value)}
            />
          )
        })}
      </Rows>
    </Shell>
  )
}

const coinHues: Readonly<Partial<Record<Hue, readonly string[]>>> = {
  red: ['tron', 'avalanche-2', 'render-token', 'just'],
  orange: ['bitcoin', 'monero', 'blockstack', 'pancakeswap-token'],
  amber: ['zcash', 'dai', 'shiba-inu', 'tether-gold', 'mantle'],
  yellow: ['binancecoin', 'leo-token', 'pax-gold'],
  lime: ['USD', 'pepe', 'jupiter-exchange-solana'],
  green: ['tether', 'near', 'ethereum-classic'],
  mint: ['hyperliquid', 'bitcoin-cash', 'kucoin-shares'],
  teal: ['arbitrum', 'kaspa', 'bitget-token'],
  cyan: ['usd-coin', 'sui', 'internet-computer', 'injective-protocol'],
  blue: [
    'EUR',
    'chainlink',
    'cardano',
    'litecoin',
    'filecoin',
    'the-open-network',
    'xdce-crowd-sale',
  ],
  indigo: ['ethereum', 'vechain', 'paypal-usd', 'sky', 'gho'],
  purple: ['solana', 'polygon-ecosystem-token', 'aave', 'pi-network'],
  pink: ['uniswap'],
  rose: ['polkadot'],
  brass: ['dogecoin'],
}

const matched = new Map(
  palette.flatMap((hue) => (coinHues[hue] ?? []).map((name) => [name, hue] as const)),
)

const prime = 9_973
const spare = palette.filter((hue) => hue !== 'gray' && hue !== 'red')

const coinHue = (id: CanonicalId): Hue =>
  matched.get(id.slice(id.indexOf(':') + 1)) ??
  spare[
    [...id].reduce((at, letter) => (at * 31 + letter.charCodeAt(0)) % prime, 7) % spare.length
  ] ??
  'gray'

const trendHues = { positive: 'green', negative: 'red', dim: 'gray' } as const satisfies Record<
  ReturnType<typeof toneOf>,
  Hue
>

export const coinsOf = ({ holdings }: Pick<Board, 'holdings'>) => holdings.filter(isCoin)

export function Holdings({ size, board }: View) {
  return (
    <Shell size={size} title="Holdings" link={{ to: '/crypto' }} aside="Price, 3 months">
      <Rows>
        {coinsOf(board)
          .slice(0, fit(size))
          .map(({ id, symbol, amount, value, closes, link }) => {
            const prices = closes.slice(-quarter)
            const [first, last] = [prices[0], prices.at(-1)]
            const change = first && last ? last / first - 1 : 0
            return (
              <Row
                key={id}
                link={link}
                name={symbol}
                lead={<TokenIcon id={id} symbol={symbol} size="xl" />}
                note={<Amount value={amount} id={id} symbol={symbol} />}
                chart={
                  prices.length > 1 && (
                    <Spark
                      label={`${symbol} price over 3 months`}
                      hue={trendHues[toneOf(change)]}
                      values={prices}
                    />
                  )
                }
                detail={prices.length > 1 && first && last && <Change value={change} />}
                value={<Money value={value} />}
              />
            )
          })}
      </Rows>
    </Shell>
  )
}

type EntriesProps = Pick<Board, 'entries' | 'through' | 'currency'> & { rows: readonly Entry[] }

export function Entries({ rows, entries, through, currency }: EntriesProps) {
  const categoryOf = useCategories()
  return (
    <Rows>
      {rows.map(({ key, day, party, kind, categoryId, value }) => {
        const category = categoryOf(categoryId)
        const own = entries.filter((entry) => entry.party === party && entry.kind === kind)
        return (
          <MonthRow
            key={key}
            link={party.link}
            name={party.name}
            words={quoted(party.words)}
            lead={<Labelled category={category} />}
            leadLink={{ ...category.link, 'aria-label': category.name }}
            note={category.name}
            hue={category.hue}
            beats={beatsOf(through, own, kind === 'received' ? 1 : -1)}
            currency={currency}
            leaving={kind !== 'received'}
            detail={
              <Link {...onDay(day)} className="relative z-1 transition hover:text-ink">
                {dayMonth(timeOf(day))}
              </Link>
            }
            value={
              <span className={value > 0 ? 'text-positive' : ''}>{moneyIn(currency)(value)}</span>
            }
          />
        )
      })}
    </Rows>
  )
}

export function Latest({ size, board }: View) {
  return (
    <Shell size={size} title="Latest movements" link={find('')} aside="12 months">
      <Entries {...board} rows={board.entries.filter(real).slice(-fit(size)).toReversed()} />
    </Shell>
  )
}

export const biggestOf = ({ entries, through }: Pick<Board, 'entries' | 'through'>) =>
  entries.filter((entry) => entry.kind === 'spent' && entry.day.startsWith(through.slice(0, 7)))

export function Biggest({ size, board }: View) {
  const key = board.through.slice(0, 7)
  return (
    <Shell
      size={size}
      title={`Biggest in ${monthName(startOf(key))}`}
      link={inMonth(key, 'spent')}
      aside="12 months"
    >
      <Entries
        {...board}
        rows={biggestOf(board)
          .sort((a, b) => a.value - b.value)
          .slice(0, fit(size))}
      />
    </Shell>
  )
}

export const weeks = 52
const keyed = 4

export const daysTo = (through: Day) => {
  const last = timeOf(through)
  const start = last - (((new Date(last).getUTCDay() + 6) % 7) + (weeks - 1) * 7) * dayMs
  return Array.from({ length: (last - start) / dayMs + 1 }, (_, index) =>
    dayOf(start + index * dayMs),
  )
}

const leveled = (values: readonly number[]) => {
  const ranked = values.filter((value) => value > 0).sort((a, b) => a - b)
  return (value: number): Square['level'] => {
    const over = (share: number) => value >= (ranked[Math.floor(ranked.length * share)] ?? 0)
    return value <= 0 ? 0 : over(0.85) ? 4 : over(0.5) ? 3 : over(0.25) ? 2 : 1
  }
}

export const monthMarks = (days: readonly Day[]) =>
  days.flatMap((day, at) => (day.endsWith('-01') ? [{ at, label: monthShort(timeOf(day)) }] : []))

export function Days({ size, board: { entries, through, currency } }: View) {
  const [at, setAt] = useState<number | null>(null)
  const categoryOf = useCategories()
  const byDay = Map.groupBy(entries.filter(left), ({ day }) => day)
  const key = through.slice(0, 7)
  const cells = daysTo(through).map((day) => {
    const own = byDay.get(day) ?? []
    const most = own.toSorted((a, b) => a.value - b.value)[0]
    return { day, value: spentOf(own), most: most?.categoryId ?? '' }
  })
  const days = new Map<string, number>()
  for (const { value, most } of cells)
    if (value > 0 && most) days.set(most, (days.get(most) ?? 0) + 1)
  const keys = [...days]
    .sort(([, a], [, b]) => b - a)
    .map(([id]) => ({ id, ...categoryOf(id) }))
    .filter(({ hue }, index, all) => all.findIndex((each) => each.hue === hue) === index)
    .slice(0, keyed)
  const hueOf = (id: string) => keys.find((key) => key.id === id)?.hue ?? 'gray'
  const other = cells.some(({ value, most }) => value > 0 && hueOf(most) === 'gray')
  const level = leveled(cells.map(({ value }) => value))
  const cell = at === null ? undefined : cells[at]
  const first = entries[0]?.day ?? through
  const quiet = cells.filter(
    ({ day, value }) => value <= 0 && day >= first && day.startsWith(key),
  ).length
  const note = cell ? (
    <>
      {dayMonth(timeOf(cell.day))}, {moneyIn(currency)(cell.value)}
      {cell.value > 0 && cell.most && `, mostly ${categoryOf(cell.most).name.toLowerCase()}`}
    </>
  ) : (
    `${quiet ? plural(quiet, 'quiet day') : 'No quiet days'} in ${monthName(startOf(key))}`
  )
  return (
    <Shell
      size={size}
      title="Spending by day"
      link={find('spent')}
      {...(size === 'small' ? { caption: note } : { aside: note })}
    >
      {size !== 'small' && (
        <span className="flex gap-x-2 text-caption text-dim">
          {keys.map(({ id, name, hue, link }) => (
            <Key key={id} color={tone(hue)} link={link}>
              <span className="truncate">{name}</span>
            </Key>
          ))}
          {other && (
            <Key color={tone('gray')} link={{ to: '/categories' }}>
              <span className="truncate">Other</span>
            </Key>
          )}
        </span>
      )}
      <Heat
        label="Spending by day"
        weeks={weeks}
        marks={monthMarks(cells.map(({ day }) => day))}
        squares={cells.map(({ day, value, most }) => ({
          key: day,
          hue: hueOf(most),
          level: level(value),
        }))}
        at={at}
        onAt={setAt}
        link={(index) => onDay(cells[index]?.day ?? through, 'spent')}
      />
    </Shell>
  )
}

export const useSpending = () => {
  const categoryOf = useCategories()
  return (list: readonly Month[]): readonly Named[] => {
    const ids = leading(list)
    return [
      ...ids
        .map((id) => ({
          key: id,
          ...categoryOf(id),
          values: list.map(({ categories }) => Math.max(0, categories.get(id) ?? 0)),
        }))
        .toSorted(byHue),
      {
        key: 'other',
        name: 'Other',
        hue: 'gray',
        pale: true,
        link: { to: '/categories' },
        values: list.map(({ categories }) =>
          Math.max(
            0,
            [...categories].reduce((sum, [id, value]) => (ids.includes(id) ? sum : sum + value), 0),
          ),
        ),
      },
    ]
  }
}

export const usually = (list: readonly Month[], of: (month: Month) => number) => {
  const past = list.filter(({ whole }) => whole)
  return past.length ? { usual: past.reduce((sum, month) => sum + of(month), 0) / past.length } : {}
}

export function Months({ size, board: { months, currency } }: View) {
  const spending = useSpending()
  const past = months.slice(-spanOf(size))
  return (
    <Cell size={size}>
      <BarCard
        title="Spending by month"
        size={size}
        currency={currency}
        link={{ to: '/categories' }}
        times={timesOf(past)}
        layers={spending(past)}
        {...usually(past, ({ out }) => out)}
        running
        opens={(time) => inMonth(monthOf(time), 'spent')}
      />
    </Cell>
  )
}

export const varied = (board: Board) => {
  const past = usualOf(board)
  const spread = (id: string) => {
    const sums = past.map(({ categories }) => categories.get(id) ?? 0)
    return Math.max(...sums) - Math.min(...sums)
  }
  return leading(past)
    .filter((id) => (board.months.at(-1)?.categories.get(id) ?? 0) > 0)
    .toSorted((a, b) => spread(b) - spread(a))
}

export function OneCategory({ size, board, nth }: View) {
  const id = varied(board)[nth] ?? ''
  const { name, hue, link, words } = useCategories()(id)
  const past = board.months.slice(-spanOf(size))
  const spent = ({ categories }: Month) => Math.max(0, categories.get(id) ?? 0)
  return (
    <Cell size={size}>
      <BarCard
        title={name}
        link={link}
        size={size}
        currency={board.currency}
        times={timesOf(past)}
        layers={[{ key: id, hue, values: past.map(spent) }]}
        {...usually(past, spent)}
        running
        opens={(time) => inMonth(monthOf(time), words)}
      />
    </Cell>
  )
}

const recentMonths = 3

export function merchantsOf({ entries, through }: Pick<Board, 'entries' | 'through'>) {
  const since = trailing(through, recentMonths)[0] ?? ''
  return [
    ...Map.groupBy(
      entries.filter((entry) => entry.kind === 'spent'),
      ({ party }) => party,
    ),
  ]
    .map(([party, own]) => {
      const recent = own.filter(({ day }) => day >= since)
      return { party, own, count: recent.length, value: spentOf(recent) }
    })
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value)
}

export function Merchants({ size, board }: View) {
  const categoryOf = useCategories()
  const { through, currency } = board
  const top = merchantsOf(board).slice(0, fit(size))
  return (
    <Shell size={size} title="Top merchants" link={find('spent last 3 months')} aside="3 months">
      <Rows>
        {top.map(({ party, own, count, value }) => {
          const category = categoryOf(own.at(-1)?.categoryId ?? '')
          return (
            <MonthRow
              key={party.key}
              link={party.link}
              name={party.name}
              words={quoted(party.words)}
              lead={<Labelled category={category} />}
              leadLink={{ ...category.link, 'aria-label': category.name }}
              note={category.name}
              hue={category.hue}
              beats={beatsOf(through, own, -1)}
              currency={currency}
              lit={recentMonths}
              detail={plural(count, 'time')}
              value={moneyIn(currency)(value)}
            />
          )
        })}
      </Rows>
    </Shell>
  )
}

const Total = ({ value }: { value: number }) => (
  <>
    <Money value={value} /> in total
  </>
)

export function Places({ size, board }: View) {
  const { places, hues } = board
  const whole = sumOf(places)
  const crypto = sumOf(places.filter(({ kind }) => kind === 'crypto'))
  return (
    <Cell size={size}>
      <MixCard
        title="Where it is"
        link={{ to: crypto * 2 > whole ? '/crypto' : '/fiat' }}
        size={size}
        figure={plural(places.length, 'place')}
        caption={<Total value={whole} />}
        blocks={places.map((place) => ({ ...place, hue: hues.places.get(place.key) ?? 'gray' }))}
      />
    </Cell>
  )
}

export function Mix({ size, board: { holdings } }: View) {
  return (
    <Cell size={size}>
      <MixCard
        title="What you own"
        link={{ to: holdings[0]?.id.startsWith('fiat:') ? '/fiat' : '/crypto' }}
        size={size}
        figure={plural(holdings.length, 'asset')}
        caption={<Total value={sumOf(holdings)} />}
        blocks={holdings.map(({ id, symbol, value, link }) => ({
          key: id,
          name: symbol,
          hue: coinHue(id),
          value,
          link,
        }))}
      />
    </Cell>
  )
}

type PricedProps = { size: Size; board: Board; held: Held }

function Priced({ size, board, held }: PricedProps) {
  const { id, symbol, closes, link } = held
  return (
    <Cell size={size}>
      <TrendCard
        title={`${symbol} price`}
        link={link}
        size={size}
        currency={board.currency}
        times={closes.map((_, index) => timeOf(board.today) - (closes.length - 1 - index) * dayMs)}
        layers={[{ key: id, hue: coinHue(id), values: closes }]}
        price
        ranged
        opens={() => link}
      />
    </Cell>
  )
}

const still = 0.02

export const moving = (board: Board) =>
  coinsOf(board).filter(({ closes }) => {
    const recent = closes.slice(-quarter)
    return recent.length > 1 && Math.min(...recent) < Math.max(...recent) * (1 - still)
  })

export function Coin({ size, board, nth }: View) {
  const held = moving(board)[nth]
  return held && <Priced size={size} board={board} held={held} />
}

export const foreign = ({ holdings, currency }: Board) =>
  holdings.filter(
    (held) => !isCoin(held) && held.id !== `fiat:${currency}` && held.closes.length > 1,
  )

export function Rate({ size, board, nth }: View) {
  const held = foreign(board)[nth]
  return held && <Priced size={size} board={board} held={held} />
}

const Waiting = ({ children, ...card }: Omit<StatCardProps, 'size'>) => (
  <Shell size="small" {...card}>
    <div className="-mx-4 -mt-3 -mb-4 flex min-h-0 flex-1 justify-center overflow-clip rounded-b-surface">
      {children}
    </div>
  </Shell>
)

const printed = (id: AssetId, amount: bigint) => {
  const value = units(amount, scale)
  return id.startsWith('fiat:') ? money(value, code(id)) : quantity(value)
}

const widest = 33

function printOf({ from, to, time, arrived, assetId, sent, received }: Slip): Print {
  const side = (name: string) =>
    `## ${name.length > widest ? `${name.slice(0, widest - 1).trim()}…` : name}`
  const short = received !== sent
  return {
    items: [
      ['From', side(from)],
      ['To', side(to)],
      [
        'Date',
        dayOf(time) === dayOf(arrived) ? date(time) : `${dayMonth(time)} to ${date(arrived)}`,
      ],
      '',
      '-',
      '',
      ...(short
        ? ([
            ['Sent', printed(assetId, sent)],
            ['Fee', printed(assetId, sent - received)],
            '=',
            '',
          ] as const)
        : []),
    ],
    total: [short ? 'Received' : 'Sent', printed(assetId, received)],
  }
}

export function Transfers({ board: { transfers } }: View) {
  return (
    <Waiting
      title="Transfers"
      figure={`${quantity(transfers.count)} to confirm`}
      caption="between your own accounts"
      link={{ to: '/', hash: 'confirm' }}
    >
      <div className="-mt-4">
        <ReceiptStack size={240} slips={transfers.slips.map(printOf).toReversed()} />
      </div>
    </Waiting>
  )
}

export const unknown = (
  <span
    aria-hidden="true"
    className="grid size-4 shrink-0 place-items-center rounded-chip bg-fill text-dim text-mark"
  >
    ?
  </span>
)

export function Unsorted({ size, board: { movements } }: View) {
  return (
    <Shell
      size={size}
      title="Movements"
      figure={`${quantity(movements.count)} to categorize`}
      caption="payments without a category"
      link={find('uncategorized')}
    >
      <div className="-mx-2 -my-1 mt-auto">
        <Brief
          items={movements.latest.map(({ key, party, assetId, quantity }) => ({
            key,
            name: party.name,
            link: party.link,
            lead: unknown,
            aside: sum(assetId, quantity),
          }))}
        />
      </div>
    </Shell>
  )
}

export function Late({ board: { late, today } }: View) {
  if (!late) return null
  const [first = '', middle = '', last = ''] = trailing(today, 3).map((key) =>
    monthName(startOf(key)),
  )
  return (
    <Waiting
      title={late.name}
      figure={`Up to ${dayMonth(timeOf(late.through))}`}
      caption="import a newer statement"
      link={late.link}
    >
      <div className="-mt-6">
        <StatementPile size={240} bank={late.name} months={[last, middle, first]} />
      </div>
    </Waiting>
  )
}
