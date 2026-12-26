import type { Hue } from '../hues.ts'
import { axisOf, over, slotAt, tone } from './layer.ts'
import { Plot, type Pointed } from './plot.tsx'

const inset = 16
const corner = 6
const gap = 8
const seam = 3
const tallest = 30
const names = 116
const room = 72

export type Step = {
  key: string
  label: string
  note?: string
  hue: Hue
  from: number
  to: number
}

type Props = Omit<Pointed<number>, 'link'> & {
  label: string
  steps: readonly Step[]
  tell?: ((step: Step) => string) | undefined
}

export function Steps({ label, steps, tell, at, onAt }: Props) {
  const { low, high } = axisOf(steps.map(({ to }) => to))
  return (
    <Plot<number>
      label={label}
      at={at}
      onAt={onAt}
      find={({ y }, { height }) => slotAt(y, height - inset, steps.length)}
    >
      {({ width, height }) => {
        const band = (height - inset + gap) / steps.length
        const tall = Math.min(tallest, band - gap)
        const across = width - names
        const x = (value: number) => {
          const place = ((value - low) / (high - low || 1)) * (across - room)
          return Math.max(-corner, Math.min(across + corner, place))
        }
        return (
          <>
            {steps.map(({ key, label, note }, index) => (
              <text
                key={key}
                x={inset}
                y={band * index + tall / 2 + (note ? -2 : 4)}
                opacity={at == null || at === index ? 1 : 0.4}
                className="fill-ink text-caption"
              >
                {label}
                {note && (
                  <tspan x={inset} dy={13} className="fill-faint text-mark">
                    {note}
                  </tspan>
                )}
              </text>
            ))}
            <svg x={names} width={across} height={height} aria-hidden="true">
              {steps.map((step, index) => {
                const { key, hue, from, to } = step
                const [left, right] = [x(Math.min(from, to)), x(Math.max(from, to))]
                const [top, long] = [band * index, Math.max(seam, right - left)]
                const broken = right > across
                return (
                  <g key={key} opacity={at == null || at === index ? 1 : 0.4}>
                    <rect
                      x={left}
                      y={top}
                      width={long}
                      height={tall}
                      rx={Math.min(corner, long / 2)}
                      fill={tone(hue)}
                    />
                    {index < steps.length - 1 && x(to) < across && (
                      <line
                        x1={x(to)}
                        x2={x(to)}
                        y1={top + tall}
                        y2={top + band}
                        className="dotted-line stroke-faint"
                      />
                    )}
                    {tell && (
                      <text
                        x={broken ? left + 10 : left + long + 8}
                        y={top + tall / 2 + 4}
                        fill={broken ? over(hue) : 'var(--color-ink)'}
                        className="text-caption"
                      >
                        {tell(step)}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          </>
        )
      }}
    </Plot>
  )
}
