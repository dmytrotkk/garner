import type { LinkProps } from '@tanstack/react-router'
import { useState } from 'react'
import { dayMonth, monthName, plural, quantity, short } from '../core/format.ts'
import { Heat, type Square } from '../ui/charts/heat.tsx'
import { Row, Rows } from '../ui/rows.tsx'
import { Tile } from '../ui/tile.tsx'
import { daysTo, monthMarks, unknown, type View, weeks } from './-blocks.tsx'
import type { Board } from './-board.ts'
import { Brief } from './-brief.tsx'
import { Money } from './-money.tsx'
import { marks, sums } from './-onchain.tsx'
import { fit } from './-settle.ts'
import { Shell, startOf, timeOf } from './-tile.tsx'

const discovery: LinkProps = { to: '/discovery' }
const confirm: LinkProps = { to: '/discovery', hash: 'confirm' }
const brief = 3
const levels = [0, 1, 2, 3, 4] as const
const level = (count: number): Square['level'] => levels[Math.min(count, 4)] ?? 4

export const readOf = ({ chain }: Pick<Board, 'chain'>) => (chain.state === 'read' ? chain : null)

export const activityOf = (board: Board) => {
  const read = readOf(board)
  const cells = daysTo(board.today).map((day) => ({ day, count: read?.days.get(day) ?? 0 }))
  return cells.some(({ count }) => count > 0) ? cells : []
}

export function OnChain({ size, board }: View) {
  const read = readOf(board)
  return (
    read && (
      <Shell size={size} title="Latest on chain" link={discovery}>
        <Rows>
          {read.latest
            .slice(0, fit(size))
            .map(({ key, kind, said, amounts, into, wallet, time, value }) => (
              <Row
                key={key}
                link={discovery}
                name={said}
                lead={<Tile {...marks[kind]} size="md" />}
                note={
                  <>
                    {sums(amounts, true)}
                    {into.length > 0 && <> to {sums(into)}</>}, {wallet}
                  </>
                }
                value={
                  <Money
                    value={value === null ? null : { amount: value, currency: board.currency }}
                  />
                }
                detail={dayMonth(time)}
              />
            ))}
        </Rows>
      </Shell>
    )
  )
}

export function Asked({ size, board }: View) {
  const read = readOf(board)
  return (
    read && (
      <Shell
        size={size}
        title="Addresses"
        figure={`${quantity(read.asked.length)} to confirm`}
        caption="that look like yours"
        link={confirm}
        waiting
      >
        <div className="-mx-2 -my-1 mt-auto">
          <Brief
            items={read.asked.slice(0, brief).map(({ address, by }) => ({
              key: address,
              name: short(address),
              link: confirm,
              lead: unknown,
              aside: by,
            }))}
          />
        </div>
      </Shell>
    )
  )
}

export function Activity({ size, board }: View) {
  const [at, setAt] = useState<number | null>(null)
  const cells = activityOf(board)
  const month = board.today.slice(0, 7)
  const active = cells.filter(({ day, count }) => count > 0 && day.startsWith(month)).length
  const cell = at === null ? undefined : cells[at]
  const note = cell
    ? `${dayMonth(timeOf(cell.day))}, ${cell.count ? plural(cell.count, 'transaction') : 'none'}`
    : `${active ? plural(active, 'active day') : 'No active days'} in ${monthName(startOf(month))}`
  return (
    <Shell
      size={size}
      title="On-chain activity"
      link={discovery}
      {...(size === 'small' ? { caption: note } : { aside: note })}
    >
      <Heat
        label="Transactions sent by day"
        weeks={weeks}
        marks={monthMarks(cells.map(({ day }) => day))}
        squares={cells.map(({ day, count }) => ({ key: day, hue: 'indigo', level: level(count) }))}
        at={at}
        onAt={setAt}
      />
    </Shell>
  )
}

export function Discover({ size }: View) {
  return (
    <Shell
      size={size}
      title="On-chain history"
      figure="Not read yet"
      caption="swaps, moves and rewards"
      link={discovery}
    />
  )
}
