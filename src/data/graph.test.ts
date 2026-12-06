import { expect, test } from 'bun:test'
import type { Effect, Event } from './classify.ts'
import { type Flow, graph } from './graph.ts'
import type { Address, DeploymentId } from './schema.ts'
import type { Valued } from './values.ts'

const address = (pair: string): Address => `0x${pair.repeat(20)}`
const main = address('a1')
const cold = address('a2')
const vault = address('a3')
const friend = address('b1')
const native: DeploymentId = 'eip155:1/native'
const range = { from: '2024-01', to: '2024-12' } as const

const worth = (wallet: Address, value: number | null): Valued => ({
  wallet,
  assetId: native,
  quantity: 1n,
  amount: 1,
  symbol: 'ETH',
  value,
})

type Step = Effect<Address, Valued>

const move = (from: Address, to: Address, value: number): Step => ({
  kind: 'move',
  to,
  amount: worth(from, value),
})

let count = 0
const event = (...effects: [Step, ...Step[]]): Event<Address, Valued> => ({
  chain: 1,
  hash: `0x${(++count).toString(16).padStart(64, '0')}`,
  time: Date.parse('2024-06-01T12:00:00Z'),
  effects,
})

const links = (flow: Flow) =>
  Object.fromEntries(flow.edges.map(({ from, to, value }) => [`${from} > ${to}`, value]))
const edges = (events: readonly Event<Address, Valued>[], limit?: number) =>
  links(graph(events, range, limit))

const stranger = { kind: 'wallet', id: friend, role: 'unknown' } as const
const staking = { kind: 'known', role: 'staking', name: 'Acme staking' } as const
const main$ = `wallet:${main}`
const cold$ = `wallet:${cold}`

test('each effect is one link in the display currency, and a wallet closes on what it still holds', () => {
  expect(
    edges([
      event(
        { kind: 'reward', source: 'Acme bounty', amount: worth(main, 100) },
        { kind: 'received', from: staking, amount: worth(main, 40), unsought: false },
        { kind: 'received', from: stranger, amount: worth(main, 10), unsought: false },
        { kind: 'withdrawal', exchange: 'Kraken', at: friend, amount: worth(main, 5) },
        { kind: 'move', to: cold, amount: worth(main, 60) },
        { kind: 'deposit', exchange: 'Kraken', at: friend, amount: worth(cold, 20) },
        { kind: 'sent', to: stranger, amount: worth(main, 30), unsought: false },
        { kind: 'fee', amount: worth(main, 1) },
      ),
    ]),
  ).toEqual({
    [`in:reward:Acme bounty > ${main$}`]: 100,
    [`in:staking:Acme staking > ${main$}`]: 40,
    [`in:others > ${main$}`]: 10,
    [`in:exchange:Kraken > ${main$}`]: 5,
    [`${main$} > ${cold$}`]: 60,
    [`${cold$} > out:exchange:Kraken`]: 20,
    [`${main$} > out:others`]: 30,
    [`${main$} > out:gas`]: 1,
    [`${main$} > out:held`]: 64,
    [`${cold$} > out:held`]: 40,
  })
})

test('a swap leaves through its venue and comes back from it, and a wrap is no flow', () => {
  const sold = [worth(main, 50)] as const
  const bought = [worth(cold, 48)] as const
  expect(
    edges([
      event({ kind: 'swap', venue: { by: 'known', role: 'dex', name: 'Acme swap' }, sold, bought }),
      event({ kind: 'swap', venue: { by: 'event', pool: 'v2' }, sold, bought }),
      event({ kind: 'swap', venue: null, sold, bought }),
      event({
        kind: 'swap',
        venue: { by: 'known', role: 'wrapped', name: 'Wrapped' },
        sold,
        bought,
      }),
    ]),
  ).toEqual({
    [`${main$} > out:dex:Acme swap`]: 50,
    [`in:dex:Acme swap > ${cold$}`]: 48,
    [`${main$} > out:dex`]: 100,
    [`in:dex > ${cold$}`]: 96,
    [`in:held > ${main$}`]: 150,
    [`${cold$} > out:held`]: 144,
  })
})

test('moves both ways net to one link, and a loop gives up its smallest move to two leaves', () => {
  expect(edges([event(move(main, cold, 70), move(cold, main, 30))])).toEqual({
    [`${main$} > ${cold$}`]: 40,
    [`in:held > ${main$}`]: 40,
    [`${cold$} > out:held`]: 40,
  })
  const loop = edges([event(move(main, cold, 70), move(cold, vault, 50), move(vault, main, 20))])
  expect(loop).toEqual({
    [`${main$} > ${cold$}`]: 70,
    [`${cold$} > wallet:${vault}`]: 50,
    [`wallet:${vault} > out:wallet:${main}`]: 20,
    [`in:wallet:${vault} > ${main$}`]: 20,
    [`in:held > ${main$}`]: 50,
    [`${cold$} > out:held`]: 20,
    [`wallet:${vault} > out:held`]: 30,
  })
})

test('unpriced amounts are counted, unsought ones and other periods are left out', () => {
  const flow = graph(
    [
      event(
        { kind: 'received', from: stranger, amount: worth(main, null), unsought: false },
        { kind: 'received', from: stranger, amount: worth(main, 9), unsought: true },
        { kind: 'fee', amount: worth(main, null) },
      ),
      {
        ...event({ kind: 'fee', amount: worth(main, 3) }),
        time: Date.parse('2023-12-31T23:00:00Z'),
      },
    ],
    range,
  )
  expect(flow).toEqual({ nodes: [], edges: [], unpriced: 2 })
})

test('past the limit the smallest named leaves of a side fold into one, with what they held', () => {
  const paid = (name: string, value: number): Step => ({
    kind: 'reward',
    source: name,
    amount: worth(main, value),
  })
  const flow = graph([event(paid('a', 50), paid('b', 30), paid('c', 20), paid('d', 10))], range, 2)
  expect(links(flow)).toEqual({
    [`in:reward:a > ${main$}`]: 50,
    [`in:reward:b > ${main$}`]: 30,
    [`in:other > ${main$}`]: 30,
    [`${main$} > out:held`]: 110,
  })
  expect(flow.nodes.find(({ id }) => id === 'in:other')?.ref).toEqual({
    kind: 'other',
    folded: [
      { ref: { kind: 'reward', source: 'c' }, value: 20 },
      { ref: { kind: 'reward', source: 'd' }, value: 10 },
    ],
  })
  expect(flow.nodes[0]).toEqual({ id: main$, ref: { kind: 'wallet', address: main } })
  expect(edges([event(paid('a', 50), paid('b', 30), paid('c', 20))], 2)).toHaveProperty([
    `in:reward:c > ${main$}`,
  ])
})

test('only a move on a loop is rerouted: moves into and out of the loop stay links', () => {
  const side = address('a4')
  const flow = edges([
    event(
      move(main, cold, 500),
      move(cold, vault, 400),
      move(vault, main, 300),
      move(side, main, 5),
      move(vault, friend, 7),
    ),
  ])
  expect(flow).toMatchObject({
    [`${main$} > ${cold$}`]: 500,
    [`${cold$} > wallet:${vault}`]: 400,
    [`wallet:${side} > ${main$}`]: 5,
    [`wallet:${vault} > wallet:${friend}`]: 7,
    [`wallet:${vault} > out:wallet:${main}`]: 300,
    [`in:wallet:${vault} > ${main$}`]: 300,
  })
})
