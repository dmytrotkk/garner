import { Link, type LinkProps } from '@tanstack/react-router'
import { type PointerEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react'

export type Box = { width: number; height: number }

export type Spot = { x: number; y: number }

export type Pointed<At> = {
  at?: At | null | undefined
  onAt?: ((at: At | null) => void) | undefined
  link?: ((at: At) => LinkProps | undefined) | undefined
}

const frames = {
  fill: 'min-h-0 flex-1',
  spark: 'h-7 shrink-0',
  row: 'h-10 shrink-0',
}

type Props<At> = Pointed<At> & {
  label: string
  frame?: keyof typeof frames
  find?: (spot: Spot, box: Box) => At | null
  children: (box: Box) => ReactNode
}

export function Plot<At>({ label, frame = 'fill', find, at, onAt, link, children }: Props<At>) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box>({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const target = ref.current
    if (!target) return
    const read = () =>
      setBox((box) =>
        box.width === target.clientWidth && box.height === target.clientHeight
          ? box
          : { width: target.clientWidth, height: target.clientHeight },
      )
    read()
    const observer = new ResizeObserver(read)
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  const to = at == null ? undefined : link?.(at)
  const under = ({ currentTarget, clientX, clientY }: PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect()
    return find?.({ x: clientX - left, y: clientY - top }, box) ?? null
  }
  return (
    <div
      ref={ref}
      className={`${find || onAt ? 'relative' : 'pointer-events-none'} ${frames[frame]}`}
      {...(find && {
        onPointerMove: (event) => onAt?.(under(event)),
        onPointerLeave: () => onAt?.(null),
      })}
    >
      {box.width > 0 && (
        <svg
          role="img"
          aria-label={label}
          width={box.width}
          height={box.height}
          className="overflow-visible"
        >
          {children(box)}
        </svg>
      )}
      {find && to && <Link {...to} aria-label={label} tabIndex={-1} className="absolute inset-0" />}
    </div>
  )
}
