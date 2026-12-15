import type { LinkProps } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { monthName } from '../core/format.ts'
import type { Currency } from '../data/settings.ts'
import { Columns } from '../ui/charts/columns.tsx'
import { sumAt } from '../ui/charts/layer.ts'
import { type Size, StatCard } from '../ui/stat-card.tsx'
import { Keys, type Named } from './-keys.tsx'
import { Money, useScale } from './-money.tsx'

type Props = {
  title: string
  times: readonly number[]
  layers: readonly Named[]
  split?: boolean
  usual?: number
  running?: boolean
  currency?: Currency
  size?: Size
  link?: LinkProps
  opens?: (time: number) => LinkProps
  figure?: (index: number) => number
  caption?: (index: number) => ReactNode
  action?: ReactNode
}

export function BarCard({ times, layers, currency = 'USD', ...props }: Props) {
  const { title, split, usual, running, size, link, opens, figure, caption, action } = props
  const scale = useScale(currency)
  const [at, setAt] = useState<number | null>(null)
  const last = times.length - 1
  const index = at ?? last
  const amount = figure ? figure(index) : sumAt(layers, index)
  return (
    <StatCard
      title={title}
      link={link}
      size={size}
      figure={<Money value={{ amount, currency }} live={at === null} />}
      caption={
        <>
          in {monthName(times[index] ?? 0)}
          {running && size !== 'small' && index === last && ' so far'}
          {caption?.(index)}
          {usual !== undefined && (
            <>
              , usually <Money value={{ amount: usual, currency }} format="compact" />
            </>
          )}
        </>
      }
      aside={action}
      chart={
        <Columns
          label={`${title} by month`}
          times={times}
          layers={layers}
          split={split}
          usual={usual}
          running={running}
          scale={scale}
          at={at}
          onAt={setAt}
          link={opens && ((index) => opens(times[index] ?? 0))}
        />
      }
    >
      {size !== 'small' && size !== 'medium' && (
        <Keys layers={layers} index={index} currency={currency} />
      )}
    </StatCard>
  )
}
