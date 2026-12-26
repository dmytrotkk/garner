import { useState } from 'react'
import { monthName, monthShort, plural } from '../core/format.ts'
import { dayOf, monthOf } from '../data/schema.ts'
import { Card } from '../ui/card.tsx'
import { BlendChart, type Slice } from '../ui/charts/blend.tsx'
import { LineChart } from '../ui/charts/line.tsx'
import { Ring as TodayRing } from '../ui/charts/ring.tsx'
import { Section } from '../ui/page.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { BarCard } from './-bar-card.tsx'
import {
  classes,
  KeptCard,
  Mix,
  timesOf,
  useCategories,
  useSpending,
  usually,
  wholeMonths,
} from './-blocks.tsx'
import type { Month } from './-board.ts'
import { samples, tail } from './-kit-home-data.ts'
import { MixCard } from './-mix-card.tsx'
import { Money, useScale } from './-money.tsx'
import { Cell, inMonth, onDay, startOf, timeOf } from './-tile.tsx'
import { Tiles } from './-tiles.tsx'
import { TrendCard } from './-trend-card.tsx'

const { points, months, holdings, currency } = samples.full
const year = points.slice(-365)
const past = months.slice(-12)
const last = wholeMonths(samples.full).slice(-1)

const labelled = ({ key }: Month) => monthShort(startOf(key))

const money = (value: number) => <Money value={value} />

function useSlices() {
  const categoryOf = useCategories()
  return ({ categories }: Month): Slice[] =>
    [...categories].map(([id, value]) => {
      const { name, hue } = categoryOf(id)
      return { key: id, label: name, hue, value }
    })
}

function Now() {
  const scale = useScale('USD')
  const slices = useSlices()
  return (
    <>
      <Card title="Balance over time">
        <LineChart
          data={year.map(({ day, crypto, cash }) => ({
            time: Date.parse(day),
            value: crypto + cash,
          }))}
          x="time"
          y="value"
          label="Net worth"
          format={money}
          scale={scale}
        />
      </Card>
      <Card title="Spending by month">
        <BlendChart
          columns={past.map((each) => ({ label: labelled(each), slices: slices(each) }))}
          format={money}
        />
      </Card>
      <Card title="One month, split">
        <TodayRing slices={last.flatMap(slices)} />
      </Card>
    </>
  )
}

const times = points.map(({ day }) => timeOf(day))
const cash = points.map((point) => point.cash)
const coin = holdings.find(({ symbol }) => symbol === 'ETH')?.closes ?? []

const tabs = [
  { value: 'total', label: 'Total' },
  { value: 'spending', label: 'Spending' },
] as const

const opens = (time: number) => inMonth(monthOf(time), 'spent')

const tight = wholeMonths(samples.full)
  .slice(-12)
  .map((each, index) => ({ ...each, in: each.in * (index % 5 === 3 ? 0.6 : 1) }))

function Lines() {
  const spending = useSpending()
  const [tab, setTab] = useState<(typeof tabs)[number]['value']>('total')
  const action = <Segmented label="Chart" value={tab} options={tabs} onChange={setTab} />
  return (
    <>
      <Section title="Line card on Home">
        <Tiles
          layout={[
            { id: 'worth', size: 'large' },
            { id: 'spent', size: 'small' },
            { id: 'coin', size: 'small' },
            { id: 'coin', size: 'medium', nth: 1 },
          ]}
          board={samples.full}
        />
      </Section>
      <Section title="Line and bar card on an institution page">
        <div className="grid h-96 grid-cols-1 grid-rows-1">
          {tab === 'total' ? (
            <TrendCard
              title="Total"
              times={times}
              layers={[{ key: 'cash', hue: classes.cash, values: cash }]}
              ranged
              opens={(time) => onDay(dayOf(time))}
              action={action}
            />
          ) : (
            <BarCard
              title="Spending"
              times={timesOf(past)}
              layers={spending(past)}
              usual={usually(past, ({ out }) => out)}
              running
              opens={opens}
              action={action}
            />
          )}
        </div>
      </Section>
      <Section title="Line card on an asset page">
        <TrendCard
          title="Price"
          times={times.slice(-coin.length)}
          layers={[{ key: 'price', hue: 'indigo', values: coin }]}
          price
          ranged
        />
      </Section>
      <Section title="Line card, below zero and a new account">
        <div className="grid grid-cols-2 gap-4">
          <TrendCard
            title="Everyday"
            times={times.slice(-120)}
            layers={[
              {
                key: 'balance',
                hue: classes.cash,
                values: cash.slice(-120).map((value) => value - 18_500),
              },
            ]}
            ranged
          />
          <TrendCard
            title="Savings"
            times={times.slice(-9)}
            layers={[
              {
                key: 'balance',
                hue: classes.cash,
                values: cash.slice(-9).map((value) => value / 10),
              },
            ]}
            ranged
          />
        </div>
      </Section>
    </>
  )
}

function Family() {
  const categoryOf = useCategories()
  return (
    <>
      <Lines />
      <Section title="Bar card on Home">
        <Tiles
          layout={[
            { id: 'months', size: 'large' },
            { id: 'kept', size: 'medium' },
            { id: 'kept', size: 'small', nth: 1 },
            { id: 'months', size: 'small', nth: 1 },
          ]}
          board={samples.full}
        />
      </Section>
      <Section title="Bar card, months that cost more than came in">
        <KeptCard list={tight} currency={currency} />
      </Section>
      <Section title="Flow card">
        <Tiles layout={[{ id: 'flow', size: 'wide' }]} board={samples.full} />
      </Section>
      <Section title="Mix card">
        <div className="@container">
          <div className="tiles">
            <Mix size="large" board={tail} nth={0} />
            {last.map(({ key, categories }) => (
              <Cell key={key} size="large">
                <MixCard
                  title={`Spent in ${monthName(startOf(key))}`}
                  link={{ to: '/categories' }}
                  caption={`in ${plural(categories.size, 'category', 'categories')}`}
                  blocks={[...categories].map(([id, value]) => ({
                    key: id,
                    ...categoryOf(id),
                    value,
                  }))}
                />
              </Cell>
            ))}
          </div>
        </div>
      </Section>
    </>
  )
}

const looks = [
  { value: 'blend', label: 'Blend' },
  { value: 'now', label: 'Today' },
] as const

export function KitChartStyle() {
  const [look, setLook] = useState<(typeof looks)[number]['value']>('blend')
  return (
    <>
      <div className="flex">
        <Segmented label="Look" value={look} options={looks} onChange={setLook} />
      </div>
      {look === 'now' ? <Now /> : <Family />}
    </>
  )
}
