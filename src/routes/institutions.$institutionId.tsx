import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import { latest, monthAt, period } from '../data/cashflow.ts'
import { history } from '../data/history.ts'
import { imports } from '../data/imports.ts'
import { movements } from '../data/ledger.ts'
import { months, valuation } from '../data/spending.ts'
import { Actions } from '../ui/actions.tsx'
import { BlendChart } from '../ui/charts/blend.tsx'
import { menuOn } from '../ui/menu.tsx'
import { MeshCard } from '../ui/mesh-card.tsx'
import { Page, Section } from '../ui/page.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { Table } from '../ui/table.tsx'
import { Cashflow } from './-cashflow.tsx'
import { accountCommands, importCommands, institutionCommands } from './-commands.tsx'
import { root } from './-data.ts'
import { History } from './-history.tsx'
import { faceOf } from './-institutions.tsx'
import { Money } from './-money.tsx'
import { monthly, recent } from './-movements.tsx'
import { useNotices } from './-notices.tsx'

export const Route = createFileRoute('/institutions/$institutionId')({
  loader: async ({ context: { db }, params, parentMatchPromise }) => {
    const [{ loaderData }, files, past, rows] = await Promise.all([
      parentMatchPromise,
      imports(db, params.institutionId),
      history(db, { institutionId: params.institutionId }),
      movements(db, { institutionId: params.institutionId }),
    ])
    const institution = loaderData?.institutions.find(({ id }) => id === params.institutionId)
    if (!loaderData || !institution) throw notFound()
    const { byCategory } = loaderData
    const [spending, context, ...each] = await Promise.all([
      months(db, rows),
      valuation(db, rows),
      ...institution.accounts.map(async ({ id }) => {
        const mine = rows.filter((row) => row.accountId === id)
        const own = await months(db, mine)
        return [id, recent(byCategory, own.totals, mine)] as const
      }),
    ])
    return { institution, files, past, spending, rows, context, slices: new Map(each) }
  },
  component: InstitutionPage,
})

const charts = [
  { value: 'total', label: 'Total' },
  { value: 'spending', label: 'Spending' },
  { value: 'flow', label: 'Money flow' },
] as const

function InstitutionPage() {
  const { institution, files, past, spending, rows, context, slices } = Route.useLoaderData()
  const { byCategory } = root.useLoaderData()
  const [chosen, show] = useState<(typeof charts)[number]['value']>('total')
  const columns = monthly(byCategory, spending.totals)
  const filled = {
    total: true,
    spending: columns.some(({ slices }) => slices.length > 0),
    flow: rows.length > 0,
  }
  const options = charts.filter(({ value }) => filled[value])
  const chart = filled[chosen] ? chosen : 'total'
  const commands = institutionCommands(institution)
  const add = commands.find(({ id }) => id.startsWith('add-account '))
  const rest = commands.filter((command) => command !== add)
  const notices = useNotices()

  return (
    <Page
      title={institution.name}
      action={<Actions label="Institution actions" primary={add} items={rest} />}
      notices={files.length ? notices : undefined}
    >
      <History
        key={institution.id}
        label="Total"
        value={institution.value}
        history={past}
        action={
          options.length > 1 && (
            <Segmented label="Chart" value={chart} options={options} onChange={show} />
          )
        }
      >
        {chart === 'spending' ? (
          <BlendChart
            columns={columns}
            format={(amount) => <Money value={{ amount, currency: spending.currency }} />}
            bleed
          />
        ) : chart === 'flow' ? (
          <Cashflow
            rows={rows}
            context={context}
            scope={{ kind: 'institution', institutionId: institution.id }}
            initial={period('month', latest(rows) ?? monthAt(Date.now()))}
          />
        ) : undefined}
      </History>
      <Section
        title="Accounts"
        empty={
          !institution.accounts.length && 'No accounts yet. Add an address to start tracking it.'
        }
      >
        <div className="grid grid-cols-3 gap-4">
          {institution.accounts.map((account) => {
            const own = slices.get(account.id) ?? []
            return (
              <Link
                key={account.id}
                to="/accounts/$accountId"
                params={{ accountId: account.id }}
                className="rounded-surface"
                {...menuOn(accountCommands(account))}
              >
                <MeshCard
                  {...(own.length ? { slices: own } : { palette: account.palette })}
                  name={account.name}
                  face={{
                    glyph: faceOf(institution.name, account.emblem),
                    balance: <Money value={account.value} />,
                  }}
                />
              </Link>
            )
          })}
        </div>
      </Section>
      {files.length > 0 && (
        <Section title="Imports">
          <Table
            columns={[{ header: 'File', cell: ({ name }) => name }]}
            rows={files}
            rowKey={({ id }) => id}
            actions={{ items: importCommands, button: 'Import actions' }}
          />
        </Section>
      )}
    </Page>
  )
}
