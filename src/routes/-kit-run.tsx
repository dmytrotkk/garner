import { useEffect, useState } from 'react'
import { dayMs, plural, quantity } from '../core/format.ts'
import type { Move } from '../data/discovery.ts'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { Section } from '../ui/page.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { seeded } from './-kit-tables.tsx'
import { type Face, type Meter, type Row, RunCard, remaining } from './-run.tsx'

type Wallet = 'Main' | 'Cold'

type Found = Row & { wallet: Wallet }

type Batch = { wallet: Wallet; reach: number; lands: number }

type Plan = {
  before: readonly Found[]
  added: readonly Found[]
  batches: readonly Batch[]
  listed: number
  failAt: number | null
}

type Phase = 'listing' | 'loading' | 'pricing' | 'done' | 'failed'

type Snapshot = {
  phase: Phase
  wallet: Wallet
  found: readonly Found[]
  feed: readonly Found[]
  loaded: ReadonlySet<string>
  share: number
  done: number
  total: number
}

type Run =
  | { state: 'idle'; at: number }
  | { state: 'running'; from: number; since: number }
  | { state: 'stopping'; at: number }
  | { state: 'failed'; at: number }

const pace = 600
const now = Date.parse('2026-11-28T12:00:00Z')
const month30 = 30 * dayMs

const coins = {
  ETH: { coin: 'coingecko:ethereum', symbol: 'ETH' },
  USDC: { coin: 'coingecko:usd-coin', symbol: 'USDC' },
  SKL: { coin: 'coingecko:skale', symbol: 'SKL' },
  USDT: { coin: 'coingecko:tether', symbol: 'USDT' },
} as const

const symbols = ['ETH', 'USDC', 'SKL', 'USDT'] as const

function history(wallet: Wallet, start: string, end: number, count: number, seed: number) {
  const random = seeded(seed)
  const from = Date.parse(start)
  const slots = Math.ceil((end - from) / month30)
  const edges: number[] = []
  for (let slot = 0; slot < slots; slot++) edges.push((edges.at(-1) ?? 0) + random() ** 3)
  const amount = (symbol: (typeof symbols)[number]) =>
    symbol === 'ETH' ? Math.round(random() * 200) / 100 : Math.round(random() * 3000) + 5
  const pick = () => symbols[Math.floor(random() * symbols.length)] ?? 'ETH'
  return Array.from({ length: count }, (_, at): Found => {
    const share = random() * (edges.at(-1) ?? 0)
    const slot = Math.max(
      0,
      edges.findIndex((edge) => edge >= share),
    )
    const time = Math.min(end, from + (slot + random()) * month30)
    const kind = random()
    const symbol = pick()
    const moves: readonly Move[] =
      kind < 0.06
        ? []
        : kind < 0.16
          ? [
              { ...coins.USDC, amount: -amount('USDC') },
              { ...coins.ETH, amount: amount('ETH') },
            ]
          : [{ ...coins[symbol], amount: (kind < 0.55 ? -1 : 1) * amount(symbol) }]
    const id = `${wallet} ${at}`
    return { id, tx: id, time, wallet, moves }
  })
}

const byTime = (a: Found, b: Found) => a.time - b.time

const everything = [
  ...history('Main', '2021-03-01', now - 7 * dayMs, 900, 7),
  ...history('Cold', '2019-08-01', Date.parse('2023-12-31'), 384, 11),
].sort(byTime)

const fresh: readonly Found[] = [
  {
    id: 'Main fresh 0',
    tx: 'Main fresh 0',
    time: now - 3 * dayMs,
    wallet: 'Main',
    moves: [{ ...coins.ETH, amount: -0.25 }],
  },
  {
    id: 'Main fresh 1',
    tx: 'Main fresh 1',
    time: now - dayMs,
    wallet: 'Main',
    moves: [{ ...coins.USDC, amount: 1200 }],
  },
]

const first: Plan = {
  before: [],
  added: everything,
  batches: [
    { wallet: 'Main', reach: Date.parse('2024-06-30'), lands: 4 * pace },
    { wallet: 'Main', reach: now, lands: 8 * pace },
    { wallet: 'Cold', reach: now, lands: 15 * pace },
  ],
  listed: 17 * pace,
  failAt: null,
}

const plans = {
  first,
  again: {
    before: everything,
    added: fresh,
    batches: [
      { wallet: 'Main', reach: now, lands: 4 * pace },
      { wallet: 'Cold', reach: now, lands: 11 * pace },
    ],
    listed: 13 * pace,
    failAt: null,
  },
  failed: { ...first, failAt: 514 },
} satisfies Record<string, Plan>

type Scenario = keyof typeof plans

const scenarios = [
  { value: 'first', label: 'First read' },
  { value: 'again', label: 'Again' },
  { value: 'failed', label: 'Failing' },
] as const

const speeds = [
  { value: '1', label: '1×' },
  { value: '10', label: '10×' },
  { value: '60', label: '60×' },
] as const

const perTx = 3 * pace

const pricing = 8 * pace

const end = (plan: Plan) => plan.listed + plan.added.length * perTx + pricing

const failure = (plan: Plan) =>
  plan.failAt === null ? Number.POSITIVE_INFINITY : plan.listed + plan.failAt * perTx

function snapshot(plan: Plan, t: number, failing: boolean): Snapshot {
  const landed = plan.batches.filter(({ lands }) => lands <= t)
  const listed = landed.flatMap((batch, at) => {
    const prior = Math.max(
      Number.NEGATIVE_INFINITY,
      ...landed
        .slice(0, at)
        .filter(({ wallet }) => wallet === batch.wallet)
        .map(({ reach }) => reach),
    )
    return plan.added.filter(
      ({ wallet, time }) => wallet === batch.wallet && time > prior && time <= batch.reach,
    )
  })
  const wallet = (plan.batches.find(({ lands }) => lands > t) ?? plan.batches.at(-1))?.wallet
  const total = plan.added.length
  const done = Math.max(0, Math.min(total, Math.floor((t - plan.listed) / perTx)))
  const loaded = [...plan.before, ...plan.added.slice(0, done)]
  const flight = [...plan.before, ...plan.added.slice(0, done + 1)]
  const base = {
    wallet: wallet ?? 'Main',
    found: [...plan.before, ...listed].sort(byTime),
    loaded: new Set(loaded.map(({ tx }) => tx)),
    total,
    done,
  }
  if (t < plan.listed)
    return {
      ...base,
      phase: 'listing',
      feed: [...plan.before, ...listed],
      share: t / plan.listed,
    }
  if (failing && t >= failure(plan))
    return { ...base, phase: 'failed', feed: flight, share: done / total }
  if (done < total) return { ...base, phase: 'loading', feed: flight, share: done / total }
  return t < end(plan)
    ? {
        ...base,
        phase: 'pricing',
        feed: loaded,
        share: (t - plan.listed - total * perTx) / pricing,
      }
    : { ...base, phase: 'done', feed: loaded, share: 1 }
}

function useSim(scenario: Scenario) {
  const plan = plans[scenario]
  const [run, setRun] = useState<Run>({ state: 'idle', at: 0 })
  const [speed, setSpeed] = useState<(typeof speeds)[number]['value']>('10')
  const [, setClock] = useState(0)
  const rate = Number(speed)
  const t = run.state === 'running' ? run.from + (Date.now() - run.since) * rate : run.at
  const origin = run.state === 'running' ? run.from : run.at
  const snap = snapshot(plan, t, run.state === 'failed' || origin < failure(plan))

  useEffect(() => {
    if (run.state !== 'running') return
    const timer = setInterval(() => setClock(Date.now()), 100)
    return () => clearInterval(timer)
  }, [run.state])

  useEffect(() => {
    if (run.state === 'stopping') {
      const timer = setTimeout(() => setRun({ state: 'idle', at: run.at }), 1200)
      return () => clearTimeout(timer)
    }
    if (run.state !== 'running') return
    if (snap.phase === 'failed') setRun({ state: 'failed', at: failure(plan) })
    else if (snap.phase === 'done') setRun({ state: 'idle', at: end(plan) })
  }, [run, snap.phase, plan])

  return {
    plan,
    run,
    snap,
    speed,
    restart: () => setRun({ state: 'idle', at: 0 }),
    start: () =>
      setRun({
        state: 'running',
        from: t >= end(plan) ? 0 : t,
        since: Date.now(),
      }),
    stop: () => setRun({ state: 'stopping', at: t }),
    pace: (next: (typeof speeds)[number]['value']) => {
      if (run.state === 'running') setRun({ state: 'running', from: t, since: Date.now() })
      setSpeed(next)
    },
  }
}

const added = (snap: Snapshot, plan: Plan) => snap.found.length - plan.before.length

function face(snap: Snapshot, run: Run, plan: Plan): Face {
  if (run.state === 'stopping')
    return {
      line: 'Stopping',
      note: 'Finishing the request in flight',
      button: 'Stop',
      hue: 'gray',
    }
  if (run.state === 'failed')
    return {
      line: 'Routescan refused a request.',
      note: `${quantity(snap.done)} of ${quantity(snap.total)} loaded, Resume goes on from there`,
      button: 'Resume',
      hue: 'red',
    }
  if (run.state === 'idle') {
    if (run.at === 0)
      return plan.before.length
        ? {
            line: `${plural(plan.before.length, 'transaction')} in 2 accounts.`,
            note: 'Discover adds what is new since the last read',
            button: 'Discover',
            hue: 'gray',
          }
        : {
            line: 'Main and Cold are included.',
            note: 'Discover reads their history from Routescan',
            button: 'Discover',
            hue: 'gray',
          }
    if (snap.phase === 'done')
      return {
        line: `${plural(snap.found.length, 'transaction')} in 2 accounts.`,
        note: 'Up to date',
        button: 'Discover',
        hue: 'green',
      }
    return {
      line: `Stopped at ${quantity(snap.done)} of ${quantity(snap.total)}.`,
      note: 'Resume goes on from there',
      button: 'Resume',
      hue: 'gray',
    }
  }
  if (snap.phase === 'listing')
    return {
      line: `Listing ${snap.wallet}`,
      note: added(snap, plan)
        ? `${plural(added(snap, plan), 'transaction')} found so far`
        : 'Asking Routescan for its history',
      button: 'Stop',
      hue: 'blue',
    }
  if (snap.phase === 'loading')
    return {
      line: `Loading ${quantity(snap.done)} of ${quantity(snap.total)}`,
      note: remaining((snap.total - snap.done) * perTx),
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

const order: Record<Phase, Meter['at']> = {
  listing: 0,
  loading: 1,
  failed: 1,
  pricing: 2,
  done: 3,
}

function meter({ phase, share }: Snapshot): Meter {
  const at = order[phase]
  const part = (index: number) => (index < at ? 1 : index === at ? share : 0)
  return { list: part(0), load: part(1), price: part(2), at, failed: phase === 'failed' }
}

export function KitRun() {
  const [scenario, setScenario] = useState<Scenario>('first')
  const sim = useSim(scenario)
  const { run, snap, plan } = sim
  const live = run.state === 'running'

  return (
    <>
      <Section title="Run">
        <RunCard
          face={face(snap, run, plan)}
          live={live}
          busy={live || run.state === 'stopping'}
          disabled={run.state === 'stopping'}
          onPress={live ? sim.stop : sim.start}
          meter={meter(snap)}
          rows={snap.feed}
          loaded={snap.loaded}
        />
      </Section>
      <Card
        title="Simulation"
        description="Invented wallets, timed like a real read: a request every 600ms, a listing batch of four, three for each transaction loaded."
      >
        <div className="flex items-center gap-3">
          <Segmented
            label="Scenario"
            value={scenario}
            options={scenarios}
            onChange={(next) => {
              setScenario(next)
              sim.restart()
            }}
          />
          <Segmented label="Speed" value={sim.speed} options={speeds} onChange={sim.pace} />
          <Button variant="ghost" size="sm" onClick={sim.restart}>
            Reset
          </Button>
        </div>
      </Card>
    </>
  )
}
