import type { Hue } from '../hues.ts'
import { tone } from './layer.ts'
import { Plot } from './plot.tsx'

const inset = 6
const wide = 4
const halo = 2

type Props = { label: string; hue: Hue; length: number; marks: readonly number[] }

export function Track({ label, hue, length, marks }: Props) {
  return (
    <Plot<number> label={label} frame="row">
      {({ width, height }) => {
        const left = (mark: number) => (mark / (length - 1)) * (width - wide)
        const floor = height - inset
        return (
          <>
            <line
              x1={0}
              x2={width}
              y1={floor - 1}
              y2={floor - 1}
              strokeWidth={2}
              strokeDasharray="3 2"
              className="stroke-ink opacity-15"
            />
            {marks.map((mark) => (
              <rect
                key={mark}
                x={left(mark)}
                y={inset}
                width={wide}
                height={height - inset * 2}
                rx={wide / 2}
                fill={tone(hue)}
                strokeWidth={halo * 2}
                paintOrder="stroke"
                className="stroke-surface"
              />
            ))}
          </>
        )
      }}
    </Plot>
  )
}
