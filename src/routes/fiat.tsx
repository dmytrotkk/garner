import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { Button } from '../ui/button.tsx'
import { Page, Section } from '../ui/page.tsx'
import { cashBoardOf, extraOf } from './-board.ts'
import { importInto } from './-commands.tsx'
import { root } from './-data.ts'
import { listed, Movements } from './-movements.tsx'
import { useNotices } from './-notices.tsx'
import { fiat, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/fiat')({
  loader: ({ context: { db }, parentMatchPromise }) => extraOf(db, parentMatchPromise),
  component: Fiat,
})

function Fiat() {
  const data = root.useLoaderData()
  const extra = Route.useLoaderData()
  const notices = useNotices()
  const board = useMemo(() => cashBoardOf(data, extra, Date.now()), [data, extra])
  const listing = useMemo(() => listed(data, { cash: true }), [data])

  return (
    <Page
      title="Fiat"
      notices={notices}
      empty={
        !board.points.length &&
        !listing.rows.length &&
        'No bank accounts yet. Import a statement to start.'
      }
      action={
        <Button size="sm" onClick={() => importInto()}>
          Import file
        </Button>
      }
    >
      <Tiles layout={tilesOf(board, fiat)} board={board} />
      {listing.rows.length > 0 && (
        <Section title="Movements">
          <Movements {...listing} accounts />
        </Section>
      )}
    </Page>
  )
}
