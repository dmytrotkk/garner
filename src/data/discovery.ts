import { plural } from '../core/format.ts'
import { store } from '../core/store.ts'
import {
  type Crawl,
  crawls,
  keep,
  type Listing,
  land,
  relist,
  type Touched,
  touches,
  unloaded,
  wanted,
} from './crawl.ts'
import type { Db } from './db.ts'
import { type Explorer, native } from './explorer.ts'
import type { Fetch } from './host.ts'
import { known, type Registry } from './known.ts'
import { reading } from './reading.ts'
import { type Address, type DeploymentId, type Hash, q } from './schema.ts'
import { fill } from './values.ts'

export type Job =
  | { state: 'idle' }
  | { state: 'running'; done: number; total: number; skipped: readonly Hash[] }
  | { state: 'stopping' }
  | { state: 'failed'; error: string }

type Event =
  | { type: 'start' }
  | { type: 'step'; done: number; total: number }
  | { type: 'skip'; hash: Hash }
  | { type: 'cancel' }
  | { type: 'finish' }
  | { type: 'fail'; error: string }

export function next(job: Job, event: Event): Job {
  if (job.state === 'idle' || job.state === 'failed')
    return event.type === 'start' ? { state: 'running', done: 0, total: 0, skipped: [] } : job
  if (job.state === 'stopping')
    return event.type === 'finish' || event.type === 'fail' ? { state: 'idle' } : job
  switch (event.type) {
    case 'start':
      return job
    case 'step':
      return { ...job, done: event.done, total: event.total }
    case 'skip':
      return { ...job, skipped: [...job.skipped, event.hash] }
    case 'cancel':
      return { state: 'stopping' }
    case 'finish':
      return job.skipped.length
        ? {
            state: 'failed',
            error: `${plural(job.skipped.length, 'transaction')} could not be read.`,
          }
        : { state: 'idle' }
    case 'fail':
      return { state: 'failed', error: event.error }
  }
}

export type Work =
  | { kind: 'list'; crawl: Listing }
  | { kind: 'load'; chain: number; touches: readonly Touched[] }

type View = {
  crawls: readonly Crawl[]
  unloaded: readonly Touched[]
  coins: ReadonlySet<DeploymentId>
}

export function upcoming({ crawls, unloaded, coins }: View, skipped: readonly Hash[]): Work | null {
  const listing = crawls.find((crawl) => crawl.state === 'listing')
  if (listing) return { kind: 'list', crawl: listing }
  const due = [
    ...new Map(
      unloaded
        .filter((touch) => !skipped.includes(touch.hash) && wanted(touch, coins))
        .map((touch) => [`${touch.chain} ${touch.hash}`, touch]),
    ).values(),
  ]
  const [first] = due
  return first
    ? {
        kind: 'load',
        chain: first.chain,
        touches: due.filter(({ chain }) => chain === first.chain),
      }
    : null
}

async function view(db: Db, registry: Registry) {
  const [all, waiting, accounts, tokens, [{ loaded = 0 } = {}]] = await Promise.all([
    crawls(db),
    unloaded(db),
    db.read(q.selectFrom('account').select(['id', 'address'])),
    db.read(q.selectFrom('token').select('id')),
    db.read(q.selectFrom('tx').select((eb) => eb.fn.countAll<number>().as('loaded'))),
  ])
  const addresses = new Map(
    accounts.flatMap(({ id, address }) => (address ? [[id, address] as const] : [])),
  )
  const read = ({ accountId, chain }: { accountId: string; chain: number }) => {
    const address = addresses.get(accountId)
    return address !== undefined && !registry.at(chain, address)
  }
  const kept = all.filter(read)
  return {
    crawls: kept,
    unloaded: waiting.filter(read),
    addresses,
    coins: new Set([
      ...registry.tokens.keys(),
      ...kept.map(({ chain }) => native(chain)),
      ...tokens.map(({ id }) => id as DeploymentId),
    ]),
    loaded,
  }
}

export async function overview(db: Db, registry = known) {
  const { loaded, ...rest } = await view(db, registry)
  return { crawls: rest.crawls, loaded, work: upcoming(rest, []) }
}

const state = store<Job>({ state: 'idle' })
const send = (event: Event) => state.set(next(state.get(), event))

export const useJob = state.use

export const job = state.get

export const cancel = () => send({ type: 'cancel' })

const paced = (fetch: Fetch, pace: number): Fetch => {
  let free = 0
  return async (...request) => {
    const wait = free - Date.now()
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    free = Date.now() + pace
    return fetch(...request)
  }
}

async function list(
  db: Db,
  fetch: Fetch,
  explorer: Explorer,
  crawl: Listing,
  address: Address,
  coins: ReadonlySet<DeploymentId>,
) {
  const batch = await explorer.list(fetch, crawl.chain, address, crawl.from)
  if (batch.more)
    return db.write(...land(crawl, { type: 'batch', through: batch.through }, batch.touches))
  const before = (await touches(db)).filter(
    ({ accountId, chain }) => accountId === crawl.accountId && chain === crawl.chain,
  )
  const assetIds = [
    ...new Set<DeploymentId>([
      native(crawl.chain),
      ...[...before, ...batch.touches].flatMap(({ hits }) =>
        hits.flatMap(({ assetId }) => (coins.has(assetId) ? [assetId] : [])),
      ),
    ]),
  ]
  const held = await explorer.held(fetch, crawl.chain, address, assetIds, batch.through)
  const balances = Object.fromEntries([...held].map(([id, amount]) => [id, amount.toString()]))
  return db.write(
    ...land(crawl, { type: 'settle', through: batch.through, held: balances }, batch.touches),
  )
}

async function run(db: Db, ask: Fetch, explorer: Explorer, registry: Registry) {
  for (let listed = false; ; ) {
    const job = state.get()
    if (job.state !== 'running') return
    const { loaded, ...seen } = await view(db, registry)
    const work = upcoming(seen, job.skipped)
    if (!work && (listed || !seen.crawls.length)) return
    if (!work) {
      listed = true
      await db.write(...seen.crawls.map(relist))
      continue
    }
    if (work.kind === 'list') {
      const address = seen.addresses.get(work.crawl.accountId)
      if (!address) return
      listed = true
      await list(db, ask, explorer, work.crawl, address, seen.coins)
      continue
    }
    const total = loaded + work.touches.length
    for (const [index, touch] of work.touches.entries()) {
      const [named] = await db.read(
        q
          .selectFrom('touch')
          .select('hash')
          .where('chain', '=', work.chain)
          .where('hash', '=', touch.hash)
          .limit(1),
      )
      if (state.get().state !== 'running' || !named) break
      send({ type: 'step', done: loaded + index, total })
      const tx = await explorer.load(ask, work.chain, touch)
      if (tx) await db.write(keep(tx))
      else send({ type: 'skip', hash: touch.hash })
    }
  }
}

export async function discover(db: Db, fetch: Fetch, explorer: Explorer, registry = known) {
  const before = state.get().state
  send({ type: 'start' })
  if (before !== 'idle' && before !== 'failed') return
  const ended = await run(db, paced(fetch, explorer.pace), explorer, registry).then(
    (): Event => ({ type: 'finish' }),
    (error): Event => ({
      type: 'fail',
      error: error instanceof Error ? error.message : String(error),
    }),
  )
  const live: Fetch = (...request) =>
    state.get().state === 'running' ? fetch(...request) : Promise.reject(new Error('Stopped.'))
  if (state.get().state === 'running')
    await reading(db, registry)
      .then(({ wanted, currency }) => fill(db, live, wanted, currency))
      .catch(() => undefined)
  send(ended)
}
