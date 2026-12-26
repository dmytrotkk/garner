import type { LinkProps } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { monthName } from '../core/format.ts'
import type { Currency } from '../data/settings.ts'
import { Columns } from '../ui/charts/columns.tsx'
import { sumAt } from '../ui/charts/layer.ts'
import { type Size, StatCard } from '../ui/stat-card.tsx'
import { rounded } from './-board.ts'
import { Keys, type Named } from './-keys.tsx'
import { Money, useScale } from './-money.tsx'
import { year } from './-tile.tsx'

type Rest = { amount: number; caption: ReactNode; months: number }

type Props = {
  title: string
  times: readonly number[]
  layers: readonly Named[]
  split?: boolean
  usual?: number | undefined
  running?: boolean
  currency?: Currency
  size?: Size
  link?: LinkProps | undefined
  opens?: (time: number) => LinkProps | undefined
  figure?: (index: number) => number
  caption?: (index: number) => ReactNode
  rest?: Rest | null
  action?: ReactNode
}

export function BarCard({ times, layers, currency = 'USD', ...props }: Props) {
  const { title, split, usual, running, size, link, opens, figure, caption, rest, action } = props
  const scale = useScale(currency)
  const [at, setAt] = useState<number | null>(null)
  const last = times.length - 1
  const from = Math.max(0, times.length - year)
  const index = at === null ? last : from + at
  const whole = at === null ? rest : null
  const amount = whole?.amount ?? (figure ? figure(index) : sumAt(layers, index))
  const cut = (since: number) =>
    layers.map((layer) => ({ ...layer, values: layer.values.slice(since) }))
  return (
    <StatCard
      title={title}
      link={link}
      size={size}
      figure={<Money value={{ amount, currency }} live={at === null} />}
      caption={
        whole?.caption ?? (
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
        )
      }
      aside={action}
      chart={
        <Columns
          label={`${title} by month`}
          times={times.slice(from)}
          layers={cut(from)}
          lit={rest?.months}
          split={split}
          usual={usual}
          running={running}
          scale={scale}
          at={at}
          onAt={setAt}
          link={opens && ((index) => opens(times[from + index] ?? 0))}
        />
      }
    >
      {size !== 'small' && size !== 'medium' && (
        <Keys
          layers={
            whole
              ? cut(-whole.months).map((layer) => ({
                  ...layer,
                  values: [rounded(layer.values.reduce((sum, value) => sum + value, 0))],
                }))
              : layers
          }
          index={whole ? 0 : index}
          currency={currency}
        />
      )}
    </StatCard>
  )
}
