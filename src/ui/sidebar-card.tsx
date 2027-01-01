import { Fragment, type ReactNode } from 'react'

type Props = {
  face: { mark: ReactNode } | { picture: string }
  title: string
  caption: string
  failed: boolean
  actions: readonly { label: string; run: () => void }[]
  progress?: number
}

export function SidebarCard({ face, title, caption, failed, actions, progress }: Props) {
  return (
    <div className="sidebar-card flex flex-col gap-2 rounded-sheet bg-fill p-2">
      <div className="flex gap-2.5">
        {'picture' in face ? (
          <img src={face.picture} alt="" className="mt-0.5 size-8 shrink-0" />
        ) : (
          <span
            data-tile
            data-hue="blue"
            className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-tile bg-tile-solid **:data-icon:size-4.5"
          >
            {face.mark}
          </span>
        )}
        <span role="status" className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-body text-ink">{title}</span>
          <span
            className={`line-clamp-5 font-normal text-caption ${failed ? 'text-negative' : 'text-dim'}`}
          >
            {caption}
          </span>
        </span>
      </div>
      {actions.length > 0 && (
        <span className="glass flex h-7 items-center rounded-glass text-ink">
          {actions.map(({ label, run }, index) => (
            <Fragment key={label}>
              {index > 0 && <span data-divider className="h-4 w-px bg-ink/25" />}
              <button
                type="button"
                onClick={run}
                className="flex h-full flex-1 items-center justify-center rounded-glass bg-clip-content p-0.5 font-medium text-body hover:bg-fill active:bg-ink/12"
              >
                {label}
              </button>
            </Fragment>
          ))}
        </span>
      )}
      {progress !== undefined && (
        <span className="glass flex h-7 overflow-hidden rounded-glass">
          <progress data-hue="blue" value={progress} aria-label={caption} className="size-full" />
        </span>
      )}
    </div>
  )
}
