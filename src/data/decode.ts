import { toEventSelector } from 'viem'
import { type Log, native, nobody, type Tx, token } from './explorer.ts'
import type { Address, DeploymentId } from './schema.ts'

export type Send = {
  leg: 'native' | `internal:${number}` | `log:${number}` | 'gas'
  assetId: DeploymentId
  from: Address | null
  to: Address | null
  quantity: bigint
}

const transfer = toEventSelector('Transfer(address,address,uint256)')
const deposit = toEventSelector('Deposit(address,uint256)')
const withdrawal = toEventSelector('Withdrawal(address,uint256)')
const word = /^0x[0-9a-f]{64}$/

const named = (address: Address | null) => (address === nobody ? null : address)
const party = (topic: string): Address => `0x${topic.slice(26)}`

export function decode(tx: Tx, wrapped: Address | null): Send[] {
  const coin = native(tx.chain)
  const moved = ({ index, address, topics, data }: Log): Send[] => {
    const [signature, first, second] = topics
    if (!word.test(data) || !first || !topics.every((topic) => word.test(topic))) return []
    const log = { leg: `log:${index}` as const, assetId: token(tx.chain, address) }
    const quantity = BigInt(data)
    if (signature === transfer && second && topics.length === 3)
      return [{ ...log, from: party(first), to: party(second), quantity }]
    if (address !== wrapped || topics.length !== 2) return []
    if (signature === deposit) return [{ ...log, from: null, to: party(first), quantity }]
    if (signature === withdrawal) return [{ ...log, from: party(first), to: null, quantity }]
    return []
  }
  const sends: Send[] =
    tx.status === 'success'
      ? [
          {
            leg: 'native',
            assetId: coin,
            from: tx.from,
            to: tx.to ?? tx.created,
            quantity: tx.value,
          },
          ...tx.calls.flatMap(({ index, from, to, value, ok }): Send[] =>
            ok ? [{ leg: `internal:${index}`, assetId: coin, from, to, quantity: value }] : [],
          ),
          ...tx.logs.flatMap(moved),
        ]
      : []
  return [
    ...sends,
    { leg: 'gas' as const, assetId: coin, from: tx.from, to: null, quantity: tx.fee },
  ]
    .map((send) => ({ ...send, from: named(send.from), to: named(send.to) }))
    .filter(({ from, to, quantity }) => quantity > 0n && from !== to)
}
