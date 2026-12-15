import type { ReactNode } from 'react'
import { dash, date, plural, quantity } from '../core/format.ts'
import type { Blocked, Line, Plan } from '../data/imports.ts'
import { Glyph } from '../ui/glyph.tsx'
import { imported, Stamp } from '../ui/stamp.tsx'
import { glyphOf } from './-institutions.tsx'
import { code, sum } from './-money.tsx'

export type Summary = Pick<
  Plan,
  'institution' | 'accounts' | 'lines' | 'skipped' | 'unknown' | 'replaced' | 'blocked'
>

type Hole = Extract<Line['coverage'], { state: 'ledger' }>['holes'][number]

type Note = { key: string; text: ReactNode; blocked: boolean }

const cells = '*:font-normal *:not-first:pl-4 *:not-first:text-right'

const holes = ({ coverage }: Line) => (coverage.state === 'ledger' ? coverage.holes : [])

const span = ({ from, to }: Hole) =>
  date(from) === date(to) ? `on ${date(from)}` : `from ${date(from)} to ${date(to)}`

const debit = (amount: bigint | null) => (amount !== null && amount < 0n ? 'debit' : '')

function rows({ added, known }: Line) {
  if (known === 0) return added === 0 ? 'No rows' : plural(added, 'new row')
  if (added === 0) return `${plural(known, 'row')}, none new`
  return `${quantity(added)} new of ${plural(added + known, 'row')}`
}

function reason(blocked: Blocked) {
  switch (blocked.reason) {
    case 'nothing':
      return 'Nothing new: this file adds no rows.'
    case 'unrouted':
      return `Choose an account for ${blocked.label}.`
    case 'shared':
      return `${blocked.label} shares its account with another product.`
    case 'twice':
      return `${blocked.file} holds the row ${blocked.ref} twice.`
  }
}

function disagrees(bank: string, line: Line): ReactNode {
  const [first, ...more] = holes(line)
  const last = more.at(-1)
  if (!first) return null
  if (!last)
    return (
      <>
        {bank}'s balance disagrees with its rows by{' '}
        {sum(line.assetId, first.quantity < 0n ? -first.quantity : first.quantity)} {span(first)}.
      </>
    )
  return `${bank}'s balance disagrees with its rows ${more.length + 1} times, from ${date(first.from)} to ${date(last.to)}.`
}

export function Stationery({ children }: { children: ReactNode }) {
  return (
    <div className="paper-lift paper-hang" data-hue="blue">
      <div className="statement paper w-172 text-body">
        <div className="paper-ink paper-mono flex flex-col gap-5 border-x border-dashed border-ink/15 px-6 pt-7 pb-6">
          {children}
        </div>
      </div>
    </div>
  )
}

function Row({
  line,
  fresh,
  coded,
  mark,
}: {
  line: Line
  fresh: boolean
  coded: boolean
  mark: number
}) {
  const { account, assetId, coverage, paidIn, paidOut, closing } = line
  const opening = coverage.state === 'ledger' ? coverage.opening : null
  return (
    <tr className={`border-t ruling align-baseline *:py-3 ${cells}`}>
      <td>
        <span className="flex flex-col gap-1">
          <span className="flex items-baseline gap-2">
            <span className="paper-serif">{account}</span>
            {coded && <span className="engraved paper-caps">{code(assetId)}</span>}
          </span>
          <span className="engraved paper-caps">
            {fresh ? `${rows(line)}, new account` : rows(line)}
          </span>
        </span>
      </td>
      <td className={debit(opening)}>{opening === null ? dash : sum(assetId, opening)}</td>
      <td>{sum(assetId, paidIn)}</td>
      <td className={paidOut > 0n ? 'debit' : ''}>{sum(assetId, paidOut)}</td>
      <td className={`relative font-bold ${debit(closing)}`}>
        {sum(assetId, closing)}
        {mark > 0 && (
          <span className="absolute left-full pl-1">
            <sup className="font-normal text-caption">{mark}</sup>
          </span>
        )}
      </td>
    </tr>
  )
}

function Notes({ plan, marked }: { plan: Summary; marked: readonly Line[] }) {
  const { institution, skipped, unknown, replaced, blocked } = plan
  const left = Object.entries(skipped).map(([state, count]) => plural(count, `${state} row`))
  const kinds = Object.entries(unknown)
  const strange = kinds.reduce((total, [, count]) => total + count, 0)
  const notes: Note[] = [
    ...marked.map((line) => ({
      key: `${line.accountId} ${line.assetId}`,
      text: disagrees(institution.name, line),
      blocked: false,
    })),
    ...(left.length > 0
      ? [{ key: 'left', text: `${left.join(', ')} left out.`, blocked: false }]
      : []),
    ...(strange > 0
      ? [
          {
            key: 'unknown',
            text: `${plural(strange, 'row')} of types Garner does not know, kept as transfers: ${kinds.map(([type, count]) => `${type} (${quantity(count)})`).join(', ')}.`,
            blocked: false,
          },
        ]
      : []),
    ...(replaced > 0
      ? [
          {
            key: 'replaced',
            text: `Replaces ${plural(replaced, 'balance')} you typed.`,
            blocked: false,
          },
        ]
      : []),
    ...(blocked ? [{ key: 'blocked', text: reason(blocked), blocked: true }] : []),
  ]
  return (
    notes.length > 0 && (
      <div>
        <div className="engraved paper-caps border-b ruling pb-2">Notes</div>
        <ol className="flex flex-col gap-1.5 pt-2 text-caption">
          {notes.map(({ key, text, blocked }, index) => (
            <li key={key} className={blocked ? 'debit flex gap-3' : 'flex gap-3'}>
              <span className="engraved w-3 shrink-0">{index + 1}</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </div>
    )
  )
}

export function Statement({ plan, struck }: { plan: Summary; struck: number | null }) {
  const { institution, accounts, lines } = plan
  const marked = lines.filter((line) => holes(line).length > 0)
  const fresh = new Set(accounts.map(({ accountId }) => accountId))
  const counts = Map.groupBy(lines, ({ accountId }) => accountId)
  return (
    <Stationery>
      <div className="relative flex items-start justify-between gap-6 border-b-2 engraved-border pb-4">
        <span className="flex flex-col gap-1">
          <span className="engraved paper-serif flex items-center gap-2 text-heading **:data-icon:size-5">
            <Glyph glyph={glyphOf({ name: institution.name, accounts: [] })} />
            {institution.name}
          </span>
          {institution.fresh && <span className="engraved paper-caps">New institution</span>}
        </span>
        <span className="flex flex-col items-end gap-1">
          <span className="engraved paper-caps">Statement of accounts</span>
          {lines.length > 0 && (
            <span>
              {date(Math.min(...lines.map(({ from }) => from)))} to{' '}
              {date(Math.max(...lines.map(({ to }) => to)))}
            </span>
          )}
        </span>
        {struck !== null && (
          <div className="absolute top-full left-1/3 -translate-x-1/2 -translate-y-2/3 -rotate-6">
            <div className="stamp-strike">
              <Stamp mark={imported} time={struck} shape="box" />
            </div>
          </div>
        )}
      </div>
      {lines.length > 0 && (
        <table className="w-full border-b-3 border-double engraved-border">
          <thead>
            <tr className={`engraved paper-caps *:pb-2 *:not-first:w-24 ${cells}`}>
              <th className="text-left">Account</th>
              <th>Opening</th>
              <th>Money in</th>
              <th>Money out</th>
              <th>Closing</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <Row
                key={`${line.accountId} ${line.assetId}`}
                line={line}
                fresh={fresh.has(line.accountId)}
                coded={(counts.get(line.accountId)?.length ?? 0) > 1}
                mark={marked.indexOf(line) + 1}
              />
            ))}
          </tbody>
        </table>
      )}
      <Notes plan={plan} marked={marked} />
    </Stationery>
  )
}
