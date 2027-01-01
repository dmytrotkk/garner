import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { Button } from '../ui/button.tsx'
import { Page } from '../ui/page.tsx'
import { chainedOf, chainOf, cryptoBoardOf, extraOf } from './-board.ts'
import { root } from './-data.ts'
import { early } from './-early.ts'
import { ask } from './-layer.ts'
import { crypto, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/crypto')({
  loader: async ({ context: { db }, parentMatchPromise }) =>
    early
      ? chainedOf(db, parentMatchPromise)
      : { ...(await extraOf(db, parentMatchPromise)), onchain: undefined },
  component: Crypto,
})

function Crypto() {
  const data = root.useLoaderData()
  const loaded = Route.useLoaderData()
  const board = useMemo(() => {
    const bare = cryptoBoardOf(data, loaded, Date.now())
    return loaded.onchain === undefined ? bare : { ...bare, chain: chainOf(data, loaded.onchain) }
  }, [data, loaded])

  return (
    <Page
      title="Crypto"
      empty={!board.points.length && 'No crypto yet. Add the wallet or exchange that holds it.'}
      action={
        <Button size="sm" onClick={() => ask({ kind: 'add-institution' })}>
          Add institution
        </Button>
      }
    >
      <Tiles layout={tilesOf(board, crypto)} board={board} />
    </Page>
  )
}
