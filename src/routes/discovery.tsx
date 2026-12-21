import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { plural, quantity, short } from '../core/format.ts'
import { cancel, discover, overview, type Phase, type Run, useJob } from '../data/discovery.ts'
import { routescan } from '../data/explorers/routescan.ts'
import { reading } from '../data/reading.ts'
import type { EvmAccount } from '../data/schema.ts'
import { type Column, DataTable } from '../ui/data-table.tsx'
import { Label } from '../ui/grid.tsx'
import { Page, Section } from '../ui/page.tsx'
import { root, useSettings } from './-data.ts'
import { Confirm, Flowed, Gaps, Included, notice, sends, Transactions } from './-discovery.tsx'
import { readable } from './-onchain.tsx'
import { type Face, type Meter, RunCard, remaining } from './-run.tsx'

export const Route = createFileRoute('/discovery')({
  loader: async ({ context: { db } }) => {
    const [progress, read] = await Promise.all([overview(db), reading(db)])
    return { ...progress, read }
  },
  component: Discovery,
})

const order: Record<Phase, Meter['at']> = { listing: 0, loading: 1, pricing: 2 }

const share = (part: number, whole: number) => (whole ? part / whole : 0)

function measure(run: Run, at: Meter['at'], failed: boolean): Meter {
  const part = (index: number, value: number) => (index < at ? 1 : value)
  return {
    list: part(0, run.list),
    load: part(1, share(run.done, run.total)),
    price: part(2, share(run.priced, run.prices)),
    at,
    failed,
  }
}

const none: ReadonlySet<string> = new Set()

const resume = 'Resume goes on from there'

function Discovery() {
  const { crawls, loaded, work, read } = Route.useLoaderData()
  const { institutions, explorer } = root.useLoaderData()
  const { db, fetch } = root.useRouteContext()
  const router = useRouter()
  const job = useJob()
  const set = useSettings()
  const [open, setOpen] = useState(false)

  const wallets = institutions.flatMap((institution) =>
    institution.accounts.flatMap((account): EvmAccount[] =>
      account.kind === 'evm' && readable(account.address) ? [account] : [],
    ),
  )
  const names = new Map(wallets.map(({ id, name }) => [id, name]))
  const included = new Set(crawls.map(({ accountId }) => accountId))
  const busy = job.state === 'running' || job.state === 'stopping'
  const current = busy ? job : job.last
  const count = `${plural(loaded, 'transaction')} in ${plural(included.size, 'account')}.`
  const resumable = work !== null && (work.kind === 'load' || work.crawl.from > 0)
  const nameOf = (id: string | null) => (id && names.get(id)) || 'accounts'

  const face = ((): Face => {
    if (explorer === null)
      return { line: sends, note: notice, button: 'Switch on', hue: 'gray', wrap: true }
    if (job.state === 'stopping')
      return {
        line: 'Stopping',
        note: 'Finishing the request in flight',
        button: 'Stop',
        hue: 'gray',
      }
    if (job.state === 'running') {
      if (job.phase === 'listing')
        return {
          line: `Listing ${nameOf(job.accountId)}`,
          note: job.found
            ? `${plural(job.found, 'transaction')} found so far`
            : 'Asking Routescan for its history',
          button: 'Stop',
          hue: 'blue',
        }
      if (job.phase === 'loading')
        return {
          line: `Loading ${quantity(job.done)} of ${quantity(job.total)}`,
          note: remaining((job.total - job.done) * 3 * routescan.pace),
          button: 'Stop',
          hue: 'indigo',
        }
      return {
        line: 'Pricing',
        note: 'Prices and rates for every day touched',
        button: 'Stop',
        hue: 'amber',
      }
    }
    if (job.state === 'failed') {
      const { done, total, skipped } = job.last
      return {
        line: job.error,
        note: total
          ? `${quantity(done - skipped.length)} of ${quantity(total)} loaded, ${resume}`
          : resume,
        button: 'Resume',
        hue: 'red',
      }
    }
    if (job.state === 'stopped') {
      const { phase, done, total, accountId } = job.last
      return {
        line:
          phase === 'loading'
            ? `Stopped at ${quantity(done)} of ${quantity(total)}.`
            : phase === 'listing'
              ? `Stopped while listing ${nameOf(accountId)}.`
              : 'Stopped while pricing.',
        note: resumable ? resume : 'Discover adds what is new since the last read',
        button: resumable ? 'Resume' : 'Discover',
        hue: 'gray',
      }
    }
    if (!included.size)
      return {
        line: 'Include an account to read its history.',
        note: 'Switch one on under Accounts',
        button: 'Discover',
        hue: 'gray',
      }
    if (resumable) return { line: count, note: resume, button: 'Resume', hue: 'gray' }
    if (job.last && !work)
      return { line: count, note: 'Up to date', button: 'Discover', hue: 'green' }
    return loaded || crawls.some(({ state }) => state === 'listed')
      ? {
          line: count,
          note: 'Discover adds what is new since the last read',
          button: 'Discover',
          hue: 'gray',
        }
      : {
          line: `Ready to read ${plural(included.size, 'account')}.`,
          note: 'Discover reads their history from Routescan',
          button: 'Discover',
          hue: 'gray',
        }
  })()

  const meter =
    current && (busy || open)
      ? job.state === 'idle'
        ? measure(current, 3, false)
        : measure(current, order[current.phase], job.state === 'failed')
      : null

  const press = async () => {
    if (explorer === null) return set.explorer(true)
    if (busy) return cancel()
    setOpen(true)
    await discover(db, fetch, routescan, () => router.invalidate())
  }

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
      <RunCard
        face={face}
        live={job.state === 'running'}
        busy={busy}
        disabled={job.state === 'stopping' || (!busy && explorer !== null && !included.size)}
        onPress={press}
        meter={meter}
        rows={
          meter && current
            ? current.feed.map((found) => ({ ...found, wallet: nameOf(found.accountId) }))
            : []
        }
        loaded={current?.loaded ?? none}
      />
      {(explorer !== null || included.size > 0) && (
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
