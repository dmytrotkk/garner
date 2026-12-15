import { Button as Base } from '@base-ui/react/button'
import { ChevronDown } from 'lucide-react'

const variants = {
  primary: 'bg-ink font-medium text-surface hover:bg-ink/85 data-pressed:bg-ink/85',
  secondary:
    'border border-line bg-surface font-medium text-ink hover:bg-fill data-pressed:bg-fill',
  ghost:
    'font-normal text-dim hover:bg-fill hover:text-ink data-pressed:bg-fill data-pressed:text-ink',
}

const sizes = { sm: 'h-7 px-2.5', md: 'h-8 px-3' }

const snug = {
  primary: { pad: 'py-1.75 pr-1.75 pl-1.75', lead: 'min-w-1.25' },
  secondary: { pad: 'py-1.5 pr-1.5 pl-1.5', lead: 'min-w-1.5' },
  ghost: { pad: 'py-1.75 pr-1.75 pl-1.75', lead: 'min-w-1.25' },
}

const shortcuts = {
  return: {
    glyph: 'return',
    trim: 'trim-ex',
    aria: 'Enter',
    key: 'Enter',
    meta: false,
    skip: 'a, textarea, select, [contenteditable], [aria-haspopup], [aria-expanded="true"]',
  },
  escape: {
    glyph: 'esc',
    trim: 'trim-ex',
    aria: 'Escape',
    key: 'Escape',
    meta: false,
    skip: '[aria-expanded="true"]',
  },
  delete: {
    glyph: '⌘⌫',
    trim: 'trim-cap',
    aria: 'Meta+Backspace',
    key: 'Backspace',
    meta: true,
    skip: 'input, textarea, select, [contenteditable]',
  },
}

const press = 220

function Keycap({ shortcut }: { shortcut: keyof typeof shortcuts }) {
  const { glyph, trim, key, meta, skip } = shortcuts[shortcut]
  const bind = (cap: HTMLElement | null) => {
    const button = cap?.closest('button')
    const scope = button?.closest<HTMLElement>('[role="dialog"]')
    if (!button || !scope) return
    const down = (event: KeyboardEvent) => {
      const target = event.target
      if (
        event.key !== key ||
        event.metaKey !== meta ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.isComposing ||
        !(target instanceof Element) ||
        (target !== button && target.closest(skip)) ||
        button.matches('[data-disabled]')
      )
        return
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat || scope.querySelector('[aria-keyshortcuts][data-pressed]')) return
      button.toggleAttribute('data-pressed', true)
      setTimeout(() => {
        button.removeAttribute('data-pressed')
        if (scope.hasAttribute('data-open')) button.click()
      }, press)
    }
    scope.addEventListener('keydown', down)
    return () => scope.removeEventListener('keydown', down)
  }
  return (
    <span
      ref={bind}
      aria-hidden="true"
      className="foil ml-3 flex items-center rounded-chip bg-current/15 px-1.5 font-normal text-caption opacity-70 transition in-data-pressed:bg-current/30"
    >
      <span className={trim}>{glyph}</span>
    </span>
  )
}

type Props = Omit<Base.Props, 'className' | 'style'> & {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
  fluid?: boolean
  menu?: boolean
  shortcut?: keyof typeof shortcuts
}

export function Button({
  variant = 'primary',
  size = 'md',
  fluid = false,
  menu = false,
  shortcut,
  children,
  ...props
}: Props) {
  return (
    <Base
      {...props}
      aria-keyshortcuts={shortcut && shortcuts[shortcut].aria}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-control transition data-disabled:pointer-events-none data-disabled:opacity-50 motion-safe:active:scale-97 motion-safe:data-pressed:scale-97 **:data-icon:size-3.5 ${variants[variant]} ${sizes[size]} ${shortcut ? snug[variant].pad : 'gap-1.5'} ${fluid ? 'fluid' : ''}`}
    >
      {shortcut ? (
        <>
          <span className={`flex-1 ${snug[variant].lead}`} />
          <span className="flex items-center gap-1.5">{children}</span>
          <span className="flex flex-1 justify-end self-stretch">
            <Keycap shortcut={shortcut} />
          </span>
        </>
      ) : menu ? (
        <span>
          {children}
          <ChevronDown aria-hidden="true" className="arrow-3.5 ml-1.5" />
        </span>
      ) : (
        children
      )}
    </Base>
  )
}
