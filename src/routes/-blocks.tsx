import { Link, type LinkProps } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import {
  date,
  dayMonth,
  dayMs,
  type MoneyFormat,
  money,
  monthName,
  monthShort,
  percent,
  plural,
  quantity,
  sentence,
  units,
} from '../core/format.ts'
import { type Point, totalAt } from '../data/history.ts'
import { isMonthEnd } from '../data/query.ts'
import { type AssetId, type CanonicalId, type Day, dayOf, monthOf, scale } from '../data/schema.ts'
import type { Currency } from '../data/settings.ts'
import { Heat, type Square } from '../ui/charts/heat.tsx'
import { byHue, type Layer, sumAt, sumOf, tone } from '../ui/charts/layer.ts'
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
  type Booked,
  between,
  cents,
  colored,
  counted,
  coverOn,
  type DayValue,
  type Entry,
  flowOf,
  type Held,
  isCoin,
  isLate,
  type Month,
  pageOf,
  rounded,
  type Slip,
} from './-board.ts'
import { Brief } from './-brief.tsx'
import { hues, icons } from './-categories.tsx'
import { root } from './-data.ts'
import type { Named } from './-keys.tsx'
import { MixCard } from './-mix-card.tsx'
import { Amount, code, Money, sum } from './-money.tsx'
import type { Party } from './-parties.ts'
import { type Print, ReceiptStack, StatementPile } from './-piles.tsx'
import { fit } from './-settle.ts'
import {
  Cell,
  daysFrom,
  find,
  inMonth,
  monthsIn,
  onDay,
  quoted,
  Shell,
  spanOf,
  startOf,
  timeOf,
  trailing,
  year,
} from './-tile.tsx'
import { Change, TrendCard, toneOf } from './-trend-card.tsx'

export type View = { size: Size; board: Board; nth: number }

const quarter = 91
export const usualMonths = 6
const named = 5

export const moneyIn =
  (currency: Currency) =>
  (amount: number, format: MoneyFormat = 'full') => (
    <Money value={{ amount, currency }} format={format} />
  )

const real = ({ kind }: Entry) => kind !== 'fee'

export const opening = ({ focus }: Board, open: (query: string) => LinkProps) =>
  focus?.on === 'merchant' ? undefined : open(focus?.query ?? 'spent')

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

const before = ({ through }: Board, list: readonly Month[]) =>
  list.filter(({ key }) => !through.startsWith(key))

export const usualOf = (board: Board) => before(board, wholeMonths(board)).slice(-usualMonths)

const wordsIn = ({ focus }: Pick<Board, 'focus'>, words: string) =>
  focus && focus.on !== 'merchant' ? `${focus.query} ${words}` : words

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
    .filter(([id, value]) => id && cents(value) > 0)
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

type Band = Omit<Named, 'values'> & { points: readonly Point[] }

const coinBands = ({ holdings }: Board): readonly Band[] => {
  const taken = new Set<Hue>()
  return holdings
    .toSorted((a, b) => b.value - a.value)
    .map(({ id, symbol, link, points }) => {
      const hue = [coinHue(id), ...spare].find((each) => !taken.has(each)) ?? 'gray'
      taken.add(hue)
      return { key: id, name: symbol, hue, link, points }
    })
}

function stacked(points: readonly Point[], bands: readonly Band[]): readonly Named[] {
  const layersOf = (named: readonly Band[]): readonly Named[] => {
    const layers = named.map(({ points: own, ...band }) => {
      const held = new Map(own.map((point) => [point.day, totalAt(point)]))
      return { ...band, values: points.map(({ day }) => held.get(day) ?? 0) }
    })
    const rest = points.map((point, index) => totalAt(point) - sumAt(layers, index))
    return rest.some((value) => Math.abs(value) >= 0.01)
      ? [...layers, { key: 'other', name: 'Other', hue: 'gray', values: rest }]
      : layers
  }
  const five = layersOf(bands.slice(0, layered))
  return five.length > layered ? layersOf(bands.slice(0, layered - 1)) : five
}

export function Worth({ size, board }: View) {
  const { scope, points, currency, entries, accounts } = board
  const layers =
    scope === 'all'
      ? worths
          .filter(({ key }) => points.some((point) => point[key] !== 0))
          .map((each) => ({ ...each, values: points.map((point) => point[each.key]) }))
      : stacked(points, scope === 'crypto' ? coinBands(board) : colored(board))
  return (
    <Cell size={size}>
      <TrendCard
        title={{ all: 'Net worth', crypto: 'Crypto', cash: 'Cash' }[scope]}
        size={size}
        currency={currency}
        link={scope === 'cash' ? { to: '/fiat' } : entries.length ? find('') : { to: '/crypto' }}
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

const latest = '99'

const climb = (entries: readonly Entry[], marks: readonly string[], from: number) => {
  let [next, total] = [0, 0]
  return marks.map((mark) => {
    for (let at = entries[next]; at && at.day.slice(from) <= mark; at = entries[++next])
      total += at.value
    return total
  })
}

type PaceProps = {
  title: string
  link?: LinkProps | undefined
  size: Size
  board: Board
  days: readonly Day[]
  mark: number
  parts: readonly (Pick<Layer, 'key' | 'hue'> & { entries: readonly Entry[] })[]
  before: readonly (readonly Entry[])[]
  than: string
}

export function Pace({ days, mark, parts, before, than, board, ...card }: PaceProps) {
  const { through, today, currency } = board
  const marks = days.map((day) => day.slice(mark))
  const known = marks.slice(0, days.indexOf(through) + 1)
  const over = known.length === days.length
  const layers = parts.map(({ entries, ...part }) => ({
    ...part,
    values: climb(entries, known, mark),
  }))
  const lines = before.map((entries) => climb(entries, marks.with(-1, latest), mark))
  const usual = lines.length
    ? marks.map((_, at) => lines.reduce((sum, line) => sum + (line[at] ?? 0), 0) / lines.length)
    : []
  const times = days.map(timeOf)
  const caption = (time: number | null) => {
    if (time === null && !over && isLate(through, today))
      return `up to ${dayMonth(timeOf(through))}`
    const by = time !== null ? `by ${dayMonth(time)}` : over ? '' : 'so far'
    if (!usual.length) return by || 'in all'
    const at = time === null ? known.length - 1 : times.indexOf(time)
    const gap = sumAt(layers, at) - (usual[at] ?? 0)
    return (
      <>
        {Math.abs(gap) < 0.005 ? (
          'same as'
        ) : (
          <>
            {moneyIn(currency)(Math.abs(gap))} {gap > 0 ? 'over' : 'under'}
          </>
        )}{' '}
        {than} {by}
      </>
    )
  }
  return (
    <Cell size={card.size}>
      <TrendCard
        {...card}
        currency={currency}
        times={times}
        layers={layers}
        usual={usual}
        caption={caption}
        opens={(time) => opening(board, (query) => onDay(dayOf(time), query))}
      />
    </Cell>
  )
}

export function Spent({ size, board }: View) {
  const { through, focus } = board
  const categoryOf = useCategories()
  const key = through.slice(0, 7)
  const own = counted(board)
  const page = pageOf(board)
  const top = leading(board.months.slice(-1))
  const parts = Map.groupBy(
    own.filter(({ day }) => day.startsWith(key)),
    ({ categoryId }) => (page || top.includes(categoryId) ? categoryId : 'other'),
  )
  if (!parts.size) parts.set(page?.categoryId ?? 'other', [])
  return (
    <Pace
      title={`${sentence(flowOf(board))} in ${monthName(startOf(key))}`}
      link={focus?.on === 'search' ? undefined : opening(board, (query) => inMonth(key, query))}
      size={size}
      board={board}
      days={daysFrom(startOf(key), lengthOf(key))}
      mark={8}
      parts={[...parts]
        .map(([id, entries]) => ({ key: id, hue: categoryOf(id).hue, entries }))
        .toSorted(byHue)}
      before={usualOf(board).map((month) => own.filter(({ day }) => day.startsWith(month.key)))}
      than="usual"
    />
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

export const monthsFor = (size: Size) => (size === 'small' ? 6 : year)

export function Kept({ size, board }: View) {
  return (
    <Cell size={size}>
      <KeptCard
        list={wholeMonths(board).slice(-monthsFor(size))}
        currency={board.currency}
        size={size}
      />
    </Cell>
  )
}

type LabelledProps = { category: Pick<Category, 'hue' | 'icon'>; size?: 'sm' | 'md' }

export const Labelled = ({ category: { hue, icon }, size = 'md' }: LabelledProps) =>
  icon ? <Tile hue={hue} icon={icon} size={size} /> : <Blank size={size} />

export const linkOf = (board: Pick<Board, 'focus'>, { key, link }: Party) =>
  key === pageOf(board)?.id ? undefined : link

export const faceOf = (
  board: Pick<Board, 'focus'>,
  { hue, icon }: LabelledProps['category'],
  { glyph }: Party,
) => ({ hue, icon: (pageOf(board) ? (glyph ?? icon) : (icon ?? glyph)) ?? null })

export const beatsOf = (
  through: Day,
  own: readonly DayValue[],
  sign: 1 | -1 = 1,
): readonly Beat[] => {
  const sums = new Map<string, number>()
  for (const { day, value } of own) {
    const key = day.slice(0, 7)
    sums.set(key, (sums.get(key) ?? 0) + value * sign)
  }
  return trailing(through, year).map((key) => ({ key, value: Math.max(0, sums.get(key) ?? 0) }))
}

type MonthRowProps = Omit<RowProps, 'chart' | 'name'> &
  ({ name: string; label?: string } | { name: ReactNode; label: string }) & {
    hue: Hue
    beats: readonly Beat[]
    words?: string
    currency: Currency
    lit?: number
    leaving?: boolean
    dated?: (key: string) => string | undefined
  }

export function MonthRow(props: MonthRowProps) {
  const { label = `${props.name} by month`, hue, beats, words, currency, ...rest } = props
  const { lit, leaving, dated, detail, value, ...row } = rest
  const [at, setAt] = useState<number | null>(null)
  const beat = at === null ? undefined : beats[at]
  return (
    <Row
      {...row}
      chart={
        <Pulse
          label={label}
          hue={hue}
          beats={beats}
          lit={lit}
          at={at}
          onAt={setAt}
          link={(index) =>
            words === undefined ? undefined : inMonth(beats[index]?.key ?? '', words)
          }
        />
      }
      detail={beat ? (dated?.(beat.key) ?? `in ${monthName(startOf(beat.key))}`) : detail}
      value={beat ? moneyIn(currency)(leaving ? 0 - beat.value : beat.value) : value}
    />
  )
}

const ranks = new Intl.PluralRules('en', { type: 'ordinal' })
const endings: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' }
export const ordinal = (value: number) => `${value}${endings[ranks.select(value)] ?? 'th'}`

export const categoriesOf = ({ months }: Board) =>
  [...(months.at(-1)?.categories ?? [])]
    .filter(([, value]) => cents(value) > 0)
    .sort(([, a], [, b]) => b - a)

export function Where({ size, board }: View) {
  const { through, currency } = board
  const categoryOf = useCategories()
  const summed = moneyIn(currency)
  const over = isMonthEnd(through)
  const until = over ? '31' : through.slice(8)
  const past = new Set(usualOf(board).map(({ key }) => key))
  const top = categoriesOf(board).slice(0, fit(size))
  const spent = counted(board).filter(({ day }) => day.slice(8) <= until)
  return (
    <Shell
      size={size}
      title="Categories"
      link={{ to: '/categories' }}
      aside={over ? '12 months' : `Each month by the ${ordinal(Number(until))}`}
    >
      <Rows>
        {top.map(([id, value]) => {
          const category = categoryOf(id)
          const own = spent.filter(({ categoryId }) => categoryId === id)
          const beats = beatsOf(through, own)
          const usual = past.size
            ? sumOf(beats.filter(({ key }) => past.has(key))) / past.size
            : null
          return (
            <MonthRow
              key={id}
              link={category.link}
              name={category.name}
              words={wordsIn(board, category.words)}
              lead={<Labelled category={category} />}
              note={usual === null ? 'No usual month yet' : <>Usually {summed(usual, 'rough')}</>}
              hue={category.hue}
              beats={beats}
              currency={currency}
              dated={(key) =>
                over
                  ? undefined
                  : `by ${dayMonth(startOf(key) + (Math.min(Number(until), lengthOf(key)) - 1) * dayMs)}`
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

const coinsOf = ({ holdings }: Pick<Board, 'holdings'>) => holdings.filter(isCoin)

const isForeign = ({ id }: Held, { currency }: Pick<Board, 'currency'>) => id !== `fiat:${currency}`

export const heldIn = (board: Board) =>
  board.scope !== 'cash'
    ? coinsOf(board)
    : board.holdings.some((held) => isForeign(held, board))
      ? board.holdings
      : []

export function Holdings({ size, board }: View) {
  const [title, priced, link] =
    board.scope === 'cash'
      ? (['Currencies', 'Rate', { to: '/fiat' }] as const)
      : (['Holdings', 'Price', { to: '/crypto' }] as const)
  return (
    <Shell size={size} title={title} link={link} aside={`${priced}, 3 months`}>
      <Rows>
        {heldIn(board)
          .slice(0, fit(size))
          .map((held) => {
            const { id, symbol, amount, value, closes, link } = held
            const prices = isForeign(held, board) ? closes.slice(-quarter) : []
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
                      label={`${symbol} ${priced.toLowerCase()} over 3 months`}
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

export const rowOf = (
  board: Pick<Board, 'focus'>,
  category: Category,
  party: Party,
  share: number,
) => {
  const lead = <Labelled category={faceOf(board, category, party)} />
  return pageOf(board)
    ? { lead, note: `${percent(share)} of the total` }
    : {
        lead,
        leadLink: { ...category.link, 'aria-label': category.name },
        note: category.name,
      }
}

type EntriesProps = Pick<Board, 'entries' | 'through' | 'currency' | 'focus'> & {
  rows: readonly Entry[]
  total?: number
}

export function Entries({ rows, entries, through, currency, focus, total = 0 }: EntriesProps) {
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
            words={wordsIn({ focus }, quoted(party.words))}
            {...rowOf({ focus }, category, party, Math.abs(value) / total)}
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

const biggestOf = (board: Board) => {
  const since = board.focus?.from ?? `${board.through.slice(0, 7)}-01`
  const sign = flowOf(board) === 'received' ? 1 : -1
  return board.entries
    .filter(({ kind, day, value }) => kind === flowOf(board) && day >= since && value * sign > 0)
    .sort((a, b) => (b.value - a.value) * sign)
}

const outlier = 2

export const standing = (board: Board) => {
  const list = biggestOf(board)
  const most = Math.abs(list[0]?.value ?? 0)
  return board.focus
    ? most * list.length >= Math.abs(sumOf(list)) * outlier && list.length > 1
    : list.length > 0
}

export function Biggest({ size, board }: View) {
  const key = board.through.slice(0, 7)
  const list = biggestOf(board)
  return (
    <Shell
      size={size}
      title={board.focus ? 'Biggest payments' : `Biggest in ${monthName(startOf(key))}`}
      link={board.focus ? opening(board, find) : inMonth(key, 'spent')}
      aside={board.focus?.within ?? '12 months'}
    >
      <Entries {...board} rows={list.slice(0, fit(size))} total={Math.abs(sumOf(list))} />
    </Shell>
  )
}

export const weeks = 52
const shades = 4

export const daysTo = (through: Day) => {
  const last = timeOf(through)
  const start = last - (((new Date(last).getUTCDay() + 6) % 7) + (weeks - 1) * 7) * dayMs
  return daysFrom(start, (last - start) / dayMs + 1)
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

export function Days({ size, board }: View) {
  const { entries, months, through, currency, focus } = board
  const [at, setAt] = useState<number | null>(null)
  const categoryOf = useCategories()
  const byDay = Map.groupBy(counted(board), ({ day }) => day)
  const key = through.slice(0, 7)
  const cells = daysTo(through).map((day) => {
    const own = byDay.get(day) ?? []
    const [top] = own.toSorted((a, b) => b.value - a.value)
    return { day, value: sumOf(own), most: top?.categoryId ?? '' }
  })
  const days = new Map<string, number>()
  for (const { value, most } of cells)
    if (value > 0 && most) days.set(most, (days.get(most) ?? 0) + 1)
  const keys = [...days]
    .sort(([, a], [, b]) => b - a)
    .map(([id]) => ({ id, ...categoryOf(id) }))
    .filter(({ hue }, index, all) => all.findIndex((each) => each.hue === hue) === index)
    .slice(0, shades)
  const hueOf = (id: string) => keys.find((key) => key.id === id)?.hue ?? 'gray'
  const other = cells.some(({ value, most }) => value > 0 && !keys.some(({ id }) => id === most))
  const keyed = keys.length > 1 || other
  const level = leveled(cells.map(({ value }) => value))
  const cell = at === null ? undefined : cells[at]
  const first = entries[0]?.day ?? through
  const quiet = cells.filter(
    ({ day, value }) => value <= 0 && day >= first && day.startsWith(key),
  ).length
  const opened = dayOf(startOf(months[0]?.key ?? key))
  const from = focus && focus.from > opened ? focus.from : opened
  const paid = [...byDay].filter(([day, own]) => day >= from && sumOf(own) > 0).length
  const title = flowOf(board) === 'received' ? 'Income by day' : 'Spending by day'
  const note = cell ? (
    <>
      {dayMonth(timeOf(cell.day))}, {moneyIn(currency)(cell.value)}
      {keyed &&
        cell.value > 0 &&
        cell.most &&
        `, mostly ${categoryOf(cell.most).name.toLowerCase()}`}
    </>
  ) : focus ? (
    `on ${paid} of ${plural((timeOf(through) - timeOf(from)) / dayMs + 1, 'day')}`
  ) : (
    `${quiet ? plural(quiet, 'quiet day') : 'No quiet days'} in ${monthName(startOf(key))}`
  )
  return (
    <Shell
      size={size}
      title={title}
      link={opening(board, find)}
      {...(size === 'small' ? { caption: note } : { aside: note })}
    >
      {size !== 'small' && keyed && (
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
        label={title}
        weeks={weeks}
        marks={monthMarks(cells.map(({ day }) => day))}
        squares={cells.map(({ day, value, most }) => ({
          key: day,
          hue: hueOf(most),
          level: level(value),
        }))}
        at={at}
        onAt={setAt}
        link={(index) => opening(board, (query) => onDay(cells[index]?.day ?? through, query))}
      />
    </Shell>
  )
}

export const useSpending = () => {
  const categoryOf = useCategories()
  return (list: readonly Month[]): readonly Named[] => {
    const ids = leading(list)
    const values = list.map(({ categories }) =>
      [...categories].reduce((sum, [id, value]) => (ids.includes(id) ? sum : sum + value), 0),
    )
    const rest: Named = {
      key: 'other',
      name: 'Other',
      hue: 'gray',
      pale: true,
      link: { to: '/categories' },
      values,
    }
    return [
      ...ids
        .map((id) => ({
          key: id,
          ...categoryOf(id),
          values: list.map(({ categories }) => categories.get(id) ?? 0),
        }))
        .toSorted(byHue),
      ...(values.some(cents) ? [rest] : []),
    ]
  }
}

export const usually = (list: readonly Month[], of: (month: Month) => number) => {
  const past = list.filter(({ whole }) => whole)
  return past.length ? past.reduce((sum, month) => sum + of(month), 0) / past.length : undefined
}

const mostAt = (entries: readonly Entry[]) =>
  [...Map.groupBy(entries, ({ party }) => party)].reduce(
    (top, [{ name }, own]) => {
      const value = sumOf(own)
      return value > top.value ? { name, value } : top
    },
    { name: '', value: 0 },
  ).name

export const medianOf = (values: readonly number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) / 2)] ?? 0

export const fair = (values: readonly number[]) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.abs(medianOf(values) - mean) * 2 <= mean
}

const largest = (booked: readonly Booked[], total: number, currency: Currency) => {
  const paid = booked.filter(({ value }) => value > 0)
  const most = Math.max(...paid.map(({ value }) => value))
  return (
    paid.length > 0 && (
      <>
        , {plural(paid.length, 'payment')}
        {paid.length > 1 && most * 2 > total && cents(most) <= cents(total) && (
          <>, one of {moneyIn(currency)(most)}</>
        )}
      </>
    )
  )
}

export const flowing = (board: Board) =>
  flowOf(board) === 'received' ? (month: Month) => month.in : (month: Month) => month.out

export function Months({ size, board }: View) {
  const { months, currency, focus, through } = board
  const categoryOf = useCategories()
  const spending = useSpending()
  const received = flowOf(board) === 'received'
  const sum = flowing(board)
  const own = counted(board)
  const covered = focus ? months.filter(({ key }) => key >= focus.from.slice(0, 7)).length : 0
  const list = months.slice(-Math.max(monthsFor(size), covered))
  const page = pageOf(board)
  const past = focus ? list.slice(-year) : before(board, list)
  const mean = usually(past, sum) ?? 0
  const told = focus?.on !== 'merchant' || fair(past.filter(({ whole }) => whole).map(sum))
  const usual = told && cents(mean) > 0 ? mean : undefined
  const total = focus ? rounded(sumOf(own.filter(({ day }) => day >= focus.from))) : 0
  const money = moneyIn(currency)
  const byCategory = ({ categoryId }: Entry) => (focus?.on === 'category' ? focus.id : categoryId)
  const monthly = page && usual
  const rest = focus && {
    months: covered,
    amount: monthly ?? total,
    caption: monthly ? (
      <>
        a month, {money(total, 'compact')} {focus.within}
      </>
    ) : (
      <>
        {focus.within}
        {usual && <>, usually {money(usual, 'compact')} a month</>}
      </>
    ),
  }
  return (
    <Cell size={size}>
      <BarCard
        title={received ? 'Income by month' : 'Spending by month'}
        size={size}
        currency={currency}
        link={focus ? opening(board, find) : { to: '/categories' }}
        times={timesOf(list)}
        layers={
          page
            ? [...Map.groupBy(own, byCategory)]
                .map(([id, each]) => ({
                  key: id,
                  ...categoryOf(id),
                  values: list.map(({ key }) =>
                    sumOf(each.filter(({ day }) => day.startsWith(key))),
                  ),
                }))
                .filter(({ values }) => values.some(cents))
                .toSorted(byHue)
            : spending(list)
        }
        usual={usual}
        figure={(index) => (list[index] ? rounded(sum(list[index])) : 0)}
        caption={(index) => {
          const month = list[index]
          const inside = ({ day }: Entry) => day.startsWith(month?.key ?? '')
          if (month && focus?.on === 'merchant')
            return largest(focus.booked.filter(inside), sum(month), currency)
          const name = page && mostAt(own.filter(inside))
          return name && `, most ${received ? 'from' : 'at'} ${name}`
        }}
        rest={rest}
        running={!isMonthEnd(through)}
        opens={(time) => opening(board, (query) => inMonth(monthOf(time), query))}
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
  const past = board.months.slice(-monthsFor(size))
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
        usual={usually(before(board, past), spent)}
        running={!isMonthEnd(board.through)}
        opens={(time) => inMonth(monthOf(time), words)}
      />
    </Cell>
  )
}

const recentMonths = 3

const since = ({ focus, through }: Board) => focus?.from ?? trailing(through, recentMonths)[0] ?? ''

export function merchantsOf(board: Board) {
  const from = since(board)
  return [...Map.groupBy(counted(board).filter(real), ({ party }) => party)]
    .map(([party, own]) => {
      const recent = own.filter(({ day }) => day >= from)
      return { party, own, count: recent.length, value: sumOf(recent) }
    })
    .filter(({ value }) => cents(value) > 0)
    .sort((a, b) => b.value - a.value)
}

export function Merchants({ size, board }: View) {
  const categoryOf = useCategories()
  const { through, currency, focus } = board
  const list = merchantsOf(board)
  const total = sumOf(list)
  return (
    <Shell
      size={size}
      title={flowOf(board) === 'received' ? 'Paid by' : 'Top merchants'}
      link={
        focus?.on === 'search'
          ? undefined
          : opening(board, (query) =>
              find(`${query} ${spanOf(since(board).slice(0, 7), through.slice(0, 7))}`),
            )
      }
      aside={focus?.within ?? '3 months'}
    >
      <Rows>
        {list.slice(0, fit(size)).map(({ party, own, count, value }) => {
          const category = categoryOf(own.at(-1)?.categoryId ?? '')
          return (
            <MonthRow
              key={party.key}
              link={party.link}
              name={party.name}
              words={wordsIn(board, quoted(party.words))}
              {...rowOf(board, category, party, value / total)}
              hue={category.hue}
              beats={beatsOf(through, own)}
              currency={currency}
              lit={focus ? monthsIn(focus.from, through) : recentMonths}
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

export const foreign = (board: Board) =>
  board.holdings.filter((held) => !isCoin(held) && isForeign(held, board) && held.closes.length > 1)

export function Rate({ size, board, nth }: View) {
  const held = foreign(board)[nth]
  return held && <Priced size={size} board={board} held={held} />
}

const Waiting = ({ children, ...card }: Omit<StatCardProps, 'size'>) => (
  <Shell size="small" waiting {...card}>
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
      waiting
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

export function Late({ board, nth }: View) {
  const late = board.late[nth]
  if (!late) return null
  const [first = '', middle = '', last = ''] = trailing(board.today, 3).map((key) =>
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
