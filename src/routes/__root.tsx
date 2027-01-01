import { Add01Icon, DashedLineCircleIcon, Settings01Icon } from '@hugeicons/core-free-icons'
import {
  createRootRouteWithContext,
  Outlet,
  useLocation,
  useParams,
  useRouter,
} from '@tanstack/react-router'
import { type DragEvent, useReducer, useState } from 'react'
import { categories, pending } from '../data/categories.ts'
import type { Db } from '../data/db.ts'
import { proposals } from '../data/flows.ts'
import type { Fetch, Host, Updates } from '../data/host.ts'
import { movements } from '../data/ledger.ts'
import { merchants } from '../data/merchants.ts'
import { portfolio } from '../data/portfolio.ts'
import { display, settings } from '../data/settings.ts'
import { valuation } from '../data/spending.ts'
import { labels, words } from '../data/subscriptions.ts'
import { Button } from '../ui/button.tsx'
import { Drop } from '../ui/drop.tsx'
import { Icon } from '../ui/icon.tsx'
import { Palette } from '../ui/palette.tsx'
import { Sidebar, SidebarAction, SidebarLink, SidebarSection } from '../ui/sidebar.tsx'
import { institutionCommands, pages, useCommands } from './-commands.tsx'
import { glyphOf } from './-institutions.tsx'
import { KitNav } from './-kit.tsx'
import { ask, close, load, useLayer } from './-layer.ts'
import { MenuBar } from './-menubar.tsx'
import { Money } from './-money.tsx'
import { observe } from './-notice.ts'
import { Prompts } from './-prompts.tsx'
import { Pending, RootFailure } from './-screens.tsx'
import { useFind } from './-search.tsx'
import { SettingsNav } from './-settings.tsx'
import { SyncStatus } from './-sync.tsx'
import { UpdateNotices, UpdateStatus } from './-update.tsx'
import { Bar, Toolbar, useSidebar } from './-window.tsx'

type Context = Pick<Host, 'links' | 'address' | 'handoff'> & {
  db: Db
  desktop: boolean
  fetch: Fetch
  updates: Updates | null
}

export const Route = createRootRouteWithContext<Context>()({
  loader: async ({ context: { db } }) => {
    const [overview, stored, sorted, businesses, rows, said, given] = await Promise.all([
      portfolio(db),
      settings(db),
      categories(db),
      merchants(db),
      movements(db),
      words(db),
      labels(db),
    ])
    const { movements: open, alike } = pending(rows)
    const proposed = proposals(rows)
    observe('categorize', open)
    observe('transfers', proposed.length)
    const [context, shown] = await Promise.all([valuation(db, rows), display(db, stored.currency)])
    return {
      ...overview,
      ...stored,
      categories: sorted,
      byCategory: new Map(sorted.map((category) => [category.id, category])),
      accounts: new Map(
        overview.institutions.flatMap((institution) =>
          institution.accounts.map(({ id, name }) => [id, { name, glyph: glyphOf(institution) }]),
        ),
      ),
      merchants: businesses,
      rows,
      words: said,
      labels: given,
      context,
      pending: open,
      proposed,
      alike,
      display: shown,
    }
  },
  pendingComponent: Pending,
  errorComponent: RootFailure,
  component: Shell,
})

const depth = (count: number, type: string) =>
  type === 'dragenter'
    ? count + 1
    : type === 'dragleave'
      ? Math.max(0, count - 1)
      : type === 'drop'
        ? 0
        : count

function Shell() {
  const { institutions } = Route.useLoaderData()
  const layer = useLayer()
  const commands = useCommands()
  const find = useFind(commands)
  const { desktop, updates } = Route.useRouteContext()
  const shown = useSidebar()
  const { history } = useRouter()
  const here = useLocation({ select: ({ href }) => href })
  const inSettings = here.startsWith('/settings')
  const [left, leave] = useState('/')
  if (!inSettings && here !== left) leave(here)

  const { institutionId, accountId, merchantId, assetId, entry } = useParams({ strict: false })
  const owner = institutions.find(({ accounts }) => accounts.some(({ id }) => id === accountId))
  const manual = owner?.accounts.find(({ id, kind }) => id === accountId && kind === 'manual')
  const held = assetId && (assetId.startsWith('fiat:') ? 'fiat' : 'crypto')
  const into = institutionId ?? manual?.institutionId
  const target = institutions.find(({ id }) => id === into)
  const current: Partial<Record<(typeof pages)[number][0], boolean>> = {
    '/crypto': held === 'crypto',
    '/fiat': held === 'fiat',
    '/categories': merchantId !== undefined,
  }

  const [dragged, drag] = useReducer(depth, 0)
  const take = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    drag(event.type)
    if (layer.kind === 'prompt') event.dataTransfer.dropEffect = 'none'
    if (event.type === 'drop') load([...event.dataTransfer.files], into, manual?.id)
  }
  const addInstitution = () => ask({ kind: 'add-institution' })

  return (
    <div
      role="none"
      className="relative isolate flex h-full"
      onDragEnter={take}
      onDragOver={take}
      onDragLeave={take}
      onDrop={take}
    >
      <Toolbar desktop={desktop} />
      <Sidebar
        collapsed={!shown}
        footer={
          <>
            <SyncStatus />
            {updates && <UpdateStatus updates={updates} />}
            {!inSettings && (
              <SidebarLink link={{ to: '/settings' }} icon={Settings01Icon} label="Settings" />
            )}
          </>
        }
      >
        {inSettings ? (
          <SettingsNav onBack={() => history.push(left)} />
        ) : entry !== undefined ? (
          <KitNav />
        ) : (
          <>
            {pages.slice(0, 5).map(([to, label, icon]) => (
              <SidebarLink
                key={to}
                link={{ to }}
                current={current[to] ?? false}
                icon={icon}
                label={label}
              />
            ))}
            <SidebarSection
              label="Institutions"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Add institution"
                  onClick={addInstitution}
                >
                  <Icon icon={Add01Icon} />
                </Button>
              }
            >
              {institutions.map((institution) => (
                <SidebarLink
                  key={institution.id}
                  link={{
                    to: '/institutions/$institutionId',
                    params: { institutionId: institution.id },
                  }}
                  current={institution.id === owner?.id}
                  icon={glyphOf(institution)}
                  label={institution.name}
                  menu={institutionCommands(institution)}
                  trailing={<Money value={institution.value} format="compact" live />}
                />
              ))}
              {!institutions.length && (
                <SidebarAction
                  muted
                  icon={DashedLineCircleIcon}
                  label="New institution"
                  onSelect={addInstitution}
                />
              )}
            </SidebarSection>
          </>
        )}
      </Sidebar>
      <div className="relative flex min-w-0 flex-1 flex-col bg-canvas">
        <Bar desktop={desktop} />
        <UpdateNotices>
          <Outlet />
        </UpdateNotices>
      </div>
      <Prompts />
      <Drop
        open={dragged > 0 && layer.kind !== 'prompt'}
        into={target && { name: target.name, glyph: glyphOf(target) }}
      />
      {updates && <MenuBar commands={commands} updates={updates} />}
      <Palette
        open={layer.kind === 'palette'}
        onClose={() => close('palette')}
        find={find}
        initial={layer.kind === 'palette' ? layer.query : ''}
        placeholder="Search movements, merchants, accounts and more"
      />
    </div>
  )
}
