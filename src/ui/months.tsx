import type { Hue } from './hues.ts'

const shades = ['opacity-30', 'opacity-60', 'opacity-100'] as const

const cells = ([2, 0, 1, 2, 1, 2, 0, 1, 0, 1, 2, 2, 2, 0, 1, 0, 1, 2, 2, 1] as const).map(
  (level, at) => ({
    x: 5 + (at % 4) * 6.5,
    y: 5.75 + Math.floor(at / 4) * 6.5,
    step: (at % 4) + Math.floor(at / 4),
    shade: shades[level],
  }),
)

const sizes = { sm: 'h-11 w-9', lg: 'h-30 w-24' }

type Props = { hue: Hue; live: boolean; size?: keyof typeof sizes }

export function Months({ hue, live, size = 'sm' }: Props) {
  return (
    <span
      data-hue={hue}
      data-live={live || undefined}
      className={`months block shrink-0 overflow-hidden rounded-control border border-line bg-surface ${sizes[size]}`}
    >
      <svg viewBox="0 0 34 42" aria-hidden="true" className="size-full">
        {cells.map(({ x, y, step, shade }) => (
          <g key={`${x} ${y}`}>
            <rect x={x} y={y} width={4.5} height={4.5} rx={1.25} className="fill-fill" />
            <rect
              data-step={step}
              x={x}
              y={y}
              width={4.5}
              height={4.5}
              rx={1.25}
              className={shade}
            />
          </g>
        ))}
      </svg>
    </span>
  )
}
