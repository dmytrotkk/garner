import { useId } from 'react'
import { monthShort } from '../../core/format.ts'
import { ink, type Layer, named, over, sumAt, tint, tone } from './layer.ts'
import { Plot, type Pointed } from './plot.tsx'

const inset = 6
const corner = 6
const gap = 4
const seam = 2
const narrow = 26
const lift = 22
const edge = 20

type Props = Pointed<number> & {
  label: string
  times: readonly number[]
  layers: readonly Layer[]
  split?: boolean | undefined
  usual?: number | undefined
  running?: boolean | undefined
  scale?: ((value: number, step: number) => string) | undefined
}

export function Columns(props: Props) {
  const { label, times, layers, split, usual = 0, running, scale, at, onAt, link } = props
  const id = useId()
  const columns = times.map((time, index) => {
    const own = layers.toReversed().filter(({ values }) => (values[index] ?? 0) > 0)
    return { time, index, own, top: sumAt(own, index), dim: at != null && at !== index }
  })
  const high = Math.max(...columns.map(({ top }) => top), usual)
  const crest = columns.find(({ top }) => top === high)
  if (!high) return null
  return (
    <Plot<number>
      label={label}
      at={at}
      onAt={onAt}
      link={link}
      {...(onAt && {
        find: ({ x }, { width }) => {
          const place = ((x - inset) / (width - inset * 2)) * times.length
          return Math.max(0, Math.min(times.length - 1, Math.floor(place)))
        },
      })}
    >
      {({ width, height }) => {
        const tall = height >= named
        const top = tall ? 20 : 4
        const floor = height - inset
        const melt = (floor - top) / 50
        const reach = melt * 3
        const band = (width - inset * 2 + gap) / times.length
        const wide = band - gap
        const left = (index: number) => inset + band * index
        const y = (value: number) => floor - (value / high) * (floor - top)
        const body = (value: number) => {
          const size = Math.max(seam, floor - y(value))
          return { y: floor - size, width: wide, height: size, rx: Math.min(corner, size / 2) }
        }
        return (
          <>
            <defs>
              <filter
                id={`${id}melt`}
                filterUnits="userSpaceOnUse"
                x={0}
                y={-reach}
                width={width}
                height={height + reach * 2}
              >
                <feGaussianBlur stdDeviation={`0 ${melt}`} />
              </filter>
              <mask
                id={`${id}columns`}
                maskUnits="userSpaceOnUse"
                x={0}
                y={0}
                width={width}
                height={height}
              >
                {columns.map(
                  ({ time, index, own, top, dim }) =>
                    top > 0 && (
                      <g key={time} opacity={dim ? 0.4 : 1}>
                        <rect x={left(index)} {...body(top)} fill="white" />
                        {split &&
                          own.slice(1).map(({ key }, place) => {
                            const from = y(sumAt(own.slice(0, place + 1), index))
                            const to = y(sumAt(own.slice(0, place + 2), index))
                            return (
                              from - to >= seam * 2 && (
                                <rect
                                  key={key}
                                  x={left(index)}
                                  y={from - seam}
                                  width={wide}
                                  height={seam}
                                />
                              )
                            )
                          })}
                      </g>
                    ),
                )}
              </mask>
            </defs>
            {running && usual > (columns.at(-1)?.top ?? 0) && (
              <rect x={left(times.length - 1)} {...body(usual)} className="fill-fill opacity-60" />
            )}
            <g mask={`url(#${id}columns)`}>
              <g filter={split ? undefined : `url(#${id}melt)`}>
                {columns.map(({ time, index, own }) =>
                  own.map((layer, place) => {
                    const level = (count: number) => y(sumAt(own.slice(0, count), index))
                    const from = place === own.length - 1 ? -height : level(place + 1)
                    const to = place ? level(place) : height * 2
                    return (
                      <rect
                        key={`${time} ${layer.key}`}
                        x={left(index) - gap / 2}
                        y={from}
                        width={band}
                        height={to - from}
                        fill={(layer.pale ? tint : tone)(layer.hue)}
                      />
                    )
                  }),
                )}
              </g>
            </g>
            {usual > 0 && (
              <line
                x1={inset}
                x2={width - inset}
                y1={y(usual)}
                y2={y(usual)}
                strokeWidth={1.8}
                strokeDasharray="0.01 4.5"
                strokeLinecap="round"
                className="stroke-ink opacity-60"
              />
            )}
            {columns.map(({ time, index, own, top, dim }) => {
              const level = (count: number) => y(sumAt(own.slice(0, count), index))
              const seat = own.findIndex((_, place) =>
                split
                  ? level(place) - level(place + 1) >= lift
                  : floor - level(place + 1) >= lift / 2,
              )
              const low = seat < 0 || floor - y(top) < lift
              const { hue, pale }: Pick<Layer, 'hue' | 'pale'> = own[seat] ?? { hue: 'gray' }
              const raised = running && index === times.length - 1
              return (
                <text
                  key={time}
                  x={left(index) + wide / 2}
                  y={low ? y(top) - 6 : level(split ? seat : 0) - 8}
                  textAnchor="middle"
                  fill={low ? 'var(--color-dim)' : (pale ? ink : over)(hue)}
                  opacity={dim ? 0.5 : 1}
                  paintOrder="stroke"
                  strokeWidth={low && !raised ? 3 : 0}
                  className="stroke-surface text-mark"
                >
                  {wide < narrow ? monthShort(time).slice(0, 1) : monthShort(time)}
                </text>
              )
            })}
            {tall && scale && crest && (
              <text
                x={Math.max(edge, Math.min(width - edge, left(crest.index) + wide / 2))}
                y={top - 8}
                textAnchor="middle"
                className="fill-faint text-mark"
              >
                {scale(high, high / 40)}
              </text>
            )}
          </>
        )
      }}
    </Plot>
  )
}
