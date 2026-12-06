import type { Seen } from './classify.ts'
import type { Crawl } from './crawl.ts'
import type { Read } from './roles.ts'
import type { Address, DeploymentId } from './schema.ts'

export type Hole = {
  wallet: Address
  assetId: DeploymentId
  held: bigint
  read: bigint
}

const line = (peer: Address | null, assetId: DeploymentId, quantity: bigint) =>
  `${peer} ${assetId} ${quantity}`

export function mismatched({ wallet, hits }: Seen, { sends }: Read, wrapped: DeploymentId | null) {
  const decoded = sends.flatMap(({ leg, assetId, from, to, quantity }) => {
    if (leg === 'gas' || (assetId === wrapped && !(from && to))) return []
    if (from === wallet) return [line(to, assetId, -quantity)]
    return to === wallet ? [line(from, assetId, quantity)] : []
  })
  const listed = hits.map(({ peer, assetId, quantity }) => line(peer, assetId, quantity))
  return decoded.toSorted().join() !== listed.toSorted().join()
}

export function holes(
  crawls: readonly Crawl[],
  wallets: ReadonlyMap<string, Address>,
  reads: readonly Read[],
  waiting: ReadonlySet<string>,
): Hole[] {
  const own = new Set(wallets.values())
  const moved = new Map<string, [block: number, quantity: bigint][]>()
  const add = (tx: Read['tx'], wallet: Address | null, assetId: DeploymentId, quantity: bigint) => {
    if (!wallet || !own.has(wallet)) return
    const key = `${tx.chain} ${wallet} ${assetId}`
    const lines = moved.get(key) ?? []
    lines.push([tx.block, quantity])
    moved.set(key, lines)
  }
  for (const { tx, sends } of reads)
    for (const { assetId, from, to, quantity } of sends) {
      add(tx, from, assetId, -quantity)
      add(tx, to, assetId, quantity)
    }
  return crawls.flatMap(({ accountId, chain, ...crawl }) => {
    const wallet = wallets.get(accountId)
    if (crawl.state !== 'listed' || !wallet || waiting.has(accountId)) return []
    return (Object.entries(crawl.held) as [DeploymentId, string][]).flatMap(([assetId, text]) => {
      const held = BigInt(text)
      const read = (moved.get(`${chain} ${wallet} ${assetId}`) ?? []).reduce(
        (sum, [block, quantity]) => (block <= crawl.through ? sum + quantity : sum),
        0n,
      )
      return held === read ? [] : [{ wallet, assetId, held, read }]
    })
  })
}
