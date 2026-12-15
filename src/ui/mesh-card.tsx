import { MeshGradient } from '@paper-design/shaders-react'
import type { PointerEvent, ReactNode } from 'react'
import type { Palette } from '../data/looks.ts'
import { sumOf } from './charts/layer.ts'
import { Glyph } from './glyph.tsx'
import { type Hue, hues } from './hues.ts'
import { paletteHues, swatches } from './looks.ts'

type Spot = { hue: Hue; value: number }

type Face = { glyph: Glyph; balance: ReactNode }

export type Paint = { slices: readonly Spot[] } | { palette: Palette }

type Props = Paint & { name: string; face?: Face; frame?: keyof typeof frames }

const compact = {
  box: 'rounded-control p-3 **:data-icon:size-6',
  clip: 'clip-control',
  text: 'text-nav font-medium',
}

const frames = {
  page: {
    box: 'rounded-surface p-5 **:data-icon:size-8',
    clip: 'clip-surface',
    text: 'text-heading',
    row: 'items-start',
  },
  head: { ...compact, row: 'items-start' },
  foot: { ...compact, row: 'mt-auto flex-row-reverse items-end' },
}

const spots = 10

const seed = (text: string) =>
  [...text].reduce((hash, char) => (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0, 7)

const least = 0.05

const drift = 0.2

function rgb(hue: Hue) {
  const pixel = new OffscreenCanvas(1, 1).getContext('2d')
  if (!pixel) return '#000'
  pixel.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(`--hue-${hue}`)
  pixel.fillRect(0, 0, 1, 1)
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data
  return `rgb(${r}, ${g}, ${b})`
}

const painted = (slices: readonly Spot[]) =>
  slices
    .toSorted((a, b) => b.value - a.value)
    .filter(({ value }, index) => !index || value / sumOf(slices) >= least)

export const hueOf = (paint: Paint): Hue =>
  'palette' in paint
    ? paletteHues[paint.palette]
    : (painted(paint.slices).find(({ hue }) => hue !== 'gray')?.hue ?? 'gray')

function colors(slices: readonly Spot[]) {
  const kept = painted(slices)
  const counted = kept.map(({ hue, value }) => ({ hue, share: (value / sumOf(kept)) * spots }))
  const short = spots - counted.reduce((total, { share }) => total + Math.floor(share), 0)
  const extra = new Set([...counted].sort((a, b) => (b.share % 1) - (a.share % 1)).slice(0, short))
  return counted
    .sort((a, b) => hues.indexOf(a.hue) - hues.indexOf(b.hue))
    .flatMap((spot) =>
      Array<string>(Math.floor(spot.share) + (extra.has(spot) ? 1 : 0)).fill(rgb(spot.hue)),
    )
}

function follow({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) {
  const box = currentTarget.getBoundingClientRect()
  currentTarget.style.setProperty('--x', String((clientX - box.left) / box.width))
  currentTarget.style.setProperty('--y', String((clientY - box.top) / box.height))
}

function settle({ currentTarget }: PointerEvent<HTMLElement>) {
  currentTarget.style.removeProperty('--x')
  currentTarget.style.removeProperty('--y')
}

export function MeshCard({ name, face, frame = 'page', ...paint }: Props) {
  const { box, clip, text, row } = frames[frame]
  const still = frame !== 'page' || matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <div
      data-hue={hueOf(paint)}
      onPointerMove={follow}
      onPointerLeave={settle}
      className={`group/card relative isolate flex aspect-8/5 flex-col justify-between overflow-hidden border border-line bg-surface text-print motion-safe:tilt ${box}`}
    >
      <MeshGradient
        colors={'palette' in paint ? [...swatches[paint.palette]] : colors(paint.slices)}
        distortion={0.8}
        swirl={0.1}
        speed={still ? 0 : drift}
        frame={seed(name) % 60_000}
        rotation={seed(name) % 360}
        className={`absolute inset-0 -z-10 opacity-50 ${clip}`}
      />
      {face && (
        <>
          <div className={`flex justify-between gap-3 ${row}`}>
            <span className="**:data-icon:text-heading">
              <Glyph glyph={face.glyph} />
            </span>
            <span className={`min-w-0 truncate ${text}`}>{face.balance}</span>
          </div>
          {frame === 'page' && (
            <span className={`max-w-full self-start truncate ${text}`}>{name}</span>
          )}
        </>
      )}
      <span
        className={`glare pointer-events-none absolute inset-0 opacity-0 transition group-hover/card:opacity-100 in-data-menu-open:opacity-100 ${clip}`}
      />
    </div>
  )
}
