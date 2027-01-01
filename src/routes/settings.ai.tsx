import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../ui/copy.tsx'
import { Page } from '../ui/page.tsx'
import { SettingsGroup, SettingsRow } from '../ui/settings.tsx'
import { Connect } from './-connect.tsx'

export const Route = createFileRoute('/settings/ai')({
  loader: ({ context }) => context.address(),
  component: AiApps,
})

function AiApps() {
  const address = Route.useLoaderData()
  return (
    <Page title="AI apps" narrow>
      <SettingsGroup note="Models see your balances and bank descriptions, never your addresses.">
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
