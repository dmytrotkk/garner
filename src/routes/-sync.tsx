import { RotateCw } from 'lucide-react'
import { type Sync, shown, useSyncState } from '../data/refresh.ts'
import { Icon } from '../ui/icon.tsx'
import { SidebarCard } from '../ui/sidebar-card.tsx'
import { root, useSettings, useSync } from './-data.ts'

type Props = { sync: Sync; onRetry: () => void }

export function SyncCard({ sync, onRetry }: Props) {
  if (sync.status === 'idle') return null
  const failed = sync.status === 'failed'
  const failure = failed && sync.currency ? `Switch to ${sync.currency} failed` : 'Sync failed'
  return (
    <div className="transition delay-300 starting:opacity-0">
      <SidebarCard
        face={{
          mark: (
            <span className={failed ? '' : 'motion-safe:animate-spin'}>
              <Icon icon={RotateCw} />
            </span>
          ),
        }}
        title={failed ? failure : 'Syncing…'}
        caption={failed ? sync.error : 'Balances and prices'}
        failed={failed}
        action={failed ? { label: 'Retry', run: onRetry } : undefined}
      />
    </div>
  )
}

export function SyncStatus() {
  const { syncedAt } = root.useLoaderData()
  const sync = shown(useSyncState(), syncedAt)
  const refresh = useSync()
  const { currency } = useSettings()
  const retry = () =>
    sync.status === 'failed' && sync.currency ? currency(sync.currency) : refresh()
  return <SyncCard sync={sync} onRetry={retry} />
}
