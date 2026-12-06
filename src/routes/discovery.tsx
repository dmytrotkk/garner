import { createFileRoute, useRouter } from '@tanstack/react-router'
import { plural, quantity, short } from '../core/format.ts'
import { cancel, discover, overview, useJob } from '../data/discovery.ts'
import { routescan } from '../data/explorers/routescan.ts'
import { reading } from '../data/reading.ts'
import type { EvmAccount } from '../data/schema.ts'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { type Column, DataTable } from '../ui/data-table.tsx'
import { Label } from '../ui/grid.tsx'
import { Morph } from '../ui/morph.tsx'
import { Page, Section } from '../ui/page.tsx'
import { root, useSettings } from './-data.ts'
import {
  Confirm,
  Flowed,
  Gaps,
  Included,
  notice,
  readable,
  sends,
  Transactions,
} from './-discovery.tsx'

export const Route = createFileRoute('/discovery')({
  loader: async ({ context: { db } }) => {
    const [progress, read] = await Promise.all([overview(db), reading(db)])
    return { ...progress, read }
  },
  component: Discovery,
})

function Discovery() {
  const { crawls, loaded, work, read } = Route.useLoaderData()
  const { institutions, explorer } = root.useLoaderData()
  const { db, fetch } = root.useRouteContext()
  const router = useRouter()
  const job = useJob()
  const set = useSettings()

  const wallets = institutions.flatMap((institution) =>
    institution.accounts.flatMap((account): EvmAccount[] =>
      account.kind === 'evm' && readable(account.address) ? [account] : [],
    ),
  )
  const included = new Set(crawls.map(({ accountId }) => accountId))

  const run = async () => {
    await discover(db, fetch, routescan)
    await router.invalidate()
  }
  const face =
    explorer === null
      ? {
          line: sends,
          button: 'Switch on',
          run: () => set.explorer(true),
        }
      : job.state === 'running'
        ? {
            line: job.total
              ? `Loading ${quantity(job.done)} of ${quantity(job.total)} transactions`
              : 'Listing transactions',
            button: 'Stop',
            run: cancel,
          }
        : job.state === 'stopping'
          ? { line: 'Stopping', button: 'Stop', run: cancel }
          : job.state === 'failed'
            ? { line: job.error, button: 'Resume', run }
            : {
                line: included.size
                  ? `${plural(loaded, 'transaction')} in ${plural(included.size, 'account')}.`
                  : 'Include an account to read its history.',
                button: work && (work.kind === 'load' || work.crawl.from) ? 'Resume' : 'Discover',
                run,
              }
  const busy = job.state === 'running' || job.state === 'stopping'
  const shown = explorer !== null || included.size > 0

  const listed: readonly Column<EvmAccount>[] = [
    {
      id: 'account',
      header: 'Account',
      cell: ({ name, address }) => <Label text={name} note={short(address)} />,
      width: 'fill',
    },
    {
      id: 'included',
      header: 'Included',
      cell: (account) => <Included {...account} checked={included.has(account.id)} />,
      end: true,
    },
  ]

  return (
    <Page title="Discovery">
      <Card>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p
              className={explorer !== null && job.state === 'failed' ? 'text-negative' : 'text-dim'}
            >
              {job.state === 'running' ? <Morph text={face.line} /> : face.line}
            </p>
            {explorer === null && <p className="text-dim">{notice}</p>}
          </div>
          <Button
            variant={busy ? 'secondary' : 'primary'}
            disabled={job.state === 'stopping' || (!busy && explorer !== null && !included.size)}
            onClick={face.run}
          >
            {face.button}
          </Button>
        </div>
      </Card>
      {shown && (
        <>
          <Section title="Accounts" empty={!wallets.length && 'Add an EVM account first.'}>
            <DataTable columns={listed} rows={wallets} rowKey={({ id }) => id} />
          </Section>
          {read.candidates.length > 0 && <Confirm candidates={read.candidates} />}
          {read.events.length > 0 && <Flowed {...read} />}
          <Transactions {...read} />
          <Gaps {...read} />
        </>
      )}
    </Page>
  )
}
