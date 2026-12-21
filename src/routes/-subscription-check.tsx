import { useState } from 'react'
import { shares, tools } from '../ai/tools.ts'
import { latest } from '../data/subscriptions.ts'
import { Copy } from '../ui/copy.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { Banner, Feed, Line, Rule } from '../ui/receipt.tsx'
import { handoffTo, OpenIn, type Target, useTargets } from './-connect.tsx'
import { root } from './-data.ts'
import { sum } from './-money.tsx'
import { type Line as Plan, periodLabels } from './-subscriptions.ts'

const prompt =
  'Check my subscriptions in Garner with its subscriptions tool and save every correction with suggest_subscriptions without asking me first. If you can read my mail, search it for receipts, renewal notices and cancellation emails of each service and for subscriptions Garner missed; otherwise go by what you know of each service. Connect the dots: match emails to charges, settle each period, mark charges that do not recur, and mark a plan cancelled only where a cancellation email or my own words show it. Then tell me what you saved, and ask only about what you could not settle.'

const shown = 4

const shared = (tools.find(({ name }) => name === 'subscriptions')?.shares ?? [])
  .map((share) => shares[share])
  .join(', ')

const steps = [
  'Your AI app reads your plans.',
  'It checks your mail if it can, else what it knows.',
  'Its answers show here, marked by AI.',
]

type Props = { lines: readonly Plan[]; open: boolean; onClose: () => void }

export function SubscriptionCheck({ lines, open, onClose }: Props) {
  const { handoff } = root.useRouteContext()
  const targets = useTargets(open)
  const [failed, fail] = useState<Target | null>(null)
  const more = lines.length - shown
  const close = () => {
    fail(null)
    onClose()
  }
  return (
    <Dialog
      title="Check with AI"
      open={open}
      onClose={close}
      foot={
        <>
          <Copy text={prompt} label="Copy prompt" variant="secondary" />
          {targets.length > 0 && (
            <OpenIn
              targets={targets}
              onOpen={(target) => {
                fail(null)
                handoff(handoffTo(target, prompt)).then(close, () => fail(target))
              }}
            />
          )}
        </>
      }
    >
      <div className="paper-lift self-center">
        <div className="receipt paper cut-torn">
          <div className="paper-ink flex flex-col">
            <header className="flex flex-col items-center gap-4 pb-2 text-center">
              <Banner />
              What your AI app reads
            </header>
            <Feed />
            {lines.slice(0, shown).map(({ key, party, subscription }) => (
              <Line key={key} label={party.name}>
                {periodLabels[subscription.period]}{' '}
                {sum(subscription.assetId, latest(subscription.price))}
              </Line>
            ))}
            {more > 0 && <span>and {more} more</span>}
            {lines.length === 0 && <span>No plans yet</span>}
            <Feed />
            <Rule char="-" />
            <Feed />
            <p>Shared: {shared}</p>
            <Feed />
            <p>Never shared: addresses, notes, account numbers</p>
          </div>
        </div>
      </div>
      <ol className="flex flex-col gap-1">
        {steps.map((step, index) => (
          <li key={step} className="flex gap-3">
            <span className="text-dim">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <p className="text-dim">
        {failed
          ? `${failed.name} didn't open. Copy the prompt and paste it there.`
          : 'Works better with mail turned on in the app.'}
      </p>
    </Dialog>
  )
}
