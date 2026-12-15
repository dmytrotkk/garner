import { expect, test } from 'bun:test'
import { next, type Sync, shown, stale } from './refresh.ts'

const idle: Sync = { status: 'idle' }
const running: Sync = { status: 'running', again: false }
const queued: Sync = { status: 'running', again: true }
const failure = { error: 'rpc down', at: 5, currency: null }
const failed: Sync = { status: 'failed', ...failure }

test('a request starts a run, and one made during a run queues exactly one more', () => {
  expect(next(idle, { type: 'request' })).toEqual(running)
  expect(next(failed, { type: 'request' })).toEqual(running)
  expect(next(running, { type: 'request' })).toEqual(queued)
  expect(next(queued, { type: 'request' })).toEqual(queued)
})

test('a run ends idle or failed, unless a request is queued, which runs next', () => {
  expect(next(running, { type: 'done' })).toEqual(idle)
  expect(next(running, { type: 'fail', ...failure })).toEqual(failed)
  expect(next(queued, { type: 'done' })).toEqual(running)
  expect(next(queued, { type: 'fail', ...failure })).toEqual(running)
})

test('a failed currency switch keeps its currency for the retry, and never touches a run in progress', () => {
  const refused = { ...failure, currency: 'EUR' } as const
  const event = { type: 'fail', ...refused } as const
  expect(next(idle, event)).toEqual({ status: 'failed', ...refused })
  expect(next(failed, event)).toEqual({ status: 'failed', ...refused })
  expect(next(running, event)).toEqual(running)
  expect(next(queued, event)).toEqual(queued)
})

test('a good sync from another door clears an older failure', () => {
  expect(shown(failed, null)).toEqual(failed)
  expect(shown(failed, 4)).toEqual(failed)
  expect(shown(failed, 6)).toEqual(idle)
  expect(shown(running, 6)).toEqual(running)
})

test('a sync is due 15 minutes after the last good one or the last failure, and never during a run', () => {
  const span = 15 * 60_000
  const now = 10 * span
  expect(stale(idle, null, now)).toBe(true)
  expect(stale(idle, now - span, now)).toBe(false)
  expect(stale(idle, now - span - 1, now)).toBe(true)
  expect(stale({ ...failed, at: now - span }, null, now)).toBe(false)
  expect(stale({ ...failed, at: now - span - 1 }, null, now)).toBe(true)
  expect(stale({ ...failed, at: 0 }, now - span, now)).toBe(false)
  expect(stale(running, null, now)).toBe(false)
})
