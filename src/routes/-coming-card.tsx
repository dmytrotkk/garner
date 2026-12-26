import { useState } from 'react'
import { dayMonth, dayMs, month, monthShort } from '../core/format.ts'
import { type Day, dayOf } from '../data/schema.ts'
import { soon } from '../data/subscriptions.ts'
import { Calendar } from '../ui/charts/calendar.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import { Track } from '../ui/charts/track.tsx'
import { Row, Rows } from '../ui/rows.tsx'
import { faceOf, Labelled, linkOf, moneyIn, useCategories, type View } from './-blocks.tsx'
import { type Due, dueOf, monthsAhead, renewalsOf, yearDays } from './-board.ts'
import { Brief } from './-brief.tsx'
import { useTell } from './-money.tsx'
import { periodLabels } from './-subscriptions.ts'
import { Shell, startOf, timeOf } from './-tile.tsx'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const listed = { small: 3, medium: 3, large: 3, wide: 8 }

type Place = { key: string; label: string; told: string }

type ChargesProps = Omit<View, 'nth'> & {
  title: string
  until: string
  charges: readonly Due[]
  days: number
  grid: {
    columns: number
    heads?: readonly string[]
    before?: number
    places: readonly Place[]
    placeOf: (day: Day) => number
  }
}

function Charges({ size, board, title, until, charges, days, grid }: ChargesProps) {
  const { today, currency } = board
  const { places, placeOf, ...frame } = grid
  const categoryOf = useCategories()
  const tell = useTell(currency)
  const [at, setAt] = useState<number | null>(null)
  const daysTo = (day: Day) => Math.max(0, (timeOf(day) - timeOf(today)) / dayMs)
  const whenOf = ({ days: [next] }: Due) =>
    next < today ? 'Any day' : (['Today', 'Tomorrow'][daysTo(next)] ?? dayMonth(timeOf(next)))
  const money = moneyIn(currency)
  const total = charges.reduce((sum, { value, days }) => sum + value * days.length, 0)
  const shown = charges.slice(0, listed[size])
  const within = new Set(charges.map(({ kind }) => kind)).size > 1 ? `${until}, with bills` : until
  const brief = (
    <Brief
      items={shown.map((due) => ({
        key: due.key,
        name: due.party.name,
        link: linkOf(board, due.party),
        lead: (
          <Labelled category={faceOf(board, categoryOf(due.categoryId), due.party)} size="sm" />
        ),
        aside: whenOf(due),
      }))}
    />
  )
  const card = { size, title, link: { to: '/subscriptions' } } as const
  if (size === 'small')
    return (
      <Shell {...card} figure={money(total)} caption={within}>
        <div className="-mx-2 -my-1 mt-auto">{brief}</div>
      </Shell>
    )
  const rows = (
    <Rows>
      {shown.map((due) => {
        const { key, party, categoryId, period, varies, value } = due
        const category = categoryOf(categoryId)
        return (
          <Row
            key={key}
            link={linkOf(board, party)}
            name={party.name}
            lead={<Labelled category={faceOf(board, category, party)} />}
            {...(category.icon && {
              leadLink: { ...category.link, 'aria-label': category.name },
            })}
            note={periodLabels[period]}
            chart={
              size === 'medium' && (
                <div className="pointer-events-none">
                  <Track
                    label={`${party.name} ${within}`}
                    hue={category.hue}
                    length={days}
                    marks={[...new Set(due.days.map(daysTo))]}
                  />
                </div>
              )
            }
            detail={whenOf(due)}
            value={
              <span>
                {varies && <span className="text-faint">about </span>}
                {money(value)}
              </span>
            }
          />
        )
      })}
    </Rows>
  )
  if (size === 'medium')
    return (
      <Shell
        {...card}
        aside={
          <span>
            {money(total)} {within}
          </span>
        }
      >
        {rows}
      </Shell>
    )
  const byPlace = Map.groupBy(
    charges.flatMap((due) => due.days.map((day) => ({ due, place: placeOf(day) }))),
    ({ place }) => place,
  )
  const on = (place: number) =>
    (byPlace.get(place) ?? []).map(({ due }) => due).sort((a, b) => b.value - a.value)
  const sumOn = (place: number) => sumOf(on(place))
  const pointed = at === null ? [] : on(at)
  const names =
    pointed.length > 2
      ? `${pointed.length} charges`
      : pointed.map(({ party }) => party.name).join(' and ')
  const calendar = (
    <Calendar
      label={`${title} ${within}`}
      {...frame}
      cells={places.map(({ key, label }, place) => {
        const due = on(place)
        const [first] = due
        const face = first && faceOf(board, categoryOf(first.categoryId), first.party)
        return {
          key,
          label,
          mark: face
            ? {
                name: first.party.name,
                hue: face.hue,
                glyph: face.icon,
                count: due.length,
                value: sumOn(place),
              }
            : null,
        }
      })}
      tell={tell}
      at={at}
      onAt={setAt}
      link={(place) => {
        const [first, second] = on(place)
        return first && !second ? linkOf(board, first.party) : card.link
      }}
    />
  )
  const header = {
    figure: money(at === null ? total : sumOn(at)),
    caption: at === null ? within : `${names}, ${places[at]?.told}`,
  }
  return size === 'large' ? (
    <Shell
      {...card}
      {...header}
      aside={<div className="-my-0.5 -mr-2 w-44">{brief}</div>}
      chart={calendar}
    />
  ) : (
    <Shell
      {...card}
      {...header}
      under={
        <div className="-mr-1.5 -mb-4 -ml-4 flex min-h-0 flex-1 flex-col pt-3">{calendar}</div>
      }
      aside={<div className="w-66 pt-1 text-body text-ink">{rows}</div>}
    />
  )
}

export function Coming({ size, board }: View) {
  const start = timeOf(board.today)
  return (
    <Charges
      size={size}
      board={board}
      title="Coming up"
      until={`in the next ${soon} days`}
      charges={dueOf(board)}
      days={soon + 1}
      grid={{
        columns: weekdays.length,
        heads: weekdays,
        before: (new Date(start).getUTCDay() + 6) % 7,
        places: Array.from({ length: soon + 1 }, (_, index) => {
          const time = start + index * dayMs
          const key = dayOf(time)
          const label = key.endsWith('-01') ? monthShort(time) : `${Number(key.slice(8))}`
          return { key, label, told: dayMonth(time) }
        }),
        placeOf: (day) => Math.max(0, (timeOf(day) - start) / dayMs),
      }}
    />
  )
}

export function Renewals({ size, board }: View) {
  const months = monthsAhead(board.today)
  const end = months.at(-1) ?? ''
  return (
    <Charges
      size={size}
      board={board}
      title="Yearly renewals"
      until={`through ${monthShort(startOf(end))} ${end.slice(0, 4)}`}
      charges={renewalsOf(board)}
      days={yearDays}
      grid={{
        columns: 4,
        places: months.map((key) => ({
          key,
          label: monthShort(startOf(key)),
          told: month(startOf(key)),
        })),
        placeOf: (day) => Math.max(0, months.indexOf(day.slice(0, 7))),
      }}
    />
  )
}
