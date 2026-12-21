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

export type Coverage = 'full' | 'part' | 'none'

const stretchesOf = (cover: readonly Coverage[], state: Coverage) =>
  cover.flatMap((each, index) => {
    if (each !== state || cover[index - 1] === state) return []
    const end = cover.findIndex((other, at) => at > index && other !== state)
    return [{ from: Math.max(0, index - 1), to: (end < 0 ? cover.length : end) - 1 }]
  })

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
  cover?: readonly Coverage[] | undefined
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
    cover = [],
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
  const part = stretchesOf(cover, 'part')
  const none = stretchesOf(cover, 'none')
  const edges = new Set([...part, ...none].flatMap(({ from, to }) => [from, to]))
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
        const melt = (ground - top) / 14
        const reach = melt * 3
        const along = (time: number) => ((time - start) / length) * width
        const x = (index: number) => along(times[index] ?? start)
        const y = (value: number) => ground - ((value - low) / (high - low || 1)) * (ground - top)
        const step = stepOf(width)
        const kept = values.flatMap((_, index) =>
          index === 0 || index === crest || edges.has(index) || (today - index) % step === 0
            ? [index]
            : [],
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
        const cutOf = (stretches: typeof part) =>
          stretches
            .map(({ from, to }) => `M${x(from)},${-height}H${x(to)}V${height * 2}H${x(from)}Z`)
            .join('')
        const [partly, bare] = [cutOf(part), cutOf(none)]
        const cut = partly + bare
        const inner = times.filter(
          (time) => along(time) >= inset.mark && along(time) <= width - inset.mark,
        )
        return (
          <>
            <defs>
              <clipPath id={`${id}area`}>
                <path d={`${line}V${height}H0Z`} />
              </clipPath>
              <clipPath id={`${id}known`}>
                <path
                  d={`M${-width},${-height}H${width * 2}V${height * 2}H${-width}Z${cut}`}
                  clipRule="evenodd"
                />
              </clipPath>
              <clipPath id={`${id}part`}>
                <path d={partly} />
              </clipPath>
              <clipPath id={`${id}none`}>
                <path d={bare} />
              </clipPath>
              <filter
                id={`${id}melt`}
                filterUnits="userSpaceOnUse"
                x={-reach}
                y={-reach}
                width={width + reach * 2}
                height={height + reach * 2}
              >
                <feGaussianBlur stdDeviation={melt} />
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
              {cut && <path d={cut} className="fill-surface opacity-60" />}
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
              clipPath={cut ? `url(#${id}known)` : undefined}
            />
            {partly && (
              <path
                d={line}
                fill="none"
                stroke={ink(last.hue)}
                strokeWidth={1.5}
                strokeDasharray="3 4"
                strokeLinecap="round"
                clipPath={`url(#${id}part)`}
              />
            )}
            {bare && (
              <path
                d={line}
                fill="none"
                stroke={ink(last.hue)}
                strokeWidth={1.8}
                strokeDasharray="0.01 4.5"
                strokeLinecap="round"
                clipPath={`url(#${id}none)`}
              />
            )}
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
