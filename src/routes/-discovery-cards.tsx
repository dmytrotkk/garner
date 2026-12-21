import type { LinkProps } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { dayMs, month, percent, plural, quantity } from '../core/format.ts'
import { monthOf } from '../data/schema.ts'
import type { Currency } from '../data/settings.ts'
import { type Aim, Flow, type Station } from '../ui/charts/flow.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import { type Beat, Pulse } from '../ui/charts/pulse.tsx'
import type { Hue } from '../ui/hues.ts'
import type { IconSvgElement } from '../ui/icon.tsx'
import { Row, Rows } from '../ui/rows.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { Switch } from '../ui/switch.tsx'
import { Tile } from '../ui/tile.tsx'
import { clears, fold, type Piece, ranked } from './-flow-card.tsx'
import { Amount, Money, useTell } from './-money.tsx'
import { fit } from './-settle.ts'
import { Shell, spanOf, startOf } from './-tile.tsx'

export type Check = { state: 'matches' } | { state: 'hole'; amount: number; symbol: string }

export type Standing =
  | { state: 'excluded'; why: string | null }
  | { state: 'waiting' }
  | { state: 'listing'; found: number }
  | { state: 'read'; count: number; since: number; months: readonly Beat[]; check: Check }

type WalletProps = {
  name: string
  standing: Standing
  onInclude: (next: boolean) => void
}

const checked = (check: Check): ReactNode =>
  check.state === 'matches' ? (
    ', balance matches'
  ) : (
    <>
      , holds <Amount value={Math.abs(check.amount)} symbol={check.symbol} />{' '}
      {check.amount > 0 ? 'more' : 'less'} than its history shows
    </>
  )

export function WalletCard({ name, standing, onInclude }: WalletProps) {
  const [at, setAt] = useState<number | null>(null)
  const card = {
    size: 'medium',
    title: name,
    aside: (
      <Switch
        label={`Include ${name}`}
        checked={standing.state !== 'excluded'}
        onChange={onInclude}
      />
    ),
  } as const
  switch (standing.state) {
    case 'excluded':
      return (
        <Shell
          {...card}
          figure="Not included"
          caption={standing.why ?? 'Include it to read its history'}
        />
      )
    case 'waiting':
      return <Shell {...card} figure="Not read yet" caption="Discover reads it" />
    case 'listing':
      return (
        <Shell
          {...card}
          figure={`${quantity(standing.found)} found`}
          caption="Partly found, Discover finds the rest"
        />
      )
    case 'read': {
      const { count, since, months, check } = standing
      const beat = at === null ? undefined : months[at]
      return (
        <Shell
          {...card}
          figure={plural(count, 'transaction')}
          caption={
            beat ? (
              `${month(startOf(beat.key))}, ${plural(beat.value, 'transaction')}`
            ) : (
              <>
                since {month(since)}
                {checked(check)}
              </>
            )
          }
        >
          <div className="mt-auto">
            <Pulse
              label={`${name}, transactions by month`}
              hue="indigo"
              beats={months}
              at={at}
              onAt={setAt}
            />
          </div>
        </Shell>
      )
    }
  }
}

export type Part = Station & { side: 'in' | 'out'; value: number; time: number }

type FlowProps = {
  parts: readonly Part[]
  currency: Currency
  link: LinkProps
}

const ranges = [
  { value: 'year', label: '1Y' },
  { value: 'all', label: 'All' },
] as const

type Range = (typeof ranges)[number]['value']

const sided = (parts: readonly Part[], side: Part['side']) =>
  ranked(
    [
      ...Map.groupBy(
        parts.filter((part) => part.side === side),
        ({ key }) => key,
      ).values(),
    ].flatMap((group): Piece[] => {
      const [first] = group
      return first ? [{ ...first, value: sumOf(group) }] : []
    }),
  )

export function ChainFlow({ parts, currency, link }: FlowProps) {
  const tell = useTell(currency)
  const [at, setAt] = useState<Aim | null>(null)
  const [range, setRange] = useState<Range>('year')
  const latest = Math.max(...parts.map(({ time }) => time))
  const shown = range === 'all' ? parts : parts.filter(({ time }) => time > latest - 365 * dayMs)
  const [ins, outs] = [sided(shown, 'in'), sided(shown, 'out')]
  const [came, went] = [sumOf(ins), sumOf(outs)]
  const whole = Math.max(came, went)
  const span = spanOf(monthOf(Math.min(...shown.map(({ time }) => time))), monthOf(latest))
  const hub: Station = { key: 'hub', label: 'Your wallets', hue: 'gray', link, quiet: true }
  const [lead, moved] = came > 0 ? [came, 'came in'] : [went, 'went out']
  const of = (aim: Aim) => (aim.key.startsWith('in ') ? came : aim.key === hub.key ? whole : went)
  return (
    <Shell
      size="large"
      title="On-chain flow"
      link={link}
      figure={<Money value={{ amount: at?.value ?? lead, currency }} live={at === null} />}
      caption={at ? `${at.label}, ${percent(at.value / of(at))}` : `${moved}, ${span}`}
      aside={<Segmented label="Range" value={range} options={ranges} onChange={setRange} />}
      behind={
        whole > 0 && (
          <Flow
            key={range}
            label="On-chain flow"
            clear={clears.large}
            graph={({ rows, entries }) => {
              const [sources, ends] = [
                fold(ins, entries, 'in other', link).toReversed(),
                fold(outs, rows, 'out other', link),
              ]
              return {
                columns: [
                  ...(sources.length ? [sources] : []),
                  [hub],
                  ...(ends.length ? [ends] : []),
                ],
                streams: [
                  ...sources.map(({ key, value }) => ({ from: key, to: hub.key, value })),
                  ...ends.map(({ key, value }) => ({ from: hub.key, to: key, value })),
                ],
              }
            }}
            format={(value, short) => tell?.(value, short ? 'rough' : 'full') ?? ''}
            at={at}
            onAt={setAt}
          />
        )
      }
    >
      {came > 0 && went > 0 && (
        <span className="flex gap-1.5 text-caption text-dim">
          Went out
          <span className="text-faint">
            <Money value={{ amount: went, currency }} format="rough" />
          </span>
        </span>
      )}
    </Shell>
  )
}

export type Party = {
  key: string
  name: string
  mark: { icon: IconSvgElement; hue: Hue }
  count: number
  last: number
  value: number
  did: string
  link: LinkProps
}

type PartiesProps = {
  parties: readonly Party[]
  currency: Currency
  link: LinkProps
}

export function DealtWith({ parties, currency, link }: PartiesProps) {
  return (
    <Shell
      size="large"
      title="Who you dealt with"
      link={link}
      aside={plural(parties.length, 'party', 'parties')}
    >
      <Rows>
        {parties
          .toSorted((a, b) => b.value - a.value)
          .slice(0, fit('large'))
          .map((party) => (
            <Row
              key={party.key}
              link={party.link}
              name={party.name}
              lead={<Tile {...party.mark} size="md" />}
              note={`${plural(party.count, 'transaction')}, last ${month(party.last)}`}
              value={<Money value={{ amount: party.value, currency }} />}
              detail={party.did}
            />
          ))}
      </Rows>
    </Shell>
  )
}
