import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { Page } from '../ui/page.tsx'
import { boardOf, chainedOf, chainOf } from './-board.ts'
import { root } from './-data.ts'
import { all, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/blocks')({
  loader: ({ context: { db }, parentMatchPromise }) => chainedOf(db, parentMatchPromise),
  component: Blocks,
})

function Blocks() {
  const data = root.useLoaderData()
  const loaded = Route.useLoaderData()
  const board = useMemo(
    () => ({ ...boardOf(data, loaded, Date.now()), chain: chainOf(data, loaded.onchain) }),
    [data, loaded],
  )
  return (
    <Page
      title="Blocks"
      empty={!data.institutions.length && 'Nothing tracked yet. Add an institution to start.'}
    >
      <Tiles layout={tilesOf(board, all)} board={board} />
    </Page>
  )
}
