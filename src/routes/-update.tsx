import { Alert02Icon, CheckmarkCircle02Icon, Refresh01Icon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'
import type { Updates } from '../data/host.ts'
import {
  ask,
  close,
  install,
  pending,
  restart,
  updateState,
  useUpdateState,
} from '../data/updates.ts'
import { Button } from '../ui/button.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { Notice } from '../ui/notice.tsx'
import { type Noticed, SharedNotices } from '../ui/notices.tsx'
import { UpdateCard } from '../ui/update-card.tsx'
import { useSettings } from './-data.ts'
import { showSidebar } from './-window.tsx'

export const updateSees =
  'Garner asks garner.money, or GitHub if that fails. They see your IP address and nothing else.'

const quiet: readonly Noticed[] = []

export function useUpdateNotice() {
  const update = useUpdateState()
  switch (update.state) {
    case 'checking':
      return <Notice icon={Refresh01Icon} title="Checking for updates…" />
    case 'current':
      return (
        <Notice
          tone="positive"
          icon={CheckmarkCircle02Icon}
          title={`Garner ${update.version} is up to date`}
          onClose={close}
        />
      )
    case 'unreached':
      return (
        <Notice
          tone="warning"
          icon={Alert02Icon}
          title="Could not check for updates"
          text={update.reason}
          onClose={close}
        />
      )
    default:
      return null
  }
}

export function UpdateNotices({ children }: { children: ReactNode }) {
  const node = useUpdateNotice()
  return <SharedNotices value={node ? [{ key: 'update', node }] : quiet}>{children}</SharedNotices>
}

export function UpdateStatus({ updates }: { updates: Updates }) {
  const update = pending(useUpdateState())
  return (
    update && (
      <div className="w-full max-w-52.25">
        <UpdateCard
          update={update}
          onInstall={() => install(updates)}
          onRestart={() => restart(updates)}
          onDownload={() => window.open('https://garner.money/download')}
        />
      </div>
    )
  )
}

const reveal = () => pending(updateState()) && showSidebar()

export async function look(updates: Updates) {
  reveal()
  await ask(updates)
  reveal()
}

export function UpdateQuestion({ open, onClose }: { open: boolean; onClose: () => void }) {
  const set = useSettings()
  const answer = (value: boolean) => () => {
    onClose()
    set.updateCheck(value)
  }
  return (
    <Dialog
      title="Check for updates automatically?"
      open={open}
      onClose={answer(false)}
      foot={
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" shortcut="escape" onClick={answer(false)}>
            Don't check
          </Button>
          <Button shortcut="return" onClick={answer(true)}>
            Check automatically
          </Button>
        </div>
      }
    >
      <p className="text-dim">{updateSees} You can change this in Settings.</p>
    </Dialog>
  )
}
