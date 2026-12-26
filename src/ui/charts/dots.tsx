import { monthShort } from '../../core/format.ts'
import type { Hue } from '../hues.ts'
import { named, tone } from './layer.ts'
import { type Box, Plot, type Pointed } from './plot.tsx'

const inset = 10
const footer = 22
const lift = 22
const edge = 20
const crowd = 80
const spacing = 32
const narrowest = Math.log(1.5)

type Dot = { key: string; time: number; value: number; hue: Hue }

type Props = Omit<Pointed<number>, 'link'> & {
  label: string
  dots: readonly Dot[]
  to: number
  marks: readonly number[]
  usual: number
  scale?: ((value: number, step: number) => string) | undefined
}

export function Dots({ label, dots, to, marks, usual, scale, at, onAt }: Props) {
  const from = marks[0] ?? 0
  const logs = dots.map(({ value }) => Math.log(value))
  const [least, most] = [Math.min(...logs), Math.max(...logs)]
  const spread = Math.max(most - least, narrowest)
  const crest = dots[logs.indexOf(most)]
  const placed = ({ width, height }: Box) => {
    const top = scale && height >= named ? lift : inset
    const floor = height - footer
    const x = (time: number) =>
      inset + ((time - from) / Math.max(1, to - from)) * (width - inset * 2)
    const y = (value: number) =>
      floor - ((Math.log(value) - (most + least) / 2) / spread + 0.5) * (floor - top)
    return { x, y }
  }
  return (
    <Plot<number>
      label={label}
      at={at}
      onAt={onAt}
      find={(spot, box) => {
        const { x, y } = placed(box)
        const away = dots.map(({ time, value }) => Math.hypot(x(time) - spot.x, y(value) - spot.y))
        return away.indexOf(Math.min(...away))
      }}
    >
      {(box) => {
        const { x, y } = placed(box)
        const size = dots.length > crowd ? 3 : 4
        const skip = Math.ceil((marks.length * spacing) / box.width)
        return (
          <>
            <line
              x1={inset}
              x2={box.width - inset}
              y1={y(usual)}
              y2={y(usual)}
              className="dotted-line stroke-ink opacity-60"
            />
            {dots.map(({ key, time, value, hue }, index) => (
              <circle
                key={key}
                cx={x(time)}
                cy={y(value)}
                r={at === index ? size + 1.5 : size}
                fill={tone(hue)}
                opacity={at == null || at === index ? 1 : 0.4}
                strokeWidth={1}
                className="stroke-surface"
              />
            ))}
            {marks
              .filter((_, index) => index % skip === 0)
              .map((time) => (
                <text
                  key={time}
                  x={x(time)}
                  y={box.height - 7}
                  textAnchor={x(time) < edge ? 'start' : 'middle'}
                  className="fill-faint text-mark"
                >
                  {monthShort(time)}
                </text>
              ))}
            {scale && crest && box.height >= named && (
              <text
                x={Math.max(edge, Math.min(box.width - edge, x(crest.time)))}
                y={y(crest.value) - 10}
                textAnchor="middle"
                className="fill-faint text-mark"
              >
                {scale(crest.value, crest.value / 40)}
              </text>
            )}
          </>
        )
      }}
    </Plot>
  )
}
