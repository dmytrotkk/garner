import { expect, test } from 'bun:test'
import { pad, toEventSelector, toHex } from 'viem'
import { decode, type Send } from './decode.ts'
import type { Log, Tx } from './explorer.ts'
import type { Address, DeploymentId, Hash } from './schema.ts'

const address = (digit: string): Address => `0x${digit.repeat(40)}`
const signer = address('a')
const friend = address('b')
const coin = address('c')
const wrapped = address('d')
const payer = address('e')
const zero = address('0')

const transfer = toEventSelector('Transfer(address,address,uint256)')
const deposit = toEventSelector('Deposit(address,uint256)')
const withdrawal = toEventSelector('Withdrawal(address,uint256)')
const word = (value: Address | bigint) =>
  pad(typeof value === 'bigint' ? toHex(value) : value, { size: 32 })

const log = (index: number, emitter: Address, topics: readonly Hash[], amount: bigint): Log => ({
  index,
  address: emitter,
  topics,
  data: word(amount),
})

const tx = (rest: Partial<Tx> = {}): Tx => ({
  chain: 1,
  hash: `0x${'1'.repeat(64)}`,
  block: 10,
  position: 0,
  time: 1,
  from: signer,
  to: friend,
  created: null,
  value: 0n,
  input: '0x',
  status: 'success',
  fee: 21n,
  logs: [],
  calls: [],
  ...rest,
})

const native: DeploymentId = 'eip155:1/native'
const gas: Send = { leg: 'gas', assetId: native, from: signer, to: null, quantity: 21n }

test('value, a traced call, a token transfer and gas each become one send', () => {
  expect(
    decode(
      tx({
        value: 5n,
        calls: [{ index: 3, type: 'call', from: friend, to: signer, value: 2n, ok: true }],
        logs: [log(7, coin, [transfer, word(signer), word(friend)], 9n)],
      }),
      null,
    ),
  ).toEqual([
    { leg: 'native', assetId: native, from: signer, to: friend, quantity: 5n },
    { leg: 'internal:3', assetId: native, from: friend, to: signer, quantity: 2n },
    { leg: 'log:7', assetId: `eip155:1/erc20:${coin}`, from: signer, to: friend, quantity: 9n },
    gas,
  ])
})

test('a claim paid to another address is a send from the payer to that address', () => {
  expect(
    decode(
      tx({ to: payer, logs: [log(0, coin, [transfer, word(payer), word(friend)], 40n)] }),
      null,
    ),
  ).toEqual([
    { leg: 'log:0', assetId: `eip155:1/erc20:${coin}`, from: payer, to: friend, quantity: 40n },
    gas,
  ])
})

test('a failed call and a reverted transaction move nothing but gas', () => {
  const failed = { index: 0, type: 'call' as const, from: signer, to: friend, value: 4n, ok: false }
  expect(decode(tx({ calls: [failed] }), null)).toEqual([gas])
  expect(
    decode(tx({ status: 'reverted', value: 5n, calls: [{ ...failed, ok: true }] }), null),
  ).toEqual([gas])
})

test('the wrapped token mints on Deposit and burns on Withdrawal, and no other token does', () => {
  const logs = [
    log(0, wrapped, [deposit, word(signer)], 3n),
    log(1, wrapped, [withdrawal, word(signer)], 2n),
    log(2, coin, [deposit, word(signer)], 8n),
  ]
  const assetId: DeploymentId = `eip155:1/erc20:${wrapped}`
  expect(decode(tx({ logs }), wrapped)).toEqual([
    { leg: 'log:0', assetId, from: null, to: signer, quantity: 3n },
    { leg: 'log:1', assetId, from: signer, to: null, quantity: 2n },
    gas,
  ])
  expect(decode(tx({ logs }), null)).toEqual([gas])
})

test('a mint is from nobody, and a creation sends its value to the contract it made', () => {
  expect(
    decode(tx({ logs: [log(0, coin, [transfer, word(zero), word(signer)], 6n)] }), null),
  ).toEqual([
    { leg: 'log:0', assetId: `eip155:1/erc20:${coin}`, from: null, to: signer, quantity: 6n },
    gas,
  ])
  expect(decode(tx({ to: null, created: payer, value: 1n }), null)).toEqual([
    { leg: 'native', assetId: native, from: signer, to: payer, quantity: 1n },
    gas,
  ])
})

test('an NFT, a zero amount, a send to oneself and a malformed log give no send and never throw', () => {
  const logs: Log[] = [
    log(0, coin, [transfer, word(signer), word(friend), word(1n)], 1n),
    log(1, coin, [transfer, word(signer), word(friend)], 0n),
    log(2, coin, [transfer, word(signer), word(signer)], 5n),
    { index: 3, address: coin, topics: [transfer, word(signer), word(friend)], data: '0x05' },
    { index: 4, address: coin, topics: [transfer, '0x1234', word(friend)], data: word(5n) },
    { index: 5, address: coin, topics: [], data: word(5n) },
  ]
  expect(decode(tx({ to: signer, value: 9n, logs }), null)).toEqual([gas])
})
