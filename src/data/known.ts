import { toEventSelector } from 'viem'
import { token } from './explorer.ts'
import type { Address, CanonicalId, DeploymentId, Hash } from './schema.ts'

export type Claim = {
  name: string
  topic: Hash
  holder: number | null
  destination: number
  amount: number
  words: number
}

export type Known = { chain: number; address: Address; name: string } & (
  | { kind: 'dex' | 'vesting' | 'wrapped' }
  | { kind: 'staking'; claims: readonly Claim[] }
  | { kind: 'token'; coin: string; symbol: string; decimals: number }
)

export type Listed = { id: CanonicalId; symbol: string; name: string; decimals: number }

export type Pool = 'v2' | 'v3' | 'curve'

export type Registry = {
  at: (chain: number, address: Address) => Known | undefined
  wrapped: (chain: number) => Address | null
  wraps: readonly { chain: number; id: DeploymentId }[]
  tokens: ReadonlyMap<DeploymentId, Listed>
}

export function registry(entries: readonly Known[]): Registry {
  const placed = new Map(entries.map((entry) => [`${entry.chain}:${entry.address}`, entry]))
  return {
    at: (chain, address) => placed.get(`${chain}:${address}`),
    wrapped: (chain) =>
      entries.find((entry) => entry.chain === chain && entry.kind === 'wrapped')?.address ?? null,
    wraps: entries.flatMap(({ chain, address, kind }) =>
      kind === 'wrapped' ? [{ chain, id: token(chain, address) }] : [],
    ),
    tokens: new Map(
      entries.flatMap((entry) =>
        entry.kind === 'token'
          ? [
              [
                token(entry.chain, entry.address),
                {
                  id: `coingecko:${entry.coin}`,
                  symbol: entry.symbol,
                  name: entry.name,
                  decimals: entry.decimals,
                },
              ],
            ]
          : [],
      ),
    ),
  }
}

const curve = [
  'TokenExchange(address,int128,uint256,int128,uint256)',
  'TokenExchange(address,uint256,uint256,uint256,uint256)',
  'TokenExchange(address,uint256,uint256,uint256,uint256,uint256,uint256)',
  'TokenExchangeUnderlying(address,int128,uint256,int128,uint256)',
]

export const pools: ReadonlyMap<Hash, Pool> = new Map<Hash, Pool>([
  [toEventSelector('Swap(address,uint256,uint256,uint256,uint256,address)'), 'v2'],
  [toEventSelector('Swap(address,address,int256,int256,uint160,uint128,int24)'), 'v3'],
  ...curve.map((signature) => [toEventSelector(signature), 'curve'] as const),
])

const dex = (name: string, ...addresses: Address[]): Known[] =>
  addresses.map((address) => ({ chain: 1, address, name, kind: 'dex' }))

export const known = registry([
  {
    chain: 1,
    address: '0x2a42ccca55fde8a9ca2d7f3c66fcdde99b4bab90',
    name: 'SKALE Distributor',
    kind: 'staking',
    claims: [
      {
        name: 'SKALE delegation bounty',
        topic: toEventSelector('WithdrawBounty(address,uint256,address,uint256)'),
        holder: 0,
        destination: 2,
        amount: 3,
        words: 4,
      },
      {
        name: 'SKALE validator fee',
        topic: toEventSelector('WithdrawFee(uint256,address,uint256)'),
        holder: null,
        destination: 1,
        amount: 2,
        words: 3,
      },
    ],
  },
  {
    chain: 1,
    address: '0xb575c158399227b6ef4dcfb05aa3bca30e12a7ba',
    name: 'SKALE Allocator',
    kind: 'vesting',
  },
  {
    chain: 1,
    address: '0x00c83aecc790e8a4453e5dd3b0b4b3680501a7a7',
    name: 'SKALE',
    kind: 'token',
    coin: 'skale',
    symbol: 'SKL',
    decimals: 18,
  },
  {
    chain: 1,
    address: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2',
    name: 'Wrapped Ether',
    kind: 'wrapped',
  },
  ...dex(
    'Uniswap',
    '0x7a250d5630b4cf539739df2c5dacb4c659f2488d',
    '0xe592427a0aece92de3edee1f18e0157c05861564',
    '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45',
    '0xef1c6e67703c7bd7107eed8303fbe6ec2554bf6b',
    '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad',
    '0x66a9893cc07d91d95644aedd05d03f95e1dba8af',
    '0x4c82d1fbfe28c977cbb58d8c7ff8fcf9f70a2cca',
    '0x23617e59a5925b2a4bf75d73ff6711cd0b29de85',
    '0xab863e752bf67d8dcdd929eaae9be9dc83fb3bbb',
    '0x0542093271a31f6fc1dadb232bd59eeb27de780f',
    '0xcb640a86855f1a828c27241ba364348de28abe66',
    '0xd92a36b0000531ef3063ded4de20a0783308446c',
    '0x000000000004444c5dc75cb358380d2e3de08a90',
  ),
  ...dex('CoW Protocol', '0x9008d19f58aabd9ed0d60971565aa8510560ab41'),
  ...dex(
    '1inch',
    '0x1111111254eeb25477b68fb85ed929f73a960582',
    '0x111111125421ca6dc452d289314280a0f8842a65',
  ),
  ...dex('Balancer', '0xba12222222228d8ba445958a75a0704d566bf2c8'),
])
