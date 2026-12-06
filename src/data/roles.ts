import { include } from './crawl.ts'
import type { Db } from './db.ts'
import { decode, type Send } from './decode.ts'
import { type Tx, token } from './explorer.ts'
import type { Claim, Known, Registry } from './known.ts'
import { type Address, type DeploymentId, q } from './schema.ts'

export const exchanges = ['Coinbase', 'Kraken', 'Binance', 'Other'] as const

export type Exchange = (typeof exchanges)[number]

export type Tag = { kind: 'external' } | { kind: 'exchange'; exchange: Exchange }

export type Evidence =
  | { kind: 'paid'; by: Address; times: number }
  | { kind: 'returned' }
  | { kind: 'claimed'; by: Address }
  | { kind: 'claimant'; to: Address }

export type Role =
  | { kind: 'own'; accountId: string }
  | Tag
  | { kind: 'known'; known: Known }
  | { kind: 'candidate'; evidence: readonly [Evidence, ...Evidence[]] }
  | { kind: 'unknown' }

export type Place = `${number}:${Address}`

export const place = (chain: number, address: Address): Place => `${chain}:${address}`

export const placed = (at: Place): [number, Address] => {
  const [chain = '', address = ''] = at.split(':')
  return [Number(chain), address as Address]
}

export const tags = async (db: Db) =>
  new Map(
    (await db.read(q.selectFrom('tag').selectAll())).map(({ chain, address, kind, exchange }) => [
      place(chain, address),
      (kind === 'exchange' && exchange ? { kind, exchange } : { kind: 'external' }) satisfies Tag,
    ]),
  )

export const tag = (chain: number, address: Address, { kind, ...rest }: Tag) => {
  const row = { kind, exchange: 'exchange' in rest ? rest.exchange : null }
  return q
    .insertInto('tag')
    .values({ chain, address, ...row })
    .onConflict((oc) => oc.columns(['chain', 'address']).doUpdateSet(row))
}

export const untag = (chain: number, address: Address) =>
  q.deleteFrom('tag').where('chain', '=', chain).where('address', '=', address)

export const strip = (address: Address) => q.deleteFrom('tag').where('address', '=', address)

export const adopt = (accountId: string, address: Address, chains: readonly number[]) => [
  include(accountId, chains),
  strip(address),
]

export type Claimed = {
  source: Claim['name']
  leg: Send['leg']
  holder: Address | null
  destination: Address
  assetId: DeploymentId
  quantity: bigint
}

export type Read = { tx: Tx; sends: readonly Send[]; claims: readonly Claimed[] }

export function read(tx: Tx, known: Registry): Read {
  const sends = decode(tx, known.wrapped(tx.chain))
  const taken = new Set<Send['leg']>()
  const claims = tx.logs.flatMap((log): Claimed[] => {
    const entry = known.at(tx.chain, log.address)
    const claim =
      entry?.kind === 'staking' && entry.claims.find(({ topic }) => topic === log.topics[0])
    if (!claim || log.topics.length !== 1 || log.data.length !== 2 + 64 * claim.words) return []
    const word = (index: number) => log.data.slice(2 + 64 * index, 66 + 64 * index)
    const party = (index: number): Address => `0x${word(index).slice(24)}`
    const destination = party(claim.destination)
    const quantity = BigInt(`0x${word(claim.amount)}`)
    const paid = sends.find(
      (send) =>
        !taken.has(send.leg) &&
        send.from === log.address &&
        send.to === destination &&
        send.quantity === quantity,
    )
    if (!paid) return []
    taken.add(paid.leg)
    return [
      {
        source: claim.name,
        leg: paid.leg,
        holder: claim.holder === null ? null : party(claim.holder),
        destination,
        assetId: paid.assetId,
        quantity,
      },
    ]
  })
  return { tx, sends, claims }
}

export const claimant = ({ tx }: Read, { holder }: Claimed, own: (address: Address) => boolean) =>
  holder && own(holder) ? holder : own(tx.from) ? tx.from : null

const plain = (tx: Tx, send: Send) =>
  send.leg === 'native'
    ? tx.input === '0x'
    : tx.to !== null &&
      send.assetId === token(tx.chain, tx.to) &&
      tx.input.length === 138 &&
      tx.input.startsWith('0xa9059cbb') &&
      `0x${tx.input.slice(34, 74)}` === send.to

export function evidence(
  reads: readonly Read[],
  own: { has: (address: Address) => boolean },
  sought: (assetId: DeploymentId) => boolean,
) {
  const paid = new Map<Place, Map<Address, number>>()
  const returned = new Set<Place>()
  const claimed = new Map<Place, Set<Address>>()
  const claimants = new Map<Place, Set<Address>>()
  const mine = (address: Address) => own.has(address)
  const note = (into: Map<Place, Set<Address>>, key: Place, address: Address) =>
    into.set(key, (into.get(key) ?? new Set()).add(address))
  const ordered = reads.toSorted(
    (a, b) => a.tx.chain - b.tx.chain || a.tx.block - b.tx.block || a.tx.position - b.tx.position,
  )
  for (const each of ordered) {
    const { tx, sends, claims } = each
    const at = (address: Address) => place(tx.chain, address)
    for (const send of sends) {
      if (send.leg === 'gas' || !send.from || !send.to) continue
      if (mine(send.to) && !mine(send.from) && sought(send.assetId) && paid.has(at(send.from)))
        returned.add(at(send.from))
      if (!mine(tx.from) || send.from !== tx.from || mine(send.to) || !plain(tx, send)) continue
      const payers = paid.get(at(send.to)) ?? new Map<Address, number>()
      paid.set(at(send.to), payers.set(tx.from, (payers.get(tx.from) ?? 0) + 1))
    }
    for (const claim of claims) {
      const by = claimant(each, claim, mine)
      if (by && !mine(claim.destination)) note(claimed, at(claim.destination), by)
      if (!mine(claim.destination)) continue
      for (const address of new Set([claim.holder ?? tx.from, tx.from]))
        if (!mine(address)) note(claimants, at(address), claim.destination)
    }
  }
  const found = new Map<Place, Evidence[]>()
  const add = (key: Place, item: Evidence) => found.set(key, [...(found.get(key) ?? []), item])
  for (const [key, payers] of paid)
    for (const [by, times] of payers) add(key, { kind: 'paid', by, times })
  for (const key of returned) add(key, { kind: 'returned' })
  for (const [key, all] of claimed) for (const by of all) add(key, { kind: 'claimed', by })
  for (const [key, all] of claimants) for (const to of all) add(key, { kind: 'claimant', to })
  return found
}

export const roles =
  (
    accounts: ReadonlyMap<Address, string>,
    tagged: ReadonlyMap<Place, Tag>,
    known: Registry,
    found: ReadonlyMap<Place, readonly Evidence[]>,
  ) =>
  (chain: number, address: Address): Role => {
    const accountId = accounts.get(address)
    if (accountId) return { kind: 'own', accountId }
    const entry = tagged.get(place(chain, address)) ?? known.at(chain, address)
    if (entry) return 'chain' in entry ? { kind: 'known', known: entry } : entry
    const [first, ...rest] = found.get(place(chain, address)) ?? []
    return first ? { kind: 'candidate', evidence: [first, ...rest] } : { kind: 'unknown' }
  }
