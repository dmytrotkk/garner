import type { Fetch } from './host.ts'
import type { Address, DeploymentId, Hash } from './schema.ts'

export type Log = { index: number; address: Address; topics: readonly Hash[]; data: Hash }

export type Call = {
  index: number
  type: 'call' | 'create' | 'selfdestruct'
  from: Address
  to: Address
  value: bigint
  ok: boolean
}

export type Tx = {
  chain: number
  hash: Hash
  block: number
  position: number
  time: number
  from: Address
  to: Address | null
  created: Address | null
  value: bigint
  input: Hash
  status: 'success' | 'reverted'
  fee: bigint
  logs: readonly Log[]
  calls: readonly Call[]
}

export type Hit = {
  peer: Address | null
  assetId: DeploymentId
  quantity: bigint
  decimals: number
}

export type Touch = {
  hash: Hash
  block: number
  time: number
  signed: boolean
  hits: readonly Hit[]
}

export type Batch = { touches: readonly Touch[]; through: number; head: number; more: boolean }

export type Explorer = {
  id: 'routescan'
  chains: readonly number[]
  pace: number
  list: (fetch: Fetch, chain: number, address: Address, from: number) => Promise<Batch>
  load: (fetch: Fetch, chain: number, touch: Touch) => Promise<Tx | null>
  held: (
    fetch: Fetch,
    chain: number,
    address: Address,
    assetIds: readonly DeploymentId[],
    block: number,
  ) => Promise<Map<DeploymentId, bigint>>
}

export const nobody: Address = `0x${'0'.repeat(40)}`

export const native = (chain: number): DeploymentId => `eip155:${chain}/native`

export const token = (chain: number, contract: Address): DeploymentId =>
  `eip155:${chain}/erc20:${contract}`
