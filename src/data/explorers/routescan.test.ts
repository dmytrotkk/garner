import { expect, test } from 'bun:test'
import type { Fetch } from '../host.ts'
import type { Address, DeploymentId, Hash } from '../schema.ts'
import { routescan } from './routescan.ts'

const address = (digit: string): Address => `0x${digit.repeat(40)}`
const hash = (digit: string): Hash => `0x${digit.repeat(64)}`
const numbered = (index: number): Hash => `0x${index.toString(16).padStart(64, '0')}`
const own = address('a')
const friend = address('b')
const contract = address('c')
const coin = address('d')
const native: DeploymentId = 'eip155:1/native'
const token: DeploymentId = `eip155:1/erc20:${coin}`
const head = { status: '1', message: 'OK', result: '1000' }
const none = { status: '0', message: 'No transactions found', result: [] }
const refused = 'Routescan refused the request.'
const unreadable = 'Routescan answered in a form Garner cannot read.'

type Replies = Readonly<Record<string, (query: URLSearchParams) => unknown>>

function served(replies: Replies) {
  const asked: string[] = []
  const fetch: Fetch = async (provider, path) => {
    expect(provider).toBe('routescan')
    expect(path.startsWith('/1?')).toBe(true)
    const query = new URLSearchParams(path.slice(3))
    asked.push(path.slice(3))
    return (replies[query.get('action') ?? ''] ?? (() => none))(query)
  }
  return { fetch, asked }
}

const rows = (result: readonly unknown[]) => ({ status: '1', message: 'OK', result })

const sent = (id: Hash, block: number, from: string, to: string, value: string, isError = '0') => ({
  blockNumber: String(block),
  timeStamp: String(block * 10),
  hash: id,
  from,
  to,
  value,
  isError,
})

const inner = (...row: Parameters<typeof sent>) => ({
  ...sent(...row),
  type: 'call',
  contractAddress: '',
})

const moved = (id: Hash, block: number, from: string, to: string, value: string) => ({
  ...sent(id, block, from, to, value),
  contractAddress: coin,
  tokenDecimal: '6',
})

test('the three lists merge into one touch per transaction, read from the account side', async () => {
  const { fetch, asked } = served({
    getblocknobytime: () => head,
    txlist: () =>
      rows([
        sent(hash('1'), 10, own.toUpperCase().replace('X', 'x'), friend, '5'),
        sent(hash('2'), 20, friend, own, '3'),
        sent(hash('3'), 30, own, contract, '9', '1'),
      ]),
    txlistinternal: () =>
      rows([
        inner(hash('1'), 10, contract, own, '2'),
        inner(hash('5'), 40, contract, own, '4', '1'),
      ]),
    tokentx: () =>
      rows([
        moved(hash('1'), 10, own, friend, '8'),
        moved(hash('6'), 50, address('0'), own, '40'),
        moved(hash('7'), 60, own, own, '1'),
      ]),
  })
  expect(await routescan.list(fetch, 1, own, 7)).toEqual({
    touches: [
      {
        hash: hash('1'),
        block: 10,
        time: 100_000,
        signed: true,
        hits: [
          { peer: friend, assetId: native, decimals: 18, quantity: -5n },
          { peer: contract, assetId: native, decimals: 18, quantity: 2n },
          { peer: friend, assetId: token, decimals: 6, quantity: -8n },
        ],
      },
      {
        hash: hash('2'),
        block: 20,
        time: 200_000,
        signed: false,
        hits: [{ peer: friend, assetId: native, decimals: 18, quantity: 3n }],
      },
      { hash: hash('3'), block: 30, time: 300_000, signed: true, hits: [] },
      {
        hash: hash('6'),
        block: 50,
        time: 500_000,
        signed: false,
        hits: [{ peer: null, assetId: token, decimals: 6, quantity: 40n }],
      },
    ],
    through: 1000,
    head: 1000,
    more: false,
  })
  const range = `address=${own}&startblock=7&endblock=1000&page=1&offset=1000&sort=asc`
  const [settled, ...lists] = asked
  const before = Number(
    /^module=block&action=getblocknobytime&timestamp=(\d+)&closest=before$/.exec(
      settled ?? '',
    )?.[1],
  )
  expect(Date.now() / 1000 - before).toBeGreaterThanOrEqual(768)
  expect(Date.now() / 1000 - before).toBeLessThan(800)
  expect(lists).toEqual([
    `module=account&action=txlist&${range}`,
    `module=account&action=txlistinternal&${range}`,
    `module=account&action=tokentx&${range}`,
  ])
})

test('a creation with value lists the created contract as its peer', async () => {
  const { fetch } = served({
    getblocknobytime: () => head,
    txlist: () => rows([{ ...sent(hash('1'), 10, own, '', '5'), contractAddress: contract }]),
  })
  expect((await routescan.list(fetch, 1, own, 7)).touches).toEqual([
    {
      hash: hash('1'),
      block: 10,
      time: 100_000,
      signed: true,
      hits: [{ peer: contract, assetId: native, decimals: 18, quantity: -5n }],
    },
  ])
})

test('nothing is listed past the settled head', async () => {
  const { fetch, asked } = served({ getblocknobytime: () => head })
  expect(await routescan.list(fetch, 1, own, 1001)).toEqual({
    touches: [],
    through: 1000,
    head: 1000,
    more: false,
  })
  expect(asked).toHaveLength(1)
  expect(await routescan.list(fetch, 1, own, 1000)).toEqual({
    touches: [],
    through: 1000,
    head: 1000,
    more: false,
  })
})

test('a full page is cut before its last block, and every list stops there', async () => {
  const { fetch, asked } = served({
    getblocknobytime: () => head,
    txlist: () =>
      rows(
        Array.from({ length: 1000 }, (_, index) =>
          sent(numbered(index), 100 + Math.floor(index / 2), own, friend, '1'),
        ),
      ),
    tokentx: () =>
      rows([moved(hash('1'), 598, friend, own, '8'), moved(hash('2'), 599, friend, own, '8')]),
  })
  const batch = await routescan.list(fetch, 1, own, 0)
  expect(batch.through).toBe(598)
  expect(batch.more).toBe(true)
  expect(batch.touches).toHaveLength(999)
  expect(batch.touches.at(-1)?.block).toBe(598)
  expect(asked.filter((query) => query.includes('action=txlist&'))).toHaveLength(1)
})

test('a block bigger than a page is read to its end', async () => {
  const page = (query: URLSearchParams) =>
    query.get('page') === '1'
      ? Array.from({ length: 1000 }, (_, index) => sent(numbered(index), 500, own, friend, '1'))
      : [
          ...Array.from({ length: 3 }, (_, index) =>
            sent(numbered(1000 + index), 500, own, friend, '1'),
          ),
          sent(numbered(2000), 501, own, friend, '1'),
        ]
  const { fetch, asked } = served({
    getblocknobytime: () => head,
    txlist: (query) => rows(page(query)),
  })
  const batch = await routescan.list(fetch, 1, own, 0)
  expect(batch.through).toBe(500)
  expect(batch.more).toBe(true)
  expect(batch.touches).toHaveLength(1003)
  expect(asked.filter((query) => query.includes('action=txlist&'))).toHaveLength(2)
})

test('a refusal and an unreadable answer are thrown as fixed sentences', async () => {
  const list = (replies: Replies) => routescan.list(served(replies).fetch, 1, own, 0)
  const limited = { status: '0', message: 'NOTOK', result: 'Max rate limit reached' }
  await expect(list({ getblocknobytime: () => limited })).rejects.toThrow(refused)
  await expect(list({ getblocknobytime: () => head, txlist: () => limited })).rejects.toThrow(
    refused,
  )
  await expect(
    list({ getblocknobytime: () => ({ jsonrpc: '2.0', id: 1, error: {} }) }),
  ).rejects.toThrow(refused)
  await expect(list({ getblocknobytime: () => '<html>' })).rejects.toThrow(unreadable)
  await expect(list({ getblocknobytime: () => ({ jsonrpc: '2.0', id: 1 }) })).rejects.toThrow(
    unreadable,
  )
  await expect(
    list({ getblocknobytime: () => head, tokentx: () => rows([{ hash: hash('1') }]) }),
  ).rejects.toThrow(unreadable)
  await expect(
    list({ getblocknobytime: () => head, txlist: () => rows([sent(hash('1'), 1, own, 'x', '1')]) }),
  ).rejects.toThrow(unreadable)
})

const touch = { hash: hash('1'), block: 16, time: 160_000, signed: true, hits: [] }
const transfer = hash('e')

const whole: Replies = {
  eth_getTransactionByHash: () => ({
    jsonrpc: '2.0',
    id: 1,
    result: {
      from: own,
      to: contract,
      value: '0x5',
      input: '0xABCD',
      blockNumber: '0x10',
      transactionIndex: '0x2',
    },
  }),
  eth_getTransactionReceipt: () => ({
    jsonrpc: '2.0',
    id: 1,
    result: {
      status: '0x1',
      gasUsed: '0x5208',
      effectiveGasPrice: '0x3',
      contractAddress: null,
      logs: [{ address: coin, topics: [transfer], data: '0x', logIndex: '0x7' }],
    },
  }),
  txlistinternal: () =>
    rows([
      { from: contract, to: friend, value: '4', isError: '0', type: 'call', contractAddress: '' },
      { from: contract, to: friend, value: '0', isError: '0', type: 'call', contractAddress: '' },
      { from: contract, to: own, value: '6', isError: '1', type: 'call', contractAddress: '' },
      { from: contract, to: '', value: '2', isError: '0', type: 'create', contractAddress: coin },
      {
        from: contract,
        to: own,
        value: '1',
        isError: '0',
        type: 'staticcall',
        contractAddress: '',
      },
    ]),
}

test('a transaction loads whole: the envelope, the receipt and its value calls', async () => {
  const { fetch, asked } = served(whole)
  expect(await routescan.load(fetch, 1, touch)).toEqual({
    chain: 1,
    hash: hash('1'),
    block: 16,
    position: 2,
    time: 160_000,
    from: own,
    to: contract,
    created: null,
    value: 5n,
    input: '0xabcd',
    status: 'success',
    fee: 63_000n,
    logs: [{ index: 7, address: coin, topics: [transfer], data: '0x' }],
    calls: [
      { index: 0, type: 'call', from: contract, to: friend, value: 4n, ok: true },
      { index: 2, type: 'call', from: contract, to: own, value: 6n, ok: false },
      { index: 3, type: 'create', from: contract, to: coin, value: 2n, ok: true },
    ],
  })
  expect(asked).toEqual([
    `module=proxy&action=eth_getTransactionByHash&txhash=${hash('1')}`,
    `module=proxy&action=eth_getTransactionReceipt&txhash=${hash('1')}`,
    `module=account&action=txlistinternal&txhash=${hash('1')}`,
  ])
})

test('a reverted creation keeps its status and no target, and a call list may be empty', async () => {
  const { fetch } = served({
    eth_getTransactionByHash: () => ({
      result: {
        from: own,
        to: null,
        value: '0x0',
        input: '0x',
        blockNumber: '0x10',
        transactionIndex: '0x0',
      },
    }),
    eth_getTransactionReceipt: () => ({
      result: {
        status: '0x0',
        gasUsed: '0x2',
        effectiveGasPrice: '0x3',
        contractAddress: coin,
        logs: [],
      },
    }),
  })
  expect(await routescan.load(fetch, 1, touch)).toMatchObject({
    to: null,
    created: coin,
    status: 'reverted',
    fee: 6n,
    calls: [],
  })
})

test('a transaction the explorer does not have loads as nothing, and a refusal still throws', async () => {
  const missing = { jsonrpc: '2.0', id: 1, result: null }
  const load = (replies: Replies) => routescan.load(served(replies).fetch, 1, touch)
  expect(await load({ ...whole, eth_getTransactionByHash: () => missing })).toBeNull()
  expect(await load({ ...whole, eth_getTransactionReceipt: () => missing })).toBeNull()
  expect(await load({ ...whole, txlistinternal: () => rows([{ from: own }]) })).toBeNull()
  expect(
    await load({
      ...whole,
      eth_getTransactionReceipt: () => ({
        jsonrpc: '2.0',
        id: 1,
        result: {
          status: '0x',
          gasUsed: '0x5208',
          effectiveGasPrice: '0x3',
          contractAddress: null,
          logs: [],
        },
      }),
    }),
  ).toBeNull()
  await expect(
    load({
      ...whole,
      eth_getTransactionReceipt: () => ({ status: '0', message: 'NOTOK', result: 'Too many' }),
    }),
  ).rejects.toThrow(refused)
})

test('balances are read at the block the listing stopped at', async () => {
  const { fetch, asked } = served({
    balancehistory: () => ({ status: '1', message: 'OK', result: '7' }),
    tokenbalancehistory: () => ({ status: '1', message: 'OK', result: '0' }),
  })
  expect(await routescan.held(fetch, 1, own, [native, token], 1000)).toEqual(
    new Map([
      [native, 7n],
      [token, 0n],
    ]),
  )
  expect(asked).toEqual([
    `module=account&action=balancehistory&address=${own}&blockno=1000`,
    `module=account&action=tokenbalancehistory&contractaddress=${coin}&address=${own}&blockno=1000`,
  ])
  await expect(
    routescan.held(
      served({ balancehistory: () => ({ status: '1', result: [] }) }).fetch,
      1,
      own,
      [native],
      1,
    ),
  ).rejects.toThrow(unreadable)
})
