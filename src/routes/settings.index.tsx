import { createFileRoute } from '@tanstack/react-router'
import { currencies } from '../data/settings.ts'
import { Page } from '../ui/page.tsx'
import { Picker } from '../ui/picker.tsx'
import { SettingsGroup, SettingsRow } from '../ui/settings.tsx'
import { Switch } from '../ui/switch.tsx'
import { root, useSettings } from './-data.ts'

export const Route = createFileRoute('/settings/')({ component: General })

function General() {
  const { currency, privacy } = root.useLoaderData()
  const set = useSettings()
  return (
    <Page title="General" narrow>
      <SettingsGroup>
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
    </Page>
  )
}
