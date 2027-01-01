import { type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router'
import { messageOf } from '../core/format.ts'
import type { Updates } from '../data/host.ts'
import { ask, updating, useUpdateState } from '../data/updates.ts'
import { Button } from '../ui/button.tsx'
import { Page } from '../ui/page.tsx'
import { Sidebar } from '../ui/sidebar.tsx'
import { UpdateStatus, useUpdateNotice } from './-update.tsx'
import { useSidebar } from './-window.tsx'

export function Pending() {
  const shown = useSidebar()
  return (
    <div className="flex h-full">
      <Sidebar collapsed={!shown} footer={null}>
        {null}
      </Sidebar>
      <div className="flex-1 bg-canvas" />
    </div>
  )
}

type FailureProps = { error: unknown; retry: () => void; updates: Updates | null }

export function Failure({ error, retry, updates }: FailureProps) {
  const notice = useUpdateNotice()
  const busy = updating(useUpdateState())
  return (
    <div className="flex h-full flex-1 items-center justify-center bg-canvas p-8">
      <div className="flex max-w-100 flex-col items-start gap-3">
        <h1 className="text-heading">Something went wrong</h1>
        <p className="text-dim">{messageOf(error)}</p>
        {!(updates && busy) && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={retry}>
              Retry
            </Button>
            {updates && (
              <Button variant="secondary" size="sm" onClick={() => ask(updates)}>
                Check for updates
              </Button>
            )}
          </div>
        )}
        {notice}
        {updates && <UpdateStatus updates={updates} />}
      </div>
    </div>
  )
}

export function RouteFailure({ error }: ErrorComponentProps) {
  const router = useRouter()
  return <Failure error={error} retry={() => router.invalidate()} updates={null} />
}

export function RootFailure({ error }: ErrorComponentProps) {
  const router = useRouter()
  const { updates } = router.options.context
  return <Failure error={error} retry={() => router.invalidate()} updates={updates} />
}

export function NotFound() {
  return (
    <Page title="Not found">
      <p className="text-dim">
        Nothing lives at this address.{' '}
        <Link to="/" className="transition hover:text-ink">
          Back to Home
        </Link>
      </p>
    </Page>
  )
}
