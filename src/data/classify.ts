import type { Touched } from './crawl.ts'
import type { Send } from './decode.ts'
import { native } from './explorer.ts'
import { type Claim, type Known, type Pool, pools } from './known.ts'
import { claimant, type Exchange, type Read, type Role } from './roles.ts'
import type { Address, DeploymentId, Hash } from './schema.ts'

export type Held = { wallet: Address; assetId: DeploymentId; quantity: bigint }

export type Party<Id> =
  | { kind: 'wallet'; id: Id; role: 'candidate' | 'external' | 'unknown' }
  | { kind: 'known'; role: Known['kind']; name: Known['name'] }
  | { kind: 'nobody' }

export type Venue =
  | { by: 'known'; role: 'dex' | 'wrapped'; name: Known['name'] }
  | { by: 'event'; pool: Pool }

export type Effect<Id, A> =
  | { kind: 'swap'; venue: Venue | null; sold: readonly [A, ...A[]]; bought: readonly [A, ...A[]] }
  | { kind: 'move'; to: Id; amount: A }
  | { kind: 'reward'; source: Claim['name']; amount: A }
  | { kind: 'deposit'; exchange: Exchange; at: Id; amount: A }
  | { kind: 'withdrawal'; exchange: Exchange; at: Id; amount: A }
  | { kind: 'received'; from: Party<Id>; amount: A; unsought: boolean }
  | { kind: 'sent'; to: Party<Id>; amount: A; unsought: boolean }
  | { kind: 'fee'; amount: A }

export type Event<Id = Address, A = Held> = {
  chain: number
  hash: Hash
  time: number
  effects: readonly [Effect<Id, A>, ...Effect<Id, A>[]]
}

export type View = {
  role: (chain: number, address: Address) => Role
  sought: (assetId: DeploymentId) => boolean
}

export type Seen = Touched & { wallet: Address }

type Step = Effect<Address, Held>

function reader(chain: number, { role }: View) {
  const of = (address: Address | null) => (address ? role(chain, address) : null)
  const mine = (address: Address | null) => of(address)?.kind === 'own'
  const party = (address: Address | null): Party<Address> => {
    const found = of(address)
    if (!address || !found) return { kind: 'nobody' }
    if (found.kind === 'known')
      return { kind: 'known', role: found.known.kind, name: found.known.name }
    return {
      kind: 'wallet',
      id: address,
      role: found.kind === 'candidate' || found.kind === 'external' ? found.kind : 'unknown',
    }
  }
  const out = (to: Address | null, amount: Held, unsought: boolean): Step => {
    const found = of(to)
    if (to && found?.kind === 'own') return { kind: 'move', to, amount }
    if (to && found?.kind === 'exchange')
      return { kind: 'deposit', exchange: found.exchange, at: to, amount }
    return { kind: 'sent', to: party(to), amount, unsought }
  }
  const into = (from: Address | null, amount: Held, unsought: boolean): Step => {
    const found = of(from)
    if (from && found?.kind === 'exchange')
      return { kind: 'withdrawal', exchange: found.exchange, at: from, amount }
    return { kind: 'received', from: party(from), amount, unsought }
  }
  return { mine, out, into }
}

function venue({ tx }: Read, sides: readonly Held[], { role }: View): Venue | null {
  const named = (address: Address | undefined | null, kind: Known['kind']) => {
    const found = address ? role(tx.chain, address) : null
    return found?.kind === 'known' && found.known.kind === kind ? found.known.name : null
  }
  const [token, ...more] = sides.filter(({ assetId }) => assetId !== native(tx.chain))
  const wrap =
    sides.length === 2 && token && !more.length
      ? named(token.assetId.split('/erc20:')[1] as Address | undefined, 'wrapped')
      : null
  if (wrap) return { by: 'known', role: 'wrapped', name: wrap }
  const name =
    named(tx.to, 'dex') ?? tx.logs.map(({ address }) => named(address, 'dex')).find(Boolean)
  if (name) return { by: 'known', role: 'dex', name }
  const pool = tx.logs.map(({ topics: [topic] }) => topic && pools.get(topic)).find(Boolean)
  return pool ? { by: 'event', pool } : null
}

const event = (chain: number, hash: Hash, time: number, [first, ...rest]: Step[]): Event | null =>
  first ? { chain, hash, time, effects: [first, ...rest] } : null

export function classify(each: Read, view: View): Event | null {
  const { tx, sends, claims } = each
  const { mine, out, into } = reader(tx.chain, view)
  const signed = mine(tx.from)
  const effects: Step[] = []
  const claimed = new Set<Send['leg']>()
  const net = new Map<string, Held>()
  const singles: Step[] = []

  for (const claim of claims) {
    const wallet = claimant(each, claim, mine)
    if (!wallet) continue
    claimed.add(claim.leg)
    const amount = { wallet, assetId: claim.assetId, quantity: claim.quantity }
    effects.push({ kind: 'reward', source: claim.source, amount })
    if (claim.destination !== wallet) effects.push(out(claim.destination, amount, false))
  }

  for (const { leg, assetId, from, to, quantity } of sends) {
    if (leg === 'gas' || claimed.has(leg)) continue
    const sender = from && mine(from) ? from : null
    const receiver = to && mine(to) ? to : null
    const wallet = sender ?? receiver
    if (!wallet) continue
    const amount = { wallet, assetId, quantity }
    if (sender && receiver) {
      effects.push({ kind: 'move', to: receiver, amount })
      continue
    }
    const key = `${wallet} ${assetId}`
    const before = net.get(key)?.quantity ?? 0n
    net.set(key, { ...amount, quantity: before + (sender ? -quantity : quantity) })
    const unsought = !signed && !view.sought(assetId)
    singles.push(sender ? out(to, amount, unsought) : into(from, amount, unsought))
  }

  const nets = [...net.values()]
  const outs = nets
    .filter(({ quantity }) => quantity < 0n)
    .map((amount) => ({ ...amount, quantity: -amount.quantity }))
  const ins = nets.filter(({ quantity }) => quantity > 0n)
  const [sold, ...alsoSold] = outs
  const [bought, ...alsoBought] = ins
  if (sold && bought && outs.some((o) => ins.some((i) => i.assetId !== o.assetId)))
    effects.push({
      kind: 'swap',
      venue: venue(each, [...outs, ...ins], view),
      sold: [sold, ...alsoSold],
      bought: [bought, ...alsoBought],
    })
  else effects.push(...singles)

  if (signed && tx.fee > 0n)
    effects.push({
      kind: 'fee',
      amount: { wallet: tx.from, assetId: native(tx.chain), quantity: tx.fee },
    })
  return event(tx.chain, tx.hash, tx.time, effects)
}

export function listed(touches: readonly [Seen, ...Seen[]], view: View): Event | null {
  const [{ chain, hash, time }] = touches
  const { mine, out, into } = reader(chain, view)
  const signed = touches.some((touch) => touch.signed)
  return event(
    chain,
    hash,
    time,
    touches.flatMap(({ wallet, hits }) =>
      hits.flatMap(({ peer, assetId, quantity }): Step[] => {
        const unsought = !signed && !view.sought(assetId)
        if (quantity < 0n) return [out(peer, { wallet, assetId, quantity: -quantity }, unsought)]
        if (!peer || !mine(peer)) return [into(peer, { wallet, assetId, quantity }, unsought)]
        return touches.some((touch) => touch.wallet === peer)
          ? []
          : [out(wallet, { wallet: peer, assetId, quantity }, unsought)]
      }),
    ),
  )
}

export const amounts = <Id, A>(effect: Effect<Id, A>): readonly A[] =>
  effect.kind === 'swap' ? [...effect.sold, ...effect.bought] : [effect.amount]

const mapped = <A, B>(
  [first, ...rest]: readonly [A, ...A[]],
  to: (amount: A) => B,
): [B, ...B[]] => [to(first), ...rest.map(to)]

export const revalued = <Id, A, B>(
  { effects, ...rest }: Event<Id, A>,
  to: (amount: A) => B,
): Event<Id, B> => ({
  ...rest,
  effects: mapped(
    effects,
    (effect): Effect<Id, B> =>
      effect.kind === 'swap'
        ? { ...effect, sold: mapped(effect.sold, to), bought: mapped(effect.bought, to) }
        : { ...effect, amount: to(effect.amount) },
  ),
})
