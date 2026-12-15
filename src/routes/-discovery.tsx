import { MoneySend01Icon } from '@hugeicons/core-free-icons'
import { useRouter } from '@tanstack/react-router'
import { type ReactNode, useMemo, useState } from 'react'
import { dash, day, plural, short } from '../core/format.ts'
import { monthAt, period } from '../data/cashflow.ts'
import type { Effect, Party } from '../data/classify.ts'
import { exclude } from '../data/crawl.ts'
import { routescan } from '../data/explorers/routescan.ts'
import { graph, type Ref } from '../data/graph.ts'
import { type Known, known, type Pool } from '../data/known.ts'
import type { Reading } from '../data/reading.ts'
import { adopt, type Evidence, type Exchange, exchanges, tag, untag } from '../data/roles.ts'
import type { Address, EvmAccount, Institution } from '../data/schema.ts'
import type { Valued } from '../data/values.ts'
import { Card } from '../ui/card.tsx'
import type { Item } from '../ui/charts/frame.tsx'
import { type Node, SankeyChart } from '../ui/charts/sankey.tsx'
import { Copy } from '../ui/copy.tsx'
import { type Column, DataTable, type Fold } from '../ui/data-table.tsx'
import { color, type Hue } from '../ui/hues.ts'
import type { IconSvgElement } from '../ui/icon.tsx'
import { Section } from '../ui/page.tsx'
import { Switch } from '../ui/switch.tsx'
import { Tile } from '../ui/tile.tsx'
import { Period } from './-cashflow.tsx'
import { icons } from './-categories.tsx'
import { scoped } from './-commands.tsx'
import { root } from './-data.ts'
import { Amount, Money, useCompact } from './-money.tsx'
import { spanOf } from './-tile.tsx'

export const sends = 'Reading history sends the addresses of the accounts you include to Routescan.'

export const notice =
  'Privacy notice: Routescan service sees them with your IP and can tell they belong together.'

export const readable = (address: Address) =>
  !routescan.chains.some((chain) => known.at(chain, address))

type Step = Effect<Address, Valued>

type Row = { id: string; chain: number; time: number; effect: Step }

export const marks: Record<Step['kind'], { icon: IconSvgElement; hue: Hue }> = {
  swap: { icon: icons.repeat, hue: 'blue' },
  move: { icon: icons.transfer, hue: 'brass' },
  reward: { icon: icons.percent, hue: 'green' },
  deposit: { icon: icons.bank, hue: 'brass' },
  withdrawal: { icon: icons.bank, hue: 'brass' },
  received: { icon: icons.receive, hue: 'gray' },
  sent: { icon: MoneySend01Icon, hue: 'gray' },
  fee: { icon: icons.fuel, hue: 'gray' },
}

type Candidate = Reading['candidates'][number]

const pools: Record<Pool, string> = {
  v2: 'a V2 style pool',
  v3: 'a V3 style pool',
  curve: 'a Curve style pool',
}

const paint: Record<Known['kind'], Hue> = {
  staking: 'green',
  vesting: 'lime',
  dex: 'blue',
  wrapped: 'gray',
  token: 'gray',
}

export const venue = (exchange: Exchange) => (exchange === 'Other' ? 'another exchange' : exchange)

const sum = ({ amount, symbol }: Valued, start = false): ReactNode =>
  amount === null ? (
    `${start ? 'An' : 'an'} unlisted token`
  ) : symbol ? (
    <Amount value={amount} symbol={symbol} />
  ) : (
    <>
      <Amount value={amount} /> of an unlisted token
    </>
  )

const sums = (amounts: readonly Valued[], start = false): ReactNode =>
  amounts.map((amount, index) => (
    <span key={`${amount.wallet} ${amount.assetId}`}>
      {index > 0 && ', '}
      {sum(amount, start && index === 0)}
    </span>
  ))

const lead = (effect: Step) => (effect.kind === 'swap' ? effect.sold[0] : effect.amount)

const worth = (effect: Step) => {
  if (effect.kind !== 'swap') return effect.amount.value
  const total = (side: readonly Valued[]) =>
    side.reduce<number | null>(
      (all, { value }) => (all === null || value === null ? null : all + value),
      0,
    )
  return total(effect.bought) ?? total(effect.sold)
}

const quiet: Fold<Row> = {
  when: ({ effect }) =>
    effect.kind === 'fee' ||
    ((effect.kind === 'received' || effect.kind === 'sent') && effect.unsought),
  label: (count) => plural(count, 'fee or unsought token', 'fees and unsought tokens'),
}

export function Included({
  id,
  name,
  address,
  checked,
}: Pick<EvmAccount, 'id' | 'name' | 'address'> & { checked: boolean }) {
  const { db } = root.useRouteContext()
  const router = useRouter()
  return (
    <Switch
      label={`Include ${name}`}
      checked={checked}
      onChange={async (next) => {
        await db.write(...(next ? adopt(id, address, routescan.chains) : exclude(id)))
        await router.invalidate()
      }}
    />
  )
}

function useWallets() {
  const { institutions } = root.useLoaderData()
  return useMemo(() => {
    const wallets = new Map(
      institutions.flatMap((institution) =>
        institution.accounts.flatMap(({ id, address, name }) =>
          address ? [[address, { id, name, institution }] as const] : [],
        ),
      ),
    )
    return {
      wallets,
      name: (address: Address) => wallets.get(address)?.name ?? short(address),
    }
  }, [institutions])
}

function useAnswers() {
  const { db } = root.useRouteContext()
  const router = useRouter()
  const { wallets } = useWallets()
  return (
    chain: number,
    address: Address,
    institution: Institution | undefined,
    tagged: boolean,
  ) => {
    const action = scoped({ id: address, name: short(address) }, 'Actions')
    const write =
      (...statements: Parameters<typeof db.write>) =>
      async () => {
        await db.write(...statements)
        await router.invalidate()
      }
    const account = wallets.get(address)
    return [
      ...(account
        ? [
            action(
              'include',
              'Include',
              'plus',
              write(...adopt(account.id, address, routescan.chains)),
            ),
          ]
        : institution
          ? [action('mine', 'Mine', 'plus', { kind: 'add-account', institution, address })]
          : []),
      action('external', 'Not mine', 'xmark', write(tag(chain, address, { kind: 'external' }))),
      ...exchanges.map((exchange) =>
        action(
          `at ${exchange}`,
          `At ${venue(exchange)}`,
          'tag',
          write(tag(chain, address, { kind: 'exchange', exchange })),
        ),
      ),
      ...(tagged
        ? [action('forget', 'Forget answer', 'arrow.uturn.backward', write(untag(chain, address)))]
        : []),
    ]
  }
}

export function Confirm({ candidates }: { candidates: readonly Candidate[] }) {
  const { wallets, name } = useWallets()
  const answers = useAnswers()
  const why = (evidence: Evidence) => {
    switch (evidence.kind) {
      case 'paid':
        return `${name(evidence.by)} sent it value ${plural(evidence.times, 'time')}.`
      case 'returned':
        return 'It paid you back.'
      case 'claimed':
        return `A reward claim of ${name(evidence.by)} paid it.`
      case 'claimant':
        return `Its reward claim paid ${name(evidence.to)}.`
    }
  }
  const linked = ({ evidence }: Candidate) =>
    evidence.flatMap((found) => ('by' in found ? [found.by] : 'to' in found ? [found.to] : []))[0]
  const columns: readonly Column<Candidate>[] = [
    {
      id: 'address',
      header: 'Address',
      cell: ({ address }) => (
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate font-medium">{address}</span>
          <Copy text={address} label="Copy address" />
        </span>
      ),
      width: 'fill',
    },
    {
      id: 'why',
      header: 'Why',
      cell: ({ evidence }) => evidence.map(why).join(' '),
      width: 'fill',
    },
  ]
  return (
    <Section title="To confirm">
      <DataTable
        columns={columns}
        rows={candidates}
        rowKey={({ chain, address }) => `${chain}:${address}`}
        actions={{
          items: (row) => {
            const own = linked(row)
            return answers(row.chain, row.address, own && wallets.get(own)?.institution, false)
          },
          button: 'Answer',
        }}
      />
    </Section>
  )
}

export function Flowed({ events, currency }: Pick<Reading, 'events' | 'currency'>) {
  const { name } = useWallets()
  const compact = useCompact(currency)
  const [range, setRange] = useState(() => period('year', monthAt(events[0]?.time ?? Date.now())))
  const flow = useMemo(() => graph(events, range), [events, range])
  const label = (ref: Ref, side: 'in' | 'out' | undefined): string => {
    switch (ref.kind) {
      case 'wallet':
        return name(ref.address)
      case 'known':
        return ref.name
      case 'exchange':
        return ref.exchange === 'Other' ? 'Other exchange' : ref.exchange
      case 'reward':
        return ref.source
      case 'dex':
        return side === 'in' ? 'From DEXes' : 'To DEXes'
      case 'others':
        return side === 'in' ? 'Other senders' : 'Other recipients'
      case 'gas':
        return 'Gas'
      case 'held':
        return side === 'in' ? 'Held before' : 'Still held'
      case 'other':
        return 'Other'
    }
  }
  const hue = (ref: Ref, leaf: boolean): Hue | undefined => {
    switch (ref.kind) {
      case 'wallet':
        return leaf ? 'brass' : undefined
      case 'reward':
        return 'green'
      case 'known':
        return paint[ref.role]
      case 'dex':
        return 'blue'
      case 'exchange':
        return 'brass'
      default:
        return 'gray'
    }
  }
  const nodes = flow.nodes.map(({ id, ref }): Node => {
    const side = id.startsWith('in:') ? 'in' : id.startsWith('out:') ? 'out' : undefined
    const items: readonly Item[] | undefined =
      ref.kind === 'other'
        ? ref.folded.map((fold) => ({
            key: label(fold.ref, side),
            name: label(fold.ref, side),
            value: fold.value,
            color: color(hue(fold.ref, true) ?? 'gray'),
          }))
        : undefined
    return { key: id, label: label(ref, side), hue: hue(ref, !!side), ...(items && { items }) }
  })
  return (
    <Section title="Flow">
      <Card>
        <div className="flex flex-col gap-4">
          <Period range={range} onChange={setRange} />
          <div className="h-96">
            {flow.edges.length ? (
              <SankeyChart
                nodes={nodes}
                links={flow.edges}
                format={(amount) => <Money value={{ amount, currency }} />}
                compact={compact}
              />
            ) : (
              <p className="text-dim">Nothing priced in {spanOf(range.from, range.to)}.</p>
            )}
          </div>
          {flow.unpriced > 0 && (
            <p className="text-caption text-dim">
              {plural(flow.unpriced, 'amount')} without a price on the day{' '}
              {flow.unpriced === 1 ? 'is' : 'are'} left out.
            </p>
          )}
        </div>
      </Card>
    </Section>
  )
}

export function Transactions({ events, currency }: Pick<Reading, 'events' | 'currency'>) {
  const { wallets, name } = useWallets()
  const answers = useAnswers()
  const rows = useMemo(
    () =>
      events.flatMap(({ chain, hash, time, effects }) =>
        effects.map(
          (effect, index): Row => ({ id: `${chain}:${hash}:${index}`, chain, time, effect }),
        ),
      ),
    [events],
  )
  const party = (found: Party<Address>) =>
    found.kind === 'known' ? found.name : found.kind === 'wallet' ? name(found.id) : null
  const note = (effect: Step) => {
    switch (effect.kind) {
      case 'swap':
        return !effect.venue
          ? 'Swap'
          : effect.venue.by === 'event'
            ? `Swap in ${pools[effect.venue.pool]}`
            : effect.venue.role === 'wrapped'
              ? effect.venue.name
              : `Swap on ${effect.venue.name}`
      case 'move':
        return `Move to ${name(effect.to)}`
      case 'reward':
        return `Reward, ${effect.source}`
      case 'deposit':
        return `Deposit at ${venue(effect.exchange)}`
      case 'withdrawal':
        return `Withdrawal from ${venue(effect.exchange)}`
      case 'received': {
        const from = party(effect.from)
        return from ? `Received from ${from}` : 'Minted'
      }
      case 'sent': {
        const to = party(effect.to)
        return to ? `Sent to ${to}` : 'Burned'
      }
      case 'fee':
        return 'Gas'
    }
  }
  const asked = ({ effect }: Row): { address: Address; tagged: boolean } | undefined => {
    if (effect.kind === 'deposit' || effect.kind === 'withdrawal')
      return { address: effect.at, tagged: true }
    const found =
      effect.kind === 'received' ? effect.from : effect.kind === 'sent' ? effect.to : null
    return found?.kind === 'wallet'
      ? { address: found.id, tagged: found.role === 'external' }
      : undefined
  }
  const columns: readonly Column<Row>[] = [
    {
      id: 'what',
      header: 'Transaction',
      cell: ({ effect }) => (
        <span className="flex min-w-0 items-center gap-3">
          <Tile {...marks[effect.kind]} size="sm" />
          <span className="flex min-w-0 gap-2">
            <span className="font-medium">
              {effect.kind === 'swap' ? (
                <>
                  {sums(effect.sold, true)} to {sums(effect.bought)}
                </>
              ) : (
                sum(effect.amount, true)
              )}
            </span>
            <span className="truncate text-dim">{note(effect)}</span>
          </span>
        </span>
      ),
      width: 'fill',
    },
    {
      id: 'wallet',
      header: 'Wallet',
      cell: ({ effect }) => name(lead(effect).wallet),
      sort: ({ effect }) => name(lead(effect).wallet).toLowerCase(),
    },
    { id: 'date', header: 'Date', cell: ({ time }) => day(time), sort: ({ time }) => time },
    {
      id: 'value',
      header: 'Value',
      cell: ({ effect }) => {
        const amount = worth(effect)
        return amount === null ? dash : <Money value={{ amount, currency }} />
      },
      sort: ({ effect }) => worth(effect) ?? 0,
      end: true,
    },
  ]
  return (
    <Section title="Transactions" empty={!rows.length && 'Nothing read yet.'}>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={({ id }) => id}
        initial={{ id: 'date', desc: true }}
        fold={quiet}
        actions={{
          items: (row) => {
            const found = asked(row)
            return found
              ? answers(
                  row.chain,
                  found.address,
                  wallets.get(lead(row.effect).wallet)?.institution,
                  found.tagged,
                )
              : []
          },
          button: 'Answer',
        }}
      />
    </Section>
  )
}

export function Gaps({ holes, mismatched }: Pick<Reading, 'holes' | 'mismatched'>) {
  const { name } = useWallets()
  if (!holes.length && !mismatched) return null
  return (
    <ul className="flex flex-col gap-1 text-dim">
      {holes.map(({ amount, over }) => (
        <li key={`${amount.wallet} ${amount.assetId}`} className="text-negative">
          {name(amount.wallet)} holds {sum(amount)} {over ? 'more' : 'less'} than its transactions
          explain.
        </li>
      ))}
      {mismatched > 0 && (
        <li>{plural(mismatched, 'transaction')} read differently from the explorer's own lists.</li>
      )}
    </ul>
  )
}
