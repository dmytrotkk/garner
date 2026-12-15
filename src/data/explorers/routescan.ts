import { z } from '../../core/zod.ts'
import {
  type Call,
  type Explorer,
  type Hit,
  native,
  nobody,
  type Touch,
  token,
} from '../explorer.ts'
import type { Fetch } from '../host.ts'
import type { Address, DeploymentId, Hash } from '../schema.ts'

const size = 1000
const margin = 768
const refused = 'Routescan refused the request.'
const unreadable = 'Routescan answered in a form Garner cannot read.'

const Digits = z.string().regex(/^\d+$/)
const Hex = z
  .string()
  .regex(/^0x[0-9a-fA-F]*$/)
  .transform((value) => value.toLowerCase() as Hash)
const Quantity = z
  .string()
  .regex(/^0x[0-9a-fA-F]+$/)
  .transform(BigInt)
const Account = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((value) => value.toLowerCase() as Address)
const Party = z
  .string()
  .regex(/^(0x[0-9a-fA-F]{40})?$/)
  .transform((value) => (value ? (value.toLowerCase() as Address) : null))

const Listed = z.object({ blockNumber: Digits, timeStamp: Digits, hash: Hex, value: Digits })
const Sent = Listed.extend({
  from: Account,
  to: Party,
  contractAddress: Party.optional(),
  isError: z.string(),
})
const Inner = Sent.extend({ type: z.string(), contractAddress: Party })
const Moved = Listed.extend({
  from: Account,
  to: Account,
  contractAddress: Account,
  tokenDecimal: Digits,
})

const Envelope = z.object({
  status: z.string().optional(),
  result: z.unknown().optional(),
  error: z.unknown().optional(),
})

const Signed = z.object({
  from: Account,
  to: Account.nullable(),
  value: Quantity,
  input: Hex,
  blockNumber: Quantity,
  transactionIndex: Quantity,
})
const Receipt = z.object({
  status: Quantity,
  gasUsed: Quantity,
  effectiveGasPrice: Quantity,
  contractAddress: Account.nullable(),
  logs: z.array(
    z.object({ address: Account, topics: z.array(Hex), data: Hex, logIndex: Quantity }),
  ),
})

type Line = {
  hash: Hash
  block: number
  time: number
  from: Address
  to: Address | null
  assetId: DeploymentId
  decimals: number
  quantity: bigint
  signs: boolean
}

const types: Readonly<Record<string, Call['type']>> = {
  call: 'call',
  create: 'create',
  suicide: 'selfdestruct',
  selfdestruct: 'selfdestruct',
}

function read<Out>(schema: z.ZodType<Out>, value: unknown) {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new Error(unreadable)
  return parsed.data
}

async function ask(fetch: Fetch, chain: number, query: string) {
  const { status, result, error } = read(Envelope, await fetch('routescan', `/${chain}?${query}`))
  if (error !== undefined || (status === '0' && typeof result === 'string'))
    throw new Error(refused)
  return result
}

async function listed<Row extends z.infer<typeof Listed>>(
  page: (number: number) => Promise<Row[]>,
  settled: number,
) {
  const block = (row: Row) => Number(row.blockNumber)
  const first = await page(1)
  const edge = first.at(-1)
  if (!edge || first.length < size) return { rows: first, through: settled }
  const last = block(edge)
  if (first.some((row) => block(row) < last))
    return { rows: first.filter((row) => block(row) < last), through: last - 1 }
  const rows = [...first]
  for (let number = 2; ; number++) {
    const next = await page(number)
    rows.push(...next.filter((row) => block(row) === last))
    if (next.length < size || next.some((row) => block(row) > last)) return { rows, through: last }
  }
}

export const routescan: Explorer = {
  id: 'routescan',
  chains: [1],
  pace: 600,
  async list(fetch, chain, address, from) {
    const before = Math.floor(Date.now() / 1000) - margin
    const settled = Number(
      read(
        Digits,
        await ask(
          fetch,
          chain,
          `module=block&action=getblocknobytime&timestamp=${before}&closest=before`,
        ),
      ),
    )
    if (settled < from) return { touches: [], through: from - 1, head: settled, more: false }
    const pages =
      <Row>(action: string, row: z.ZodType<Row>) =>
      async (number: number) =>
        read(
          z.array(row),
          await ask(
            fetch,
            chain,
            `module=account&action=${action}&address=${address}&startblock=${from}&endblock=${settled}&page=${number}&offset=${size}&sort=asc`,
          ),
        )
    const sent = await listed(pages('txlist', Sent), settled)
    const inner = await listed(pages('txlistinternal', Inner), settled)
    const moved = await listed(pages('tokentx', Moved), settled)
    const through = Math.min(sent.through, inner.through, moved.through)
    const base = (row: z.infer<typeof Listed>) => ({
      hash: row.hash,
      block: Number(row.blockNumber),
      time: Number(row.timeStamp) * 1000,
    })
    const coin = { assetId: native(chain), decimals: 18 }
    const lines: Line[] = [
      ...sent.rows.map((row) => ({
        ...base(row),
        ...coin,
        from: row.from,
        to: row.to ?? row.contractAddress ?? null,
        quantity: row.isError === '0' ? BigInt(row.value) : 0n,
        signs: row.from === address,
      })),
      ...inner.rows.flatMap((row) =>
        row.isError === '0' && types[row.type]
          ? [
              {
                ...base(row),
                ...coin,
                from: row.from,
                to: row.to ?? row.contractAddress,
                quantity: BigInt(row.value),
                signs: false,
              },
            ]
          : [],
      ),
      ...moved.rows.map((row) => ({
        ...base(row),
        assetId: token(chain, row.contractAddress),
        decimals: Number(row.tokenDecimal),
        from: row.from,
        to: row.to,
        quantity: BigInt(row.value),
        signs: false,
      })),
    ].filter(({ block }) => block <= through)
    const hit = ({ from: sender, to, quantity, assetId, decimals }: Line): Hit[] => {
      if (quantity === 0n || sender === to || (sender !== address && to !== address)) return []
      const out = sender === address
      const peer = out ? to : sender
      return [
        {
          peer: peer === nobody ? null : peer,
          assetId,
          decimals,
          quantity: out ? -quantity : quantity,
        },
      ]
    }
    const touches = [...Map.groupBy(lines, ({ hash }) => hash).values()].flatMap(
      (group): Touch[] => {
        const [first] = group
        const hits = group.flatMap(hit)
        const signed = group.some(({ signs }) => signs)
        return first && (signed || hits.length)
          ? [{ hash: first.hash, block: first.block, time: first.time, signed, hits }]
          : []
      },
    )
    return {
      touches: touches.toSorted((a, b) => a.block - b.block || a.hash.localeCompare(b.hash)),
      through,
      head: settled,
      more: through < settled,
    }
  },
  async load(fetch, chain, { hash, time }) {
    const proxy = (action: string) =>
      ask(fetch, chain, `module=proxy&action=${action}&txhash=${hash}`)
    const sent = Signed.safeParse(await proxy('eth_getTransactionByHash'))
    const receipt = Receipt.safeParse(await proxy('eth_getTransactionReceipt'))
    const inner = z
      .array(Inner.omit({ blockNumber: true, timeStamp: true, hash: true }))
      .safeParse(await ask(fetch, chain, `module=account&action=txlistinternal&txhash=${hash}`))
    if (!sent.success || !receipt.success || !inner.success) return null
    return {
      chain,
      hash,
      block: Number(sent.data.blockNumber),
      position: Number(sent.data.transactionIndex),
      time,
      from: sent.data.from,
      to: sent.data.to,
      created: receipt.data.contractAddress,
      value: sent.data.value,
      input: sent.data.input,
      status: receipt.data.status === 1n ? 'success' : 'reverted',
      fee: receipt.data.gasUsed * receipt.data.effectiveGasPrice,
      logs: receipt.data.logs.map(({ logIndex, ...log }) => ({ index: Number(logIndex), ...log })),
      calls: inner.data.flatMap((row, index): Call[] => {
        const type = types[row.type]
        const to = row.to ?? row.contractAddress
        const value = BigInt(row.value)
        return type && to && value > 0n
          ? [{ index, type, from: row.from, to, value, ok: row.isError === '0' }]
          : []
      }),
    }
  },
  async held(fetch, chain, address, assetIds, block) {
    const held = new Map<DeploymentId, bigint>()
    for (const assetId of assetIds) {
      const contract = assetId.split('/erc20:')[1]
      const query = contract
        ? `action=tokenbalancehistory&contractaddress=${contract}&address=${address}`
        : `action=balancehistory&address=${address}`
      const result = await ask(fetch, chain, `module=account&${query}&blockno=${block}`)
      held.set(assetId, BigInt(read(Digits, result)))
    }
    return held
  },
}
