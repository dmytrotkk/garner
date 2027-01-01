import { expect, test } from 'bun:test'
import { migrated } from '../../host/fresh.ts'
import type { Updates } from './host.ts'
import { setSetting, settings } from './settings.ts'
import {
  ask,
  close,
  install,
  launched,
  next,
  restart,
  type Update,
  updateState,
  watch,
} from './updates.ts'

const none: Update = { state: 'none' }
const checking: Update = { state: 'checking' }
const available: Update = { state: 'available', version: '0.1.1' }
const installing: Update = { state: 'installing', version: '0.1.1', progress: 0 }
const ready: Update = { state: 'ready', version: '0.1.1' }
const restarting: Update = { state: 'restarting', version: '0.1.1' }
const failed: Update = { state: 'failed', version: '0.1.1', reason: 'offline' }

const answer = (found: string | null) => ({ type: 'answer', version: '0.1.0', found }) as const
const miss = { type: 'miss', reason: 'offline' } as const

test('only a check the user started reports that nothing was found or that it failed', () => {
  expect(next(none, { type: 'ask' })).toEqual(checking)
  expect(next(checking, answer(null))).toEqual({ state: 'current', version: '0.1.0' })
  expect(next(checking, miss)).toEqual({ state: 'unreached', reason: 'offline' })
  expect(next(none, answer(null))).toEqual(none)
  expect(next(none, miss)).toEqual(none)
  for (const found of [none, checking]) expect(next(found, answer('0.1.1'))).toEqual(available)
})

test('a waiting update follows the feed, and one that is being put in place stays', () => {
  expect(next(available, { type: 'ask' })).toBe(available)
  expect(next(available, miss)).toBe(available)
  expect(next(available, answer('0.1.2'))).toEqual({ state: 'available', version: '0.1.2' })
  expect(next(available, answer(null))).toEqual(none)
  for (const update of [installing, ready, restarting])
    for (const event of [{ type: 'ask' }, miss, answer('0.1.2'), answer(null)] as const)
      expect(next(update, event)).toBe(update)
})

test('an install runs to ready or to its reason, and can be tried again', () => {
  expect(next(available, { type: 'install' })).toEqual(installing)
  expect(next(failed, { type: 'install' })).toEqual(installing)
  expect(next(installing, { type: 'install' })).toBe(installing)
  expect(next(installing, { type: 'progress', done: 0.5 })).toEqual({
    ...installing,
    progress: 0.5,
  })
  expect(next(installing, { type: 'done' })).toEqual(ready)
  expect(next(installing, { type: 'fail', reason: 'offline' })).toEqual(failed)
  for (const event of [{ type: 'progress', done: 1 }, { type: 'done' }] as const)
    expect(next(ready, event)).toBe(ready)
})

test('a restart is asked for once, and one that fails says why', () => {
  expect(next(ready, { type: 'restart' })).toEqual(restarting)
  expect(next(available, { type: 'restart' })).toBe(available)
  expect(next(restarting, { type: 'restart' })).toBe(restarting)
  expect(next(restarting, { type: 'fail', reason: 'offline' })).toEqual(failed)
})

test('close dismisses a report and never an update', () => {
  expect(next({ state: 'current', version: '0.1.0' }, { type: 'close' })).toEqual(none)
  expect(next({ state: 'unreached', reason: 'offline' }, { type: 'close' })).toEqual(none)
  expect(next(available, { type: 'close' })).toBe(available)
})

const fake = (check: Updates['check'], version = '0.1.0') => {
  const seen = { checks: 0, installs: 0, restarts: 0 }
  const updates: Updates = {
    version: async () => version,
    check: () => {
      seen.checks += 1
      return check()
    },
    install: async (progress) => {
      seen.installs += 1
      progress(1)
    },
    restart: async () => {
      seen.restarts += 1
    },
  }
  return { updates, seen }
}

test('the first launch only stores its version, the second asks, and an answer ends it', async () => {
  const db = await migrated()
  const { updates } = fake(async () => null)
  expect(await launched(db, updates)).toEqual({ unasked: false })
  expect((await settings(db)).seenVersion).toBe('0.1.0')
  expect(await launched(db, updates)).toEqual({ unasked: true })
  await db.write(setSetting('updateCheck', false))
  expect(await launched(db, fake(async () => null, '0.1.1').updates)).toEqual({ unasked: false })
  expect((await settings(db)).seenVersion).toBe('0.1.1')
})

test('nothing is asked before a yes, then once a day, and the user can always ask', async () => {
  const db = await migrated()
  const { promise, resolve } = Promise.withResolvers<string | null>()
  const { updates, seen } = fake(() => promise)
  await watch(db, updates)
  await db.write(setSetting('updateCheck', false))
  await watch(db, updates)
  expect(seen.checks).toBe(0)
  await db.write(setSetting('updateCheck', true))
  await watch(db, updates)
  await watch(db, updates)
  const joined = Promise.all([ask(updates), ask(updates)])
  resolve(null)
  await joined
  expect(seen.checks).toBe(1)
  expect(updateState()).toEqual({ state: 'current', version: '0.1.0' })
  close()
  expect(updateState()).toEqual(none)
  const later = fake(async () => '0.1.1')
  await ask(later.updates)
  expect(later.seen.checks).toBe(1)
  expect(updateState()).toEqual(available)
  await Promise.all([install(later.updates), install(later.updates)])
  expect(later.seen.installs).toBe(1)
  close()
  expect(updateState()).toEqual(ready)
  await Promise.all([restart(later.updates), restart(later.updates)])
  expect(later.seen.restarts).toBe(1)
  expect(updateState()).toEqual(restarting)
  await ask(later.updates)
  expect(later.seen.checks).toBe(1)
})
