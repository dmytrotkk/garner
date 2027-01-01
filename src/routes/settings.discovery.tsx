import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Button } from '../ui/button.tsx'
import { Page } from '../ui/page.tsx'
import { SettingsGroup, SettingsRow } from '../ui/settings.tsx'
import { Switch } from '../ui/switch.tsx'
import { root, useSettings } from './-data.ts'
import { notice, sends } from './-discovery.tsx'

export const Route = createFileRoute('/settings/discovery')({ component: Discovery })

function Discovery() {
  const { explorer } = root.useLoaderData()
  const navigate = useNavigate()
  const set = useSettings()
  return (
    <Page title="Discovery" narrow>
      <SettingsGroup note={notice}>
        <SettingsRow title="On-chain history" description={sends}>
          <Switch
            label="On-chain history"
            checked={explorer !== null}
            onChange={(next) => set.explorer(next)}
          />
        </SettingsRow>
        <SettingsRow
          title="Accounts and transactions"
          description="Choose the accounts to read and see what was found."
        >
          <Button variant="secondary" size="sm" onClick={() => navigate({ to: '/discovery' })}>
            Open
          </Button>
        </SettingsRow>
      </SettingsGroup>
    </Page>
  )
}
