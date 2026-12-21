import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { Page, Section } from '../ui/page.tsx'
import { boardOf, extraOf } from './-board.ts'
import { root } from './-data.ts'
import { Proposals } from './-flows.tsx'
import { useNotices } from './-notices.tsx'
import { home, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/')({
  loader: ({ context: { db }, parentMatchPromise }) => extraOf(db, parentMatchPromise),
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
