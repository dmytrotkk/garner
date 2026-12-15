import type { Hue } from '../hues.ts'
import { tint, tone } from './layer.ts'
import { Plot, type Pointed } from './plot.tsx'

const inset = 6
const gap = 2
const corner = 3
const least = 4

export type Beat = { key: string; value: number }

type Props = Pointed<number> & {
  label: string
  hue: Hue
  beats: readonly Beat[]
  lit?: number | undefined
}

export function Pulse({ label, hue, beats, lit = 1, at, onAt, link }: Props) {
  const max = Math.max(...beats.map(({ value }) => value))
  return (
    <Plot<number>
      label={label}
      frame="row"
      at={at}
      onAt={onAt}
      link={link}
      find={({ x }, { width }) =>
        Math.max(0, Math.min(beats.length - 1, Math.floor((x / width) * beats.length)))
      }
    >
      {({ width, height }) => {
        const step = (width + gap) / beats.length
        const high = height - inset * 2
        return beats.map(({ key, value }, index) => {
          const tall = value > 0 ? Math.max(least, (value / max) * high) : gap
          const full = at == null ? index >= beats.length - lit : at === index
          return (
            <rect
              key={key}
              x={index * step}
              y={height - inset - tall}
              width={step - gap}
              height={tall}
              rx={Math.min(corner, tall / 2)}
              fill={value > 0 ? (full ? tone(hue) : tint(hue)) : 'var(--color-ink)'}
              opacity={value > 0 ? 1 : at === index ? 0.5 : 0.14}
            />
          )
        })
      }}
    </Plot>
  )
}
