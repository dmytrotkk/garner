import { dayMs } from '../core/format.ts'

type Named = { id: string; title: string }
type Step<Value, Cell> = Named & { of: (value: Value) => Cell }
type Choice<Value, Cell> = Named & { steps: readonly Step<Value, Cell>[] }

export type Column<Row> = Choice<Row, string | null>

export type View<Row> = Named & {
  kind: 'flow' | 'stock'
  day: (row: Row) => string
  amount: (row: Row) => { value: number; unit: string } | null
  columns: readonly Column<Row>[]
}

export type Control = Named & { steps: readonly Named[] }
export type Levels = Readonly<Record<string, string>>
export type Line = Readonly<{
  cells: Readonly<Record<string, string | null>>
  amount?: { from: number; to: number; unit: string }
}>

const month: Step<string, string> = {
  id: 'month',
  title: 'Month',
  of: (day) => day.slice(0, 7),
}

const periods: readonly Step<string, string>[] = [
  {
    id: 'quarter',
    title: 'Quarter',
    of: (day) => `${day.slice(0, 4)} Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`,
  },
  month,
  { id: 'day', title: 'Day', of: (day) => day },
]

const range = (value: number): readonly [number, number] => {
  if (value === 0) return [0, 0]
  if (value < 0) {
    const [from, to] = range(-value)
    return [-to, -from]
  }
  const ten = 10 ** Math.floor(Math.log10(value) + 1e-9)
  const step = [5, 2].find((each) => value >= each * ten * (1 - 1e-9)) ?? 1
  return [step * ten, (step === 2 ? 5 : step * 2) * ten]
}

const amounts: Choice<number, readonly [number, number]> = {
  id: 'amount',
  title: 'Amounts',
  steps: [
    { id: 'range', title: 'Range', of: range },
    { id: 'exact', title: 'Exact', of: (value) => [value, value] },
  ],
}

const dates = <Row>({ kind, day }: View<Row>): readonly Column<Row>[] =>
  kind === 'flow'
    ? [
        {
          id: 'date',
          title: 'Dates',
          steps: periods.map((step) => ({ ...step, of: (row) => step.of(day(row)) })),
        },
      ]
    : []

export const controls = <Row>(view: View<Row>): readonly Control[] => [
  ...dates(view),
  amounts,
  ...view.columns,
]

const chosen = <Found extends Named>(steps: readonly Found[], id: string | undefined) =>
  steps.find((step) => step.id === id)

export const monthEnd = (today: string) =>
  new Date(Date.parse(`${month.of(today)}-01`) - dayMs).toISOString().slice(0, 10)

export function table<Row>(
  view: View<Row>,
  rows: readonly Row[],
  levels: Levels,
  today: string,
): readonly Line[] {
  const flow = view.kind === 'flow'
  const period = chosen(periods, levels.date) ?? month
  const size = chosen(amounts.steps, levels.amount)
  const shown = [...dates(view), ...view.columns].flatMap(({ id, steps }) => {
    const step = chosen(steps, levels[id])
    return step ? [{ id, of: step.of }] : []
  })
  const amountOf = (row: Row) => (size ? view.amount(row) : null)
  const closed = rows.filter((row) =>
    flow ? period.of(view.day(row)) < period.of(today) : view.day(row) === monthEnd(today),
  )
  const groups = Map.groupBy(closed, (row) => {
    const amount = amountOf(row)
    return JSON.stringify([
      ...shown.map(({ of }) => of(row)),
      amount && [amount.unit, flow && amount.value < 0],
    ])
  })
  const lines = [...groups].flatMap(([key, group]): [string, Line][] => {
    const [first] = group
    if (!first) return []
    const cells = Object.fromEntries(shown.map(({ id, of }) => [id, of(first)]))
    const amount = amountOf(first)
    if (!size || !amount) return [[key, { cells }]]
    const sum = group.reduce((total, row) => total + (amountOf(row)?.value ?? 0), 0)
    const [from, to] = size.of(Math.round(sum * 100) / 100)
    return [[key, { cells, amount: { from, to, unit: amount.unit } }]]
  })
  return lines.sort(([a], [b]) => (a < b ? -1 : 1)).map(([, line]) => line)
}
