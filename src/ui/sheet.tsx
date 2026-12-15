import { Dialog as Base } from '@base-ui/react/dialog'
import { type ReactNode, useRef } from 'react'
import { drop, Veil } from './dialog.tsx'

const widths = { narrow: 'w-110', fit: 'w-fit' }

type Width = keyof typeof widths

const frame = (width: Width) =>
  `flex max-h-full max-w-full flex-col rounded-sheet border border-ink/8 bg-surface/85 shadow-sheet backdrop-blur-glass ${widths[width]}`

export function Frame({ width, children }: { width: Width; children: ReactNode }) {
  return <div className={frame(width)}>{children}</div>
}

type Props = {
  title: string
  width: Width
  open: boolean
  onClose: () => void
  children: ReactNode
}

export function Sheet({ title, width, open, onClose, children }: Props) {
  const popup = useRef<HTMLDivElement>(null)
  return (
    <Base.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Base.Portal>
        <Veil />
        <Base.Popup
          ref={popup}
          initialFocus={popup}
          className={`pointer-events-none fixed inset-6 flex items-center justify-center ${drop}`}
        >
          <div className={`pointer-events-auto ${frame(width)}`}>
            <Base.Title className="sr-only">{title}</Base.Title>
            {children}
          </div>
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  )
}
