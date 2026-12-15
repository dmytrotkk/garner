import type { LinkProps } from '@tanstack/react-router'
import { useState } from 'react'
import { dayMonth, month, monthName, percent, plural } from '../core/format.ts'
import { monthOf } from '../data/schema.ts'
import type { Currency } from '../data/settings.ts'
import { yearlyOf } from '../data/subscriptions.ts'
import { Pulse } from '../ui/charts/pulse.tsx'
import { Row, Rows } from '../ui/rows.tsx'
import type { Size } from '../ui/stat-card.tsx'
import { BarCard } from './-bar-card.tsx'
import {
  Labelled,
  spanOf,
  timesOf,
  useCategories,
  type View,
  wholeMonths,
  year,
} from './-blocks.tsx'
import type { Board, Plan } from './-board.ts'
import { Brief } from './-brief.tsx'
import { MixCard } from './-mix-card.tsx'
import { Gain, Money } from './-money.tsx'
import { type Estimate, periodLabels } from './-subscriptions.ts'
import { Cell, inMonth, Shell, startOf, timeOf, trailing } from './-tile.tsx'
import { TrendCard } from './-trend-card.tsx'

const link = { to: '/subscriptions' } as const

const monthly = (plans: readonly Plan[]) => plans.reduce((sum, plan) => sum + plan.monthly, 0)

const ofKind = ({ plans }: Board, kind: Plan['kind']) => plans.filter((plan) => plan.kind === kind)

export const subscribed = (board: Board) => ofKind(board, 'subscription').length > 0

export const committed = (board: Board) => wholeMonths(board).some(({ fixed }) => fixed > 0)

type Changed = Plan & { change: NonNullable<Plan['change']> }

const isChanged = (plan: Plan): plan is Changed => plan.change !== null

const extraOf = ({ value, period, change }: Changed) => yearlyOf(value - change.from, period)

export const changedOf = ({ plans }: Board) =>
  plans.filter(isChanged).sort((a, b) => Math.abs(extraOf(b)) - Math.abs(extraOf(a)))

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
            ...(icon && { glyph: icon }),
          }
        })}
      />
    </Cell>
  )
}

export function Fixed({ size, board }: View) {
  const list = wholeMonths(board).slice(-spanOf(size))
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

type EstimateProps = { estimate: Estimate; currency: Currency; size: Size; link?: LinkProps }

export function EstimateCard({ estimate: { months, next }, currency, size, link }: EstimateProps) {
  const shown = months.slice(-spanOf(size))
  const values = shown.map(({ value }) => value)
  const named = ({ key }: { key: string }) => monthName(startOf(key))
  const current = months.at(-1)
  return (
    <TrendCard
      title="Subscriptions by month"
      {...(link && { link })}
      size={size}
      currency={currency}
      times={[...shown, next].map(({ key }) => startOf(key))}
      layers={[{ key: 'subscriptions', hue: 'purple', values }]}
      ahead={[next.value]}
      caption={(time) =>
        time === null ? (
          <>
            in {current && named(current)}, <Money value={{ amount: next.value, currency }} /> in{' '}
            {named(next)}
          </>
        ) : (
          month(time)
        )
      }
    />
  )
}

export const estimating = (estimate: Estimate | null): estimate is Estimate =>
  (estimate?.months.slice(-spanOf('small')) ?? []).some(({ value }) => value > 0)

export function Estimated({ size, board: { estimate, currency } }: View) {
  return (
    estimating(estimate) && (
      <Cell size={size}>
        <EstimateCard estimate={estimate} currency={currency} size={size} link={link} />
      </Cell>
    )
  )
}

type PriceRowProps = Pick<Board, 'through' | 'currency'> & { plan: Changed }

function PriceRow({ plan, through, currency }: PriceRowProps) {
  const { party, categoryId, period, value, change } = plan
  const [at, setAt] = useState<number | null>(null)
  const category = useCategories()(categoryId)
  const months = trailing(through, year)
  const paidIn = (index: number) =>
    change.charges.findLast(({ day }) => day.startsWith(months[index] ?? ''))
  const paid = at === null ? undefined : paidIn(at)
  return (
    <Row
      link={party.link}
      name={party.name}
      lead={<Labelled category={category} />}
      leadLink={{ ...category.link, 'aria-label': category.name }}
      note={periodLabels[period]}
      chart={
        <Pulse
          label={`${party.name}, price by month`}
          hue={category.hue}
          beats={months.map((key, index) => ({ key, value: paidIn(index)?.value ?? 0 }))}
          lit={months.filter((key) => key >= change.day.slice(0, 7)).length}
          at={at}
          onAt={setAt}
          link={() => party.link}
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
  const changed = changedOf(board)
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
            link: plan.party.link,
            lead: <Labelled category={categoryOf(plan.categoryId)} size="sm" />,
            aside: <Gain amount={extraOf(plan)} currency={currency} />,
          }))}
        />
      </div>
    </Shell>
  ) : (
    <Shell {...card} aside={<span>{extra} a year</span>}>
      <Rows>
        {rows.map((plan) => (
          <PriceRow key={plan.key} plan={plan} {...board} />
        ))}
      </Rows>
    </Shell>
  )
}
