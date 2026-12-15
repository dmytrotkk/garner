import { useEffect, useState } from 'react'
import type { Line } from '../data/imports.ts'
import type { CanonicalId } from '../data/schema.ts'
import { Button } from '../ui/button.tsx'
import { Section } from '../ui/page.tsx'
import { Frame, Sheet } from '../ui/sheet.tsx'
import { settle } from '../ui/stamp.tsx'
import { type Choice, fresh, ImportSheet } from './-import-dialog.tsx'
import { glyphOf } from './-institutions.tsx'
import type { Summary } from './-statement.tsx'

type Product = { accountId: string; name: string; free: readonly string[] }

type Sample = {
  name: string
  place: string | null
  plan: Summary
  homes: readonly string[]
  products: readonly Product[]
}

const at = (year: number, month: number, day: number) => Date.UTC(year, month, day, 12)

const money = (value: number) => BigInt(Math.round(value * 100)) * 10n ** 16n

const from = at(2025, 0, 1)
const to = at(2026, 10, 30)

type Figures = {
  accountId: string
  account: string
  assetId?: CanonicalId
  opening: number
  paidIn: number
  paidOut: number
  added: number
  known?: number
  holes?: readonly { on: number; off: number }[]
}

const line = ({
  accountId,
  account,
  assetId = 'fiat:EUR',
  opening,
  paidIn,
  paidOut,
  added,
  known = 0,
  holes = [],
}: Figures): Line => ({
  accountId,
  assetId,
  account,
  from,
  to,
  added,
  known,
  paidIn: money(paidIn),
  paidOut: money(paidOut),
  closing: money(opening + paidIn - paidOut),
  coverage: {
    state: 'ledger',
    from,
    to,
    opening: money(opening),
    holes: holes.map(({ on, off }) => ({ from: on, to: on, quantity: money(off) })),
  },
})

const opened = (accountId: string, name: string) => ({
  state: 'new' as const,
  accountId,
  name,
})

const revolut: Sample = {
  name: 'revolut-2026.csv',
  place: null,
  plan: {
    institution: { id: 'revolut', name: 'Revolut', fresh: false },
    accounts: [opened('savings', 'Revolut Savings')],
    lines: [
      line({
        accountId: 'eur',
        account: 'Revolut EUR',
        opening: 2140,
        paidIn: 18420.55,
        paidOut: 16935.2,
        added: 1204,
        known: 3100,
      }),
      line({
        accountId: 'savings',
        account: 'Revolut Savings',
        opening: 500,
        paidIn: 1200,
        paidOut: 1450,
        added: 96,
        holes: [{ on: at(2025, 5, 3), off: -12.4 }],
      }),
    ],
    skipped: { reverted: 14 },
    unknown: { Cashback: 3 },
    replaced: 2,
    blocked: null,
  },
  homes: [],
  products: [{ accountId: 'savings', name: 'Revolut Savings', free: ['Revolut Joint'] }],
}

const santander: Sample = {
  name: 'movimentos.xlsx',
  place: null,
  plan: {
    institution: { id: 'santander', name: 'Santander', fresh: true },
    accounts: [opened('conta', 'Santander Conta')],
    lines: [
      line({
        accountId: 'conta',
        account: 'Santander Conta',
        opening: 0,
        paidIn: 14250,
        paidOut: 11380.4,
        added: 412,
      }),
    ],
    skipped: {},
    unknown: {},
    replaced: 0,
    blocked: null,
  },
  homes: ['ActivoBank', 'Millennium'],
  products: [],
}

const many: Sample = {
  name: 'revolut-all.csv',
  place: '2 of 3',
  plan: {
    institution: { id: 'revolut', name: 'Revolut', fresh: false },
    accounts: [opened('vault', 'Revolut Vault')],
    lines: [
      line({
        accountId: 'current',
        account: 'Revolut Current',
        opening: 1820.4,
        paidIn: 24310,
        paidOut: 23104.75,
        added: 640,
        known: 2210,
        holes: [
          { on: at(2025, 2, 11), off: 4.2 },
          { on: at(2025, 7, 2), off: -1.1 },
          { on: at(2026, 3, 19), off: 30 },
        ],
      }),
      line({
        accountId: 'current',
        account: 'Revolut Current',
        assetId: 'fiat:USD',
        opening: 0,
        paidIn: 3400,
        paidOut: 3120.5,
        added: 48,
        known: 12,
      }),
      line({
        accountId: 'savings',
        account: 'Revolut Savings',
        opening: 5000,
        paidIn: 2400,
        paidOut: 0,
        added: 24,
        known: 120,
      }),
      line({
        accountId: 'joint',
        account: 'Revolut Joint',
        opening: 310,
        paidIn: 6200,
        paidOut: 6034.9,
        added: 0,
        known: 410,
      }),
      line({
        accountId: 'trips',
        account: 'Revolut Trips',
        opening: 0,
        paidIn: 1500,
        paidOut: 1388.6,
        added: 31,
      }),
      line({
        accountId: 'vault',
        account: 'Revolut Vault',
        opening: 0,
        paidIn: 800,
        paidOut: 0,
        added: 8,
      }),
    ],
    skipped: { pending: 2 },
    unknown: {},
    replaced: 0,
    blocked: null,
  },
  homes: [],
  products: [{ accountId: 'vault', name: 'Revolut Vault', free: ['Revolut Trips'] }],
}

const again: Sample = {
  ...revolut,
  plan: {
    ...revolut.plan,
    accounts: [],
    lines: revolut.plan.lines.map((each) => ({
      ...each,
      added: 0,
      known: each.added + each.known,
    })),
    skipped: {},
    unknown: {},
    replaced: 0,
    blocked: { reason: 'nothing' },
  },
  products: [],
}

const now = at(2026, 11, 11)

type DemoProps = {
  sample: Sample
  error?: string | null
  stage?: 'ready' | 'done'
  onCancel?: () => void
  onImport?: () => void
}

function Demo({
  sample,
  error = null,
  stage = 'ready',
  onCancel = () => undefined,
  onImport = () => undefined,
}: DemoProps) {
  const [picks, setPicks] = useState<Readonly<Record<string, number>>>({})
  const pick = (key: string) => picks[key] ?? 0
  const choose = (key: string) => (index: number) => setPicks({ ...picks, [key]: index })
  const home = sample.homes[pick('home') - 1]
  const moved = (accountId: string) =>
    sample.products.find((product) => product.accountId === accountId)?.free[pick(accountId) - 1]
  const plan: Summary = {
    ...sample.plan,
    institution: home ? { id: home, name: home, fresh: false } : sample.plan.institution,
    accounts: sample.plan.accounts.filter(({ accountId }) => !moved(accountId)),
    lines: sample.plan.lines.map((each) => ({
      ...each,
      account: moved(each.accountId) ?? each.account,
    })),
  }
  const glyph = glyphOf({ name: plan.institution.name, accounts: [] })
  const choices: readonly Choice[] = [
    ...(sample.homes.length > 0
      ? [
          {
            question: `Where should ${sample.plan.institution.name} go?`,
            options: [
              fresh('institution'),
              ...sample.homes.map((name) => ({
                key: name,
                label: name,
                glyph: glyphOf({ name, accounts: [] }),
              })),
            ],
            value: pick('home'),
            onChange: choose('home'),
          },
        ]
      : []),
    ...sample.products.map(({ accountId, name, free }) => ({
      question: `Where should ${name} go?`,
      options: [fresh('account'), ...free.map((each) => ({ key: each, label: each, glyph }))],
      value: pick(accountId),
      onChange: choose(accountId),
    })),
  ]
  return (
    <ImportSheet
      name={sample.name}
      place={sample.place}
      plan={plan}
      error={error}
      choices={choices}
      stage={stage}
      struck={stage === 'done' ? now : null}
      onCancel={onCancel}
      onImport={onImport}
    />
  )
}

function Example({
  title,
  sample,
  error = null,
  onOpen,
}: {
  title: string
  sample: Sample
  error?: string | null
  onOpen?: () => void
}) {
  return (
    <Section
      title={title}
      action={
        onOpen && (
          <Button variant="secondary" size="sm" onClick={onOpen}>
            Open
          </Button>
        )
      }
    >
      <Frame width="fit">
        <Demo sample={sample} error={error} />
      </Frame>
    </Section>
  )
}

export function KitImport() {
  const [opened, setOpened] = useState<Sample | null>(null)
  const [struck, setStruck] = useState(false)
  const open = (sample: Sample) => {
    setStruck(false)
    setOpened(sample)
  }
  useEffect(() => {
    if (!struck) return
    const timer = setTimeout(() => setOpened(null), settle)
    return () => clearTimeout(timer)
  }, [struck])
  const run = () => setStruck(true)
  return (
    <>
      <p className="max-w-176 text-dim">
        The import dialog as it is in the app, drawn by the same parts (`ImportSheet`, `Statement`,
        `Radios`, `Sheet`) from sample plans. The statement summary a bank statement opens with,
        printed by a line printer on continuous stationery: one row per account and currency over
        its whole history at the bank after the import, the new rows under its name, money out in
        red, the closing in bold, and a numbered mark on a balance the rows do not prove. Notes say
        what the rows cannot. Where the rows go is an app control below the paper, and the paper
        follows the choice. Open shows a sample in the sheet, where Import strikes the Imported
        stamp and the sheet closes.
      </p>
      <Example title="Import" sample={revolut} onOpen={() => open(revolut)} />
      <Example title="First import" sample={santander} />
      <Example
        title="Many accounts, two currencies, a batch"
        sample={many}
        onOpen={() => open(many)}
      />
      <Example title="Nothing new" sample={again} />
      <Example
        title="Import failed"
        sample={revolut}
        error="The imports of this institution changed. Start the import again."
      />
      <Section title="Reading">
        <Frame width="fit">
          <ImportSheet
            name={revolut.name}
            place={null}
            plan={null}
            error={null}
            choices={[]}
            stage="reading"
            struck={null}
            onCancel={() => undefined}
            onImport={() => undefined}
          />
        </Frame>
      </Section>
      <Section title="Cannot read">
        <Frame width="fit">
          <ImportSheet
            name="export.csv"
            place={null}
            plan={null}
            error="export.csv: it is not an export garner knows. It starts with: Date;Amount;Memo"
            choices={[]}
            stage="ready"
            struck={null}
            onCancel={() => undefined}
            onImport={() => undefined}
          />
        </Frame>
      </Section>
      <Sheet title="Import" width="fit" open={opened !== null} onClose={() => setOpened(null)}>
        {opened && (
          <Demo
            sample={opened}
            stage={struck ? 'done' : 'ready'}
            onCancel={() => setOpened(null)}
            onImport={run}
          />
        )}
      </Sheet>
    </>
  )
}
