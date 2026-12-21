import { type LinkProps, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { dash, day, listed, plural, sentence, short } from '../core/format.ts'
import { exchanges } from '../data/roles.ts'
import { dayOf, monthOf } from '../data/schema.ts'
import { Button } from '../ui/button.tsx'
import type { Action } from '../ui/command.ts'
import type { Hue } from '../ui/hues.ts'
import type { IconSvgElement } from '../ui/icon.tsx'
import { Section } from '../ui/page.tsx'
import { type SymbolName, symbols } from '../ui/symbols.ts'
import { Activity, type Line, verbs } from './-activity.tsx'
import { type Answer, Ask } from './-ask.tsx'
import {
  ChainFlow,
  type Check,
  DealtWith,
  type Part,
  type Party,
  type Standing,
  WalletCard,
} from './-discovery-cards.tsx'
import { marks, venue } from './-onchain.tsx'
import { type Face, RunCard } from './-run.tsx'
import { monthsIn, trailing } from './-tile.tsx'

type Answers = ReadonlyMap<string, Answer>

type Evidence =
  | { kind: 'paid' }
  | { kind: 'returned' }
  | { kind: 'claimed'; by: string }
  | { kind: 'claimant'; to: string }

type Kind = Line['kind']

type Sum = { value: number; symbol: string | null }

type Effect = {
  kind: Kind
  out: Sum | null
  into: Sum | null
  party: string | null
  peer: string | null
  usd: number | null
}

type Move = readonly [
  kind: Kind,
  out: Sum | null,
  into: Sum | null,
  party: string | null,
  peer: string | null,
  usd: number | null,
]

type Raw = readonly [date: string, wallet: string, gas: number | null, ...moves: Move[]]

type Tx = {
  id: string
  time: number
  wallet: string
  gas: number | null
  effects: readonly Effect[]
}

type When =
  | { state: 'read'; check: Check }
  | { state: 'listing'; found: number }
  | { state: 'waiting' }

type Wallet = { name: string; address: string; when: When }

type Role = 'staking' | 'vesting' | 'dex' | 'wrapped' | 'exchange' | 'wallet' | 'address'

const address = (digit: string) => `0x${digit.repeat(40)}`
const at = (date: string) => Date.parse(`${date}T12:00:00Z`)
const of = (value: number, symbol: string | null): Sum => ({ value, symbol })

const wallets: readonly Wallet[] = [
  { name: 'Main', address: address('a'), when: { state: 'read', check: { state: 'matches' } } },
  {
    name: 'Cold',
    address: address('b'),
    when: { state: 'read', check: { state: 'hole', amount: 0.3, symbol: 'ETH' } },
  },
  { name: 'Ledger', address: address('c'), when: { state: 'listing', found: 120 } },
  { name: 'Travel wallet', address: address('d'), when: { state: 'waiting' } },
]

const [cold, travel] = [address('b'), address('d')]

const candidates: readonly { address: string; evidence: readonly Evidence[] }[] = [
  { address: address('3'), evidence: [{ kind: 'paid' }] },
  { address: address('4'), evidence: [{ kind: 'paid' }, { kind: 'returned' }] },
  { address: address('5'), evidence: [{ kind: 'claimed', by: 'Main' }] },
  { address: address('6'), evidence: [{ kind: 'claimant', to: 'Main' }] },
]

const raws: readonly Raw[] = [
  [
    '2023-01-12',
    'Main',
    null,
    ['received', null, of(250_000, 'ACME'), 'Acme vesting', null, 21_500],
  ],
  ['2023-02-03', 'Main', 6.5, ['reward', null, of(3_200, 'ACME'), 'Acme staking', null, 310]],
  ['2023-03-01', 'Main', 4.9, ['fee', null, null, 'an approval', null, null]],
  [
    '2023-03-14',
    'Main',
    12,
    ['swap', of(120_000, 'ACME'), of(9_800, 'USDC'), 'Uniswap V3', null, 9_800],
  ],
  [
    '2023-03-15',
    'Main',
    9,
    ['swap', of(40_000, 'ACME'), of(1.9, 'ETH'), 'CoW Protocol', null, 3_150],
  ],
  ['2023-03-20', 'Main', 2.1, ['sent', of(5_000, 'USDC'), null, null, cold, 5_000]],
  [
    '2023-04-02',
    'Main',
    5.2,
    ['reward', null, of(2_900, 'ACME'), 'Acme staking', null, 265],
    ['sent', of(2_900, 'ACME'), null, null, address('5'), 265],
  ],
  ['2023-05-09', 'Main', 1.4, ['sent', of(1.2, 'ETH'), null, null, address('3'), 2_200]],
  ['2023-06-18', 'Main', 1.1, ['sent', of(0.4, 'ETH'), null, null, travel, 690]],
  ['2023-08-21', 'Cold', 1.3, ['sent', of(0.8, 'ETH'), null, null, address('3'), 1_350]],
  ['2023-09-30', 'Main', 1, ['sent', of(0.3, 'ETH'), null, null, travel, 500]],
  ['2023-11-06', 'Main', 1.6, ['sent', of(2_000, 'USDC'), null, null, address('4'), 2_000]],
  ['2024-01-15', 'Main', null, ['received', null, of(1_500, 'USDC'), null, address('4'), 1_500]],
  ['2024-03-08', 'Main', null, ['withdrawal', null, of(1.5, 'ETH'), 'Kraken', null, 4_680]],
  ['2024-06-10', 'Main', 3.8, ['reward', null, of(900, 'ACME'), 'Acme staking', null, 74]],
  ['2024-09-03', 'Cold', 3.4, ['swap', of(2, 'ETH'), of(2, 'WETH'), 'Wrapped Ether', null, 5_100]],
  ['2024-11-20', 'Cold', 1.8, ['deposit', of(1, 'ETH'), null, 'Coinbase', null, 3_100]],
  ['2025-02-11', 'Main', null, ['received', null, of(0.5, 'ETH'), null, address('7'), 1_400]],
  ['2025-03-01', 'Cold', null, ['received', null, of(1_000_000, null), null, address('8'), null]],
  ...Array.from(
    { length: 3 },
    (): Raw => [
      '2025-03-02',
      'Cold',
      1.2,
      ['sent', of(1_000, 'USDC'), null, null, address('3'), 1_000],
    ],
  ),
  ...Array.from(
    { length: 24 },
    (_, n): Raw => [
      '2025-03-04',
      'Main',
      null,
      ['received', null, of(0.0004 + (n % 6) * 0.0002, 'ETH'), 'Uniswap', null, 1 + (n % 6) * 0.5],
    ],
  ),
  ...Array.from(
    { length: 6 },
    (): Raw => [
      '2025-03-04',
      'Main',
      null,
      ['received', null, of(0.000001, 'ETH'), null, address('9'), 0],
    ],
  ),
]

const txs: readonly Tx[] = raws.map(([date, wallet, gas, ...moves], index) => ({
  id: String(index),
  time: at(date) + index * 60_000,
  wallet,
  gas,
  effects: moves.map(([kind, out, into, party, peer, usd]) => ({
    kind,
    out,
    into,
    party,
    peer,
    usd,
  })),
}))

const latest = Math.max(...txs.map(({ time }) => time))

const roles: Readonly<Record<string, Role>> = {
  'Acme vesting': 'vesting',
  'Acme staking': 'staking',
  'Uniswap V3': 'dex',
  'CoW Protocol': 'dex',
  Uniswap: 'dex',
  'Wrapped Ether': 'wrapped',
}

const looks: Record<Role, { icon: IconSvgElement; hue: Hue }> = {
  staking: { icon: marks.reward.icon, hue: 'green' },
  vesting: { icon: marks.received.icon, hue: 'lime' },
  dex: { icon: marks.swap.icon, hue: 'blue' },
  wrapped: { icon: marks.swap.icon, hue: 'gray' },
  exchange: { icon: marks.deposit.icon, hue: 'brass' },
  wallet: { icon: marks.move.icon, hue: 'gray' },
  address: { icon: marks.sent.icon, hue: 'gray' },
}

const sides: Partial<Record<Kind, Part['side']>> = {
  received: 'in',
  reward: 'in',
  withdrawal: 'in',
  sent: 'out',
  deposit: 'out',
}

const did: Record<Kind, string | null> = {
  swap: 'swaps',
  move: 'moves',
  reward: 'rewards',
  deposit: 'deposits',
  withdrawal: 'withdrawals',
  received: 'received',
  sent: 'sent',
  fee: null,
}

const tails: Record<Kind, string> = {
  swap: 'on',
  move: 'to',
  reward: 'from',
  deposit: 'to',
  withdrawal: 'from',
  received: 'from',
  sent: 'to',
  fee: '',
}

const transactions: LinkProps = {
  to: '/kit/$entry',
  params: { entry: 'discovery' },
  hash: 'transactions',
}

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

const times = (count: number) => (count === 1 ? 'once' : `${count} times`)

const coin = (sum: Sum | null) => (sum ? [{ amount: sum.value, symbol: sum.symbol }] : [])

const quiet = ({ kind, into }: Effect) => kind === 'fee' || into?.symbol === null

export function KitDiscovery() {
  const navigate = useNavigate()
  const [answers, setAnswers] = useState<Answers>(new Map())
  const [included, setIncluded] = useState<ReadonlySet<string>>(
    () => new Set(wallets.slice(0, 3).map(({ address }) => address)),
  )
  const mined = [...answers].flatMap(([address, answer]): Wallet[] =>
    answer === 'own' ? [{ name: short(address), address, when: { state: 'waiting' } }] : [],
  )
  const all = [...wallets, ...mined]
  const on = all.filter(({ address }) => included.has(address))
  const names = new Map(all.map(({ address, name }) => [address, name]))
  const read = on.filter(({ when }) => when.state === 'read')
  const readNames = new Set(read.map(({ name }) => name))
  const shown = txs.filter(({ wallet }) => readNames.has(wallet))
  const nameOf = (effect: Effect) =>
    effect.party ?? (effect.peer ? (names.get(effect.peer) ?? short(effect.peer)) : dash)
  const reread = (effect: Effect): Effect => {
    if (!effect.peer) return effect
    if (on.some(({ address }) => address === effect.peer))
      return { ...effect, kind: 'move', party: names.get(effect.peer) ?? null, peer: null }
    const answer = answers.get(effect.peer)
    if (!answer || answer === 'external' || answer === 'own') return effect
    return {
      ...effect,
      kind: effect.kind === 'sent' ? 'deposit' : 'withdrawal',
      party: sentence(venue(answer)),
      peer: null,
    }
  }
  const roleOf = (effect: Effect): Role =>
    (effect.party && roles[effect.party]) ||
    (effect.party && exchanges.some((exchange) => sentence(venue(exchange)) === effect.party)
      ? 'exchange'
      : effect.peer && !names.has(effect.peer)
        ? 'address'
        : 'wallet')
  const reading = shown.map((tx) => ({ ...tx, effects: tx.effects.map(reread) }))

  const settle = (address: string, answer: Answer) =>
    setAnswers(new Map(answers).set(address, answer))
  const include = (address: string, next: boolean) => {
    const set = new Set(included)
    if (next) set.add(address)
    else set.delete(address)
    setIncluded(set)
  }
  const answering = (peer: string): readonly Action[] => {
    const action = (label: string, symbol: SymbolName, answer: Answer): Action => ({
      id: `${answer} ${peer}`,
      group: 'Actions',
      label,
      icon: symbols[symbol],
      symbol,
      run: () => settle(peer, answer),
    })
    return [
      action('Mine', 'plus', 'own'),
      action('Not mine', 'xmark', 'external'),
      ...exchanges.map((exchange) => action(`At ${venue(exchange)}`, 'tag', exchange)),
    ]
  }
  const askable = (peer: string) => !names.has(peer) && !answers.has(peer)

  const standingOf = ({ name, address, when }: Wallet): Standing => {
    if (!included.has(address)) {
      const paid = reading.filter(({ effects }) =>
        effects.some(({ peer, out }) => peer === address && out !== null),
      )
      const senders = [...new Set(paid.map(({ wallet }) => wallet))]
      return {
        state: 'excluded',
        why: paid.length ? `${listed(senders)} sent it money ${times(paid.length)}` : null,
      }
    }
    if (when.state !== 'read') return when
    const own = txs.filter(({ wallet }) => wallet === name)
    const since = Math.min(...own.map(({ time }) => time))
    const keys = trailing(dayOf(latest), monthsIn(dayOf(since), dayOf(latest)))
    return {
      state: 'read',
      count: own.length,
      since,
      months: keys.map((key) => ({
        key,
        value: own.filter(({ time }) => monthOf(time) === key).length,
      })),
      check: when.check,
    }
  }

  const parts = reading.flatMap(({ time, gas, effects }): Part[] => [
    ...effects.flatMap((effect): Part[] => {
      const side = sides[effect.kind]
      if (!side || effect.usd === null || quiet(effect)) return []
      const role = roleOf(effect)
      const other = role === 'address'
      return [
        {
          side,
          key: `${side} ${other ? 'others' : nameOf(effect)}`,
          label: other ? (side === 'in' ? 'Other senders' : 'Other recipients') : nameOf(effect),
          hue: looks[role].hue,
          link: transactions,
          value: effect.usd,
          time,
        },
      ]
    }),
    ...(gas
      ? [
          {
            side: 'out',
            key: 'out gas',
            label: 'Gas',
            hue: 'gray',
            link: transactions,
            value: gas,
            time,
          } as const,
        ]
      : []),
  ])

  const parties = [
    ...Map.groupBy(
      reading.flatMap((tx) =>
        tx.effects
          .filter((effect) => roleOf(effect) !== 'wallet' && !quiet(effect))
          .map((effect) => ({ tx, effect, key: effect.peer ?? nameOf(effect) })),
      ),
      ({ key }) => key,
    ).values(),
  ].flatMap((group): Party[] => {
    const [first] = group
    if (!first) return []
    return [
      {
        key: first.key,
        name: nameOf(first.effect),
        mark: looks[roleOf(first.effect)],
        count: new Set(group.map(({ tx }) => tx.id)).size,
        last: Math.max(...group.map(({ tx }) => tx.time)),
        value: group.reduce((sum, { effect }) => sum + (effect.usd ?? 0), 0),
        did: listed([...new Set(group.flatMap(({ effect }) => did[effect.kind] ?? []))]),
        link: transactions,
      },
    ]
  })

  const lineOf = (tx: Tx, effects: readonly [Effect, ...Effect[]], note: string): Line => {
    const [lead] = effects
    const total = (side: Part['side']) =>
      effects.reduce((sum, { kind, usd }) => (sides[kind] === side ? sum + (usd ?? 0) : sum), 0)
    return {
      id: tx.id,
      time: tx.time,
      kind: lead.kind,
      wallet: tx.wallet,
      note,
      out: coin(lead.out),
      into: coin(lead.into),
      value: lead.usd,
      sums: {
        in: total('in'),
        out: total('out'),
        gas: tx.gas ?? 0,
        unpriced: effects.filter((effect) => !quiet(effect) && effect.usd === null).length,
      },
      quiet: quiet(lead),
      actions: effects.flatMap(({ peer }) => (peer && askable(peer) ? answering(peer) : [])),
    }
  }

  const said = (effect: Effect) =>
    `${effect.kind === 'move' && !effect.out ? 'from' : tails[effect.kind]} ${nameOf(effect)}`.trim()

  const lines = reading.flatMap((tx): Line[] => {
    const [lead, ...rest] = tx.effects
    if (!lead) return []
    const then = rest[0]
    return [
      lineOf(
        tx,
        [lead, ...rest],
        then ? `${said(lead)}, then ${verbs[then.kind].toLowerCase()} ${said(then)}` : said(lead),
      ),
    ]
  })

  const about = (peer: string): readonly Line[] =>
    reading.flatMap((tx) =>
      tx.effects
        .filter((effect) => effect.peer === peer)
        .map((effect) => lineOf(tx, [effect], `${effect.out ? 'from' : 'in'} ${tx.wallet}`)),
    )

  const sent = (list: readonly Line[]) =>
    list.reduce((sum, { kind, value }) => (kind === 'sent' ? sum + (value ?? 0) : sum), 0)

  const asks = candidates
    .filter(({ address }) => !answers.has(address))
    .map((candidate) => ({ ...candidate, lines: about(candidate.address) }))
    .filter(
      ({ lines, evidence }) =>
        lines.length > 0 ||
        evidence.some(
          (found) =>
            (found.kind === 'claimed' && readNames.has(found.by)) ||
            (found.kind === 'claimant' && readNames.has(found.to)),
        ),
    )
    .toSorted((a, b) => sent(b.lines) - sent(a.lines))

  const waiting = on.filter(({ when }) => when.state === 'waiting')
  const listing = on.filter(({ when }) => when.state === 'listing')
  const face: Face = !on.length
    ? {
        line: 'Include a wallet to read its Ethereum history.',
        note: 'Its switch is on its card',
        button: 'Discover',
        hue: 'gray',
      }
    : waiting.length
      ? {
          line: `${listed(waiting.map(({ name }) => name))} ${waiting.length === 1 ? 'is' : 'are'} not read yet.`,
          note: `Discover sends ${waiting.length === 1 ? 'its address' : 'their addresses'} to Routescan, which sees your IP and can tell your wallets belong together.`,
          button: 'Discover',
          hue: 'gray',
          wrap: true,
        }
      : listing.length
        ? {
            line: `${listed(listing.map(({ name }) => name))} ${listing.length === 1 ? 'is' : 'are'} partly read.`,
            note: 'Discover finds the rest',
            button: 'Discover',
            hue: 'gray',
          }
        : {
            line: `${plural(shown.length, 'transaction')} on Ethereum in ${listed([...readNames])}.`,
            note: `Latest on ${day(Math.max(...shown.map(({ time }) => time)))}. Discover adds what is new`,
            button: 'Discover',
            hue: 'gray',
          }

  return (
    <>
      <RunCard
        face={face}
        live={false}
        busy={false}
        disabled={!on.length}
        onPress={() => navigate({ to: '/kit/$entry', params: { entry: 'run' } })}
        meter={null}
        rows={[]}
        loaded={new Set()}
      />
      <div className="@container">
        <div className="tiles">
          {all.map((wallet) => (
            <WalletCard
              key={wallet.address}
              name={wallet.name}
              standing={standingOf(wallet)}
              onInclude={(next) => include(wallet.address, next)}
            />
          ))}
        </div>
      </div>
      <Section
        title="To confirm"
        empty={!asks.length && 'Nothing to confirm.'}
        action={
          answers.size > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setAnswers(new Map())}>
              Reset answers
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-4">
          {asks.map(({ address, evidence, lines }) => (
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
      {parts.length > 0 && (
        <div className="@container">
          <div className="tiles">
            <ChainFlow parts={parts} currency="USD" link={transactions} />
            <DealtWith parties={parties} currency="USD" link={transactions} />
          </div>
        </div>
      )}
      <Activity lines={lines} currency="USD" />
    </>
  )
}
