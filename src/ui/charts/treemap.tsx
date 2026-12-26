import { Link, type LinkProps } from '@tanstack/react-router'
import { percent } from '../../core/format.ts'
import { Glyph } from '../glyph.tsx'
import type { Hue } from '../hues.ts'
import { ink, over, sumOf, tint, tone } from './layer.ts'
import { type Box, Plot } from './plot.tsx'

export type Block = {
  key: string
  name: string
  hue: Hue
  value: number
  link: LinkProps
  glyph?: Glyph | null | undefined
  strong?: boolean
}

type Sized = Block & { weight: number }

type Area = { x: number; y: number; width: number; height: number }

const inset = 6
const corner = 6
const gap = 4
const most = 12
const least = 10
const aspects = [2.5, 1.5]
const small = 11
const large = 13

const weightOf = (blocks: readonly Sized[]) => blocks.reduce((sum, { weight }) => sum + weight, 0)

const wide = (text: string, size: number) =>
  [...text].reduce((sum, each) => sum + (/[a-z., ]/.test(each) ? 0.56 : 0.7), 0) * size

const fits = (text: string, width: number, size = small) => wide(text, size) + 14 <= width

const isNamed = ({ name, width, height }: Block & Area) => fits(name, width) && height >= 20

const toldOf = (cells: readonly (Block & Area)[]) =>
  cells.some((cell) => cell.key === 'other' && !isNamed(cell))
    ? 0
    : sumOf(cells.filter((cell) => cell.key !== 'other' && isNamed(cell)))

function fold(blocks: readonly Block[], count: number, rest: LinkProps): readonly Block[] {
  const shown = blocks.filter(({ strong }, index) => strong || index < count)
  const tail = blocks.filter((block) => !shown.includes(block))
  if (tail.length < 2) return blocks
  const other = {
    key: 'other',
    name: 'Other',
    hue: 'gray',
    value: sumOf(tail),
    link: rest,
  } as const
  return [...shown, other]
}

function place(blocks: readonly Sized[], area: Area): readonly (Sized & Area)[] {
  if (!blocks.length) return []
  const along = area.width >= area.height
  const [long, short] = along ? [area.width, area.height] : [area.height, area.width]
  const deepOf = (row: readonly Sized[]) => (weightOf(row) / weightOf(blocks)) * long
  const worst = (row: readonly Sized[]) =>
    Math.max(
      ...row.map(({ weight }) => {
        const ratio = ((weight / weightOf(row)) * short) / deepOf(row)
        return Math.max(ratio, 1 / ratio)
      }),
    )
  let count = 1
  while (
    count < blocks.length &&
    worst(blocks.slice(0, count + 1)) <= worst(blocks.slice(0, count))
  )
    count++
  const row = blocks.slice(0, count)
  const deep = deepOf(row)
  const { x, y, width, height } = area
  return [
    ...row.map((block, index) => {
      const start = (weightOf(row.slice(0, index)) / weightOf(row)) * short
      const span = (block.weight / weightOf(row)) * short
      return along
        ? { ...block, x, y: y + start, width: deep, height: span }
        : { ...block, x: x + start, y, width: span, height: deep }
    }),
    ...place(
      blocks.slice(count),
      along
        ? { x: x + deep, y, width: width - deep, height }
        : { x, y: y + deep, width, height: height - deep },
    ),
  ]
}

function arrange(blocks: readonly Block[], rest: LinkProps, { width, height }: Box) {
  const sorted = blocks.filter(({ value }) => value > 0).toSorted((a, b) => b.value - a.value)
  const [across, down] = [width - inset * 2 + gap, height - inset + gap]
  const floor = (least / Math.max(across, down)) * sumOf(sorted)
  const clear = sorted.filter(({ value }) => value >= floor).length
  const counts = Math.min(Math.max(clear, 1), most)
  const folds = Array.from({ length: counts }, (_, index) =>
    fold(sorted, counts - index, rest).map((block) => ({
      ...block,
      weight: Math.max(block.value, floor),
    })),
  )
  return aspects
    .flatMap((aspect) =>
      folds.map((list) =>
        place(list, { x: 0, y: 0, width: across / aspect, height: down }).map((cell) => ({
          ...cell,
          x: inset + cell.x * aspect,
          width: cell.width * aspect - gap,
          height: cell.height - gap,
        })),
      ),
    )
    .reduce((best, each) => (toldOf(each) >= toldOf(best) ? each : best), [])
}

type Props = {
  label: string
  blocks: readonly Block[]
  rest: LinkProps
  tell?: ((value: number) => string) | undefined
  priced?: boolean | undefined
  at: Block | null
  onAt: (at: Block | null) => void
}

export function Treemap({ label, blocks, rest, tell, priced, at, onAt }: Props) {
  const whole = sumOf(blocks)
  return (
    <Plot label={label} onAt={onAt}>
      {(box) =>
        arrange(blocks, rest, box).map((cell) => {
          const { key, name, hue, value, link, glyph, strong, x, y, width, height } = cell
          const print = (strong ? over : ink)(hue)
          const roomy = width >= 88 && height >= 64
          const big = roomy && fits(name, width, large)
          const size = big ? large : small
          const share = percent(value / whole)
          const amount = tell?.(value)
          const [first, second] = priced && amount ? [amount, share] : [share, amount]
          const left = x + 8
          return (
            <Link
              key={key}
              {...link}
              aria-label={`${name}, ${share}`}
              className={`transition ${at && at.key !== key ? 'opacity-40' : ''}`}
              onPointerEnter={() => onAt(cell)}
              onPointerLeave={() => onAt(null)}
              onFocus={() => onAt(cell)}
              onBlur={() => onAt(null)}
            >
              <rect
                x={x - gap / 2}
                y={y - gap / 2}
                width={width + gap}
                height={height + gap}
                fill="transparent"
              />
              <rect
                x={x}
                y={y}
                width={width}
                height={height}
                rx={Math.min(corner, width / 2, height / 2)}
                fill={(strong ? tone : tint)(hue)}
              />
              {isNamed(cell) ? (
                <text
                  x={left}
                  y={y + (big ? 20 : 16)}
                  fill={print}
                  className={big ? 'text-body' : 'text-caption'}
                >
                  <tspan className="font-medium">{name}</tspan>
                  {fits(first, width, size) && height >= 36 && (
                    <tspan x={left} dy={big ? 23 : 14} className={big ? 'text-heading' : ''}>
                      {first}
                    </tspan>
                  )}
                  {big && second && fits(second, width) && (
                    <tspan x={left} dy={17} className="text-caption">
                      {second}
                    </tspan>
                  )}
                </text>
              ) : (
                fits(share, width) &&
                height >= 20 && (
                  <text
                    x={left}
                    y={y + (roomy ? 24 : 16)}
                    fill={print}
                    className={roomy ? 'text-heading' : 'text-caption'}
                  >
                    {share}
                  </text>
                )
              )}
              {big && glyph && fits(name, width - 24, size) && (
                <foreignObject x={x + width - 24} y={y + 8} width={16} height={16} color={print}>
                  <Glyph glyph={glyph} />
                </foreignObject>
              )}
            </Link>
          )
        })
      }
    </Plot>
  )
}
