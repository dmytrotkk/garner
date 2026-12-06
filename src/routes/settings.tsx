import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { currencies } from '../data/settings.ts'
import { Button } from '../ui/button.tsx'
import { Copy } from '../ui/copy.tsx'
import { Page } from '../ui/page.tsx'
import { Picker } from '../ui/picker.tsx'
import { SettingsGroup, SettingsRow } from '../ui/settings.tsx'
import { Switch } from '../ui/switch.tsx'
import { Connect } from './-connect.tsx'
import { root, useSettings } from './-data.ts'
import { notice, sends } from './-discovery.tsx'

export const Route = createFileRoute('/settings')({
  loader: ({ context }) => context.address(),
  component: Settings,
})

function Settings() {
  const { currency, privacy, explorer } = root.useLoaderData()
  const navigate = useNavigate()
  const address = Route.useLoaderData()
  const set = useSettings()

  return (
    <Page title="Settings" narrow>
      <SettingsGroup label="Display">
        <SettingsRow title="Currency" description="Values are converted at the latest daily rate.">
          <Picker
            label={currency}
            items={currencies.map((next) => ({
              id: next,
              label: next,
              run: () => set.currency(next),
            }))}
          />
        </SettingsRow>
        <SettingsRow
          title="Privacy mode"
          description="Balances, amounts and shares are blurred. Prices stay visible."
        >
          <Switch label="Privacy mode" checked={privacy} onChange={(next) => set.privacy(next)} />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup label="Discovery" note={notice}>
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
      <SettingsGroup
        label="AI"
        note="Models see your balances and bank descriptions, never your addresses."
      >
        <SettingsRow title="Apps" description="Claude Code, Claude Desktop, Codex and ChatGPT.">
          <Connect />
        </SettingsRow>
        <SettingsRow title="Other apps" description={address}>
          <Copy text={address} label="Copy" />
        </SettingsRow>
      </SettingsGroup>
    </Page>
  )
}
