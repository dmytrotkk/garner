import {
  type Control,
  controls,
  type Levels,
  type Line,
  monthEnd,
  table,
  type View,
} from '../access/table.ts'
import { date, dayMonth, dayMs, local, month, quantity } from '../core/format.ts'
import type { CategoryIcon } from '../data/categories.ts'
import type { CanonicalId } from '../data/schema.ts'

type Paid = {
  day: string
  value: number
  payee: string | null
  kind: string | null
  category: string
  account: string
}

type Held = { day: string; value: number; name: string; crypto: boolean; account: string }

export type Share = {
  levels: Readonly<Record<string, Levels>>
  full: readonly string[]
}

export type Grant = Share & { until: number }
export type App = { name: string; grant: Grant | undefined }

export type Call = {
  id: string
  at: number
  app: string
  part: string
  what: string
  sent: boolean
  text: string
}

export type Shown = {
  key: string
  cells: Readonly<Record<string, string | null>>
  amount: string | null
  way: 'in' | 'out' | null
}

const today = local(Date.now())
const at = (back: number, day: number) => {
  const [year = 0, now = 1] = today.split('-').map(Number)
  return new Date(Date.UTC(year, now - 1 - back, day)).toISOString().slice(0, 10)
}

const paid = [1, 2, 3, 4, 5, 6].flatMap((back): Paid[] => {
  const row = (
    day: number,
    value: number,
    payee: string | null,
    kind: string | null,
    category: string,
    account = 'Main',
  ) => ({ day: at(back, day), value, payee, kind, category, account })
  return [
    row(1, -900, null, null, 'Rent'),
    row(4, -62.4 - back, 'Lidl', 'Supermarket', 'Groceries'),
    row(14, -13.99, 'Netflix', 'Streaming', 'Entertainment', 'Card'),
    row(18, -48.15, 'Lidl', 'Supermarket', 'Groceries', 'Card'),
    row(28, 2_600, null, null, 'Salary'),
  ]
})

const held: readonly Held[] = [
  { name: 'Bitcoin', value: 8_640, crypto: true, account: 'Ledger' },
  { name: 'Ethereum', value: 21_375.2, crypto: true, account: 'Ledger' },
  { name: 'Euro', value: 3_120.44, crypto: false, account: 'Main' },
  { name: 'Euro', value: 9_000, crypto: false, account: 'Savings' },
].map((row) => ({ ...row, day: monthEnd(today) }))

const movements: View<Paid> = {
  id: 'movements',
  title: 'Payments',
  kind: 'flow',
  day: ({ day }) => day,
  amount: ({ value }) => ({ value, unit: 'EUR' }),
  columns: [
    {
      id: 'payee',
      title: 'Businesses',
      steps: [
        { id: 'kind', title: 'Kind', of: ({ kind }) => kind },
        { id: 'name', title: 'Name', of: ({ payee }) => payee },
      ],
    },
    {
      id: 'category',
      title: 'Categories',
      steps: [{ id: 'name', title: 'Name', of: ({ category }) => category }],
    },
    {
      id: 'account',
      title: 'Accounts',
      steps: [{ id: 'name', title: 'Name', of: ({ account }) => account }],
    },
  ],
}

const balances: View<Held> = {
  id: 'balances',
  title: 'Balances',
  kind: 'stock',
  day: ({ day }) => day,
  amount: ({ value }) => ({ value, unit: 'EUR' }),
  columns: [
    {
      id: 'holding',
      title: 'Coins and cash',
      steps: [
        { id: 'kind', title: 'Crypto or cash', of: ({ crypto }) => (crypto ? 'Crypto' : 'Cash') },
        { id: 'name', title: 'Each by name', of: ({ name }) => name },
      ],
    },
    {
      id: 'account',
      title: 'Accounts',
      steps: [{ id: 'name', title: 'Name', of: ({ account }) => account }],
    },
  ],
}

const shownCell = (id: string, cell: string | null) => {
  if (cell === null || id !== 'date') return cell
  if (cell.includes('Q')) return `${cell.slice(5)} ${cell.slice(0, 4)}`
  return cell.length === 7 ? month(Date.parse(cell)) : date(Date.parse(cell))
}

const figure = (value: number) =>
  Number.isInteger(value)
    ? quantity(value)
    : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const shownLine =
  (flow: boolean) =>
  ({ cells, amount }: Line): Shown => {
    const [low = 0, high = 0] = amount
      ? [amount.from, amount.to].map(Math.abs).sort((a, b) => a - b)
      : []
    const size = low === high ? figure(low) : `${figure(low)} to ${figure(high)}`
    return {
      key: JSON.stringify([cells, amount]),
      cells: Object.fromEntries(
        Object.entries(cells).map(([id, cell]) => [id, shownCell(id, cell)]),
      ),
      amount: amount ? `${size} ${amount.unit}` : null,
      way: amount && flow ? (amount.from < 0 ? 'out' : 'in') : null,
    }
  }

const source = <Row>(view: View<Row>, rows: readonly Row[], picked: readonly Row[]) => {
  const flow = view.kind === 'flow'
  const all = controls(view)
  const show = shownLine(flow)
  const read = (levels: Levels) => table(view, rows, levels, today)
  return {
    id: view.id,
    title: view.title,
    flow,
    controls: all,
    most: Object.fromEntries(all.map(({ id, steps }) => [id, steps.at(-1)?.id ?? ''])),
    read,
    examples: (levels: Levels): readonly Shown[] => {
      const lines = read(levels).map(show)
      const like = (row: Row) => {
        const [own] = table(view, [row], levels, today).map(show)
        return lines.find(
          ({ cells, way }) =>
            way === own?.way && JSON.stringify(cells) === JSON.stringify(own?.cells),
        )
      }
      return [...new Set(picked.flatMap((row) => like(row) ?? []))]
    },
  }
}

export type Source = ReturnType<typeof source>

const quarterBack = ((Number(today.slice(5, 7)) - 1) % 3) + 1
const pick = (payee: string | null, category: string) =>
  paid.filter(
    (row) =>
      row.day.startsWith(at(quarterBack, 1).slice(0, 7)) &&
      row.payee === payee &&
      row.category === category,
  )

export const sources: readonly Source[] = [
  source(movements, paid, [
    ...pick('Lidl', 'Groceries').slice(0, 1),
    ...pick('Netflix', 'Entertainment'),
    ...pick(null, 'Rent'),
    ...pick(null, 'Salary'),
  ]),
  source(balances, held, held),
]

export const details = [
  {
    id: 'history',
    title: 'Net worth',
    opens: 'balances',
    brief: 'Every account and coin today, past totals',
    sees: 'Every account and coin today, one total for each past day',
    scope: 'for today',
    writes: null,
    sample: ['Bitcoin', 'Ledger', date(Date.now()), '8,712.40 EUR'],
  },
  {
    id: 'subscriptions',
    title: 'Subscriptions and bills',
    opens: 'movements',
    brief: null,
    sees: 'Payments that repeat, with price, dates and account',
    scope: 'for repeating ones',
    writes: 'Edits subscriptions in Garner without asking',
    sample: ['transfer to joana silva', 'Main', date(Date.parse(at(1, 1))), '900 EUR'],
  },
  {
    id: 'categorize',
    title: 'Unsorted payments',
    opens: 'movements',
    brief: "With your bank's full text",
    sees: "Payments not sorted yet, with your bank's full text",
    scope: 'for unsorted ones',
    writes: 'Puts them in categories without asking',
    sample: ['SUMUP *CAFE LISBOA', 'Main', date(Date.now() - 3 * dayMs), '4.20 EUR'],
  },
  {
    id: 'accounts',
    title: 'Change accounts',
    opens: null,
    brief: null,
    sees: 'Whether an address is already in Garner',
    scope: null,
    writes: 'Adds and renames accounts in Garner without asking',
    sample: ['Main', 'Everyday'],
  },
] as const

export type Detail = (typeof details)[number]

export const never = ['Your notes', 'The files you import', 'Your crypto transactions'] as const

export const categoryIcons: Readonly<Record<string, CategoryIcon>> = {
  Rent: 'home',
  Groceries: 'basket',
  Entertainment: 'ticket',
  Salary: 'briefcase',
}

export const assetIds: Readonly<Record<string, CanonicalId>> = {
  Bitcoin: 'coingecko:bitcoin',
  Ethereum: 'coingecko:ethereum',
  Euro: 'fiat:EUR',
}

export const everything: Share = {
  levels: Object.fromEntries(sources.map(({ id, most }) => [id, most])),
  full: details.map(({ id }) => id),
}

export const nothing: Share = { levels: {}, full: [] }

export const picks = (levels: Levels | undefined) => Object.keys(levels ?? {}).length > 0
export const empty = ({ levels, full }: Share) => !full.length && !Object.values(levels).some(picks)

export const withStep = (
  share: Share,
  sourceId: string,
  controlId: string,
  step: string | undefined,
): Share => {
  const { [controlId]: _, ...rest } = share.levels[sourceId] ?? {}
  return {
    ...share,
    levels: { ...share.levels, [sourceId]: step ? { ...rest, [controlId]: step } : rest },
  }
}

export const offered = (control: Control, limit: string | undefined) =>
  control.steps.slice(0, control.steps.findIndex(({ id }) => id === limit) + 1)

export const midnight = () => new Date().setHours(24, 0, 0, 0)
export const inMonth = () => Date.now() + 30 * dayMs
export const until = (time: number) => (time <= midnight() ? 'tonight' : dayMonth(time))

export const daysAgo = (time: number) => Math.floor((midnight() - 1 - time) / dayMs)

const clocks = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
export const clock = (time: number) => clocks.format(time)

export const dayName = (time: number) => ['today', 'yesterday'][daysAgo(time)] ?? dayMonth(time)

const reply = ({ read }: Source, levels: Levels) =>
  JSON.stringify(
    read(levels).map(({ cells, amount }) => ({ ...cells, ...amount })),
    null,
    2,
  )

export const callsOf = (app: string, grant: Share | undefined, at: number): readonly Call[] => [
  ...sources.map((source): Call => {
    const levels = grant?.levels[source.id] ?? {}
    const sent = picks(levels)
    return {
      id: crypto.randomUUID(),
      at,
      app,
      part: source.id,
      what: source.title,
      sent,
      text: sent ? reply(source, levels) : 'Not shared. Ask with request_access.',
    }
  }),
  ...details
    .filter(({ id }) => grant?.full.includes(id))
    .map(({ id, title, sample }) => ({
      id: crypto.randomUUID(),
      at,
      app,
      part: id,
      what: title,
      sent: true,
      text: JSON.stringify(sample, null, 2),
    })),
]

export const asks = {
  spending: {
    levels: { movements: { date: 'month', amount: 'range', category: 'name' } },
    full: [],
  },
  worth: { levels: { balances: { amount: 'range' } }, full: [] },
  all: {
    levels: {
      movements: { date: 'month', amount: 'range', payee: 'name', category: 'name' },
      balances: { amount: 'range', holding: 'kind' },
    },
    full: ['subscriptions'],
  },
  most: everything,
} as const satisfies Record<string, Share>

const codex: Grant = {
  levels: { movements: { date: 'month', amount: 'range', category: 'name' } },
  full: ['subscriptions'],
  until: Date.now() + 21 * dayMs,
}
const chatgpt: Grant = { ...asks.worth, until: midnight() }

export const started: readonly App[] = [
  { name: 'ChatGPT', grant: chatgpt },
  { name: 'Codex', grant: codex },
  { name: 'Claude', grant: undefined },
]

const sentOnly = (calls: readonly Call[]) => calls.filter(({ sent }) => sent)

export const history: readonly Call[] = [
  ...callsOf('ChatGPT', chatgpt, Date.now() - 3 * 3_600_000),
  ...[1, 2, 4, 5, 8, 11, 12, 16, 19, 23, 26].flatMap((back) =>
    sentOnly(callsOf('ChatGPT', chatgpt, Date.now() - back * dayMs - 2 * 3_600_000)),
  ),
  ...[0, 3, 9].flatMap((back) =>
    sentOnly(callsOf('Codex', codex, Date.now() - back * dayMs - 5 * 3_600_000)),
  ),
].sort((a, b) => b.at - a.at)
