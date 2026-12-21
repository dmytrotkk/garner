import { createFileRoute, notFound } from '@tanstack/react-router'
import { useMemo } from 'react'
import { quantity } from '../core/format.ts'
import { type CategoryRow, type MerchantRow, overview, type RuleRow } from '../data/categories.ts'
import { ruled } from '../data/ledger.ts'
import { Button } from '../ui/button.tsx'
import { type Column, DataTable } from '../ui/data-table.tsx'
import { Label } from '../ui/grid.tsx'
import { Page, Section } from '../ui/page.tsx'
import { Tile } from '../ui/tile.tsx'
import { Assigned, hues, icons, kindIcons, kindLabel, typeLabels } from './-categories.tsx'
import { categoryCommands, merchantCommands, ruleCommands } from './-commands.tsx'
import { root } from './-data.ts'
import { ask } from './-layer.ts'

export const Route = createFileRoute('/categories')({
  loader: async ({ context: { db }, parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    if (!loaderData) throw notFound()
    return overview(db, loaderData.rows)
  },
  component: Categories,
})

const used = { id: 'movements', desc: true }

const counted: Column<{ movements: number }> = {
  id: 'movements',
  header: 'Movements',
  cell: ({ movements }) => quantity(movements),
  sort: ({ movements }) => movements,
  end: true,
}

const kinds: readonly Column<CategoryRow>[] = [
  {
    id: 'category',
    header: 'Category',
    cell: ({ name, icon }) => (
      <span className="flex min-w-0 items-center gap-3">
        <Tile hue={hues[icon]} icon={icons[icon]} size="sm" />
        <span className="truncate font-medium">{name}</span>
      </span>
    ),
    sort: ({ name }) => name.toLowerCase(),
    width: 'fill',
  },
  { id: 'type', header: 'Type', cell: ({ type }) => typeLabels[type], sort: ({ type }) => type },
  counted,
]

const ruleColumns: readonly Column<RuleRow>[] = [
  {
    id: 'party',
    header: 'Rows like',
    cell: ({ party }) => <span className="truncate font-medium">{party}</span>,
    sort: ({ party }) => party,
    width: 'fill',
  },
  {
    id: 'category',
    header: 'Category',
    cell: (row) => <Assigned assignment={ruled(row.party, row)} />,
    width: 'lg',
  },
  counted,
  {
    id: 'by',
    header: 'By',
    cell: ({ source }) => (source === 'user' ? 'You' : 'AI'),
    sort: ({ source }) => source,
    width: 'sm',
  },
]

const merchantColumns = (categories: readonly CategoryRow[]): readonly Column<MerchantRow>[] => [
  {
    id: 'merchant',
    header: 'Merchant',
    cell: ({ name, kind, categoryId }) => {
      const main = categories.find(({ id }) => id === categoryId)
      return (
        <span className="flex min-w-0 items-center gap-3">
          <Tile hue={main ? hues[main.icon] : 'gray'} icon={kindIcons[kind]} size="sm" />
          <Label text={name} note={kindLabel(kind)} />
        </span>
      )
    },
    sort: ({ name }) => name.toLowerCase(),
    width: 'fill',
  },
  {
    id: 'parties',
    header: 'Parties',
    cell: ({ parties }) => quantity(parties),
    sort: ({ parties }) => parties,
    end: true,
  },
  counted,
  {
    id: 'by',
    header: 'By',
    cell: ({ by }) => (by === 'user' ? 'You' : 'AI'),
    sort: ({ by }) => by,
    width: 'sm',
  },
]

function Categories() {
  const { categories, rules, merchants } = Route.useLoaderData()
  const ai = rules.filter(({ source }) => source === 'ai').length
  const aiMerchants = merchants.filter(({ by }) => by === 'ai').length
  const aiWords = [...root.useLoaderData().words.values()].some(({ source }) => source === 'ai')
  const merchantTable = useMemo(() => merchantColumns(categories), [categories])
  return (
    <Page
      title="Categories"
      action={
        <Button size="sm" onClick={() => ask({ kind: 'add-category' })}>
          Add category
        </Button>
      }
    >
      <DataTable
        columns={kinds}
        rows={categories}
        rowKey={({ id }) => id}
        link={({ id }) => ({ to: '/categories/$categoryId', params: { categoryId: id } })}
        initial={used}
        batch={10}
        actions={{ items: categoryCommands, button: 'Category actions' }}
      />
      <Section
        title="Merchants"
        empty={
          !merchants.length && 'No merchants yet. Set one on a movement, or let the AI name them.'
        }
        action={
          <Button variant="ghost" size="sm" onClick={() => ask({ kind: 'add-merchant' })}>
            Add merchant
          </Button>
        }
      >
        <DataTable
          columns={merchantTable}
          link={({ id }) => ({ to: '/merchants/$merchantId', params: { merchantId: id } })}
          rows={merchants}
          rowKey={({ id }) => id}
          initial={used}
          batch={10}
          actions={{ items: merchantCommands, button: 'Merchant actions' }}
        />
      </Section>
      <Section
        title="Rules"
        empty={
          !rules.length && 'No rules yet. Categorize a movement with All like this to make one.'
        }
        action={
          (ai > 0 || aiMerchants > 0 || aiWords) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => ask({ kind: 'clear-ai', rules: ai, merchants: aiMerchants })}
            >
              Remove AI answers
            </Button>
          )
        }
      >
        <DataTable
          columns={ruleColumns}
          rows={rules}
          rowKey={({ party }) => party}
          initial={used}
          batch={10}
          actions={{ items: ruleCommands, button: 'Rule actions' }}
        />
      </Section>
    </Page>
  )
}
