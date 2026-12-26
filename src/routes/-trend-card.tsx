import type { LinkProps } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { date, dayMs, percent } from '../core/format.ts'
import type { Currency } from '../data/settings.ts'
import { sumAt } from '../ui/charts/layer.ts'
import { type Coverage, Trend } from '../ui/charts/trend.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { type Size, StatCard } from '../ui/stat-card.tsx'
import { Keys, type Named } from './-keys.tsx'
import { Gain, Money, useScale } from './-money.tsx'

export const ranges = [
  { value: '30', label: '1M' },
  { value: '91', label: '3M' },
  { value: '365', label: '1Y' },
  { value: 'all', label: 'All' },
] as const

export type Range = (typeof ranges)[number]['value']

export const sinceIn = (times: readonly number[]) => (range: Range) =>
  range === 'all'
    ? 0
    : times.findIndex((time) => time > (times.at(-1) ?? 0) - Number(range) * dayMs)

const tones = { positive: 'text-positive', negative: 'text-negative', dim: 'text-dim' }

export const toneOf = (value: number) =>
  value > 0.005 ? 'positive' : value < -0.005 ? 'negative' : 'dim'

export function Change({ value }: { value: number }) {
  const tone = toneOf(value)
  return (
    <span className={tones[tone]}>
      {tone === 'positive' && '+'}
      {percent(value)}
    </span>
  )
}

export type Cover =
  | { state: Exclude<Coverage, 'part'> }
  | { state: 'part'; missing: readonly string[] }

type Props = {
  title: string
  times: readonly number[]
  layers: readonly Named[]
  usual?: readonly number[]
  ahead?: readonly number[]
  cover?: readonly Cover[]
  currency?: Currency
  price?: boolean
  ranged?: boolean
  size?: Size
  link?: LinkProps | undefined
  opens?: (time: number) => LinkProps | undefined
  caption?: (time: number | null) => ReactNode
  action?: ReactNode
}

export function TrendCard({ times, layers, currency = 'USD', price, ...props }: Props) {
  const { title, usual, ahead, cover, ranged, size, link, opens, caption, action } = props
  const scale = useScale(currency)
  const [chosen, choose] = useState<Range>(price ? '91' : '365')
  const [at, setAt] = useState<number | null>(null)
  const since = sinceIn(times)
  const older = since('365')
  const options = ranges.filter(({ value }) =>
    value === 'all' ? !price || older <= 0 || older > 30 : since(value) > 0,
  )
  const offered = options.find(({ value }) => value === chosen) ?? options.at(-1)
  const range = ranged && offered ? offered.value : 'all'
  const from = since(range)
  const shown = layers.map((layer) => ({ ...layer, values: layer.values.slice(from) }))
  const days = times.slice(from)
  const last = Math.max(...shown.map(({ values }) => values.length)) - 1
  const index = at ?? last
  const value = sumAt(shown, index)
  const drawn = days.length > 1
  const start = date(days[0] ?? 0)
  const pointed = at === null ? null : (days[at] ?? null)
  const gap = at === null ? undefined : cover?.[from + at]
  const pick = (next: Range) => {
    choose(next)
    setAt(null)
  }
  const choice = ranged && drawn && size !== 'small' && options.length > 1 && (
    <Segmented label="Range" value={range} options={options} onChange={pick} />
  )
  return (
    <StatCard
      title={title}
      link={link}
      size={size}
      figure={
        <Money
          value={{ amount: value, currency }}
          live={at === null}
          {...(price && { format: 'price' })}
        />
      }
      caption={
        drawn &&
        (caption ? (
          caption(pointed)
        ) : pointed !== null ? (
          gap?.state === 'part' ? (
            `${date(pointed)}, missing ${gap.missing[0]}${gap.missing.length > 1 ? ` and ${gap.missing.length - 1} more` : ''}`
          ) : (
            date(pointed)
          )
        ) : price ? (
          <>
            <Change value={value / sumAt(shown, 0) - 1} /> since {start}
          </>
        ) : (
          <>
            <Gain amount={value - sumAt(shown, 0)} currency={currency} /> since {start}
          </>
        ))
      }
      aside={
        (action || choice) && (
          <>
            {choice}
            {action}
          </>
        )
      }
      chart={
        drawn && (
          <Trend
            key={range}
            label={`${title} over time`}
            times={days}
            layers={shown}
            usual={usual}
            ahead={ahead}
            cover={cover?.slice(from).map(({ state }) => state)}
            base={price ? 'low' : 'zero'}
            scale={scale}
            at={at}
            onAt={setAt}
            link={opens && ((index) => opens(days[index] ?? 0))}
          />
        )
      }
    >
      {drawn && size !== 'small' && size !== 'medium' && (
        <Keys
          layers={shown.filter(({ values }) => values.some((each) => each !== 0))}
          index={index}
          currency={currency}
          shares
        />
      )}
    </StatCard>
  )
}
