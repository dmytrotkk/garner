import type { MoneyFormat } from '../../core/format.ts'
import { Glyph } from '../glyph.tsx'
import type { Hue } from '../hues.ts'
import { ink, tint } from './layer.ts'
import { type Box, Plot, type Pointed } from './plot.tsx'

const inset = 6
const corner = 6
const gap = 4
const header = 18
const pad = 5
const glyphSize = 14
const size = 11
const badge = 14
const named = 46
const faded = 0.4
const roomy = 60
const line = 15

type Mark = { name: string; hue: Hue; glyph: Glyph | null; count: number; value: number }

type Cell = { key: string; label: string; mark: Mark | null }

type Props = Pointed<number> & {
  label: string
  columns: number
  heads?: readonly string[] | undefined
  before?: number | undefined
  cells: readonly Cell[]
  tell?: ((value: number, format?: MoneyFormat) => string) | undefined
}

const wide = (text: string) =>
  [...text].reduce(
    (sum, each) => sum + (/[.,]/.test(each) ? 0.3 : /[a-z ]/.test(each) ? 0.54 : 0.64),
    0,
  ) * size

const cut = (text: string, room: number) => {
  const starts = [...text].map((_, at, all) =>
    all
      .slice(0, at + 1)
      .join('')
      .trimEnd(),
  )
  const kept = starts.findLast((start) => wide(`${start}…`) <= room) ?? ''
  return wide(text) <= room ? text : `${kept}…`
}

export function Calendar(props: Props) {
  const { label, columns, heads = [], before = 0, cells, tell, at, onAt, link } = props
  const rows = Math.ceil((before + cells.length) / columns)
  const top = heads.length ? header : 0
  const gridOf = ({ width, height }: Box) => ({
    across: (width - inset * 2 + gap) / columns,
    down: (height - top - inset + gap) / rows,
  })
  return (
    <Plot<number>
      label={label}
      at={at}
      onAt={onAt}
      link={link}
      find={({ x, y }, box) => {
        const { across, down } = gridOf(box)
        const [column, row] = [Math.floor((x - inset) / across), Math.floor((y - top) / down)]
        const index = row * columns + column - before
        return column >= 0 && column < columns && row >= 0 && cells[index]?.mark ? index : null
      }}
    >
      {(box) => {
        const { across, down } = gridOf(box)
        const [width, height] = [across - gap, down - gap]
        return (
          <>
            {heads.map((name, column) => (
              <text
                key={name}
                x={inset + column * across + pad}
                y={header - 7}
                className="fill-faint text-mark"
              >
                {name}
              </text>
            ))}
            {cells.map(({ key, label, mark }, index) => {
              const place = index + before
              const x = inset + (place % columns) * across
              const y = top + Math.floor(place / columns) * down
              const right = x + width - pad
              const more = mark && mark.count > 1 ? badge : 0
              const room = width - pad * 2
              const full = (mark && tell?.(mark.value)) ?? ''
              const short = (mark && tell?.(mark.value, 'compact')) ?? ''
              const amount =
                wide(full) + more <= room ? full : wide(short) <= width - pad ? short : ''
              return (
                <g
                  key={key}
                  opacity={at == null || at === index ? 1 : faded}
                  fill={mark ? ink(mark.hue) : 'var(--color-faint)'}
                  className="text-mark transition"
                >
                  <rect
                    x={x}
                    y={y}
                    width={width}
                    height={height}
                    rx={corner}
                    fill={mark ? tint(mark.hue) : 'var(--color-fill)'}
                    opacity={mark ? 1 : 0.6}
                  />
                  <text x={x + pad} y={y + 14}>
                    {label}
                  </text>
                  {mark?.glyph && width >= named && (
                    <svg
                      aria-hidden="true"
                      x={right - glyphSize}
                      y={y + pad}
                      width={glyphSize}
                      height={glyphSize}
                      viewBox="0 0 16 16"
                      color={ink(mark.hue)}
                    >
                      <Glyph glyph={mark.glyph} />
                    </svg>
                  )}
                  {mark && height >= roomy && (
                    <text x={x + pad} y={y + height - pad - line} className="text-caption">
                      {cut(mark.name, room)}
                    </text>
                  )}
                  {mark && (
                    <text x={x + pad} y={y + height - pad} className="font-medium text-caption">
                      {amount}
                    </text>
                  )}
                  {mark && more > 0 && wide(amount) + more <= room && (
                    <text x={right} y={y + height - pad} textAnchor="end">
                      +{mark.count - 1}
                    </text>
                  )}
                </g>
              )
            })}
          </>
        )
      }}
    </Plot>
  )
}
