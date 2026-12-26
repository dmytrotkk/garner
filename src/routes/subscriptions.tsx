import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { dash, day, dayMonth, dayMs, plural } from '../core/format.ts'
import { dayOf } from '../data/schema.ts'
import { filed } from '../data/spending.ts'
import { last, type UserWord } from '../data/streams.ts'
import { latest, movePlan, type Said, say, undo } from '../data/subscriptions.ts'
import { Button } from '../ui/button.tsx'
import { type Column, DataTable } from '../ui/data-table.tsx'
import { Notice } from '../ui/notice.tsx'
import { Page, Section } from '../ui/page.tsx'
import { Blank, Tile } from '../ui/tile.tsx'
import { recurringBoardOf, yearAgo } from './-board.ts'
import { subscriptionCommands } from './-commands.tsx'
import { root } from './-data.ts'
import { ask } from './-layer.ts'
import { Money, sum } from './-money.tsx'
import { linked, tileOf } from './-movements.tsx'
import { byAi, grouped, type Line, monthlyOf, periodLabels } from './-subscriptions.ts'
import { timeOf } from './-tile.tsx'
import { recurring, Tiles, tilesOf } from './-tiles.tsx'

export const Route = createFileRoute('/subscriptions')({ component: Subscriptions })

const comingOf = ({ subscription: { life, coming } }: Line) =>
  life.state === 'running'
    ? timeOf(coming[0] ?? life.next)
    : life.state === 'late'
      ? timeOf(life.due)
      : 0

const lastOf = ({ subscription: { charges } }: Line) => last(charges).day * dayMs

function Name({ line: { row, party, paidTo, subscription } }: { line: Line }) {
  const { merchants, byCategory } = root.useLoaderData()
  const { life, by, cancelledOn } = subscription
  const merchant = merchants.find(({ id }) => id === linked(row))
  const tile = tileOf(merchant, byCategory.get(filed(row)))
  const paid = cancelledOn && life.state !== 'cancelled'
  const note = paid
    ? `Cancelled ${by === 'ai' ? 'by AI ' : ''}on ${day(timeOf(cancelledOn))}, paid since`
    : byAi(subscription)
  const payee = party.name !== paidTo && paidTo
  return (
    <span className="flex min-w-0 items-center gap-3">
      {tile ? <Tile {...tile} size="sm" /> : <Blank />}
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{party.name}</span>
        {(payee || note) && (
          <span className="truncate text-caption text-dim">
            {paid ? <span className="text-negative">{note}</span> : note}
            {payee && note && ' · '}
            {payee}
          </span>
        )}
      </span>
    </span>
  )
}

function Price({ line: { subscription } }: { line: Line }) {
  const { assetId, price } = subscription
  if (price.state === 'fixed') return sum(assetId, price.amount)
  const before =
    price.state === 'stepped' && (yearAgo(price.steps, dayOf(Date.now())) ?? price.steps.at(-2))
  return (
    <span className="flex gap-1.5">
      <span className="text-dim">{before ? <>was {sum(assetId, before.amount)}</> : 'about'}</span>
      {sum(assetId, latest(price))}
    </span>
  )
}

function Yearly({ line: { subscription } }: { line: Line }) {
  const { currency } = root.useLoaderData().context
  const { yearly: amount } = subscription
  return amount === undefined ? dash : <Money value={{ amount, currency }} />
}

const shared: readonly Column<Line>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (line) => <Name line={line} />,
    sort: ({ party }) => party.name.toLowerCase(),
    width: 'fill',
  },
  {
    id: 'billed',
    header: 'Billed',
    cell: ({ subscription }) => periodLabels[subscription.period],
    sort: ({ subscription }) => periodLabels[subscription.period],
  },
  { id: 'price', header: 'Price', cell: (line) => <Price line={line} />, width: 'lg', end: true },
]

const current: readonly Column<Line>[] = [
  ...shared,
  {
    id: 'year',
    header: 'A year',
    cell: (line) => <Yearly line={line} />,
    sort: ({ subscription }) => subscription.yearly ?? 0,
    width: 'sm',
    end: true,
  },
  {
    id: 'next',
    header: 'Next',
    cell: (line) => {
      const coming = dayMonth(comingOf(line))
      return line.subscription.life.state === 'late' ? (
        <span className="text-warning">Due {coming}</span>
      ) : (
        coming
      )
    },
    sort: comingOf,
    width: 'sm',
    end: true,
  },
]

const past: readonly Column<Line>[] = [
  ...shared,
  {
    id: 'last',
    header: 'Last charge',
    cell: (line) => day(lastOf(line)),
    sort: lastOf,
    end: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: ({ subscription: { life } }) =>
      life.state === 'cancelled' ? 'Cancelled' : life.state === 'once' ? 'Not recurring' : 'Ended',
    sort: ({ subscription }) => subscription.life.state,
    width: 'sm',
    end: true,
  },
]

type Answered = { title: string; said: Said }

function Subscriptions() {
  const data = root.useLoaderData()
  const { db } = root.useRouteContext()
  const router = useRouter()
  const [answered, setAnswered] = useState<Answered>()
  const { groups, board } = useMemo(() => {
    const now = Date.now()
    return { groups: grouped(data, now), board: recurringBoardOf(data, now) }
  }, [data])
  const { subscriptions, bills, ended, once } = groups
  const counted = [...subscriptions, ...bills]
  const over = [...ended, ...once]
  const monthly = (lines: readonly Line[]) => (
    <Money value={{ amount: monthlyOf(lines), currency: board.currency }} />
  )
  const answer = async ({ row, party }: Line, word: UserWord) => {
    const said = await say(db, data.rows, row, word)
    setAnswered(
      word.billed === 'once' ? { title: `${party.name} is not recurring`, said } : undefined,
    )
    await router.invalidate()
  }
  const move = async (line: Line) => {
    await movePlan(db, line)
    await router.invalidate()
  }
  const back = async ({ said }: Answered) => {
    await undo(db, said)
    setAnswered(undefined)
    await router.invalidate()
  }
  const table = (rows: readonly Line[], over = false) => (
    <DataTable
      columns={over ? past : current}
      rows={rows}
      rowKey={({ key }) => key}
      initial={over ? { id: 'last', desc: true } : { id: 'next', desc: false }}
      batch={over ? 5 : 50}
      link={({ party }) => party.link}
      actions={{
        items: (line) =>
          subscriptionCommands(
            line,
            (word) => answer(line, word),
            () => move(line),
          ),
        button: 'Subscription actions',
      }}
    />
  )
  return (
    <Page
      title="Subscriptions"
      action={
        <Button
          size="sm"
          onClick={() => ask({ kind: 'check-subscriptions', lines: [...counted, ...over] })}
        >
          Check with AI
        </Button>
      }
      empty={
        !counted.length &&
        !over.length &&
        'Nothing recurring yet. Import a statement of at least three months.'
      }
      notices={
        answered
          ? [
              {
                key: 'answered',
                node: (
                  <Notice
                    icon={Undo2}
                    title={answered.title}
                    action={
                      <Button variant="secondary" size="sm" onClick={() => back(answered)}>
                        Undo
                      </Button>
                    }
                    onClose={() => setAnswered(undefined)}
                  />
                ),
              },
            ]
          : []
      }
    >
      <Tiles layout={tilesOf(board, recurring)} board={board} />
      {subscriptions.length > 0 && (
        <Section title={plural(subscriptions.length, 'subscription')}>
          {table(subscriptions)}
        </Section>
      )}
      {bills.length > 0 && (
        <Section
          title={plural(bills.length, 'bill')}
          action={
            <span className="text-dim">
              {monthly(bills)} a month
              {subscriptions.length > 0 && <>, {monthly(counted)} with subscriptions</>}
            </span>
          }
        >
          {table(bills)}
        </Section>
      )}
      {over.length > 0 && <Section title="Ended">{table(over, true)}</Section>}
    </Page>
  )
}
