import { type ReactNode, useContext, useEffect, useRef } from 'react'
import { store } from '../core/store.ts'
import { type Noticed, Notices, SharedNotices } from './notices.tsx'
import { Scroller } from './scroller.tsx'

type Props = {
  title: string
  lead?: ReactNode
  action?: ReactNode
  narrow?: boolean
  empty?: string | false
  notices?: readonly Noticed[] | undefined
  children?: ReactNode
}

const headline = store({ title: '', shown: false })

function useHeadline(title: string) {
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    const target = header.current
    if (!target) return
    const hide = () => headline.set({ ...headline.get(), shown: false })
    const watch = new IntersectionObserver(
      (entries) => (entries.at(-1)?.isIntersecting ? hide() : headline.set({ title, shown: true })),
      { root: target.closest('main'), rootMargin: '-52px 0px 0px' },
    )
    watch.observe(target)
    return () => {
      watch.disconnect()
      hide()
    }
  }, [title])
  return header
}

export function Headline() {
  const { title, shown } = headline.useValue()
  return (
    <span
      aria-hidden="true"
      data-shown={shown}
      className="headline pointer-events-none truncate font-medium text-nav"
    >
      {title}
    </span>
  )
}

export function Page({ title, lead, action, narrow, empty, notices = [], children }: Props) {
  const header = useHeadline(title)
  const shared = useContext(SharedNotices)
  return (
    <Scroller>
      <div
        className={`mx-auto flex min-h-full flex-col gap-8 px-8 pt-19 pb-12 ${narrow ? 'max-w-176' : 'max-w-240'}`}
      >
        <header ref={header} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-3">
            {lead}
            <h1 className="text-heading">{title}</h1>
          </span>
          {action}
        </header>
        {empty ? <p className="text-dim">{empty}</p> : children}
        <Notices items={[...notices, ...shared]} />
      </div>
    </Scroller>
  )
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-dim">{label}</span>
      <span className="text-title">{value}</span>
    </div>
  )
}

type SectionProps = {
  id?: string
  title: string
  action?: ReactNode
  empty?: string | false
  children: ReactNode
}

export function Section({ id, title, action, empty, children }: SectionProps) {
  return (
    <section id={id} className="flex flex-col gap-3">
      <header className="flex h-7 items-center justify-between gap-4">
        <h2 className="font-medium">{title}</h2>
        {action}
      </header>
      {empty ? <p className="text-dim">{empty}</p> : children}
    </section>
  )
}
