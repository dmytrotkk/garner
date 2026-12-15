import { useId } from 'react'
import { dayMonth, monthShort } from '../../core/format.ts'
import type { Hue } from '../hues.ts'
import { ink, type Layer, named, sumAt, tint, tone } from './layer.ts'
import { Plot, type Pointed, type Spot } from './plot.tsx'

type Base = 'zero' | 'low'

const apart = 4
const calm = 0.04
const inset = { mark: 18, peak: 36 }

function curve(spots: readonly Spot[], start = 'M') {
  const slopes = spots.slice(1).map(({ x, y }, index) => {
    const from = spots[index] ?? { x: 0, y: 0 }
    return (y - from.y) / (x - from.x || 1)
  })
  const lean = (index: number) => {
    const [a, b] = [slopes[index - 1], slopes[index]]
    return a === undefined || b === undefined
      ? (a ?? b ?? 0)
      : (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 4)
  }
  return spots
    .map(({ x, y }, index) => {
      const from = spots[index - 1]
      if (!from) return `${start}${x.toFixed(1)},${y.toFixed(1)}`
      const third = (x - from.x) / 3
      return `C${[
        from.x + third,
        from.y + lean(index - 1) * third,
        x - third,
        y - lean(index) * third,
        x,
        y,
      ]
        .map((each) => each.toFixed(1))
        .join(',')}`
    })
    .join('')
}

function rangeOf(values: readonly number[], base: Base) {
  const [least, most] = [Math.min(...values), Math.max(...values)]
  const slack = Math.max(0, most * calm - (most - least)) / 2
  return base === 'zero'
    ? { low: Math.min(0, least), high: Math.max(0, most) }
    : { low: least - slack, high: most + slack }
}

const steps = [1, 2, 3, 6, 12, 24, 60, 120]

function marksOf(times: readonly number[]) {
  const starts = times.filter((time) => new Date(time).getUTCDate() === 1)
  if (starts.length < 2) {
    const step = Math.ceil(times.length / 4)
    return times
      .filter((_, index) => index % step === Math.floor(step / 2))
      .map((time) => ({ time, label: dayMonth(time) }))
  }
  const step = steps.find((size) => starts.length / size <= 5) ?? 120
  return starts.flatMap((time) => {
    const [year, month] = [new Date(time).getUTCFullYear(), new Date(time).getUTCMonth()]
    return (year * 12 + month) % step ? [] : [{ time, label: month ? monthShort(time) : `${year}` }]
  })
}

type SparkProps = { label: string; hue: Hue; values: readonly number[] }

export function Spark({ label, hue, values }: SparkProps) {
  const id = useId()
  const { low, high } = rangeOf(values, 'low')
  return (
    <Plot label={label} frame="spark">
      {({ width, height }) => {
        const line = curve(
          values.map((value, index) => ({
            x: (index / Math.max(1, values.length - 1)) * width,
            y: height - 4 - ((value - low) / (high - low || 1)) * (height - 6),
          })),
        )
        return (
          <>
            <linearGradient id={id} x1={0} x2={0} y1={0} y2={1}>
              <stop offset={0} stopColor={tint(hue)} />
              <stop offset={1} stopColor={tint(hue)} stopOpacity={0} />
            </linearGradient>
            <path d={`${line}V${height}H0Z`} fill={`url(#${id})`} />
            <path d={line} fill="none" stroke={tone(hue)} strokeWidth={1.5} strokeLinecap="round" />
          </>
        )
      }}
    </Plot>
  )
}

type Props = Pointed<number> & {
  label: string
  times: readonly number[]
  layers: readonly Layer[]
  usual?: readonly number[] | undefined
  ahead?: readonly number[] | undefined
  base?: Base
  scale?: ((value: number, step: number) => string) | undefined
}

export function Trend(props: Props) {
  const {
    label,
    times,
    layers,
    usual = [],
    ahead = [],
    base = 'zero',
    scale,
    at,
    onAt,
    link,
  } = props
  const id = useId()
  const sorted = layers.toReversed()
  const tops = sorted.map((_, place) =>
    (sorted[0]?.values ?? []).map((_, index) => sumAt(sorted.slice(0, place + 1), index)),
  )
  const values = tops.at(-1) ?? []
  const { low, high } = rangeOf([...values, ...usual, ...ahead], base)
  const today = values.length - 1
  const crest = values.indexOf(Math.max(...values))
  const stepOf = (width: number) => Math.max(1, Math.ceil(times.length / (width / apart)))
  const [first, last] = [sorted[0], sorted.at(-1)]
  const start = times[0] ?? 0
  const length = (times.at(-1) ?? 0) - start
  if (!first || !last || !length) return null
  return (
    <Plot<number>
      label={label}
      at={at}
      onAt={onAt}
      link={link}
      {...(onAt && {
        find: ({ x }, { width }) => {
          const time = start + (x / width) * length
          const next = times.findIndex((each) => each >= time)
          const near = time - (times[next - 1] ?? -Infinity) < (times[next] ?? 0) - time
          const index = Math.max(0, Math.min(today, next < 0 ? today : near ? next - 1 : next))
          const step = stepOf(width)
          return Math.max(0, today - Math.round((today - index) / step) * step)
        },
      })}
    >
      {({ width, height }) => {
        const tall = height >= named
        const ground = height - (tall ? 30 : 12)
        const top = tall ? 20 : 6
        const along = (time: number) => ((time - start) / length) * width
        const x = (index: number) => along(times[index] ?? start)
        const y = (value: number) => ground - ((value - low) / (high - low || 1)) * (ground - top)
        const step = stepOf(width)
        const kept = values.flatMap((_, index) =>
          index === 0 || index === crest || (today - index) % step === 0 ? [index] : [],
        )
        const through = (line: readonly number[]) =>
          kept.map((index) => ({ x: x(index), y: y(line[index] ?? 0) }))
        const line = curve(through(values))
        const expected = usual.map((value, index) => ({ x: x(index), y: y(value) }))
        const coming = [values[today] ?? 0, ...ahead].map((value, index) => ({
          x: x(today + index),
          y: y(value),
        }))
        const [dotted, beyond] = ahead.length ? [coming, coming] : [expected, expected.slice(today)]
        const now = at ?? today
        const spot = { x: x(now), y: y(values[now] ?? 0) }
        const peak = y(values[crest] ?? 0)
        const inner = times.filter(
          (time) => along(time) >= inset.mark && along(time) <= width - inset.mark,
        )
        return (
          <>
            <defs>
              <clipPath id={`${id}area`}>
                <path d={`${line}V${height}H0Z`} />
              </clipPath>
              <filter id={`${id}melt`} x="0" y="0" width="100%" height="100%">
                <feGaussianBlur stdDeviation={(ground - top) / 14} />
              </filter>
            </defs>
            <g clipPath={`url(#${id}area)`}>
              <g filter={sorted.length > 1 ? `url(#${id}melt)` : undefined}>
                <rect
                  x={-width}
                  y={-height}
                  width={width * 3}
                  height={height * 3}
                  fill={tint(last.hue)}
                />
                {sorted
                  .slice(0, -1)
                  .toReversed()
                  .map(({ key, hue }, index) => (
                    <path
                      key={key}
                      d={`M${-width},${height * 2}${curve(through(tops[sorted.length - 2 - index] ?? []), 'L')}H${width * 2}V${height * 2}Z`}
                      fill={tint(hue)}
                    />
                  ))}
              </g>
            </g>
            {tall &&
              marksOf(inner).map(({ time, label }) => (
                <text
                  key={time}
                  x={along(time)}
                  y={height - 12}
                  textAnchor="middle"
                  fill={ink(first.hue)}
                  className="text-mark"
                >
                  {label}
                </text>
              ))}
            {low < 0 && (
              <line x2={width} y1={y(0)} y2={y(0)} stroke={ink(first.hue)} strokeDasharray="1 4" />
            )}
            {dotted.length > 0 && (
              <>
                <path
                  d={`${curve(beyond)}V${height}H${x(today)}Z`}
                  className="fill-fill opacity-60"
                />
                <path
                  d={curve(dotted)}
                  fill="none"
                  strokeWidth={1.8}
                  strokeDasharray="0.01 4.5"
                  strokeLinecap="round"
                  className="stroke-faint"
                />
              </>
            )}
            <path
              d={line}
              fill="none"
              stroke={ink(last.hue)}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {tall && scale && crest < today && (
              <text
                x={Math.max(inset.peak, Math.min(width - inset.peak, x(crest)))}
                y={peak - 8}
                textAnchor="middle"
                className="fill-faint text-mark"
              >
                {scale(values[crest] ?? 0, (high - low) / 40)}
              </text>
            )}
            {at !== null && at !== undefined && (
              <line
                x1={spot.x}
                x2={spot.x}
                y1={spot.y}
                y2={height}
                stroke={ink(last.hue)}
                strokeOpacity={0.5}
              />
            )}
            {(at != null || today < times.length - 1) && (
              <circle
                cx={spot.x}
                cy={spot.y}
                r={4}
                fill={ink(last.hue)}
                strokeWidth={2}
                className="stroke-surface"
              />
            )}
          </>
        )
      }}
    </Plot>
  )
}
