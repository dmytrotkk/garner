import { messageOf, plural, units } from '../core/format.ts'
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
import { type Address, type CanonicalId, type DeploymentId, type Hash, q } from './schema.ts'
import { type Coin, coinOf, fill } from './values.ts'

export type Move = { coin: CanonicalId; symbol: string; amount: number }

export type Found = {
  id: string
  tx: string
  accountId: string
  time: number
  moves: readonly Move[]
}

export type Phase = 'listing' | 'loading' | 'pricing'

export type Run = {
  phase: Phase
  accountId: string | null
  list: number
  found: number
  done: number
  total: number
  priced: number
  prices: number
  feed: readonly Found[]
  loaded: ReadonlySet<string>
  skipped: readonly Hash[]
}

export type Job =
  | { state: 'idle'; last: Run | null }
  | { state: 'stopped'; last: Run }
  | { state: 'failed'; error: string; last: Run }
  | ({ state: 'running' } & Run)
  | ({ state: 'stopping' } & Run)

type Event =
  | { type: 'start' }
  | { type: 'list'; accountId: string; share: number }
  | { type: 'find'; count: number; found: readonly Found[]; loaded: readonly string[] }
  | { type: 'load'; found: Found; total: number }
  | { type: 'loaded'; tx: string }
  | { type: 'skip'; hash: Hash }
  | { type: 'price'; done: number; total: number }
  | { type: 'cancel' }
  | { type: 'finish' }
  | { type: 'fail'; error: string }

const shown = 6

const fresh: Run = {
  phase: 'listing',
  accountId: null,
  list: 0,
  found: 0,
  done: 0,
  total: 0,
  priced: 0,
  prices: 0,
  feed: [],
  loaded: new Set(),
  skipped: [],
}

const push = (feed: readonly Found[], more: readonly Found[]) => {
  const ids = new Set(feed.map(({ id }) => id))
  return [...feed, ...more.filter(({ id }) => !ids.has(id))].slice(-shown)
}

function advance(run: Run, event: Event): Run {
  switch (event.type) {
    case 'list':
      return {
        ...run,
        phase: 'listing',
        accountId: event.accountId,
        list: Math.max(run.list, event.share),
      }
    case 'find':
      return {
        ...run,
        found: run.found + event.count,
        feed: push(run.feed, event.found),
        loaded: new Set([...run.loaded, ...event.loaded]),
      }
    case 'load':
      return {
        ...run,
        phase: 'loading',
        list: 1,
        total: event.total,
        feed: push(run.feed, [event.found]),
      }
    case 'loaded':
      return { ...run, done: run.done + 1, loaded: new Set([...run.loaded, event.tx]) }
    case 'skip':
      return { ...run, done: run.done + 1, skipped: [...run.skipped, event.hash] }
    case 'price':
      return { ...run, phase: 'pricing', priced: event.done, prices: event.total }
    default:
      return run
  }
}

export function next(job: Job, event: Event): Job {
  if (job.state === 'idle' || job.state === 'stopped' || job.state === 'failed')
    return event.type === 'start' ? { state: 'running', ...fresh } : job
  const { state, ...run } = job
  if (state === 'stopping') {
    if (event.type === 'finish' || event.type === 'fail') return { state: 'stopped', last: run }
    return event.type === 'find' || event.type === 'loaded' || event.type === 'skip'
      ? { state: 'stopping', ...advance(run, event) }
      : job
  }
  switch (event.type) {
    case 'start':
      return job
    case 'cancel':
      return { state: 'stopping', ...run }
    case 'finish':
      return run.skipped.length
        ? {
            state: 'failed',
            error: `${plural(run.skipped.length, 'transaction')} could not be read.`,
            last: run,
          }
        : { state: 'idle', last: run }
    case 'fail':
      return { state: 'failed', error: event.error, last: run }
    default:
      return { state: 'running', ...advance(run, event) }
  }
}

type Work =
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
    db.read(q.selectFrom('token').select(['id', 'coin', 'symbol', 'name'])),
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
    listing: new Map<DeploymentId, Coin>([
      ...registry.tokens,
      ...tokens.map((row) => [row.id as DeploymentId, coinOf(row)] as const),
    ]),
    loaded,
  }
}

type Seen = Awaited<ReturnType<typeof view>>

export async function overview(db: Db, registry = known) {
  const { loaded, ...rest } = await view(db, registry)
  return { crawls: rest.crawls, loaded, work: upcoming(rest, []) }
}

const state = store<Job>({ state: 'idle', last: null })
const send = (event: Event) => state.set(next(state.get(), event))

export const useJob = state.useValue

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

const key = ({ chain, hash }: { chain: number; hash: Hash }) => `${chain} ${hash}`

const foundOf = (touch: Touched, listing: Seen['listing']): Found => ({
  id: `${key(touch)} ${touch.accountId}`,
  tx: key(touch),
  accountId: touch.accountId,
  time: touch.time,
  moves: [...Map.groupBy(touch.hits, ({ assetId }) => assetId)].flatMap(([assetId, hits]) => {
    const coin = listing.get(assetId)
    const [first] = hits
    const quantity = hits.reduce((sum, hit) => sum + hit.quantity, 0n)
    return coin && first && quantity !== 0n
      ? [{ coin: coin.id, symbol: coin.symbol, amount: units(quantity, first.decimals) }]
      : []
  }),
})

async function list(
  db: Db,
  fetch: Fetch,
  explorer: Explorer,
  crawl: Listing,
  address: Address,
  seen: Seen,
  start: number,
) {
  const batch = await explorer.list(fetch, crawl.chain, address, crawl.from)
  if (batch.more)
    await db.write(...land(crawl, { type: 'batch', through: batch.through }, batch.touches))
  else {
    const before = (await touches(db)).filter(
      ({ accountId, chain }) => accountId === crawl.accountId && chain === crawl.chain,
    )
    const assetIds = [
      ...new Set<DeploymentId>([
        native(crawl.chain),
        ...[...before, ...batch.touches].flatMap(({ hits }) =>
          hits.flatMap(({ assetId }) => (seen.coins.has(assetId) ? [assetId] : [])),
        ),
      ]),
    ]
    const held = await explorer.held(fetch, crawl.chain, address, assetIds, batch.through)
    const balances = Object.fromEntries([...held].map(([id, amount]) => [id, amount.toString()]))
    await db.write(
      ...land(crawl, { type: 'settle', through: batch.through, held: balances }, batch.touches),
    )
  }
  const sought = batch.touches.filter((touch) => wanted(touch, seen.coins))
  const recent = sought.slice(-shown)
  const stored = recent.length
    ? await db.read(
        q
          .selectFrom('tx')
          .select('hash')
          .where('chain', '=', crawl.chain)
          .where(
            'hash',
            'in',
            recent.map(({ hash }) => hash),
          ),
      )
    : []
  send({
    type: 'find',
    count: sought.length,
    found: recent.map((touch) => foundOf({ ...touch, ...crawl }, seen.listing)),
    loaded: stored.map(({ hash }) => key({ chain: crawl.chain, hash })),
  })
  return batch.more ? (batch.through - start + 1) / (batch.head - start + 1) : 1
}

async function run(db: Db, ask: Fetch, explorer: Explorer, registry: Registry) {
  const starts = new Map<string, number>()
  const place = ({ accountId, chain }: Crawl) => `${accountId} ${chain}`
  let finished = 0
  for (;;) {
    const job = state.get()
    if (job.state !== 'running') return
    const seen = await view(db, registry)
    const work = upcoming(seen, job.skipped)
    if (!work) {
      const behind = seen.crawls.filter((crawl) => !starts.has(place(crawl)))
      if (!behind.length) return
      await db.write(...behind.map(relist))
      continue
    }
    if (work.kind === 'list') {
      const { crawl } = work
      const address = seen.addresses.get(crawl.accountId)
      if (!address) return
      const start = starts.get(place(crawl)) ?? crawl.from
      starts.set(place(crawl), start)
      const left = seen.crawls.filter(({ state }) => state === 'listing').length
      const share = (part: number) => (finished + part) / (finished + left)
      send({ type: 'list', accountId: crawl.accountId, share: share(0) })
      const part = await list(db, ask, explorer, crawl, address, seen, start)
      send({ type: 'list', accountId: crawl.accountId, share: share(part) })
      if (part === 1) finished += 1
      continue
    }
    const total = job.done + work.touches.length
    for (const touch of work.touches) {
      const [named] = await db.read(
        q
          .selectFrom('touch')
          .select('hash')
          .where('chain', '=', work.chain)
          .where('hash', '=', touch.hash)
          .limit(1),
      )
      if (state.get().state !== 'running' || !named) break
      send({ type: 'load', found: foundOf(touch, seen.listing), total })
      const tx = await explorer.load(ask, work.chain, touch)
      if (tx) {
        await db.write(keep(tx))
        send({ type: 'loaded', tx: key(touch) })
      } else send({ type: 'skip', hash: touch.hash })
    }
  }
}

export async function discover(
  db: Db,
  fetch: Fetch,
  explorer: Explorer,
  settle: () => Promise<unknown> = async () => undefined,
  registry = known,
) {
  const before = state.get().state
  send({ type: 'start' })
  if (before === 'running' || before === 'stopping') return
  const ended = await run(db, paced(fetch, explorer.pace), explorer, registry).then(
    (): Event => ({ type: 'finish' }),
    (error): Event => ({
      type: 'fail',
      error: messageOf(error),
    }),
  )
  const live: Fetch = (...request) =>
    state.get().state === 'running' ? fetch(...request) : Promise.reject(new Error('Stopped.'))
  const current = state.get()
  if (current.state === 'running') {
    const progress =
      ended.type === 'fail' || current.skipped.length
        ? undefined
        : (done: number, total: number) => send({ type: 'price', done, total })
    progress?.(0, 0)
    await reading(db, registry)
      .then(({ wanted, currency }) => fill(db, live, wanted, currency, Date.now(), progress))
      .catch(() => undefined)
  }
  await settle().finally(() => send(ended))
}
