import { expect, test } from 'bun:test'
import { migrated } from '../../host/fresh.ts'
import { q } from '../data/schema.ts'
import { mask, unmask } from './mask.ts'

const vitalik = '0xd8da6bf26964af9d7eed9e03e53415d37aa96045'
const other = '0x71c7656ec7ab88b098defb751b7401b5f6d8976f'
const segwit = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'
const taproot = 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr'
const genesis = '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'
const litecoin = 'ltc1qf4ef008pqc44qav6hljqjtjn0zwu9ecvtlke4n'
const cardano = 'addr1v9xh99auuyrzk5r4n2l7gzfw2dufmsh8psc4v7aqch4q7dq94qepk'
const hidden = [
  genesis,
  '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy',
  segwit.toUpperCase(),
  '6DKjsPFfdjfCYhSuKozkcwhqGtgaum1aNnnEpemG2uEo',
  'TH2iJsY3paNShuiYQJK3czgn7PURK9jt15',
  'r3hWJFwKCiEVYjeuFpCLaqzeUbjfshSsH3',
  'GBGXFF544EDCWUDVTK76ICJOKN4J3QXHBQYVM65AYXVA6NCZP2R4R3IS',
  'qf4ef008pqc44qav6hljqjtjn0zwu9ecvx9t8hgx9a',
  'UQBNcpe84QYrUHWav-QJLlN4ncLnDDFWe6DF6g80WX6jyO0S',
  'ab'.repeat(32),
]

test('addresses become stable placeholders in strings, arrays and objects, in any case', async () => {
  const db = await migrated()
  const first = await mask(db, {
    name: `Main ${vitalik}`,
    list: [other, { deep: vitalik.toUpperCase() }],
  })
  expect(first).toEqual({ name: 'Main addr_1', list: ['addr_2', { deep: 'addr_1' }] })
  expect(await mask(db, `again ${other}`)).toBe('again addr_2')
  expect(await db.read(q.selectFrom('alias').select('placeholder').orderBy('placeholder'))).toEqual(
    [{ placeholder: 'addr_1' }, { placeholder: 'addr_2' }],
  )
})

test('a truncated address maps to its placeholder when one address matches, else to a bare mark', async () => {
  const db = await migrated()
  await mask(db, vitalik)
  expect(await mask(db, 'account 0xd8da…6045 and 0x71c7…976f')).toBe('account addr_1 and 0x…')
})

test('a longer 0x value is redacted whole and never becomes a placeholder', async () => {
  const db = await migrated()
  const hash = `0x${'ab'.repeat(32)}`
  expect(await mask(db, `tx ${hash} ${hash.slice(0, -1)} from ${vitalik}`)).toBe(
    'tx 0x… 0x… from addr_1',
  )
  expect(await db.read(q.selectFrom('alias').select('placeholder'))).toEqual([
    { placeholder: 'addr_1' },
  ])
})

test('bech32 addresses and .eth names become placeholders that restore, in any case and place', async () => {
  const db = await migrated()
  const names = [
    `Cold ${segwit}`,
    `line\n${taproot}`,
    'Vitalik.eth',
    'line\nvitalik.eth',
    '(pay.vitalik.eth), "🦊.eth"',
    'https://app.ens.domains/vitalik.eth/',
    `${litecoin}, ${cardano}`,
  ]
  const masked = await mask(db, names)
  expect(masked).toEqual([
    'Cold addr_1',
    'line\naddr_2',
    'addr_3',
    'line\naddr_3',
    '(addr_4), "addr_5"',
    'https://app.ens.domains/addr_3/',
    'addr_6, addr_7',
  ])
  expect(await unmask(db, masked)).toEqual(
    names.map((name) => name.replace('Vitalik.eth', 'vitalik.eth')),
  )
})

test('every other address is hidden, never stored, and cannot be written back', async () => {
  const db = await migrated()
  expect(
    await mask(
      db,
      hidden.map((address) => `Old ${address}\n(${address})`),
    ),
  ).toEqual(hidden.map(() => 'Old addr_0\n(addr_0)'))
  expect(await db.read(q.selectFrom('alias').selectAll())).toEqual([])
  await expect(unmask(db, 'Cold addr_0')).rejects.toThrow('Unknown address placeholder addr_0.')
})

test('unmask restores addresses and rejects unknown placeholders', async () => {
  const db = await migrated()
  await mask(db, [vitalik, other])
  expect(await unmask(db, { address: 'addr_2', note: 'send to addr_1' })).toEqual({
    address: other,
    note: `send to ${vitalik}`,
  })
  await expect(unmask(db, 'addr_9')).rejects.toThrow('Unknown address placeholder addr_9.')
})

test('placeholders are numbered by the write, so two masks at once never collide', async () => {
  const db = await migrated()
  await mask(db, vitalik)
  const third = '0x0000000000000000000000000000000000000001'
  const [a, b] = await Promise.all([mask(db, other), mask(db, third)])
  expect(new Set([a, b])).toEqual(new Set(['addr_2', 'addr_3']))
  expect(await db.read(q.selectFrom('alias').select('placeholder').orderBy('placeholder'))).toEqual(
    [{ placeholder: 'addr_1' }, { placeholder: 'addr_2' }, { placeholder: 'addr_3' }],
  )
  expect(await mask(db, other)).toBe(a)
})

test('numbers and non-address text pass through', async () => {
  const db = await migrated()
  const value = {
    total: 12.5,
    text: '0x12 is not an address',
    flag: null,
    id: '0192f3a1-7c4e-7b1d-9f3a-1c2d3e4f5a6b',
    asset: 'coingecko:ethereum',
    words: 'vitalik.ethereum, stETH, .eth, "quoted" \\ 30 EUR\n',
    iban: 'PT50000201231234567890154',
    reference: 'E2E20261201ABCDEFGHJKLMNPQRSTUVWXYZ',
    charge: 'pi3NXyzAbCdEfGh2kLmNoPq',
    slug: 'a-coin-with-a-name-far-longer-than-any-address-2026',
  }
  expect(await mask(db, value)).toEqual(value)
})
