import { type ReactNode, useId } from 'react'
import { color } from '../ui/hues.ts'
import { mark } from '../ui/logo.tsx'
import { markOf } from '../ui/marks.ts'
import { root } from './-data.ts'

const width = 360
const columns = 42
const cell = width / 46
const pad = 2 * cell
const line = 20
const first = 7.2
const title = 'Transfer between own accounts'

const tear = [
  [0, 3],
  [4, 1],
  [8, 4],
  [12, 0.5],
  [17, 3.5],
  [21, 1.5],
  [26, 5],
  [30, 1],
  [35, 4],
  [39, 0],
  [44, 3],
  [48, 1.5],
  [53, 4.5],
  [57, 1],
] as const

const corner = 14
const depth = 4.5

const edge = Array.from({ length: 6 }, (_, i) =>
  tear.map(([x, y]) => [i * 60 + x, y * 1.5] as const),
)
  .flat()
  .filter(([x]) => x > corner && x < width - corner)

const outline = (height: number) => {
  const end = height - depth
  const top = edge.map((point) => point.join(' ')).join(' ')
  const bottom = [...edge]
    .reverse()
    .map(([x, y]) => `${x} ${height - y}`)
    .join(' ')
  return `M0 ${depth + corner}Q0 ${depth} ${corner} ${depth}L${top} ${width - corner} ${depth}Q${width} ${depth} ${width} ${depth + corner}L${width} ${end - corner}Q${width} ${end} ${width - corner} ${end}L${bottom} ${corner} ${end}Q0 ${end} 0 ${end - corner}Z`
}

type Item = readonly [label: string, value: string] | '-' | '=' | ''
export type Print = { items: readonly Item[]; total: readonly [label: string, amount: string] }
type Bar = { x: number; y: number; w: number; h: number }

const words = (text: string, col: number, top: number, tall = false): Bar[] =>
  [...text.matchAll(/\S+/g)].map((word) => {
    const x = pad + (col + word.index) * cell
    const w = word[0].length * cell
    if (word[0] === '##') return { x, y: top * line + 2, w, h: 16 }
    return tall ? { x, y: top * line - 9, w, h: 19 } : { x, y: top * line + 7, w, h: 7.5 }
  })

const sides = ([label, value]: readonly [string, string], top: number, tall = false) => [
  ...words(label, 0, top, tall),
  ...words(value, columns - value.length, top, tall),
]

const named = (items: readonly Item[]) =>
  items.filter(
    (item): item is readonly [string, string] => typeof item !== 'string' && item[0] !== '',
  )

function layout({ items, total }: Print) {
  const top = first + items.length + 1
  const cut = items.indexOf('-')
  return {
    items,
    top,
    sum: total,
    height: (top + 4) * line,
    outline: outline((top + 4) * line),
    text: [
      ...words(title, (columns - title.length) / 2, 4.8),
      ...items.flatMap((item, i) => (typeof item === 'string' ? [] : sides(item, first + i))),
    ],
    rules: items.flatMap((item, i) =>
      item === '-' || item === '='
        ? [{ y: (first + i) * line + line / 2, double: item === '=' }]
        : [],
    ),
    total: sides(total, top, true),
    head: named(items.slice(0, cut)),
    tail: named(items.slice(cut)),
  }
}

type Laid = ReturnType<typeof layout>

const banner = 4 * line

const sentence = ([label, value]: readonly [string, string], y: number, h: number): Bar => ({
  x: pad,
  y,
  w: (label.length + 1 + value.length) * cell,
  h,
})

function sketch(slip: Laid, weight: number) {
  const total = slip.total.map((bar) => {
    const h = Math.max(bar.h, 1.5 * weight)
    return { ...bar, y: bar.y + bar.h - h, h }
  })
  const floor = Math.min(...total.map((bar) => bar.y))
  const slots = Math.floor((floor - banner - weight) / (2 * weight))
  const head = slip.head.slice(0, Math.max(0, slots))
  const tail = slip.tail.slice(0, Math.max(0, slots - head.length - 1))
  const start = floor - 2 * tail.length * weight
  const lines = [
    ...head.map((pair, i) => sentence(pair, banner + weight * (1 + 2 * i), weight)),
    ...tail.map((pair, i) => sentence(pair, start + 2 * i * weight, weight)),
  ]
  return { lines, total }
}

const dash = `${cell * 0.6} ${cell * 0.4}`

const detail = 64

const print = 160

function Seal() {
  return (
    <svg
      x={121}
      y={48}
      width={24}
      height={24}
      viewBox={mark.viewBox}
      aria-hidden="true"
      className="fill-surface"
    >
      <path d={mark.d} />
    </svg>
  )
}

function Sketch({ slip, size }: { slip: Laid; size: Size }) {
  const { lines, total } = sketch(slip, 100 / (size * scale))
  return (
    <>
      <g className="opacity-50">
        {lines.map(({ x, y, w, h }) => (
          <rect key={y} x={x} y={y} width={w} height={h} />
        ))}
      </g>
      <g className="opacity-80">
        {total.map(({ x, y, w, h }) => (
          <rect key={x} x={x} y={y} width={w} height={h} rx={1.5} />
        ))}
      </g>
    </>
  )
}

function Bars({ slip }: { slip: Laid }) {
  return (
    <>
      <Seal />
      <rect x={155} y={53} width={84} height={14} className="fill-surface" />
      <g className="opacity-40">
        {slip.text.map(({ x, y, w, h }) => (
          <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} rx={1.5} />
        ))}
        {slip.rules.flatMap(({ y, double }) =>
          (double ? [y - 2.5, y + 2.5] : [y]).map((at) => (
            <line
              key={at}
              x1={double ? pad + 30 * cell : pad}
              x2={width - pad}
              y1={at}
              y2={at}
              strokeWidth={1.5}
              strokeDasharray={dash}
              className="stroke-current"
            />
          )),
        )}
      </g>
      <g className="opacity-80">
        {slip.total.map(({ x, y, w, h }) => (
          <rect key={x} x={x} y={y} width={w} height={h} rx={1.5} />
        ))}
      </g>
    </>
  )
}

function Row({ item, y }: { item: Item; y: number }) {
  if (item === '') return null
  if (item === '-' || item === '=')
    return (
      <text x={width - pad} y={y} textAnchor="end" dominantBaseline="central">
        {item.repeat(item === '-' ? columns : 12)}
      </text>
    )
  const [label, value] = item
  const name = value.replace(/^## /, '')
  const glyph = name === value ? undefined : markOf(name)
  return (
    <>
      {label && (
        <text x={pad} y={y} dominantBaseline="central">
          {label}
        </text>
      )}
      <text x={width - pad} y={y} textAnchor="end" dominantBaseline="central">
        {name}
      </text>
      {glyph && (
        <svg
          x={width - pad - name.length * cell - 24}
          y={y - 8}
          width={16}
          height={16}
          viewBox={glyph.viewBox}
          aria-hidden="true"
        >
          <path d={glyph.d} />
        </svg>
      )}
    </>
  )
}

function Printed({ slip }: { slip: Laid }) {
  const [label, amount] = slip.sum
  return (
    <g className="paper-mono">
      <Seal />
      <text
        x={155}
        y={3 * line}
        dominantBaseline="central"
        className="paper-serif paper-double fill-surface"
      >
        Garner
      </text>
      <text x={width / 2} y={4.8 * line + line / 2} textAnchor="middle" dominantBaseline="central">
        {title}
      </text>
      {slip.items.map((item, i) => {
        const y = (first + i) * line + line / 2
        return <Row key={y} item={item} y={y} />
      })}
      <g transform={`translate(0 ${slip.top * line}) scale(1 2)`} fontWeight={700}>
        <text x={pad} dominantBaseline="central">
          {label}
        </text>
        <text x={width - pad} textAnchor="end" dominantBaseline="central">
          {amount}
        </text>
      </g>
    </g>
  )
}

function Paper({ slip, size }: { slip: Laid; size: Size }) {
  return (
    <>
      <path d={slip.outline} className="paper-edge fill-none" />
      <path d={slip.outline} className="paper-rim fill-paper" />
      <g className="paper-ink fill-current">
        <rect x={pad} y={2 * line} width={width - 2 * pad} height={2 * line} />
        {size >= print && <Printed slip={slip} />}
        {size >= detail && size < print && <Bars slip={slip} />}
        {size < detail && <Sketch slip={slip} size={size} />}
      </g>
    </>
  )
}

const scale = 0.16

export const sizes = [16, 24, 44, 96, 160, 240, 320] as const

type Size = (typeof sizes)[number]

const boxes: Record<Size, string> = {
  16: 'size-4',
  24: 'size-6',
  44: 'size-11',
  96: 'size-24',
  160: 'size-40',
  240: 'size-60',
  320: 'size-80',
}

const slots = [
  { side: 'left', x: 43, y: 53, turn: -11 },
  { side: 'right', x: 58, y: 46, turn: 9 },
  { side: 'top', x: 49, y: 50, turn: -3 },
] as const

type PileProps = { size: Size; slips: readonly ReactNode[] }

function Pile({ size, slips }: PileProps) {
  const shadow = useId()
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-small={size < detail || undefined}
      className={`pile overflow-visible ${boxes[size]}`}
    >
      <filter id={shadow} x="-25%" y="-20%" width="150%" height="150%">
        <feDropShadow dx={0} dy={0.3} stdDeviation={0.3} className="paper-cast" />
        <feDropShadow dx={0} dy={2} stdDeviation={2.5} floodOpacity={0.6} className="paper-cast" />
      </filter>
      {slots.slice(-slips.length).map(({ side, x, y, turn }, index) => (
        <g key={side} filter={`url(#${shadow})`} transform={`translate(${x} ${y})`}>
          <g data-slip={side}>
            <g transform={`rotate(${turn})`}>{slips[index]}</g>
          </g>
        </g>
      ))}
    </svg>
  )
}

const receipt = (slip: Laid, size: Size) => (
  <g transform={`scale(${scale}) translate(${-width / 2} ${-slip.height / 2})`}>
    <Paper slip={slip} size={size} />
  </g>
)

type ReceiptStackProps = { size: Size; slips: readonly Print[] }

export function ReceiptStack({ size, slips }: ReceiptStackProps) {
  const { privacy } = root.useLoaderData()
  const drawn = privacy && size >= print ? 96 : size
  return <Pile size={size} slips={slips.map((slip) => receipt(layout(slip), drawn))} />
}

const lines = [13, 17, 11, 15, 12, 16, 10]

function Sheet({ bank, month }: { bank: string; month: string }) {
  const glyph = markOf(bank)
  return (
    <>
      <rect x={-23} y={-31} width={46} height={62} rx={2} className="paper-edge fill-none" />
      <rect x={-23} y={-31} width={46} height={62} rx={2} className="paper-rim fill-paper" />
      <g className="paper-ink fill-current">
        {glyph && (
          <svg x={-19} y={-27.5} width={7} height={7} viewBox={glyph.viewBox} aria-hidden="true">
            <path d={glyph.d} />
          </svg>
        )}
        <text
          x={19}
          y={-24}
          fontSize={5}
          textAnchor="end"
          dominantBaseline="central"
          className="paper-serif"
        >
          {month}
        </text>
        <rect x={-19} y={-18} width={38} height={0.5} className="opacity-50" />
        {lines.map((width, index) => (
          <g key={width} className="opacity-40">
            <rect x={-19} y={-14 + index * 4.4} width={width} height={1.7} rx={0.85} />
            <rect
              x={19 - width / 2}
              y={-14 + index * 4.4}
              width={width / 2}
              height={1.7}
              rx={0.85}
            />
          </g>
        ))}
        <rect x={-19} y={18} width={38} height={0.5} className="opacity-50" />
        <rect x={-19} y={21.5} width={10} height={2.6} rx={1.3} className="opacity-80" />
      </g>
      <circle
        cx={12}
        cy={21}
        r={8}
        fill="none"
        stroke={color('blue')}
        strokeWidth={0.9}
        strokeDasharray="1.8 1.6"
      />
    </>
  )
}

type StatementPileProps = { size: Size; bank: string; months: readonly [string, string, string] }

export function StatementPile({ size, bank, months: [last, middle, first] }: StatementPileProps) {
  return (
    <Pile
      size={size}
      slips={[
        <Sheet key="last" bank={bank} month={last} />,
        <Sheet key="middle" bank={bank} month={middle} />,
        <Sheet key="first" bank={bank} month={first} />,
      ]}
    />
  )
}
