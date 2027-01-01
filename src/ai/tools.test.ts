import { expect, test } from 'bun:test'
import { coin, held, migrated, moved } from '../../host/fresh.ts'
import {
  createEvmAccount,
  createInstitution,
  createManualAccount,
  remove,
} from '../data/accounts.ts'
import { clearAi, pending, setNote, setRule } from '../data/categories.ts'
import type { Fetch } from '../data/host.ts'
import { applyImport, plan, read } from '../data/imports.ts'
import { movements } from '../data/ledger.ts'
import { portfolio } from '../data/portfolio.ts'
import { type Day, q } from '../data/schema.ts'
import { setSetting } from '../data/settings.ts'
import { call, tools } from './tools.ts'

const address = '0xd8da6bf26964af9d7eed9e03e53415d37aa96045'
const eth = coin('coingecko:ethereum', 'ETH', 'Ethereum')
const baseEth = { ...eth, id: 'eip155:8453/native' as const }
const fetch: Fetch = async (provider) => {
  if (provider === 'frankfurter') return { date: '2026-09-18', rates: { USD: 1.25 } }
  throw new Error('offline')
}

async function open() {
  const db = await migrated()
  const institution = await createInstitution(db, 'Escrow', 1)
  const account = await createEvmAccount(db, institution.id, address, 'Savings', 2)
  await db.write(
    q.insertInto('asset').values([eth, baseEth]),
    q
      .insertInto('balance')
      .values(held(account.id, baseEth.id, '2026-09-20', '2000000000000000000')),
    q.insertInto('price').values({ assetId: eth.id, day: '2026-09-20', usd: 2500 }),
  )
  const ctx = { db, fetch }
  return { db, ctx, institutionId: institution.id, accountId: account.id }
}

test('a tool error is masked like a result', async () => {
  const { db } = await open()
  const rejecting: Fetch = async () => {
    throw new Error(`rpc rejected ${address}`)
  }
  await expect(
    call({ db, fetch: rejecting }, 'update_settings', { currency: 'EUR' }),
  ).rejects.toThrow('rpc rejected addr_1')
})

test('every tool has a name, a description and object schemas', () => {
  expect(tools.map(({ name }) => name)).toEqual([
    'portfolio',
    'asset',
    'history',
    'settings',
    'add_institution',
    'add_account',
    'rename_institution',
    'rename_account',
    'update_settings',
    'sync',
    'categorize',
    'subscriptions',
    'suggest_subscriptions',
  ])
  for (const tool of tools) {
    expect(tool.description).toMatch(/\.$/)
    expect(tool.title).toMatch(/^[A-Z][^.]*$/)
  }
})

test('reads are masked: no address leaves, chains are names, assets are canonical', async () => {
  const { ctx, institutionId, accountId } = await open()
  const result = await call(ctx, 'portfolio', {})
  expect(result).toEqual({
    display: { currency: 'USD', rate: 1 },
    total: 5000,
    institutions: [
      {
        id: institutionId,
        name: 'Escrow',
        value: 5000,
        accounts: [{ id: accountId, name: 'Savings', address: 'addr_1', value: 5000 }],
      },
    ],
    holdings: [
      {
        id: eth.id,
        symbol: 'ETH',
        name: 'Ethereum',
        amount: 2,
        price: 2500,
        value: 5000,
        share: 1,
      },
    ],
  })
  expect(JSON.stringify(result)).not.toContain('0x')
  expect(await call(ctx, 'asset', { assetId: eth.id })).toMatchObject({
    positions: [
      { account: 'Savings', institution: 'Escrow', chain: 'Base', amount: 2, value: 5000 },
    ],
  })
  expect(JSON.stringify(await call(ctx, 'portfolio', { institutionId }))).not.toContain('0x')
  await expect(call(ctx, 'portfolio', { institutionId: 'w9' })).rejects.toThrow(
    'Unknown institution.',
  )
})

test('a Bitcoin address or an .eth name in a name the user typed never leaves, and a rename keeps it', async () => {
  const { ctx, db, institutionId, accountId } = await open()
  const genesis = '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'
  await call(ctx, 'rename_institution', { institutionId, name: `Vault ${genesis}` })
  expect(
    await call(ctx, 'rename_account', { accountId, name: 'Savings vitalik.eth' }),
  ).toMatchObject({ name: 'Savings addr_1' })
  expect(await call(ctx, 'portfolio', {})).toMatchObject({
    institutions: [{ name: 'Vault addr_0', accounts: [{ name: 'Savings addr_1' }] }],
  })
  await call(ctx, 'rename_account', { accountId, name: 'Cold addr_1' })
  await expect(
    call(ctx, 'rename_institution', { institutionId, name: 'Cold addr_0' }),
  ).rejects.toThrow('Unknown address placeholder addr_0.')
  expect(await db.read(q.selectFrom('account').select('name'))).toEqual([
    { name: 'Cold vitalik.eth' },
  ])
  expect(await db.read(q.selectFrom('institution').select('name'))).toEqual([
    { name: `Vault ${genesis}` },
  ])
})

test('writes take placeholders and validate their input', async () => {
  const { ctx, db, institutionId } = await open()
  await call(ctx, 'portfolio', {})
  await expect(call(ctx, 'add_account', { institutionId, address: 'addr_1' })).rejects.toThrow(
    'This account is already added.',
  )
  await expect(call(ctx, 'add_account', { institutionId, address: 'nope' })).rejects.toThrow(
    'Enter a valid EVM address.',
  )
  await expect(call(ctx, 'add_account', { institutionId: 'w9', address })).rejects.toThrow(
    'Unknown institution.',
  )
  const added = await call(ctx, 'add_account', {
    institutionId,
    address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  })
  expect(added).toMatchObject({ name: 'addr_2', address: 'addr_2' })
  expect(await db.read(q.selectFrom('account').select('address').orderBy('address'))).toEqual([
    { address: '0x71c7656ec7ab88b098defb751b7401b5f6d8976f' },
    { address },
  ])
  expect(await call(ctx, 'rename_institution', { institutionId, name: ' Cold ' })).toEqual({
    id: institutionId,
    name: 'Cold',
  })
  expect(await call(ctx, 'add_institution', { name: 'Vault' })).toMatchObject({ name: 'Vault' })
  await expect(call(ctx, 'rename_account', { accountId: 'missing', name: 'Cold' })).rejects.toThrow(
    'Unknown account.',
  )
})

test('settings round-trip, sync with nothing to sync reports null', async () => {
  const { db, ctx, institutionId } = await open()
  expect(await call(ctx, 'update_settings', { currency: 'EUR' })).toEqual({
    currency: 'EUR',
    privacy: false,
  })
  expect(await call(ctx, 'settings', {})).toEqual({ currency: 'EUR', privacy: false })
  await db.write(setSetting('privacy', true))
  for (const input of [{ privacy: false }, { currency: 'USD', privacy: false }])
    await expect(call(ctx, 'update_settings', input)).rejects.toThrow('privacy')
  expect(await call(ctx, 'settings', {})).toEqual({ currency: 'EUR', privacy: true })
  await remove(db, 'institution', institutionId)
  expect(await call(ctx, 'sync', {})).toEqual({ syncedAt: null })
  await expect(call(ctx, 'nothing', {})).rejects.toThrow('Unknown tool nothing.')
})

test('of the read tools only subscriptions returns bank text, as party words: none returns a memo, a note, a file name, a statement label or a ref', async () => {
  const { db, ctx, institutionId } = await open()
  const everyday = await createManualAccount(db, institutionId, 'Everyday')
  let balance = 1000
  const lines = [
    ['2026-06-20', 'Zanzibar Okonkwo K7Q9', 4.5],
    ['2026-07-20', 'Zanzibar Okonkwo K7Q9', 4.5],
    ['2026-08-20', 'Zanzibar Okonkwo K7Q9', 4.5],
    ['2026-09-10', 'Quota Kumquat', 30],
    ['2026-09-20', 'Zanzibar Okonkwo K7Q9', 4.5],
  ].map(([day, memo, amount]) => {
    balance -= Number(amount)
    return `Card Payment,Quokkavault,${day} 09:00:00,${day} 09:00:00,${memo},-${amount},0.00,EUR,COMPLETED,${balance.toFixed(2)}`
  })
  const text = [
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance',
    ...lines,
  ].join('\n')
  const { draft, route } = await read(
    db,
    [{ name: 'marmalade.csv', text }],
    institutionId,
    everyday.id,
  )
  await applyImport(db, plan(draft, route))
  const [newest] = await movements(db)
  if (!newest) throw new Error('no movement')
  await setNote(db, { accountId: newest.accountId, ref: newest.ref }, 'Pomegranate')
  const { holdings } = await portfolio(db)
  expect(
    tools.filter(({ annotations }) => annotations.readOnlyHint).map(({ name }) => name),
  ).toEqual(['portfolio', 'asset', 'history', 'settings', 'subscriptions'])
  expect(tools.find(({ name }) => name === 'subscriptions')?.shares).toEqual([
    'names',
    'nicknames',
    'bank text',
    'amounts',
    'dates',
    'accounts',
    'categories',
  ])
  const never = ['k7q9', 'marmalade', 'quokkavault', 'pomegranate', 'row:']
  const others = JSON.stringify([
    await call(ctx, 'portfolio', {}),
    await call(ctx, 'portfolio', { institutionId }),
    ...(await Promise.all(holdings.map(({ id }) => call(ctx, 'asset', { assetId: id })))),
    await call(ctx, 'history', {}),
    await call(ctx, 'history', { institutionId }),
    await call(ctx, 'settings', {}),
  ]).toLowerCase()
  expect(others).toContain('fiat:eur')
  for (const word of [...never, 'zanzibar', 'okonkwo', 'kumquat'])
    expect(others).not.toContain(word)
  const checked = await call(ctx, 'subscriptions', {})
  expect(checked).toMatchObject({
    plans: [{ name: 'zanzibar okonkwo', account: 'Everyday', period: 'month', dated: true }],
    unsettled: [{ name: 'quota kumquat', account: 'Everyday', day: '2026-09-10' }],
  })
  const json = JSON.stringify(checked).toLowerCase()
  for (const word of never) expect(json).not.toContain(word)
})

test('subscriptions finds a charge by name, and what suggest_subscriptions answers applies at once', async () => {
  const { db, ctx } = await open()
  await call(ctx, 'update_settings', { currency: 'EUR' })
  const account = await createManualAccount(db, (await createInstitution(db, 'Bank')).id, 'Card')
  const radio = ['2026-06-12', '2026-07-12', '2026-08-12', '2026-09-12'] as const
  await db.write(
    q
      .insertInto('entry')
      .values([
        ...radio.map((day) =>
          moved(account.id, 'fiat:EUR', day, '-9990000000000000000', 'Radio One'),
        ),
        moved(account.id, 'fiat:EUR', '2026-09-01', '-49000000000000000000', 'Cloudbox'),
      ]),
  )
  const first = await call(ctx, 'subscriptions', {})
  expect(first).toMatchObject({
    currency: 'EUR',
    plans: [
      {
        name: 'radio one',
        nickname: null,
        kind: null,
        category: null,
        account: 'Card',
        group: 'subscription',
        period: 'month',
        dated: true,
        price: '9.99 EUR',
        yearly: 119.88,
        first: '2026-06-12',
        last: '2026-09-12',
        cancelledOn: null,
        by: null,
      },
    ],
    unsettled: [],
    left: 0,
    next: "Check 1 plan and 0 unsettled charges against the user's mail if you can read it, else what you know of each service, then save what is missing or wrong with suggest_subscriptions without asking the user first.",
  })
  const found = await call(ctx, 'subscriptions', { find: 'CLOUD' })
  expect(found).toMatchObject({
    unsettled: [{ name: 'cloudbox', day: '2026-09-01', amount: '49 EUR' }],
    next: "Check 1 plan and 1 unsettled charge against the user's mail if you can read it, else what you know of each service, then save what is missing or wrong with suggest_subscriptions without asking the user first.",
  })
  const { ref } = moved(account.id, 'fiat:EUR', '2026-09-12', '-9990000000000000000')
  await db.write(
    q
      .insertInto('label')
      .values({ accountId: account.id, ref, name: `Kitchen radio ${address}`, type: 'bill' }),
  )
  expect(await call(ctx, 'subscriptions', {})).toMatchObject({
    plans: [{ name: 'radio one', nickname: 'Kitchen radio addr_1', group: 'bill' }],
  })
  const ids = (output: unknown) =>
    output as { plans: { id: string }[]; unsettled: { id: string }[] }
  const [plan] = ids(first).plans
  const [charge] = ids(found).unsettled
  if (!plan || !charge) throw new Error('a plan and a charge')
  expect([plan.id, charge.id]).toEqual([
    expect.stringMatching(/^[0-9a-f]{12}$/),
    expect.stringMatching(/^[0-9a-f]{12}$/),
  ])
  for (const answer of [
    { id: plan.id, billed: 'fortnight' },
    { id: plan.id, cancelledOn: '2026-02-30' },
  ])
    await expect(call(ctx, 'suggest_subscriptions', { answers: [answer] })).rejects.toThrow()
  expect(
    await call(ctx, 'suggest_subscriptions', {
      answers: [
        { id: charge.id, billed: 'year' },
        { id: plan.id, billed: 'year' },
        { id: plan.id, cancelledOn: '2026-09-20' },
        { id: 'f00d', billed: 'month' },
      ],
    }),
  ).toEqual({
    saved: 2,
    skipped: [
      { id: plan.id, reason: 'period' },
      { id: 'f00d', reason: 'unknown' },
    ],
    next: "2 answers saved and shown on the Subscriptions page in Garner as the AI's; once on an unsettled charge only takes it off the list; call subscriptions again for fresh ids of the unknown ones.",
  })
  expect(await call(ctx, 'subscriptions', { find: 'cloudbox' })).toMatchObject({
    plans: [
      {
        id: plan.id,
        group: 'ended',
        state: 'cancelled',
        cancelledOn: '2026-09-20',
        by: 'ai',
      },
      {
        id: charge.id,
        name: 'cloudbox',
        group: 'subscription',
        period: 'year',
        dated: false,
        price: '49 EUR',
        yearly: 49,
        by: 'ai',
      },
    ],
    unsettled: [],
    next: 'No unsettled charge matches find: if no plan here is that service either, tell the user about it in your reply.',
  })
  expect(await call(ctx, 'suggest_subscriptions', { answers: [] })).toEqual({
    saved: 0,
    skipped: [],
    next: "0 answers saved and shown on the Subscriptions page in Garner as the AI's; once on an unsettled charge only takes it off the list.",
  })
})

test('categorize hands out open parties, saves the first answer of each and stops when done', async () => {
  const { db, ctx, institutionId } = await open()
  const current = await createManualAccount(db, institutionId, 'Current')
  const savings = await createManualAccount(db, institutionId, 'Savings')
  const entry = (accountId: string, day: Day, quantity: string, memo: string) =>
    moved(accountId, 'fiat:EUR', day, quantity, memo)
  await db.write(
    q.insertInto('asset').values(coin('fiat:EUR', 'EUR')),
    q.insertInto('entry').values([
      entry(current.id, '2026-09-01', '-12400000000000000000', 'PINGO DOCE 1234'),
      entry(current.id, '2026-09-03', '-8000000000000000000', 'Pingo Doce'),
      entry(current.id, '2026-09-02', '-50000000000000000000', 'To Savings'),
      entry(savings.id, '2026-09-02', '50000000000000000000', 'From Current'),
      entry(current.id, '2026-09-04', '2000000000000000000000', 'ACME payroll'),
      entry(current.id, '2026-09-05', '-1000000000000000000', '123456'),
      {
        ...entry(current.id, '2026-09-06', '-90000000000000000000', 'Exchanged to USD'),
        kind: 'trade' as const,
      },
    ]),
  )
  const named = async (name: string) =>
    (await db.read(q.selectFrom('category').select('id').where('name', '=', name)))[0]?.id ?? ''
  await setRule(db, 'acme payroll', await named('Salary'))
  expect(pending(await movements(db)).movements).toBe(4)

  const first = await call(ctx, 'categorize', {})
  expect(first).toMatchObject({
    saved: 0,
    skipped: [],
    merchants: [],
    examples: [{ party: 'acme payroll', category: 'Salary' }],
    accounts: expect.arrayContaining(['Current', 'Savings']),
    left: 0,
    next: 'Answer 4 parties, then call categorize with your answers.',
  })
  expect(first).toHaveProperty('categories.length', 25)
  expect(first).toHaveProperty('kinds', expect.arrayContaining(['supermarket', 'employer']))
  expect(first).toHaveProperty('parties', [
    {
      party: 'pingo doce',
      missing: ['category', 'merchant'],
      category: null,
      merchant: null,
      movements: 2,
      received: 0,
      mirrored: 0,
      first: '2026-09-01',
      last: '2026-09-03',
      samples: [
        { memo: 'Pingo Doce', amount: '-8 EUR', day: '2026-09-03', account: 'Current' },
        { memo: 'PINGO DOCE 1234', amount: '-12.4 EUR', day: '2026-09-01', account: 'Current' },
      ],
    },
    expect.objectContaining({ party: 'acme payroll', missing: ['merchant'], category: 'Salary' }),
    expect.objectContaining({ party: 'from current', received: 1, mirrored: 1 }),
    expect.objectContaining({ party: 'to savings', received: 0, mirrored: 1 }),
  ])

  const answers = [
    {
      party: 'PINGO DOCE',
      category: 'groceries',
      merchant: { name: 'Pingo Doce', kind: 'supermarket' },
    },
    { party: 'to savings', category: 'Transfers', merchant: null },
    { party: 'pingo doce', category: 'Eating out' },
    { party: 'nowhere', category: 'Groceries' },
    { party: 'from current', category: 'Fun', merchant: { name: 'Revolut', kind: 'spaceship' } },
    { party: 'acme payroll', category: 'Salary', merchant: { name: 'ACME', kind: 'employer' } },
  ]
  expect(await call(ctx, 'categorize', { answers })).toMatchObject({
    saved: 3,
    skipped: [
      { party: 'pingo doce', field: 'category', reason: 'answered' },
      { party: 'nowhere', field: 'category', reason: 'unknown' },
      { party: 'from current', field: 'category', reason: 'category' },
      { party: 'from current', field: 'merchant', reason: 'merchant' },
      { party: 'acme payroll', field: 'category', reason: 'answered' },
    ],
    merchants: [
      { name: 'Pingo Doce', kind: 'supermarket' },
      { name: 'ACME', kind: 'employer' },
    ],
    parties: [
      expect.objectContaining({ party: 'from current', missing: ['category', 'merchant'] }),
    ],
  })
  expect(
    await call(ctx, 'categorize', {
      answers: [
        { party: 'from current', category: null, merchant: { name: 'PINGO  DOCE', kind: 'bar' } },
      ],
    }),
  ).toMatchObject({
    saved: 1,
    parties: [],
    next: 'Done: the AI categorized 2 parties, was unsure of 1, and named the business behind 3. Tell the user to review them in Garner, Categories.',
  })
  expect(await call(ctx, 'categorize', { answers })).toMatchObject({ saved: 0, parties: [] })
  expect(
    await call(ctx, 'categorize', {
      answers: [
        { party: 'nowhere', category: null },
        { party: '999 123', category: 'Groceries' },
      ],
    }),
  ).toMatchObject({
    next: 'Nothing was saved: Garner knows none of these parties. Stop and tell the user.',
  })
  expect(pending(await movements(db)).movements).toBe(0)
  expect(await db.read(q.selectFrom('merchant').select('name').orderBy('name'))).toEqual([
    { name: 'ACME' },
    { name: 'Pingo Doce' },
  ])
  expect(
    await db.read(
      q
        .selectFrom('identity')
        .innerJoin('merchant', 'merchant.id', 'identity.merchantId')
        .select(['identity.party', 'merchant.name'])
        .orderBy('identity.party'),
    ),
  ).toEqual([
    { party: 'acme payroll', name: 'ACME' },
    { party: 'from current', name: 'Pingo Doce' },
    { party: 'pingo doce', name: 'Pingo Doce' },
  ])

  await clearAi(db)
  expect(await db.read(q.selectFrom('rule').select('source'))).toEqual([{ source: 'user' }])
  expect(await db.read(q.selectFrom('identity').selectAll())).toEqual([])
  expect(await db.read(q.selectFrom('merchant').select('id'))).toEqual([])
  await db.write(q.deleteFrom('category'))
  await expect(call(ctx, 'categorize', {})).rejects.toThrow('There are no categories.')
})
