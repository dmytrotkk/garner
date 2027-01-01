import { useState } from 'react'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { Segmented } from '../ui/segmented.tsx'
import {
  type App,
  asks,
  type Call,
  callsOf,
  empty,
  type Grant,
  history,
  started,
} from './-kit-access-data.ts'
import { Ask, Edit, Page, Read } from './-kit-access-view.tsx'

type Open = { kind: 'ask' } | { kind: 'edit'; app: string } | { kind: 'call'; call: Call }

type Request = keyof typeof asks

const askLabels = [
  { value: 'spending', label: 'Spending' },
  { value: 'worth', label: 'Balances' },
  { value: 'all', label: 'More at once' },
  { value: 'most', label: 'Everything' },
] as const

const asker = 'Claude'

export function KitAccess() {
  const [ask, setAsk] = useState<Request>('all')
  const [apps, setApps] = useState<readonly App[]>(started)
  const [calls, setCalls] = useState(history)
  const [open, setOpen] = useState<Open>()
  const [shown, setShown] = useState(false)
  const [round, setRound] = useState(0)
  const show = (next: Open) => {
    setOpen(next)
    setRound(round + 1)
    setShown(true)
  }
  const close = () => setShown(false)
  const grantTo = (name: string, grant: Grant | undefined) => {
    const kept = grant && !empty(grant) ? grant : undefined
    setApps(apps.map((app) => (app.name === name ? { name, grant: kept } : app)))
    close()
  }
  const grantOf = (name: string) => apps.find((app) => app.name === name)?.grant

  return (
    <>
      <Card title="Try it" description="Made-up rows, nothing is kept.">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label="Request" value={ask} options={askLabels} onChange={setAsk} />
          <Button variant="secondary" size="sm" onClick={() => show({ kind: 'ask' })}>
            Ask as Claude
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setCalls([...callsOf(asker, grantOf(asker), Date.now()), ...calls])}
          >
            Read as Claude
          </Button>
        </div>
      </Card>
      <Page
        apps={apps}
        calls={calls}
        onEdit={(app) => show({ kind: 'edit', app })}
        onStop={(app) => grantTo(app, undefined)}
        onOpen={(call) => show({ kind: 'call', call })}
      />
      {open?.kind === 'ask' && (
        <Ask
          key={round}
          app={asker}
          ask={asks[ask]}
          open={shown}
          onClose={close}
          onAnswer={(grant) => (grant ? grantTo(asker, grant) : close())}
        />
      )}
      {open?.kind === 'edit' && (
        <Edit
          key={round}
          app={open.app}
          grant={grantOf(open.app)}
          open={shown}
          onClose={close}
          onSave={(grant) => grantTo(open.app, grant)}
        />
      )}
      {open?.kind === 'call' && <Read key={round} call={open.call} open={shown} onClose={close} />}
    </>
  )
}
