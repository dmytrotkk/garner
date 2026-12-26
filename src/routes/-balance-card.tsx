import { totalAt } from '../data/history.ts'
import { sumAt } from '../ui/charts/layer.ts'
import type { View } from './-blocks.tsx'
import { type Board, coverOn, type Purse } from './-board.ts'
import type { Named } from './-keys.tsx'
import { Cell, timeOf } from './-tile.tsx'
import { TrendCard } from './-trend-card.tsx'

const named = 5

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
  const colors = board.hues.accounts
  const since = accounts.flatMap(({ points }) => points[0]?.day ?? []).sort()[0] ?? board.today
  const days = board.points.map(({ day }) => day).filter((day) => day >= since)
  const each = accounts.map(({ key, label, link, points }): Named => {
    const held = new Map(points.map((point) => [point.day, totalAt(point)]))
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
        cover={coverOn(accounts, days)}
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
