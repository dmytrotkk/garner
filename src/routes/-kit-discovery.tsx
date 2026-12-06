import { type ReactNode, useState } from 'react'
import { dash, day, plural, short } from '../core/format.ts'
import type { Exchange } from '../data/roles.ts'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { type Link, type Node, SankeyChart } from '../ui/charts/sankey.tsx'
import type { Action } from '../ui/command.ts'
import { Copy } from '../ui/copy.tsx'
import { type Column, DataTable, type Fold } from '../ui/data-table.tsx'
import { Label } from '../ui/grid.tsx'
import { Section } from '../ui/page.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { type SymbolName, symbols } from '../ui/symbols.ts'
import { Tile } from '../ui/tile.tsx'
import { marks } from './-discovery.tsx'
import { Amount, Money, useCompact } from './-money.tsx'

type Answer = 'own' | 'external' | Exchange
type Answers = ReadonlyMap<string, Answer>

type Evidence =
  | { kind: 'paid'; times: number }
  | { kind: 'returned' }
  | { kind: 'claimed'; by: string }
  | { kind: 'claimant'; to: string }

type Candidate = { address: string; pseudonym: string; evidence: Evidence; sent: number }

type Kind = keyof typeof marks

type Sum = { value: number; symbol: string | null }

type Effect = {
  id: string
  time: number
  kind: Kind
  wallet: string
  out: Sum | null
  into: Sum | null
  party: string | null
  peer: string | null
  usd: number | null
  quiet: boolean
}

type Job = 'off' | 'idle' | 'running' | 'failed'

const address = (digit: string) => `0x${digit.repeat(40)}`
const at = (date: string) => Date.parse(`${date}T12:00:00Z`)

const candidates: readonly Candidate[] = [
  {
    address: address('3'),
    pseudonym: 'a_5c1e9b02d7f3',
    evidence: { kind: 'paid', times: 2 },
    sent: 3_550,
  },
  {
    address: address('4'),
    pseudonym: 'a_90ab14e6c2d8',
    evidence: { kind: 'returned' },
    sent: 2_000,
  },
  {
    address: address('5'),
    pseudonym: 'a_1f77d3a05be9',
    evidence: { kind: 'claimed', by: 'Main' },
    sent: 265,
  },
  {
    address: address('6'),
    pseudonym: 'a_c4e2086f9a1b',
    evidence: { kind: 'claimant', to: 'Main' },
    sent: 0,
  },
]

type Line = readonly [
  date: string,
  kind: Kind,
  wallet: string,
  out: Sum | null,
  into: Sum | null,
  party: string | null,
  peer: string | null,
  usd: number | null,
]

const of = (value: number, symbol: string | null): Sum => ({ value, symbol })

const lines: readonly Line[] = [
  ['2023-01-12', 'received', 'Main', null, of(250_000, 'ACME'), 'Acme vesting', null, 21_500],
  ['2023-02-03', 'reward', 'Main', null, of(3_200, 'ACME'), 'Acme staking', null, 310],
  ['2023-02-03', 'fee', 'Main', of(0.004, 'ETH'), null, 'a claim', null, 6.5],
  ['2023-03-01', 'fee', 'Main', of(0.003, 'ETH'), null, 'an approval', null, 4.9],
  ['2023-03-14', 'swap', 'Main', of(120_000, 'ACME'), of(9_800, 'USDC'), 'Uniswap V3', null, 9_800],
  ['2023-03-15', 'swap', 'Main', of(40_000, 'ACME'), of(1.9, 'ETH'), 'CoW Protocol', null, 3_150],
  ['2023-03-20', 'move', 'Main', of(5_000, 'USDC'), null, 'Cold', null, 5_000],
  ['2023-04-02', 'reward', 'Main', null, of(2_900, 'ACME'), 'Acme staking', null, 265],
  ['2023-04-02', 'sent', 'Main', of(2_900, 'ACME'), null, null, address('5'), 265],
  ['2023-05-09', 'sent', 'Main', of(1.2, 'ETH'), null, null, address('3'), 2_200],
  ['2023-08-21', 'sent', 'Cold', of(0.8, 'ETH'), null, null, address('3'), 1_350],
  ['2023-11-06', 'sent', 'Main', of(2_000, 'USDC'), null, null, address('4'), 2_000],
  ['2024-01-15', 'received', 'Main', null, of(1_500, 'USDC'), null, address('4'), 1_500],
  ['2024-06-10', 'received', 'Main', null, of(900, 'ACME'), 'Acme staking', null, 74],
  ['2024-09-03', 'swap', 'Cold', of(2, 'ETH'), of(2, 'WETH'), 'Wrapped Ether', null, 5_100],
  ['2025-02-11', 'received', 'Main', null, of(0.5, 'ETH'), null, address('7'), 1_400],
  ['2025-03-01', 'received', 'Cold', null, of(1_000_000, null), null, address('8'), null],
]

const effects: readonly Effect[] = lines.map(
  ([date, kind, wallet, out, into, party, peer, usd], index) => ({
    id: String(index),
    time: at(date),
    kind,
    wallet,
    out,
    into,
    party,
    peer,
    usd,
    quiet: kind === 'fee' || into?.symbol === null,
  }),
)

const faces: Record<Job, { button: string; line: string }> = {
  off: {
    button: 'Switch on',
    line: 'Reading history sends your account addresses to Routescan. It sees them with your IP and can tell which are yours.',
  },
  idle: { button: 'Discover', line: '1,240 transactions in 2 accounts, read through Nov 30.' },
  running: { button: 'Stop', line: 'Loading 340 of 1,240 transactions' },
  failed: { button: 'Resume', line: 'Routescan is limiting requests. Try again in 2 minutes.' },
}

const jobs: readonly { value: Job; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'idle', label: 'Idle' },
  { value: 'running', label: 'Running' },
  { value: 'failed', label: 'Failed' },
]

const nodes: readonly Node[] = [
  { key: 'in:vesting', label: 'Acme vesting', hue: 'lime' },
  { key: 'in:staking', label: 'Acme staking', hue: 'green' },
  { key: 'in:dex', label: 'From DEXes', hue: 'blue' },
  { key: 'in:other', label: 'Other senders', hue: 'gray' },
  { key: 'out:dex', label: 'To DEXes', hue: 'blue' },
  { key: 'out:exchange', label: 'Coinbase', hue: 'brass' },
  { key: 'out:other', label: 'Other recipients', hue: 'gray' },
  { key: 'out:gas', label: 'Gas', hue: 'gray' },
  { key: 'out:held', label: 'Still held', hue: 'gray' },
  { key: 'main', label: 'Main', hue: undefined },
  { key: 'cold', label: 'Cold', hue: undefined },
]

const links: readonly Link[] = [
  { from: 'in:vesting', to: 'main', value: 21_500 },
  { from: 'in:staking', to: 'main', value: 649 },
  { from: 'in:dex', to: 'main', value: 12_950 },
  { from: 'in:other', to: 'main', value: 2_900 },
  { from: 'main', to: 'out:dex', value: 12_950 },
  { from: 'main', to: 'cold', value: 5_000 },
  { from: 'main', to: 'out:exchange', value: 2_200 },
  { from: 'main', to: 'out:other', value: 2_265 },
  { from: 'main', to: 'out:gas', value: 60 },
  { from: 'main', to: 'out:held', value: 15_524 },
  { from: 'cold', to: 'out:exchange', value: 1_350 },
  { from: 'cold', to: 'out:held', value: 3_650 },
]

const why = (evidence: Evidence) => {
  switch (evidence.kind) {
    case 'paid':
      return `You sent it value ${plural(evidence.times, 'time')}. It never paid you.`
    case 'returned':
      return 'You sent it value and it paid you back.'
    case 'claimed':
      return `A reward claim signed by ${evidence.by} paid it.`
    case 'claimant':
      return `Its reward claim paid ${evidence.to}.`
  }
}

const read = (effect: Effect, answers: Answers): Effect => {
  const answer = effect.peer ? answers.get(effect.peer) : undefined
  if (!answer || answer === 'external') return effect
  if (answer === 'own') return { ...effect, kind: 'move' }
  return {
    ...effect,
    kind: effect.kind === 'sent' ? 'deposit' : 'withdrawal',
    party: answer,
    peer: null,
  }
}

const note = ({ kind, out, party, peer }: Effect) => {
  const name = party ?? (peer ? short(peer) : dash)
  switch (kind) {
    case 'swap':
      return `Swap on ${name}`
    case 'move':
      return `Move ${out ? 'to' : 'from'} ${name}`
    case 'reward':
      return `Reward from ${name}`
    case 'deposit':
      return `Deposit to ${name}`
    case 'withdrawal':
      return `Withdrawal from ${name}`
    case 'received':
      return `Received from ${name}`
    case 'sent':
      return `Sent to ${name}`
    case 'fee':
      return `Gas for ${name}`
  }
}

const sum = ({ value, symbol }: Sum): ReactNode =>
  symbol ? (
    <Amount value={value} symbol={symbol} />
  ) : (
    <>
      <Amount value={value} /> of an unlisted token
    </>
  )

const moved = ({ out, into }: Effect): ReactNode =>
  out && into ? (
    <>
      {sum(out)} to {sum(into)}
    </>
  ) : (
    sum(out ?? into ?? { value: 0, symbol: null })
  )

const listed: readonly Column<Effect>[] = [
  {
    id: 'what',
    header: 'Transaction',
    cell: (effect) => (
      <span className="flex min-w-0 items-center gap-3">
        <Tile {...marks[effect.kind]} size="sm" />
        <span className="flex min-w-0 gap-2">
          <span className="font-medium">{moved(effect)}</span>
          <span className="truncate text-dim">{note(effect)}</span>
        </span>
      </span>
    ),
    width: 'fill',
  },
  { id: 'wallet', header: 'Wallet', cell: ({ wallet }) => wallet, sort: ({ wallet }) => wallet },
  { id: 'date', header: 'Date', cell: ({ time }) => day(time), sort: ({ time }) => time },
  {
    id: 'value',
    header: 'Value',
    cell: ({ usd }) => <Money value={usd} />,
    sort: ({ usd }) => usd ?? 0,
    end: true,
  },
]

const quiet: Fold<Effect> = {
  when: (effect) => effect.quiet,
  label: (count) => plural(count, 'fee or unsought token', 'fees and unsought tokens'),
}

const full: readonly Column<Candidate>[] = [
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
  { id: 'why', header: 'Why', cell: ({ evidence }) => why(evidence), width: 'fill' },
]

const compact: readonly Column<Candidate>[] = [
  {
    id: 'address',
    header: 'Address',
    cell: ({ address, evidence }) => <Label text={short(address)} note={why(evidence)} />,
    width: 'fill',
  },
  {
    id: 'pseudonym',
    header: 'Pseudonym',
    cell: ({ pseudonym }) => <span className="text-dim">{pseudonym}</span>,
  },
  {
    id: 'sent',
    header: 'Sent',
    cell: ({ sent }) => <Money value={sent} />,
    sort: ({ sent }) => sent,
    end: true,
  },
]

export function KitDiscovery() {
  const [job, setJob] = useState<Job>('idle')
  const [answers, setAnswers] = useState<Answers>(new Map())
  const scale = useCompact('USD')
  const answering = (address: string): readonly Action[] => {
    const action = (key: string, label: string, symbol: SymbolName, answer: Answer): Action => ({
      id: `${key} ${address}`,
      group: 'Actions',
      label,
      icon: symbols[symbol],
      symbol,
      run: () => setAnswers(new Map(answers).set(address, answer)),
    })
    return [
      action('mine', 'Mine…', 'plus', 'own'),
      action('external', 'Not mine', 'xmark', 'external'),
      action('exchange', 'Exchange…', 'tag', 'Coinbase'),
    ]
  }
  const open = candidates.filter(({ address }) => !answers.has(address))
  const asked = { items: ({ address }: Candidate) => answering(address), button: 'Answer' }
  const face = faces[job]
  return (
    <>
      <Section
        title="Control"
        action={<Segmented label="Job" value={job} options={jobs} onChange={setJob} />}
      >
        <Card>
          <div className="flex items-center justify-between gap-4">
            <p className={job === 'failed' ? 'text-negative' : 'text-dim'}>{face.line}</p>
            <Button variant={job === 'running' ? 'secondary' : 'primary'}>{face.button}</Button>
          </div>
        </Card>
      </Section>
      <Section
        title="To confirm"
        empty={!open.length && 'Nothing to confirm.'}
        action={
          answers.size > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setAnswers(new Map())}>
              Reset answers
            </Button>
          )
        }
      >
        <DataTable columns={full} rows={open} rowKey={({ address }) => address} actions={asked} />
      </Section>
      <Section title="To confirm, compact" empty={!open.length && 'Nothing to confirm.'}>
        <DataTable
          columns={compact}
          rows={open}
          rowKey={({ address }) => address}
          actions={asked}
        />
      </Section>
      <Section title="Flow">
        <Card>
          <div className="h-96">
            <SankeyChart
              nodes={nodes}
              links={links}
              format={(amount) => <Money value={amount} />}
              compact={scale}
            />
          </div>
        </Card>
      </Section>
      <Section title="Transactions">
        <DataTable
          columns={listed}
          rows={effects.map((effect) => read(effect, answers))}
          rowKey={({ id }) => id}
          initial={{ id: 'date', desc: true }}
          fold={quiet}
          actions={{
            items: ({ peer }) => (peer && !answers.has(peer) ? answering(peer) : []),
            button: 'Answer',
          }}
        />
      </Section>
    </>
  )
}
