import { createFileRoute, notFound } from '@tanstack/react-router'
import { useMemo } from 'react'
import { closes, worths } from '../data/history.ts'
import { importedAt } from '../data/imports.ts'
import { Page, Section } from '../ui/page.tsx'
import { boardOf } from './-board.ts'
import { root } from './-data.ts'
import { Proposals } from './-flows.tsx'
import { useNotices } from './-notices.tsx'
import { home, Tiles, tilesOf } from './-tiles.tsx'

const priced = 10

export const Route = createFileRoute('/')({
  loader: async ({ context: { db }, parentMatchPromise }) => {
    const [{ loaderData }, { points, byAccount }, imported] = await Promise.all([
      parentMatchPromise,
      worths(db),
      importedAt(db),
    ])
    if (!loaderData) throw notFound()
    const { context, holdings } = loaderData
    const ids = holdings.map(({ id }) => id)
    const isCash = (id: string) => id.startsWith('fiat:')
    return {
      points,
      byAccount,
      imported,
      closes: await closes(
        db,
        [...ids.filter(isCash), ...ids.filter((id) => !isCash(id)).slice(0, priced)],
        context.currency,
      ),
    }
  },
  component: Home,
})

function Home() {
  const data = root.useLoaderData()
  const loaded = Route.useLoaderData()
  const notices = useNotices()
  const board = useMemo(() => boardOf(data, loaded, Date.now()), [data, loaded])
  return (
    <Page
      title="Home"
      notices={notices.filter(({ key }) => key !== 'transfers')}
      empty={!data.institutions.length && 'Nothing tracked yet. Add an institution to start.'}
    >
      <Tiles layout={tilesOf(board, home)} board={board} />
      {data.proposed.length > 0 && (
        <Section id="confirm" title="Transfers to confirm">
          <Proposals proposals={data.proposed} />
        </Section>
      )}
    </Page>
  )
}
