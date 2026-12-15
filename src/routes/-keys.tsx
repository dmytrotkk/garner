import type { LinkProps } from '@tanstack/react-router'
import { type MoneyFormat, percent } from '../core/format.ts'
import type { Currency } from '../data/settings.ts'
import { type Layer, tint, tone } from '../ui/charts/layer.ts'
import { Key } from '../ui/stat-card.tsx'
import { Money } from './-money.tsx'

export type Named = Layer & { name?: string; link?: LinkProps }

type Props = {
  layers: readonly Named[]
  index: number
  currency: Currency
  total?: number
  format?: MoneyFormat
}

export function Keys({ layers, index, currency, total, format = 'compact' }: Props) {
  const named = layers.filter(({ name }) => name)
  return (
    named.length > 1 && (
      <span className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-dim">
        {named.map((layer) => {
          const amount = layer.values[index] ?? 0
          return (
            <Key key={layer.key} color={(layer.pale ? tint : tone)(layer.hue)} link={layer.link}>
              {layer.name}
              <span className="text-faint">
                <Money value={{ amount, currency }} format={format} />
              </span>
              {total ? <span className="text-faint">{percent(amount / total)}</span> : null}
            </Key>
          )
        })}
      </span>
    )
  )
}
