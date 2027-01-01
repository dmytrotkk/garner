import { useEffect, useState } from 'react'
import type { Sync } from '../data/refresh.ts'
import type { Currency } from '../data/settings.ts'
import { unlisted } from '../data/tokens.ts'
import { Card } from '../ui/card.tsx'
import { Section } from '../ui/page.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { Switch } from '../ui/switch.tsx'
import { UpdateCard } from '../ui/update-card.tsx'
import { SidebarMock } from './-kit-update.tsx'
import { SyncCard } from './-sync.tsx'

const states = [
  { value: 'idle', label: 'Idle' },
  { value: 'running', label: 'Syncing' },
  { value: 'offline', label: 'Offline' },
  { value: 'limited', label: 'Limited' },
  { value: 'unlisted', label: 'First run' },
  { value: 'switch', label: 'Currency' },
] as const

type State = (typeof states)[number]['value']

const failed = (error: string, currency: Currency | null = null): Sync => ({
  status: 'failed',
  error,
  at: 0,
  currency,
})

const syncs: Record<State, Sync> = {
  idle: { status: 'idle' },
  running: { status: 'running', again: false },
  offline: failed('Could not reach PublicNode. Check your connection.'),
  limited: failed('DefiLlama is limiting requests. Try again in 3 minutes.'),
  unlisted: failed(unlisted),
  switch: failed('Could not reach Frankfurter. Check your connection.', 'EUR'),
}

export function KitSync() {
  const [state, setState] = useState<State>('limited')
  const [update, setUpdate] = useState(true)
  useEffect(() => {
    if (state !== 'running') return
    const timer = setTimeout(() => setState('idle'), 4000)
    return () => clearTimeout(timer)
  }, [state])
  return (
    <Section
      title="Sync status"
      action={<Segmented label="State" value={state} options={states} onChange={setState} />}
    >
      <Card
        title="Sidebar card"
        description="The update card's twin, above it: nothing while idle, a turning mark while a sync runs, and the reason with Retry when it or a currency switch fails. The update card and Settings never move when it comes and goes."
      >
        <span className="flex items-center gap-2 text-dim">
          <Switch label="With a pending update" checked={update} onChange={setUpdate} />
          With a pending update
        </span>
        <SidebarMock>
          <SyncCard sync={syncs[state]} onRetry={() => setState('running')} />
          {update && (
            <UpdateCard
              update={{ state: 'available', version: '0.1.1' }}
              onInstall={() => setUpdate(false)}
              onRestart={() => setUpdate(false)}
              onDownload={() => setUpdate(false)}
            />
          )}
        </SidebarMock>
      </Card>
    </Section>
  )
}
