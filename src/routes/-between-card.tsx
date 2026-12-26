import { useState } from 'react'
import { percent, plural } from '../core/format.ts'
import { type Aim, Flow } from '../ui/charts/flow.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import { Rows } from '../ui/rows.tsx'
import { Tile } from '../ui/tile.tsx'
import { beatsOf, MonthRow, moneyIn, type View } from './-blocks.tsx'
import { type Board, colored, type Hop, type Purse } from './-board.ts'
import { type Crossed, crossing } from './-flow-card.tsx'
import { Money, useTell } from './-money.tsx'
import { find, Shell, spanOf, trailing, year } from './-tile.tsx'

type Route = Crossed & { to: Purse; hops: readonly Hop[] }

function routesOf(board: Board): readonly Route[] {
  const { hops, through } = board
  const since = trailing(through, year)[0] ?? ''
  const recent = hops.filter(({ day }) => day >= since)
  const ends = new Map(colored(board).map((account) => [account.key, account]))
  return [...Map.groupBy(recent, ({ from, to }) => `${from} ${to}`).values()]
    .flatMap((own) => {
      const [from, to] = [ends.get(own[0]?.from ?? ''), ends.get(own[0]?.to ?? '')]
      return from && to ? [{ from, to, hops: own, value: sumOf(own) }] : []
    })
    .sort((a, b) => b.value - a.value)
}

export const crossed = (board: Board) => routesOf(board).length > 0

export function Between({ size, board }: View) {
  const { through, currency } = board
  const [at, setAt] = useState<Aim | null>(null)
  const tell = useTell(currency)
  const routes = routesOf(board)
  const total = sumOf(routes)
  const months = trailing(through, year)
  const link = find(`transfers ${spanOf(months[0] ?? '', months.at(-1) ?? '')}`)
  const card = { size, title: 'Between accounts', link }
  const money = moneyIn(currency)
  if (size === 'medium')
    return (
      <Shell {...card} aside={<span>{money(total)} in 12 months</span>}>
        <Rows>
          {routes.slice(0, 3).map(({ from, to, hops, value }) => (
            <MonthRow
              key={`${from.key} ${to.key}`}
              link={to.link}
              name={to.name}
              note={`from ${from.name}`}
              words="transfers"
              lead={<Tile hue={to.hue} icon={to.glyph} />}
              hue={to.hue}
              beats={beatsOf(through, hops)}
              currency={currency}
              detail={plural(hops.length, 'time')}
              value={money(value)}
            />
          ))}
        </Rows>
      </Shell>
    )
  return (
    <Shell
      {...card}
      figure={<Money value={{ amount: at?.value ?? total, currency }} live={at === null} />}
      caption={
        at
          ? `${at.label}, ${percent(at.value / total)}`
          : `moved in 12 months, ${plural(
              routes.reduce((count, { hops }) => count + hops.length, 0),
              'time',
            )}`
      }
      behind={
        <Flow
          label="Between accounts"
          clear={{ start: 96, end: 60, across: 0 }}
          graph={(room) => crossing(routes, room, link)}
          format={(value, short) => tell?.(value, short ? 'rough' : 'full') ?? ''}
          at={at}
          onAt={setAt}
        />
      }
    />
  )
}
