import { useState } from 'react'
import { dash, short } from '../core/format.ts'
import { exchanges } from '../data/roles.ts'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { type Link, type Node, SankeyChart } from '../ui/charts/sankey.tsx'
import type { Action } from '../ui/command.ts'
import { Section } from '../ui/page.tsx'
import { type SymbolName, symbols } from '../ui/symbols.ts'
import { Activity, type Line } from './-activity.tsx'
import { type Answer, Ask } from './-ask.tsx'
import { venue } from './-discovery.tsx'
import { Money, useCompact } from './-money.tsx'

type Answers = ReadonlyMap<string, Answer>

type Evidence =
  | { kind: 'paid' }
  | { kind: 'returned' }
  | { kind: 'claimed'; by: string }
  | { kind: 'claimant'; to: string }

type Candidate = { address: string; evidence: readonly Evidence[] }

type Kind = Line['kind']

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

const address = (digit: string) => `0x${digit.repeat(40)}`
const at = (date: string) => Date.parse(`${date}T12:00:00Z`)

const candidates: readonly Candidate[] = [
  {
    address: address('3'),
    evidence: [{ kind: 'paid' }],
  },
  { address: address('4'), evidence: [{ kind: 'paid' }, { kind: 'returned' }] },
  { address: address('5'), evidence: [{ kind: 'claimed', by: 'Main' }] },
  { address: address('6'), evidence: [{ kind: 'claimant', to: 'Main' }] },
]

type Raw = readonly [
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

const lines: readonly Raw[] = [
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
  ...Array.from(
    { length: 3 },
    (): Raw => ['2025-03-02', 'sent', 'Cold', of(1_000, 'USDC'), null, null, address('3'), 1_000],
  ),
  ...Array.from(
    { length: 24 },
    (_, n): Raw => [
      '2025-03-04',
      'received',
      'Main',
      null,
      of(0.0004 + (n % 6) * 0.0002, 'ETH'),
      'Uniswap',
      null,
      1 + (n % 6) * 0.5,
    ],
  ),
  ...Array.from(
    { length: 6 },
    (): Raw => ['2025-03-04', 'received', 'Main', null, of(0.000001, 'ETH'), null, address('9'), 0],
  ),
]

const effects: readonly Effect[] = lines.map(
  ([date, kind, wallet, out, into, party, peer, usd], index) => ({
    id: String(index),
    time: at(date) + index * 60_000,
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

const why = (evidence: readonly Evidence[]) => {
  const paid = evidence.some(({ kind }) => kind === 'paid')
  const returned = evidence.some(({ kind }) => kind === 'returned')
  return [
    ...(paid
      ? [
          'You sent it money.',
          returned ? 'It later sent some back.' : 'It never sent anything back.',
        ]
      : []),
    ...evidence.flatMap((found) =>
      found.kind === 'claimed'
        ? [`A reward ${found.by} claimed was paid out to it.`]
        : found.kind === 'claimant'
          ? [`It claimed rewards that were paid out to ${found.to}.`]
          : [],
    ),
  ].join(' ')
}

const read = (effect: Effect, answers: Answers): Effect => {
  const answer = effect.peer ? answers.get(effect.peer) : undefined
  if (!answer || answer === 'external') return effect
  if (answer === 'own') return { ...effect, kind: 'move' }
  return {
    ...effect,
    kind: effect.kind === 'sent' ? 'deposit' : 'withdrawal',
    party: answer === 'Other' ? 'an exchange' : answer,
    peer: null,
  }
}

const tails: Record<Kind, string> = {
  swap: 'on',
  move: 'to',
  reward: 'from',
  deposit: 'to',
  withdrawal: 'from',
  received: 'from',
  sent: 'to',
  fee: 'gas for',
}

const coin = (sum: Sum | null) => (sum ? [{ amount: sum.value, symbol: sum.symbol }] : [])

const entry = (effect: Effect, actions: readonly Action[]): Line => ({
  id: effect.id,
  time: effect.time,
  kind: effect.kind,
  wallet: effect.wallet,
  note: `${effect.kind === 'move' && !effect.out ? 'from' : tails[effect.kind]} ${effect.party ?? (effect.peer ? short(effect.peer) : dash)}`,
  out: coin(effect.out),
  into: coin(effect.into),
  value: effect.usd,
  quiet: effect.quiet,
  actions,
})

const about = (address: string): readonly Line[] =>
  effects
    .filter(({ peer }) => peer === address)
    .map((effect) => ({
      ...entry(effect, []),
      note: `${effect.out ? 'from' : 'in'} ${effect.wallet}`,
    }))

const sent = (lines: readonly Line[]) =>
  lines.reduce((sum, { kind, value }) => (kind === 'sent' ? sum + (value ?? 0) : sum), 0)

const asks = candidates
  .map((candidate) => ({ ...candidate, lines: about(candidate.address) }))
  .toSorted((a, b) => sent(b.lines) - sent(a.lines))

export function KitDiscovery() {
  const [answers, setAnswers] = useState<Answers>(new Map())
  const scale = useCompact('USD')
  const settle = (address: string, answer: Answer) =>
    setAnswers(new Map(answers).set(address, answer))
  const answering = (address: string): readonly Action[] => {
    const action = (label: string, symbol: SymbolName, answer: Answer): Action => ({
      id: `${answer} ${address}`,
      group: 'Actions',
      label,
      icon: symbols[symbol],
      symbol,
      run: () => settle(address, answer),
    })
    return [
      action('Mine…', 'plus', 'own'),
      action('Not mine', 'xmark', 'external'),
      ...exchanges.map((exchange) => action(`At ${venue(exchange)}`, 'tag', exchange)),
    ]
  }
  const open = asks.filter(({ address }) => !answers.has(address))
  return (
    <>
      <Section
        title="To answer"
        empty={!open.length && 'Nothing to answer.'}
        action={
          answers.size > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setAnswers(new Map())}>
              Reset answers
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-4">
          {open.map(({ address, evidence, lines }) => (
            <Ask
              key={address}
              address={address}
              reason={why(evidence)}
              lines={lines}
              currency="USD"
              onAnswer={(answer) => settle(address, answer)}
            />
          ))}
        </div>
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
      <Activity
        lines={effects.map((effect) => {
          const shown = read(effect, answers)
          return entry(shown, shown.peer && !answers.has(shown.peer) ? answering(shown.peer) : [])
        })}
        currency="USD"
      />
    </>
  )
}
