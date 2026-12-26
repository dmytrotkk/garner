import { createFileRoute, notFound } from '@tanstack/react-router'
import { parse, reading } from '../data/query.ts'
import { totalsOf } from '../data/spending.ts'
import { Button } from '../ui/button.tsx'
import { Page, Section } from '../ui/page.tsx'
import { foundOf } from './-board.ts'
import { refine } from './-layer.ts'
import { Movements, Summary } from './-movements.tsx'
import { matching, today } from './-search.tsx'
import { resultsOf, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/movements')({
  validateSearch: ({ q }: Record<string, unknown>) => ({
    q: typeof q === 'string' || typeof q === 'number' ? String(q) : '',
  }),
  loaderDeps: ({ search: { q } }) => ({ q }),
  loader: async ({ deps: { q }, parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    if (!loaderData) throw notFound()
    const query = parse(q, today())
    const found = matching(loaderData, query)
    const { context } = loaderData
    return {
      title: reading(query),
      found,
      currency: context.currency,
      totals: totalsOf(found.rows, context),
      board: foundOf(loaderData, q, today()),
    }
  },
  component: Results,
})

function Results() {
  const { title, found, currency, totals, board } = Route.useLoaderData()
  const { q } = Route.useSearch()
  const layout = board ? tilesOf(board, resultsOf(board)) : []
  return (
    <Page
      title={title}
      action={
        <Button variant="secondary" size="sm" onClick={() => refine(q)}>
          Edit search
        </Button>
      }
    >
      {board && layout.length > 0 ? (
        <Tiles layout={layout} board={board} />
      ) : (
        <Summary
          label={found.total.label}
          total={found.total.amount}
          rows={found.rows}
          currency={currency}
        />
      )}
      <Section
        title={board?.focus === null ? 'All movements' : 'Movements'}
        empty={!found.rows.length && 'Nothing found.'}
      >
        <Movements
          rows={found.rows}
          currency={currency}
          totals={totals}
          {...(found.fees && { fees: found.fees })}
          accounts
          open
        />
      </Section>
    </Page>
  )
}
