import { Link } from '@tanstack/react-router'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { date, dayMonth, month, monthName, short } from '../core/format.ts'
import type { Point } from '../data/history.ts'
import { dayOf } from '../data/schema.ts'
import { Columns } from '../ui/charts/columns.tsx'
import { MeshCard } from '../ui/mesh-card.tsx'
import { Row, Rows } from '../ui/rows.tsx'
import { TokenIcon } from '../ui/token.tsx'
import { classes, Entries, Labelled, moneyIn, useCategories, type View } from './-blocks.tsx'
import type { Purse } from './-board.ts'
import { Amount, Gain, Money, sum, useScale } from './-money.tsx'
import { Shell, startOf, timeOf, trailing } from './-tile.tsx'

const listed = { large: 4, wide: 5 }
const recent = 30

function Face({ account, frame }: { account: Purse; frame: 'head' | 'foot' }) {
  const { name, label, glyph, paint, print, link } = account
  return (
    <Link {...link} tabIndex={-1} aria-label={name} className="rounded-control">
      <MeshCard
        {...paint}
        name={label}
        frame={frame}
        face={{
          glyph,
          balance: print
            ? 'address' in print
              ? short(print.address)
              : sum(print.assetId, print.quantity)
            : label,
        }}
      />
    </Link>
  )
}

const Hanging = ({ account }: { account: Purse }) => (
  <div className="relative grow">
    <div className="absolute inset-x-0 top-0 -bottom-1.5 overflow-y-clip">
      <div className="absolute inset-x-0 bottom-1.5 flex flex-col transition motion-safe:group-hover:translate-y-1.5">
        <Face account={account} frame="foot" />
      </div>
    </div>
  </div>
)

const Fact = ({ lead, name, children }: { lead: ReactNode; name: string; children: ReactNode }) => (
  <span className="flex h-5 items-center gap-1.5">
    <span className="flex size-3.5 shrink-0 text-faint">{lead}</span>
    <span className="min-w-0 flex-1 truncate text-dim">{name}</span>
    {children}
  </span>
)

const Note = ({ aside, children }: { aside?: string; children: string }) => (
  <span className="flex justify-between text-caption text-faint">
    <span>{children}</span>
    {aside}
  </span>
)

const total = ({ crypto, cash }: Point) => crypto + cash

function turnover({ moves }: Purse) {
  const key = moves.at(-1)?.day.slice(0, 7)
  if (!key) return null
  const flow = { key, in: 0, out: 0 }
  for (const { day, value } of moves)
    if (day.startsWith(key)) flow[value > 0 ? 'in' : 'out'] += Math.abs(value)
  return flow
}

const named = (key: string, today: string) =>
  (key.slice(0, 4) === today.slice(0, 4) ? monthName : month)(startOf(key))

export function changeOf({ currency, today }: View['board'], account: Purse) {
  const { points } = account
  const flow = turnover(account)
  const since = points.at(-1 - recent) ?? points[0]
  const last = points.at(-1)
  if (flow)
    return (
      <>
        <Gain amount={flow.in - flow.out} currency={currency} /> in {named(flow.key, today)}
      </>
    )
  if (!since || !last || since === last) return null
  const start = dayMonth(timeOf(since.day))
  return (
    <>
      <Gain amount={total(last) - total(since)} currency={currency} /> since {start}
    </>
  )
}

export function Account({ size, board, nth }: View) {
  const account = board.accounts[nth]
  return account && <AccountCard size={size} board={board} account={account} />
}

type AccountCardProps = Pick<View, 'size' | 'board'> & { account: Purse }

function AccountCard({ size, board, account }: AccountCardProps) {
  const { currency, today } = board
  const { name, value, link, moves, holdings, points } = account
  const categoryOf = useCategories()
  const scale = useScale(currency)
  const [at, setAt] = useState<number | null>(null)
  const flow = turnover(account)
  const money = moneyIn(currency)
  const caption = changeOf(board, account)
  const card = { size, title: name, link, figure: <Money value={value} />, caption }
  if (size === 'small')
    return (
      <Shell
        {...card}
        chart={
          <div className="flex flex-col px-1.5 pt-1.5 transition motion-safe:group-hover:-translate-y-1.5">
            <Face account={account} frame="head" />
          </div>
        }
      />
    )
  const corner = (
    <div
      className={`face -my-4 -mr-2.5 flex flex-col gap-2.5 ${size === 'large' ? 'h-44.5 pb-5' : 'h-43.5 pb-4'}`}
    >
      <Hanging account={account} />
      <div className="flex flex-col px-2.5 text-ink">
        {flow ? (
          <>
            <Fact lead={<ArrowDownLeft aria-hidden="true" className="arrow-3.5" />} name="In">
              {money(flow.in)}
            </Fact>
            <Fact lead={<ArrowUpRight aria-hidden="true" className="arrow-3.5" />} name="Out">
              {money(flow.out)}
            </Fact>
          </>
        ) : (
          holdings.slice(0, 3).map(({ id, symbol, value }) => (
            <Fact key={id} lead={<TokenIcon id={id} symbol={symbol} size="sm" />} name={symbol}>
              <Money value={value} />
            </Fact>
          ))
        )}
      </div>
    </div>
  )
  if (size === 'medium') return <Shell {...card} aside={corner} />
  const ends = new Map(points.map((point) => [point.day.slice(0, 7), point]))
  const months = trailing(today, 12).map(
    (key): Point => ends.get(key) ?? { day: dayOf(startOf(key)), crypto: 0, cash: 0 },
  )
  const layers = [
    { key: 'crypto', hue: classes.crypto, read: ({ crypto }: Point) => crypto },
    { key: 'cash', hue: classes.cash, read: ({ cash }: Point) => cash },
    { key: 'owed', hue: 'red' as const, read: (point: Point) => -total(point) },
  ]
    .map(({ read, ...layer }) => ({
      ...layer,
      values: months.map((point) => Math.max(0, read(point))),
    }))
    .filter(({ values }) => values.some((value) => value > 0))
  const pointed = at === null ? undefined : months[at]
  const past = layers.length > 0 && (
    <>
      <div className={size === 'large' ? 'border-line border-t px-4 pt-3' : 'px-4'}>
        <Note>Balance by month</Note>
      </div>
      <Columns
        label={`${name}, balance by month`}
        times={months.map(({ day }) => startOf(day.slice(0, 7)))}
        layers={layers}
        scale={scale}
        at={at}
        onAt={setAt}
        link={() => link}
      />
    </>
  )
  const full = pointed
    ? {
        ...card,
        figure: money(total(pointed)),
        caption: `on ${date(timeOf(pointed.day))}`,
      }
    : card
  const rows = moves.slice(-listed[size]).toReversed()
  if (size === 'large')
    return (
      <Shell {...full} aside={corner} chart={!flow && past}>
        {flow && (
          <div className="-mx-4 flex flex-col gap-1 border-line border-t px-4 pt-3">
            <Note aside="12 months">Latest</Note>
            <Entries {...board} entries={moves} rows={rows} />
          </div>
        )}
      </Shell>
    )
  return (
    <Shell
      {...full}
      under={<div className="-mr-1.5 -mb-4 -ml-4 flex min-h-0 flex-1 flex-col pt-3">{past}</div>}
      aside={
        <div className="-mt-4 -mr-2.5 flex w-62.5 flex-col justify-between">
          <div className="flex h-29.5 flex-col">
            <Hanging account={account} />
          </div>
          <div className="flex flex-col gap-1 px-2.5 text-body text-ink">
            <Note>{flow ? 'Latest' : 'Holdings'}</Note>
            <Rows>
              {flow
                ? rows.map((row) => {
                    const category = categoryOf(row.categoryId)
                    return (
                      <Row
                        key={row.key}
                        link={row.party.link}
                        name={row.party.name}
                        lead={<Labelled category={category} />}
                        leadLink={{ ...category.link, 'aria-label': category.name }}
                        note={dayMonth(timeOf(row.day))}
                        value={
                          <span className={row.value > 0 ? 'text-positive' : ''}>
                            {money(row.value)}
                          </span>
                        }
                      />
                    )
                  })
                : holdings
                    .slice(0, listed.wide)
                    .map(({ id, symbol, amount, value, link }) => (
                      <Row
                        key={id}
                        link={link}
                        name={symbol}
                        lead={<TokenIcon id={id} symbol={symbol} size="xl" />}
                        note={<Amount value={amount} id={id} symbol={symbol} />}
                        value={<Money value={value} />}
                      />
                    ))}
            </Rows>
          </div>
        </div>
      }
    />
  )
}
