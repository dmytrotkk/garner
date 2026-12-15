import { sumAt } from '../ui/charts/layer.ts'
import { type Hue, hues } from '../ui/hues.ts'
import { hueOf } from '../ui/mesh-card.tsx'
import type { View } from './-blocks.tsx'
import type { Board, Purse } from './-board.ts'
import type { Named } from './-keys.tsx'
import { Cell, timeOf } from './-tile.tsx'
import { TrendCard } from './-trend-card.tsx'

const named = 5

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

export function huesOf({ accounts, hops }: Board): ReadonlyMap<string, Hue> {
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
  return new Map([...taken].map(([{ key }, hue]) => [key, hue]))
}

export function placeHues(board: Board) {
  const colors = huesOf(board)
  const first = new Map(
    board.accounts
      .toSorted((a, b) => b.key.localeCompare(a.key))
      .map(({ key, place }) => [place, colors.get(key)]),
  )
  return (place: string): Hue => first.get(place) ?? 'gray'
}

const within = ({ accounts }: Board, place: string) =>
  accounts.filter((account) => account.place === place)

export const institutionsOf = (board: Board) =>
  board.places
    .filter(({ key }) => within(board, key).length > 0)
    .toSorted((a, b) => b.value - a.value)

export const balancesOf = (board: Board) =>
  board.accounts.filter(({ place }) => within(board, place).length > 1)

type BalanceProps = Pick<View, 'size' | 'board'> & {
  subject: Pick<Purse, 'name' | 'link'>
  accounts: readonly Purse[]
}

function Balance({ size, board, subject, accounts }: BalanceProps) {
  const colors = huesOf(board)
  const since = accounts.flatMap(({ points }) => points[0]?.day ?? []).sort()[0] ?? board.today
  const days = board.points.map(({ day }) => day).filter((day) => day >= since)
  const each = accounts.map(({ key, label, link, points }): Named => {
    const held = new Map(points.map(({ day, crypto, cash }) => [day, crypto + cash]))
    return {
      key,
      name: label,
      link,
      hue: colors.get(key) ?? 'gray',
      values: days.map((day) => held.get(day) ?? 0),
    }
  })
  const rest = each.length > named ? each.slice(named - 1) : []
  const layers: readonly Named[] = rest.length
    ? [
        ...each.slice(0, named - 1),
        {
          key: 'rest',
          name: 'Other',
          hue: 'gray',
          values: days.map((_, index) => sumAt(rest, index)),
        },
      ]
    : each
  return (
    <Cell size={size}>
      <TrendCard
        title={subject.name}
        link={subject.link}
        size={size}
        currency={board.currency}
        times={days.map(timeOf)}
        layers={layers}
        ranged
      />
    </Cell>
  )
}

export function InstitutionBalance({ size, board, nth }: View) {
  const place = institutionsOf(board)[nth]
  return (
    place && (
      <Balance size={size} board={board} subject={place} accounts={within(board, place.key)} />
    )
  )
}

export function AccountBalance({ size, board, nth }: View) {
  const account = balancesOf(board)[nth]
  return account && <Balance size={size} board={board} subject={account} accounts={[account]} />
}
