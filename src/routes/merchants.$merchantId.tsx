import { createFileRoute, notFound } from '@tanstack/react-router'
import { month, plural, sentence } from '../core/format.ts'
import { overview } from '../data/categories.ts'
import { Actions } from '../ui/actions.tsx'
import { Page, Section } from '../ui/page.tsx'
import { Tile } from '../ui/tile.tsx'
import { mainFlowOf, merchantBoardOf } from './-board.ts'
import { hues, kindIcons } from './-categories.tsx'
import { merchantCommands } from './-commands.tsx'
import { root } from './-data.ts'
import { Money } from './-money.tsx'
import { listed, Movements, Summary } from './-movements.tsx'
import { today } from './-search.tsx'
import { merchant as layout, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/merchants/$merchantId')({
  loader: async ({ context: { db }, params, parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    if (!loaderData) throw notFound()
    const { merchants } = await overview(db, loaderData.rows)
    const merchant = merchants.find(({ id }) => id === params.merchantId)
    if (!merchant) throw notFound()
    const listing = listed(loaderData, { merchantId: merchant.id })
    const { flow, total } = mainFlowOf(listing.rows, loaderData.context)
    return {
      merchant,
      flow,
      total,
      board: merchantBoardOf(loaderData, { ...merchant, flow }, today()),
      listing,
    }
  },
  component: Merchant,
})

function Merchant() {
  const { merchant, flow, total, board, listing } = Route.useLoaderData()
  const { byCategory } = root.useLoaderData()
  const { rows, currency } = listing
  const main = byCategory.get(merchant.categoryId ?? '')
  const first = rows.at(-1)
  return (
    <Page
      title={merchant.name}
      lead={
        <Tile hue={main ? hues[main.icon] : 'gray'} icon={kindIcons[merchant.kind]} size="md" />
      }
      action={<Actions label="Merchant actions" items={merchantCommands(merchant)} />}
    >
      {board ? (
        <Tiles key={merchant.id} layout={tilesOf(board, layout)} board={board} />
      ) : (
        <Summary
          key={merchant.id}
          label={sentence(flow)}
          total={total}
          rows={rows}
          currency={currency}
        />
      )}
      <Section
        title="Movements"
        empty={!rows.length && 'No movements yet. Set this merchant on a movement.'}
        action={
          board &&
          first && (
            <span className="text-dim">
              {plural(rows.length, 'movement')} since {month(first.time)},{' '}
              <Money value={{ amount: total, currency }} /> {flow}
            </span>
          )
        }
      >
        <Movements {...listing} accounts />
      </Section>
    </Page>
  )
}
