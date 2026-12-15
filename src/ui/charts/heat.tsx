import type { Hue } from '../hues.ts'
import { tone } from './layer.ts'
import { type Box, Plot, type Pointed } from './plot.tsx'

const seam = 2
const footer = 18
const faded = 0.3
const labelled = 24

export type Square = { key: string; hue: Hue; level: 0 | 1 | 2 | 3 | 4 }

const banded = 200
const apart = 12
const shares = [0, 0, 20, 40, 60]

type HeatProps = Pointed<number> & {
  label: string
  squares: readonly Square[]
  weeks: number
  marks: readonly { at: number; label: string }[]
}

export function Heat({ label, squares, weeks, marks, at, onAt, link }: HeatProps) {
  const gridOf = ({ width, height }: Box) => {
    const bands = height < banded ? 1 : 2
    const deep = (height + apart) / bands
    const tall = (deep - apart - footer + seam) / 7
    const across = Math.min(Math.floor(weeks / bands), Math.floor((width + seam) / tall))
    return {
      deep,
      tall,
      across,
      wide: (width + seam) / across,
      skip: (weeks - across * bands) * 7,
    }
  }
  return (
    <Plot<number>
      label={label}
      at={at}
      onAt={onAt}
      link={link}
      find={(spot, box) => {
        const { deep, tall, across, wide, skip } = gridOf(box)
        const band = Math.floor(spot.y / deep)
        const row = Math.floor((spot.y - band * deep) / tall)
        const index = skip + (band * across + Math.floor(spot.x / wide)) * 7 + row
        return row < 7 && squares[index] ? index : null
      }}
    >
      {(box) => {
        const { deep, tall, across, wide, skip } = gridOf(box)
        const size = tall - seam
        const weekOf = (index: number) => Math.floor((index - skip) / 7)
        const left = (index: number) => (weekOf(index) % across) * wide
        const top = (index: number) => Math.floor(weekOf(index) / across) * deep
        return (
          <>
            {squares.slice(skip).map(({ key, hue, level }, place) => {
              const index = place + skip
              return (
                <rect
                  key={key}
                  x={left(index)}
                  y={top(index) + (index % 7) * tall}
                  width={size}
                  height={size}
                  rx={size / 4}
                  opacity={at === null || at === undefined || at === index ? 1 : faded}
                  fill={level ? tone(hue, shares[level]) : 'var(--color-fill)'}
                  className="transition"
                />
              )
            })}
            {marks
              .filter((mark) => mark.at > skip + 6)
              .map((mark) => {
                const inside = left(mark.at) <= box.width - labelled
                return (
                  <text
                    key={mark.at}
                    x={inside ? left(mark.at) : box.width}
                    y={top(mark.at) + deep - apart - 3}
                    textAnchor={inside ? 'start' : 'end'}
                    className="fill-faint text-mark"
                  >
                    {mark.label}
                  </text>
                )
              })}
          </>
        )
      }}
    </Plot>
  )
}
