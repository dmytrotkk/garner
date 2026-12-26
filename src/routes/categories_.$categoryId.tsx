import { createFileRoute, notFound } from '@tanstack/react-router'
import { plural } from '../core/format.ts'
import { overview } from '../data/categories.ts'
import { Actions } from '../ui/actions.tsx'
import { Page, Section } from '../ui/page.tsx'
import { Tile } from '../ui/tile.tsx'
import { categoryBoardOf } from './-board.ts'
import { hues, icons } from './-categories.tsx'
import { categoryCommands } from './-commands.tsx'
import { Money } from './-money.tsx'
import { listed, Movements, Summary } from './-movements.tsx'
import { today } from './-search.tsx'
import { category as layout, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/categories_/$categoryId')({
  loader: async ({ context: { db }, params, parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    if (!loaderData) throw notFound()
    const { categories } = await overview(db, loaderData.rows)
    const category = categories.find(({ id }) => id === params.categoryId)
    if (!category) throw notFound()
    return {
      category,
      board: categoryBoardOf(loaderData, category, today()),
      ...listed(loaderData, { categoryId: category.id }),
    }
  },
  component: Category,
})

function Category() {
  const { category, board, ...listing } = Route.useLoaderData()
  const { rows, currency, totals } = listing
  const counted = category.type !== 'transfer'
  const income = category.type === 'income'
  const total = Object.values(totals).reduce(
    (sum, { spent, in: came, out }) => sum + (income ? came - out : spent),
    0,
  )
  return (
    <Page
      title={category.name}
      lead={<Tile hue={hues[category.icon]} icon={icons[category.icon]} size="md" />}
      action={<Actions label="Category actions" items={categoryCommands(category)} />}
    >
      {board ? (
        <Tiles key={category.id} layout={tilesOf(board, layout)} board={board} />
      ) : (
        <Summary
          key={category.id}
          label={income ? 'Received' : 'Spent'}
          total={counted ? total : undefined}
          rows={rows}
          currency={currency}
        />
      )}
      <Section
        title="Movements"
        empty={!rows.length && 'No movements yet. Categorize one to see it here.'}
        action={
          board && (
            <span className="text-dim">
              {plural(rows.length, 'movement')}, <Money value={{ amount: total, currency }} /> in
              all
            </span>
          )
        }
      >
        <Movements {...listing} accounts open={!counted} />
      </Section>
    </Page>
  )
}
