import type { LucideIcon } from 'lucide-react'
import { createElement } from 'react'

export type IconSvgElement =
  | readonly (readonly [string, Readonly<Record<string, string | number>>])[]
  | LucideIcon

type Props = { icon: IconSvgElement; stroke?: number }

export function Icon({ icon: Shape, stroke = 2 }: Props) {
  if ('$$typeof' in Shape)
    return <Shape data-icon aria-hidden="true" strokeWidth={stroke} className="size-4 shrink-0" />
  return (
    <svg data-icon viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-4 shrink-0">
      {Shape.map(([tag, attrs]) =>
        createElement(tag, { ...attrs, stroke: 'currentColor', strokeWidth: stroke }),
      )}
    </svg>
  )
}
