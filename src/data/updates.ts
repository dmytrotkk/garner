import { dayMs, messageOf } from '../core/format.ts'
import { store } from '../core/store.ts'
import type { Db } from './db.ts'
import type { Updates } from './host.ts'
import { setSetting, settings } from './settings.ts'

export type PendingUpdate =
  | { state: 'available'; version: string }
  | { state: 'installing'; version: string; progress: number }
  | { state: 'ready'; version: string }
  | { state: 'restarting'; version: string }
  | { state: 'failed'; version: string; reason: string }

export type Update =
  | { state: 'none' }
  | { state: 'checking' }
  | { state: 'current'; version: string }
  | { state: 'unreached'; reason: string }
  | PendingUpdate

type Event =
  | { type: 'ask' }
  | { type: 'answer'; version: string; found: string | null }
  | { type: 'miss'; reason: string }
  | { type: 'install' }
  | { type: 'progress'; done: number }
  | { type: 'done' }
  | { type: 'restart' }
  | { type: 'fail'; reason: string }
  | { type: 'close' }

const none: Update = { state: 'none' }

export const pending = (update: Update): PendingUpdate | null =>
  'version' in update && update.state !== 'current' ? update : null

export const updating = ({ state }: Update) =>
  state === 'installing' || state === 'ready' || state === 'restarting'

export function next(update: Update, event: Event): Update {
  switch (event.type) {
    case 'ask':
      return pending(update) ? update : { state: 'checking' }
    case 'answer':
      if (updating(update)) return update
      if (event.found) return { state: 'available', version: event.found }
      return update.state === 'checking' ? { state: 'current', version: event.version } : none
    case 'miss':
      return update.state === 'checking' ? { state: 'unreached', reason: event.reason } : update
    case 'install':
      return update.state === 'available' || update.state === 'failed'
        ? { state: 'installing', version: update.version, progress: 0 }
        : update
    case 'progress':
      return update.state === 'installing' ? { ...update, progress: event.done } : update
    case 'done':
      return update.state === 'installing' ? { state: 'ready', version: update.version } : update
    case 'restart':
      return update.state === 'ready' ? { state: 'restarting', version: update.version } : update
    case 'fail':
      return update.state === 'installing' || update.state === 'restarting'
        ? { state: 'failed', version: update.version, reason: event.reason }
        : update
    case 'close':
      return pending(update) ? update : none
  }
}

const state = store<Update>(none)
const send = (event: Event) => {
  const before = state.get()
  state.set(next(before, event))
  return state.get() !== before
}

export const updateState = state.get
export const useUpdateState = state.useValue
export const close = () => send({ type: 'close' })

let checkedAt = 0
let running: Promise<void> | null = null

async function read(updates: Updates) {
  checkedAt = Date.now()
  try {
    const [version, found] = await Promise.all([updates.version(), updates.check()])
    send({ type: 'answer', version, found })
  } catch (error) {
    send({ type: 'miss', reason: messageOf(error) })
  }
  running = null
}

async function check(updates: Updates) {
  if (updating(state.get())) return
  running ??= read(updates)
  await running
}

export async function ask(updates: Updates) {
  send({ type: 'ask' })
  await check(updates)
}

export async function watch(db: Db, updates: Updates) {
  const { updateCheck } = await settings(db)
  if (updateCheck && Date.now() - checkedAt > dayMs) check(updates)
}

export async function install(updates: Updates) {
  if (!send({ type: 'install' })) return
  try {
    await updates.install((done) => send({ type: 'progress', done }))
    send({ type: 'done' })
  } catch (error) {
    send({ type: 'fail', reason: messageOf(error) })
  }
}

export async function restart(updates: Updates) {
  if (!send({ type: 'restart' })) return
  try {
    await updates.restart()
  } catch (error) {
    send({ type: 'fail', reason: messageOf(error) })
  }
}

export async function launched(db: Db, updates: Updates) {
  const [{ seenVersion, updateCheck }, version] = await Promise.all([
    settings(db),
    updates.version(),
  ])
  if (seenVersion !== version) await db.write(setSetting('seenVersion', version))
  return { unasked: seenVersion !== null && updateCheck === null }
}
