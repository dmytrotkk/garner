import type { PendingUpdate } from '../data/updates.ts'
import { SidebarCard } from './sidebar-card.tsx'

const captions = {
  available: 'Available',
  installing: 'Updating…',
  ready: 'Installed',
  restarting: 'Restarting…',
}

type Props = {
  update: PendingUpdate
  onInstall: () => void
  onRestart: () => void
  onDownload: () => void
}

export function UpdateCard({ update, onInstall, onRestart, onDownload }: Props) {
  const actions = {
    available: [{ label: 'Update', run: onInstall }],
    installing: [],
    ready: [{ label: 'Restart', run: onRestart }],
    restarting: [],
    failed: [
      { label: 'Retry', run: onInstall },
      { label: 'Download', run: onDownload },
    ],
  }
  return (
    <SidebarCard
      face={{ picture: '/icon.png' }}
      title={`Garner ${update.version}`}
      caption={update.state === 'failed' ? update.reason : captions[update.state]}
      failed={update.state === 'failed'}
      actions={actions[update.state]}
      {...(update.state === 'installing' && { progress: update.progress })}
      {...(update.state === 'restarting' && { progress: 1 })}
    />
  )
}
