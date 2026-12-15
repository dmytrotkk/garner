import { Glyph } from './glyph.tsx'
import { mark } from './logo.tsx'
import { SidebarCard } from './sidebar-card.tsx'

export type PendingUpdate =
  | { state: 'available'; version: string }
  | { state: 'installing'; version: string; progress: number }
  | { state: 'ready'; version: string }
  | { state: 'failed'; version: string; reason: string }

const captions = { available: 'Available', installing: 'Updating…', ready: 'Installed' }
const actions = { available: 'Update', ready: 'Restart', failed: 'Retry' }

type Props = { update: PendingUpdate; onAction: () => void }

export function UpdateCard({ update, onAction }: Props) {
  return (
    <SidebarCard
      hue="green"
      mark={<Glyph glyph={{ mark }} />}
      title={`Garner ${update.version}`}
      caption={update.state === 'failed' ? update.reason : captions[update.state]}
      failed={update.state === 'failed'}
      {...(update.state === 'installing'
        ? { progress: update.progress }
        : { action: { label: actions[update.state], run: onAction } })}
    />
  )
}
