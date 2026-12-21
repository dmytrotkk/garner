import { messageOf } from '../core/format.ts'
import { store } from '../core/store.ts'
import type { Db } from './db.ts'
import type { Fetch } from './host.ts'
import { type Currency, settings } from './settings.ts'
import { sync } from './sync.ts'

type Failure = { error: string; at: number; currency: Currency | null }

export type Sync =
  | { status: 'idle' }
  | { status: 'running'; again: boolean }
  | ({ status: 'failed' } & Failure)

const span = 15 * 60_000

type Event = { type: 'request' } | { type: 'done' } | ({ type: 'fail' } & Failure)

export function next(state: Sync, event: Event): Sync {
  if (event.type === 'request') return { status: 'running', again: state.status === 'running' }
  if (event.type === 'fail' && event.currency && state.status === 'running') return state
  if (state.status === 'running' && state.again) return { status: 'running', again: false }
  if (event.type === 'done') return { status: 'idle' }
  const { error, at, currency } = event
  return { status: 'failed', error, at, currency }
}

export const stale = (sync: Sync, syncedAt: number | null, now: number) =>
  sync.status !== 'running' &&
  now - Math.max(syncedAt ?? 0, sync.status === 'failed' ? sync.at : 0) > span

export const shown = (sync: Sync, syncedAt: number | null): Sync =>
  sync.status === 'failed' && (syncedAt ?? 0) > sync.at ? { status: 'idle' } : sync

const state = store<Sync>({ status: 'idle' })

export const syncState = state.get
export const useSyncState = state.useValue

export const fail = (error: unknown, currency: Currency | null) =>
  state.set(
    next(state.get(), {
      type: 'fail',
      error: messageOf(error),
      at: Date.now(),
      currency,
    }),
  )

export async function refresh(db: Db, fetch: Fetch, done: () => Promise<void>) {
  const before = state.get()
  state.set(next(before, { type: 'request' }))
  if (before.status === 'running') return
  while (state.get().status === 'running') {
    try {
      await sync(db, fetch).finally(done)
      state.set(next(state.get(), { type: 'done' }))
    } catch (error) {
      fail(error, null)
    }
  }
}

export async function freshen(db: Db, fetch: Fetch, done: () => Promise<void>) {
  const { syncedAt } = await settings(db)
  if (stale(state.get(), syncedAt, Date.now())) refresh(db, fetch, done)
}
