import type { LinkProps } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { percent } from '../core/format.ts'
import type { Currency } from '../data/settings.ts'
import { sumOf } from '../ui/charts/layer.ts'
import { type Block, Treemap } from '../ui/charts/treemap.tsx'
import { type Size, StatCard } from '../ui/stat-card.tsx'
import { Money, useTell } from './-money.tsx'

type Props = {
  title: string
  blocks: readonly Block[]
  link: LinkProps
  figure?: ReactNode
  caption?: ReactNode
  size?: Size
  currency?: Currency
  priced?: boolean
}

export function MixCard({ title, blocks, link, currency = 'USD', ...props }: Props) {
  const { figure, caption, size, priced } = props
  const tell = useTell(currency)
  const [at, setAt] = useState<Block | null>(null)
  const whole = sumOf(blocks)
  return (
    <StatCard
      title={title}
      link={link}
      size={size}
      figure={
        at || !figure ? (
          <Money value={{ amount: at?.value ?? whole, currency }} live={!at} />
        ) : (
          figure
        )
      }
      caption={at ? `${at.name}, ${percent(at.value / whole)}` : caption}
      chart={
        <Treemap
          label={`${title} by value`}
          blocks={blocks}
          rest={link}
          tell={tell}
          priced={priced}
          at={at}
          onAt={setAt}
        />
      }
    />
  )
}
