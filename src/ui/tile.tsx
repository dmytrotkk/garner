import { Glyph } from './glyph.tsx'
import type { Hue } from './hues.ts'

const sizes = {
  sm: 'size-5 **:data-icon:size-3.5',
  md: 'size-8 **:data-icon:size-5',
  lg: 'size-12 **:data-icon:size-7',
}

const variants = { soft: 'bg-tile text-tile', solid: 'bg-tile-solid' }

type Props = {
  hue: Hue
  icon: Glyph
  size?: keyof typeof sizes
  variant?: keyof typeof variants
}

const blanks = { sm: 'size-5', md: 'size-8' }

export const Blank = ({ size = 'sm' }: { size?: keyof typeof blanks }) => (
  <span className={`block shrink-0 rounded-tile bg-fill ${blanks[size]}`} />
)

export function Tile({ hue, icon, size = 'md', variant = 'soft' }: Props) {
  return (
    <span
      data-hue={hue}
      className={`grid shrink-0 place-items-center rounded-tile ${variants[variant]} ${sizes[size]}`}
    >
      <Glyph glyph={icon} />
    </span>
  )
}
