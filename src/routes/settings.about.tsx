import { createFileRoute } from '@tanstack/react-router'
import { Button } from '../ui/button.tsx'
import { Page } from '../ui/page.tsx'
import { SettingsGroup, SettingsRow } from '../ui/settings.tsx'
import { Switch } from '../ui/switch.tsx'
import { root, useSettings } from './-data.ts'
import { look, updateSees } from './-update.tsx'

export const Route = createFileRoute('/settings/about')({
  loader: ({ context }) => context.updates?.version(),
  component: About,
})

function About() {
  const { updateCheck } = root.useLoaderData()
  const { updates } = root.useRouteContext()
  const version = Route.useLoaderData()
  const set = useSettings()
  return (
    <Page title="About" narrow>
      <SettingsGroup>
        {updates && (
          <>
            <SettingsRow title="Version" description={`Garner ${version}`}>
              <Button variant="secondary" size="sm" onClick={() => look(updates)}>
                Check now
              </Button>
            </SettingsRow>
            <SettingsRow title="Check for updates automatically" description={updateSees}>
              <Switch
                label="Check for updates automatically"
                checked={updateCheck === true}
                onChange={(next) => set.updateCheck(next)}
              />
            </SettingsRow>
          </>
        )}
        <SettingsRow
          title="Privacy policy"
          description="What Garner keeps on this Mac and which services it asks."
        >
          <Button
            variant="secondary"
            size="sm"
            onClick={() => window.open('https://garner.money/privacy')}
          >
            Open
          </Button>
        </SettingsRow>
      </SettingsGroup>
    </Page>
  )
}
