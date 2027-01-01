import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { serve } from './ai/serve.ts'
import { server } from './ai/server.ts'
import { createDb } from './data/db.ts'
import { gate } from './data/gate.ts'
import { changes, http } from './data/hosts/http.ts'
import { updates as desktopUpdates, tauri } from './data/hosts/tauri.ts'
import { icon } from './data/icons.ts'
import { fail, freshen } from './data/refresh.ts'
import { migrations } from './data/schema.ts'
import { launched, watch } from './data/updates.ts'
import { ask, search } from './routes/-layer.ts'
import { Failure, NotFound, RouteFailure } from './routes/-screens.tsx'
import { toggleSidebar, track } from './routes/-window.tsx'
import { routeTree } from './routeTree.gen.ts'
import { provideMenu } from './ui/menu.tsx'
import { provideIcons } from './ui/token.tsx'
import './ui/tokens.css'

const desktop = Boolean(import.meta.env.TAURI_ENV_PLATFORM)
document.documentElement.toggleAttribute('data-desktop', desktop)
const host = import.meta.env.TAURI_ENV_PLATFORM ? tauri : http
const updates = import.meta.env.TAURI_ENV_PLATFORM ? desktopUpdates : null
const db = createDb(host)
const fetch = gate(host.transport)

provideIcons(async (id) => {
  const bytes = await icon(db, host.icon, id)
  return bytes && URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }))
})

const router = createRouter({
  routeTree,
  context: {
    db,
    desktop,
    fetch,
    links: host.links,
    address: host.address,
    handoff: host.handoff,
    updates,
  },
  pathParamsAllowedCharacters: [':'],
  defaultStaleTime: Infinity,
  defaultErrorComponent: RouteFailure,
  defaultNotFoundComponent: NotFound,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const shortcut = (event: KeyboardEvent) =>
  event.key === 'k'
    ? search
    : event.key === 's' && event.metaKey && event.ctrlKey
      ? toggleSidebar
      : undefined

if (!desktop)
  window.addEventListener('keydown', (event) => {
    const run = (event.metaKey || event.ctrlKey) && shortcut(event)
    if (!run) return
    event.preventDefault()
    run()
  })

if (desktop) {
  provideMenu(tauri.menu)
  track(router.history)
  const focus = () =>
    document.documentElement.toggleAttribute('data-inactive', !document.hasFocus())
  focus()
  window.addEventListener('focus', focus)
  window.addEventListener('blur', focus)
  const selected = ({ clientX: x, clientY: y }: MouseEvent) => {
    const selection = getSelection()
    if (!selection?.rangeCount || selection.isCollapsed) return false
    return [...selection.getRangeAt(0).getClientRects()].some(
      ({ left, right, top, bottom }) => x >= left && x <= right && y >= top && y <= bottom,
    )
  }
  let held = false
  window.addEventListener(
    'mousedown',
    (event) => {
      held = selected(event)
    },
    true,
  )
  window.addEventListener('contextmenu', (event) => {
    const editable = event.target instanceof Element && event.target.closest('input, textarea')
    if (editable || held) return
    event.preventDefault()
    getSelection()?.removeAllRanges()
  })
}

const root = document.getElementById('root')
if (!root) throw new Error('missing #root')
const app = createRoot(root)

try {
  await db.migrate(migrations)
  if (import.meta.env.TAURI_ENV_PLATFORM) {
    const cards = import.meta.glob<string>('../cards/*.html', { query: '?raw', import: 'default' })
    const card = async (name: string) => {
      const load = cards[`../cards/${name}.html`]
      if (!load) throw new Error(`The ${name} card is not built.`)
      return load()
    }
    const sources = { card, icon: host.icon }
    await serve(tauri, () => server({ db, fetch }, sources, () => router.invalidate()))
  } else changes(() => router.invalidate())
  if (updates && (await launched(db, updates)).unasked) ask({ kind: 'update-check' })
  const check = async () => {
    await freshen(db, fetch, () => router.invalidate())
    if (updates) await watch(db, updates)
  }
  await check()
  window.addEventListener('focus', () => check().catch((error) => fail(error, null)))
  app.render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
} catch (error) {
  app.render(<Failure error={error} retry={() => location.reload()} updates={updates} />)
}
