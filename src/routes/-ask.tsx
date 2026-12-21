import { day, listed, plural, sentence, short } from '../core/format.ts'
import { type Exchange, exchanges } from '../data/roles.ts'
import type { Currency } from '../data/settings.ts'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import type { Action } from '../ui/command.ts'
import { Copy } from '../ui/copy.tsx'
import { line, rule } from '../ui/grid.tsx'
import { Menu, menuUnder } from '../ui/menu.tsx'
import { symbols } from '../ui/symbols.ts'
import { clustered, type Line, What } from './-activity.tsx'
import { Money } from './-money.tsx'
import { venue } from './-onchain.tsx'

export type Answer = 'own' | 'external' | Exchange

type Props = {
  address: string
  reason: string
  lines: readonly Line[]
  currency: Currency
  onAnswer: (answer: Answer) => void
}

const shown = 3

const outcome = (lines: readonly Line[]) => {
  const mine = 'Mine adds it to your wallets and net worth, its balance read like theirs.'
  if (!lines.length) return mine
  const one = lines.length === 1
  const kinds = [
    lines.some(({ kind }) => kind === 'sent') && 'deposit',
    lines.some(({ kind }) => kind === 'received') && 'withdrawal',
  ].filter((kind) => kind !== false)
  const these = one
    ? 'this transfer becomes a move'
    : `these ${lines.length} transfers become moves`
  const them = one ? `it a ${kinds.join('')}` : `them ${listed(kinds.map((kind) => `${kind}s`))}`
  return `${mine} Include it and ${these} between your wallets. Exchange makes ${them}.`
}

export function Ask({ address, reason, lines, currency, onAnswer }: Props) {
  const rows = clustered(lines).toSorted((a, b) => b.time - a.time)
  const hidden = rows.slice(shown).reduce((sum, { count }) => sum + count, 0)
  const venues: readonly Action[] = exchanges.map((exchange) => ({
    id: `at ${exchange} ${address}`,
    group: 'Exchange',
    label: sentence(venue(exchange)),
    icon: symbols.tag,
    symbol: 'tag',
    run: () => onAnswer(exchange),
  }))
  const native = menuUnder(venues)
  const exchange = (
    <Button variant="secondary" size="sm" menu {...(native && { onClick: native })}>
      Exchange
    </Button>
  )
  return (
    <Card>
      <header className="flex flex-col">
        <h2 className="flex items-center gap-1">
          Is {short(address)} yours?
          <Copy text={address} label="Copy address" />
        </h2>
        <span className="text-dim">{reason}</span>
      </header>
      {rows.length > 0 && (
        <ul className="-mx-3 flex flex-col">
          {rows.slice(0, shown).map((row) => (
            <li key={row.id} className={`relative ${rule}`}>
              <div className={`${line} h-10`}>
                <span className="min-w-0 flex-1">
                  <What row={row} />
                </span>
                <span className="w-28 shrink-0 text-right text-dim">{day(row.time)}</span>
                <span className="w-28 shrink-0 text-right">
                  <Money value={row.value === null ? null : { amount: row.value, currency }} />
                </span>
              </div>
            </li>
          ))}
          {hidden > 0 && (
            <li className={`relative ${rule}`}>
              <div className={`${line} h-10 text-dim`}>{plural(hidden, 'more transaction')}</div>
            </li>
          )}
        </ul>
      )}
      <p className="text-dim">{outcome(lines)}</p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={() => onAnswer('own')}>
          Mine
        </Button>
        {native ? exchange : <Menu items={venues} trigger={exchange} />}
        <Button variant="secondary" size="sm" onClick={() => onAnswer('external')}>
          Not mine
        </Button>
      </div>
    </Card>
  )
}
