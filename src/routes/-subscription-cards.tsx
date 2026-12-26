import { useState } from 'react'
import { dayMonth, month, monthName, percent, plural } from '../core/format.ts'
import { monthOf } from '../data/schema.ts'
import { yearlyOf } from '../data/subscriptions.ts'
import { type Aim, Flow, type Graph, type Room, type Station } from '../ui/charts/flow.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import { Pulse } from '../ui/charts/pulse.tsx'
import { Row, Rows } from '../ui/rows.tsx'
import { BarCard } from './-bar-card.tsx'
import {
  beatsOf,
  faceOf,
  Labelled,
  linkOf,
  monthsFor,
  timesOf,
  useCategories,
  type View,
  wholeMonths,
} from './-blocks.tsx'
import { type Board, cents, type Plan } from './-board.ts'
import { Brief } from './-brief.tsx'
import { type Crossed, crossing, full, type Piece } from './-flow-card.tsx'
import { MixCard } from './-mix-card.tsx'
import { Gain, Money, useTell } from './-money.tsx'
import { type Estimate, periodLabels } from './-subscriptions.ts'
import { Cell, inMonth, Shell, startOf, timeOf, trailing, year } from './-tile.tsx'
import { TrendCard } from './-trend-card.tsx'

const link = { to: '/subscriptions' } as const

const monthly = (plans: readonly Plan[]) => plans.reduce((sum, plan) => sum + plan.monthly, 0)

const ofKind = ({ plans }: Board, kind: Plan['kind']) => plans.filter((plan) => plan.kind === kind)

export const subscribed = (board: Board) => ofKind(board, 'subscription').length > 0

export const committed = (board: Board) => wholeMonths(board).some(({ fixed }) => fixed > 0)

type Repriced = Plan & { change: NonNullable<Plan['change']> }

const isRepriced = (plan: Plan): plan is Repriced => plan.change !== null

const extraOf = ({ value, period, change }: Repriced) => yearlyOf(value - change.from, period)

export const pricesOf = ({ plans }: Board) =>
  plans.filter(isRepriced).sort((a, b) => Math.abs(extraOf(b)) - Math.abs(extraOf(a)))

export function Load({ size, board }: View) {
  const categoryOf = useCategories()
  const { currency } = board
  const bills = monthly(ofKind(board, 'bill'))
  return (
    <Cell size={size}>
      <MixCard
        title="Subscriptions"
        link={link}
        size={size}
        currency={currency}
        priced
        caption={
          bills > 0 ? (
            <>
              a month, and <Money value={{ amount: bills, currency }} format="compact" /> in bills
            </>
          ) : (
            'a month'
          )
        }
        blocks={ofKind(board, 'subscription').map(({ key, party, categoryId, monthly }) => {
          const { hue, icon } = categoryOf(categoryId)
          return {
            key,
            name: party.name,
            hue,
            value: monthly,
            link: party.link,
            glyph: icon,
          }
        })}
      />
    </Cell>
  )
}

export function Fixed({ size, board }: View) {
  const list = wholeMonths(board).slice(-monthsFor(size))
  return (
    <Cell size={size}>
      <BarCard
        title="Subscriptions and bills"
        link={link}
        size={size}
        currency={board.currency}
        times={timesOf(list)}
        split
        layers={[
          {
            key: 'rest',
            name: 'Everything else',
            hue: 'gray',
            pale: true,
            values: list.map(({ out, fixed }) => Math.max(0, out - fixed)),
          },
          {
            key: 'fixed',
            name: 'Subscriptions and bills',
            hue: 'purple',
            values: list.map(({ fixed }) => fixed),
          },
        ]}
        figure={(index) => list[index]?.fixed ?? 0}
        caption={(index) => {
          const { fixed = 0, out = 0 } = list[index] ?? {}
          return out > 0 && `, ${percent(fixed / out)} of spending`
        }}
        opens={(time) => inMonth(monthOf(time), 'spent')}
      />
    </Cell>
  )
}

export const estimating = (estimate: Estimate | null): estimate is Estimate =>
  (estimate?.months.slice(-monthsFor('small')) ?? []).some(({ value }) => value > 0)

export function Estimated({ size, board: { estimate, currency } }: View) {
  if (!estimating(estimate)) return null
  const { months, next } = estimate
  const shown = months.slice(-monthsFor(size))
  const named = ({ key }: { key: string }) => monthName(startOf(key))
  const current = months.at(-1)
  return (
    <Cell size={size}>
      <TrendCard
        title="Subscriptions by month"
        link={link}
        size={size}
        currency={currency}
        times={[...shown, next].map(({ key }) => startOf(key))}
        layers={[{ key: 'subscriptions', hue: 'purple', values: shown.map(({ value }) => value) }]}
        ahead={[next.value]}
        caption={(time) =>
          time === null ? (
            <>
              in {current && named(current)},{' '}
              {current && cents(current.value) === cents(next.value) ? (
                'the same'
              ) : (
                <Money value={{ amount: next.value, currency }} />
              )}{' '}
              in {named(next)}
            </>
          ) : (
            month(time)
          )
        }
      />
    </Cell>
  )
}

export function Checked({ size, board, nth }: View) {
  const { checks, through, currency } = board
  const categoryOf = useCategories()
  const [at, setAt] = useState<number | null>(null)
  const check = checks[nth]
  if (!check) return null
  const { party, categoryId, charges } = check
  const beats = beatsOf(through, charges)
  const beat = at === null ? undefined : beats[at]
  const value = <Money value={{ amount: (beat ?? check).value, currency }} />
  const [figure, caption, lit] =
    check.state === 'late'
      ? [
          `Due ${dayMonth(timeOf(check.due))}`,
          <>
            {check.varies && 'about '}
            {value} not seen yet
          </>,
          0,
        ]
      : [
          value,
          'paid after cancelling',
          beats.filter(({ key }) => key >= check.from.slice(0, 7)).length,
        ]
  return (
    <Shell
      size={size}
      title={party.name}
      link={party.link}
      waiting
      figure={beat ? value : figure}
      caption={beat ? `in ${monthName(startOf(beat.key))}` : caption}
    >
      {beats.some(({ value }) => value > 0) && (
        <div className="mt-auto">
          <Pulse
            label={`${party.name} by month`}
            hue={categoryOf(categoryId).hue}
            beats={beats}
            lit={lit}
            at={at}
            onAt={setAt}
            link={() => party.link}
          />
        </div>
      )}
    </Shell>
  )
}

export const several = (board: Board) => ofKind(board, 'subscription').length > 3

const hub: Station = {
  key: 'hub',
  label: 'Subscriptions',
  hue: 'purple',
  link,
  quiet: true,
}

function fanned(paid: readonly Crossed[], { width, rows }: Room): Graph {
  const {
    columns: [kinds, payees],
    streams,
  } = crossing(paid, { rows, entries: rows }, link)
  const named = payees.length < paid.length ? payees.slice(0, -1) : payees
  const placed = [
    ...kinds.flatMap((kind) =>
      named.filter(({ key }) => streams.some(({ from, to }) => from === kind.key && to === key)),
    ),
    ...payees.slice(named.length),
  ]
  const fed = (pieces: readonly Piece[]) =>
    pieces.map(({ key, value }) => ({ from: hub.key, to: key, value }))
  return width >= full && kinds.length > 1
    ? { columns: [[hub], kinds, placed], streams: [...fed(kinds), ...streams] }
    : { columns: [[hub], placed], streams: fed(placed) }
}

export function Paid({ size, board }: View) {
  const { currency } = board
  const categoryOf = useCategories()
  const tell = useTell(currency)
  const [at, setAt] = useState<Aim | null>(null)
  const paid = ofKind(board, 'subscription').map(({ key, party, categoryId, monthly }) => {
    const kind = { key: categoryId, ...categoryOf(categoryId) }
    return {
      from: kind,
      to: { key, name: party.name, link: party.link, hue: kind.hue },
      value: monthly * year,
    }
  })
  const total = sumOf(paid)
  return (
    <Shell
      size={size}
      title="What you pay for"
      link={link}
      figure={<Money value={{ amount: at?.value ?? total, currency }} live={at === null} />}
      caption={at ? `${at.label}, ${percent(at.value / total)}` : "a year at today's prices"}
      behind={
        <Flow
          label="What you pay for"
          clear={{ start: 96, end: 16, across: 144 }}
          dense
          graph={(room) => fanned(paid, room)}
          format={(value) => tell?.(value, 'rough') ?? ''}
          at={at}
          onAt={setAt}
        />
      }
    />
  )
}

type PriceRowProps = { board: Board; plan: Repriced }

function PriceRow({ board, plan }: PriceRowProps) {
  const { through, currency } = board
  const { party, categoryId, period, value, change } = plan
  const [at, setAt] = useState<number | null>(null)
  const category = useCategories()(categoryId)
  const months = trailing(through, year)
  const paidIn = (index: number) =>
    change.charges.findLast(({ day }) => day.startsWith(months[index] ?? ''))
  const paid = at === null ? undefined : paidIn(at)
  return (
    <Row
      link={linkOf(board, party)}
      name={party.name}
      lead={<Labelled category={faceOf(board, category, party)} />}
      {...(category.icon && { leadLink: { ...category.link, 'aria-label': category.name } })}
      note={periodLabels[period]}
      chart={
        <Pulse
          label={`${party.name}, price by month`}
          hue={category.hue}
          beats={months.map((key, index) => ({ key, value: paidIn(index)?.value ?? 0 }))}
          lit={months.filter((key) => key >= change.day.slice(0, 7)).length}
          at={at}
          onAt={setAt}
          link={() => linkOf(board, party)}
        />
      }
      value={<Money value={{ amount: paid?.value ?? value, currency }} />}
      detail={
        paid ? (
          dayMonth(timeOf(paid.day))
        ) : (
          <>
            was <Money value={{ amount: change.from, currency }} />
          </>
        )
      }
    />
  )
}

export function Prices({ size, board }: View) {
  const categoryOf = useCategories()
  const { currency } = board
  const changed = pricesOf(board)
  const yearly = changed.reduce((sum, plan) => sum + extraOf(plan), 0)
  const card = { size, title: 'Price changes', link }
  const extra = <Gain amount={yearly} currency={currency} />
  const rows = changed.slice(0, 3)
  return size === 'small' ? (
    <Shell {...card} figure={extra} caption={`a year, from ${plural(changed.length, 'change')}`}>
      <div className="-mx-2 -my-1 mt-auto">
        <Brief
          items={rows.map((plan) => ({
            key: plan.key,
            name: plan.party.name,
            link: linkOf(board, plan.party),
            lead: (
              <Labelled
                category={faceOf(board, categoryOf(plan.categoryId), plan.party)}
                size="sm"
              />
            ),
            aside: <Gain amount={extraOf(plan)} currency={currency} />,
          }))}
        />
      </div>
    </Shell>
  ) : (
    <Shell
      {...card}
      aside={
        <span>
          {extra} a year
          {changed.length > rows.length && `, from ${plural(changed.length, 'change')}`}
        </span>
      }
    >
      <Rows>
        {rows.map((plan) => (
          <PriceRow key={plan.key} board={board} plan={plan} />
        ))}
      </Rows>
    </Shell>
  )
}
