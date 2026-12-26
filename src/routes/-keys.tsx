import type { LinkProps } from '@tanstack/react-router'
import { type MoneyFormat, percent } from '../core/format.ts'
import type { Currency } from '../data/settings.ts'
import { grossAt, type Layer, tint, tone } from '../ui/charts/layer.ts'
import { Key } from '../ui/stat-card.tsx'
import { Money } from './-money.tsx'

export type Named = Layer & { name?: string; link?: LinkProps }

type Props = {
  layers: readonly Named[]
  index: number
  currency: Currency
  shares?: boolean
  format?: MoneyFormat
}

export function Keys({ layers, index, currency, shares, format = 'compact' }: Props) {
  const named = layers.filter(({ name }) => name)
  const gross = grossAt(named, index)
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
              {shares && gross > 0 && amount >= 0 && (
                <span className="text-faint">{percent(amount / gross)}</span>
              )}
            </Key>
          )
        })}
      </span>
    )
  )
}
