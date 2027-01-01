import {
  Analytics01Icon,
  BankIcon,
  Coins01Icon,
  CreditCardIcon,
  Tag01Icon,
} from '@hugeicons/core-free-icons'
import { ArrowRight, ChevronRight, Repeat } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { type Levels, monthEnd } from '../access/table.ts'
import { dayMs, listed, local, monthName, sentence } from '../core/format.ts'
import { Button } from '../ui/button.tsx'
import { Track } from '../ui/charts/track.tsx'
import { Copy } from '../ui/copy.tsx'
import { type Column, DataTable } from '../ui/data-table.tsx'
import { Dialog } from '../ui/dialog.tsx'
import type { Hue } from '../ui/hues.ts'
import type { IconSvgElement } from '../ui/icon.tsx'
import { Mask } from '../ui/mask.tsx'
import { Morph } from '../ui/morph.tsx'
import { Section } from '../ui/page.tsx'
import { Picker } from '../ui/picker.tsx'
import { Row, Rows } from '../ui/rows.tsx'
import { Switch } from '../ui/switch.tsx'
import { Tile } from '../ui/tile.tsx'
import { TokenIcon } from '../ui/token.tsx'
import { hues, icons } from './-categories.tsx'
import {
  type App,
  assetIds,
  type Call,
  categoryIcons,
  clock,
  type Detail,
  dayName,
  daysAgo,
  details,
  empty,
  everything,
  type Grant,
  inMonth,
  midnight,
  never,
  nothing,
  offered,
  picks,
  type Share,
  type Shown,
  type Source,
  shownLine,
  sources,
  until,
  withStep,
} from './-kit-access-data.ts'

type Face = { hue: Hue; icon: IconSvgElement }

const faces: Readonly<Record<string, Face>> = {
  movements: { hue: 'blue', icon: CreditCardIcon },
  balances: { hue: 'teal', icon: Coins01Icon },
  history: { hue: 'indigo', icon: Analytics01Icon },
  subscriptions: { hue: 'purple', icon: Repeat },
  categorize: { hue: 'pink', icon: Tag01Icon },
  accounts: { hue: 'orange', icon: BankIcon },
}

const faceOf = (id: string): Face => faces[id] ?? { hue: 'gray', icon: Coins01Icon }

const leads = ['payee', 'holding', 'category', 'account', 'date']

const told = ({ cells, way }: Shown) => {
  const lead = leads.find((id) => cells[id])
  const rest = leads.flatMap((id) => (id === lead ? [] : (cells[id] ?? [])))
  return { lead, name: cells[lead ?? ''] ?? (way ? `Money ${way}` : 'One total'), rest }
}

const closed = `end of ${monthName(Date.parse(monthEnd(local(Date.now()))))}`

const exampleOf = (source: Source, levels: Levels) => {
  const [line] = source.examples(levels)
  if (!line) return null
  const { lead, name, rest } = told(line)
  const parts = [name, ...rest, line.amount, source.flow ? null : closed].filter(Boolean)
  return `${lead ? 'Like ' : ''}${parts.join(', ')}`
}

const stillExact = (source: Source, full: readonly string[]) =>
  details.filter(({ id, opens }) => opens === source.id && full.includes(id))

const rateOf = (source: Source, { levels, full }: Share) => {
  const amount = levels[source.id]?.amount
  if (amount === 'exact') return 'Exact amounts'
  if (stillExact(source, full).length) return amount ? 'Mostly rough amounts' : 'Some amounts'
  return amount ? 'Rough amounts' : 'No amounts'
}

function Entry({ part, line }: { part: string; line: Shown }) {
  const { name, rest } = told(line)
  const icon = categoryIcons[line.cells.category ?? '']
  const asset = assetIds[line.cells.holding ?? '']
  const { hue, icon: glyph } = faceOf(part)
  return (
    <Row
      lead={
        icon ? (
          <Tile hue={hues[icon]} icon={icons[icon]} />
        ) : asset ? (
          <TokenIcon id={asset} symbol={name} size="xl" />
        ) : (
          <Tile hue={hue} icon={glyph} />
        )
      }
      name={<Morph text={name} />}
      note={rest.length > 0 && <Morph text={rest.join(', ')} />}
      value={
        line.amount ? (
          <span className={line.way === 'in' ? 'text-positive' : ''}>
            <Morph text={line.amount} />
          </span>
        ) : (
          <Mask />
        )
      }
    />
  )
}

function Sampled({ part, sample }: { part: string; sample: readonly string[] }) {
  const [name = '', ...rest] = sample
  const last = rest.pop() ?? ''
  return (
    <Row
      lead={<Tile {...faceOf(part)} />}
      name={name}
      note={rest.join(', ') || 'Renamed'}
      value={
        rest.length ? (
          last
        ) : (
          <span className="flex items-center gap-1.5">
            <ArrowRight aria-hidden="true" className="arrow-3.5" />
            {last}
          </span>
        )
      }
    />
  )
}

const Block = ({ children }: { children: ReactNode }) => (
  <section className="flex flex-col rounded-surface border border-line bg-surface px-3">
    {children}
  </section>
)

const Example = ({ children }: { children: ReactNode }) => (
  <section className="h-44 rounded-surface border border-line bg-surface px-3 pt-2 pb-3">
    {children}
  </section>
)

type LineProps = { label: string; children: ReactNode }

const Line = ({ label, children }: LineProps) => (
  <div className="flex h-11 items-center justify-between gap-3 border-line border-t first:border-t-0">
    <span>{label}</span>
    {children}
  </div>
)

type StepsProps = {
  source: Source
  limit: Levels
  levels: Levels
  full: readonly string[]
  onPick: (control: string, step: string | undefined) => void
}

function Steps({ source, limit, levels, full, onPick }: StepsProps) {
  const lines = picks(levels) ? source.examples(levels) : []
  const exact = stillExact(source, full)
  return (
    <>
      <Example>
        {lines.length > 0 ? (
          <Rows>
            {lines.map((line) => (
              <Entry key={line.key} part={source.id} line={line} />
            ))}
          </Rows>
        ) : (
          <p className="grid h-full place-items-center text-dim">Not shared</p>
        )}
      </Example>
      <Block>
        {source.controls.map((control) => {
          const steps = offered(control, limit[control.id])
          const { id, title } = control
          const step = control.steps.find((each) => each.id === levels[id])
          return (
            steps.length > 0 && (
              <Line key={id} label={title}>
                {control.steps.length > 1 ? (
                  <Picker
                    aria={`${title}: ${step?.title ?? 'Hidden'}`}
                    label={step?.title ?? 'Hidden'}
                    items={[...steps.toReversed(), null].map((each) => ({
                      id: each?.id ?? 'hidden',
                      label: each?.title ?? 'Hidden',
                      run: () => onPick(id, each?.id),
                    }))}
                  />
                ) : (
                  <Switch
                    label={title}
                    checked={Boolean(step)}
                    onChange={(on) => onPick(id, on ? steps[0]?.id : undefined)}
                  />
                )}
              </Line>
            )
          )
        })}
      </Block>
      {exact.map(({ id, title, scope }) => (
        <p key={id} className="px-3">
          Exact {scope}, via {title}.
        </p>
      ))}
      {!exact.length && levels.holding === 'name' && levels.amount === 'range' && (
        <p className="px-3">Coin prices are public, so ranges get easier to guess over time.</p>
      )}
    </>
  )
}

const Whole = ({ detail: { id, sample, sees, writes } }: { detail: Detail }) => (
  <>
    <Block>
      <div className="py-2">
        <Rows>
          <Sampled part={id} sample={sample} />
        </Rows>
      </div>
    </Block>
    <Block>
      {[['Sees', sees], ...(writes ? [['Changes', writes]] : [])].map(([label, text]) => (
        <div key={label} className="flex gap-3 border-line border-t py-3 first:border-t-0">
          <span className="w-16 shrink-0 text-dim">{label}</span>
          {text}
        </div>
      ))}
    </Block>
  </>
)

const focused = (node: HTMLElement | null) => node?.focus()
const focusTop = (node: HTMLElement | null) => node?.focus({ preventScroll: true })

type ItemProps = {
  id: string
  title: string
  rate: string | null
  note: string | null
  facts: readonly (string | null)[]
  on: boolean
  opened: boolean
  onOpen: () => void
  onChange: (on: boolean) => void
}

function Item(props: ItemProps) {
  const { id, title, rate, note, facts, on, opened, onOpen, onChange } = props
  const { hue, icon } = faceOf(id)
  return (
    <div className="relative flex gap-3 rounded-control p-2 transition hover:bg-fill">
      <span className="pt-0.5">
        <Tile hue={on ? hue : 'gray'} icon={icon} />
      </span>
      <span className="flex min-w-0 grow flex-col">
        <span className="flex items-center justify-between gap-3">
          <button
            type="button"
            ref={opened ? focused : undefined}
            onClick={onOpen}
            className="flex items-center gap-0.5 font-medium after:absolute after:inset-0"
          >
            {title}
            <ChevronRight aria-hidden="true" className="arrow-4 text-dim" />
          </button>
          {on && rate}
        </span>
        {on ? (
          <>
            {note && <span className="text-caption text-dim">{note}</span>}
            {facts.map(
              (fact) =>
                fact && (
                  <span key={fact} className="text-caption">
                    {fact}
                  </span>
                ),
            )}
          </>
        ) : (
          <span className="text-caption text-dim">Not shared</span>
        )}
      </span>
      <span className="relative z-1 flex h-5 items-center">
        <Switch label={`Share ${title}`} checked={on} onChange={onChange} />
      </span>
    </div>
  )
}

const least = ({ controls }: Source): Levels =>
  Object.fromEntries(
    controls.flatMap(({ id, steps }) => (steps[1] && steps[0] ? [[id, steps[0].id]] : [])),
  )

const idsOf = ({ levels, full }: Share) => [
  ...full,
  ...sources.flatMap(({ id }) => (picks(levels[id]) ? [id] : [])),
]

type SharingProps = {
  title: string
  note: string
  offer: Share
  start: Share
  open: boolean
  onClose: () => void
  foot: (share: Share) => ReactNode
}

function Sharing({ title, note, offer, start, open, onClose, foot }: SharingProps) {
  const asked = idsOf(offer)
  const [at, setAt] = useState<string>()
  const [last, setLast] = useState<string>()
  const [levels, setLevels] = useState<Share['levels']>(() =>
    Object.fromEntries(
      sources
        .filter(({ id }) => asked.includes(id))
        .map((source) => {
          const own = start.levels[source.id]
          return [source.id, own && picks(own) ? own : least(source)]
        }),
    ),
  )
  const [on, setOn] = useState(() => idsOf(start).filter((id) => asked.includes(id)))
  const share: Share = {
    levels: Object.fromEntries(Object.entries(levels).filter(([id]) => on.includes(id))),
    full: offer.full.filter((id) => on.includes(id)),
  }
  const turn = (id: string, next: boolean) =>
    setOn(next ? [...on, id] : on.filter((each) => each !== id))
  const detail = details.find(({ id }) => id === at)
  const source = sources.find(({ id }) => id === at)
  const item = (id: string) => ({
    id,
    on: on.includes(id),
    opened: id === last,
    onChange: (next: boolean) => turn(id, next),
    onOpen: () => {
      setAt(id)
      setLast(id)
    },
  })
  return (
    <Dialog
      title={(detail ?? source)?.title ?? title}
      subtitle={at ? 'With made-up examples' : note}
      open={open}
      onClose={onClose}
      foot={
        at ? (
          <Button variant="secondary" ref={focused} onClick={() => setAt(undefined)}>
            Done
          </Button>
        ) : (
          foot(share)
        )
      }
    >
      <div key={at} ref={last ? undefined : focusTop} tabIndex={-1} className="flex flex-col gap-3">
        {detail && <Whole detail={detail} />}
        {source && (
          <Steps
            source={source}
            limit={offer.levels[source.id] ?? {}}
            levels={share.levels[source.id] ?? {}}
            full={share.full}
            onPick={(control, step) => {
              const next = withStep(share, source.id, control, step).levels[source.id] ?? {}
              if (picks(next)) setLevels({ ...levels, [source.id]: next })
              if (picks(next) !== on.includes(source.id)) turn(source.id, picks(next))
            }}
          />
        )}
        {!at && (
          <section className="flex flex-col rounded-surface border border-line bg-surface p-1">
            {details
              .filter(({ id }) => offer.full.includes(id))
              .map(({ id, title, opens, brief, writes }) => (
                <Item
                  key={id}
                  {...item(id)}
                  title={title}
                  rate={opens && 'Always exact'}
                  note={null}
                  facts={[brief, writes]}
                />
              ))}
            {sources.map((source) => {
              const own = levels[source.id]
              if (!own) return null
              const exact = own.amount === 'exact' ? [] : stillExact(source, share.full)
              return (
                <Item
                  key={source.id}
                  {...item(source.id)}
                  title={source.title}
                  rate={rateOf(source, share)}
                  note={exampleOf(source, own)}
                  facts={
                    exact.length ? [`Exact ${exact.map(({ scope }) => scope).join(' and ')}`] : []
                  }
                />
              )
            })}
          </section>
        )}
      </div>
    </Dialog>
  )
}

function Until({ end, onChange }: { end: number; onChange: (end: number) => void }) {
  return (
    <Picker
      label={`Until ${until(end)}`}
      items={[midnight(), inMonth()].map((time) => ({
        id: until(time),
        label: sentence(until(time)),
        run: () => onChange(time),
      }))}
    />
  )
}

type AskProps = {
  app: string
  ask: Share
  open: boolean
  onClose: () => void
  onAnswer: (grant: Grant | undefined) => void
}

export function Ask({ app, ask, open, onClose, onAnswer }: AskProps) {
  const [end, setEnd] = useState(inMonth)
  return (
    <Sharing
      title={`"${app}" asks for access`}
      note="Garner can't check this name. Allow only if you just asked."
      offer={ask}
      start={ask}
      open={open}
      onClose={onClose}
      foot={(share) => (
        <>
          <Until end={end} onChange={setEnd} />
          <span className="flex gap-2">
            <Button variant="secondary" onClick={() => onAnswer(undefined)}>
              Don't allow
            </Button>
            <Button
              variant="secondary"
              disabled={empty(share)}
              onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
              onClick={() => onAnswer({ ...share, until: end })}
            >
              Allow
            </Button>
          </span>
        </>
      )}
    />
  )
}

type EditProps = {
  app: string
  grant: Grant | undefined
  open: boolean
  onClose: () => void
  onSave: (grant: Grant) => void
}

export function Edit({ app, grant, open, onClose, onSave }: EditProps) {
  const [end, setEnd] = useState(grant?.until ?? inMonth)
  return (
    <Sharing
      title={`What ${app} gets`}
      note="What it already read stays with it."
      offer={everything}
      start={grant ?? nothing}
      open={open}
      onClose={onClose}
      foot={(share) => (
        <>
          <Until end={end} onChange={setEnd} />
          <span className="flex gap-2">
            <Button variant="ghost" shortcut="escape" onClick={onClose}>
              Cancel
            </Button>
            <Button shortcut="return" onClick={() => onSave({ ...share, until: end })}>
              Save
            </Button>
          </span>
        </>
      )}
    />
  )
}

type Sent = Readonly<Record<string, string | null>> & { from?: number; to?: number; unit?: string }

const lineOf = ({ from = 0, to = 0, unit, ...cells }: Sent) => ({
  cells,
  ...(unit && { amount: { from, to, unit } }),
})

type ReadProps = { call: Call; open: boolean; onClose: () => void }

export function Read({ call, open, onClose }: ReadProps) {
  const { app, part, what, sent, text, at } = call
  const source = sources.find(({ id }) => id === part)
  return (
    <Dialog
      title={sent ? `What ${app} ${part === 'accounts' ? 'changed' : 'got'}` : `${app} got nothing`}
      subtitle={`${what}, ${dayName(at)} at ${clock(at)}`}
      open={open}
      onClose={onClose}
      foot={
        <>
          <Copy text={text} label="Copy as sent" variant="secondary" />
          <Button variant="ghost" shortcut="escape" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <Block>
        <div className="py-2">
          {sent ? (
            <Rows>
              {source ? (
                JSON.parse(text)
                  .map(lineOf)
                  .map(shownLine(source.flow))
                  .toReversed()
                  .map((line: Shown) => <Entry key={line.key} part={part} line={line} />)
              ) : (
                <Sampled part={part} sample={JSON.parse(text)} />
              )}
            </Rows>
          ) : (
            <p>Garner answered: {text}</p>
          )}
        </div>
      </Block>
    </Dialog>
  )
}

const span = 30

type AppRowProps = {
  app: App
  calls: readonly Call[]
  onEdit: () => void
  onStop: () => void
}

function AppRow({ app: { name, grant }, calls, onEdit, onStop }: AppRowProps) {
  const parts = grant
    ? [
        ...details.map(({ id, title, opens }) => ({ id, title, rate: opens && 'Exact' })),
        ...sources.map((source) => ({
          id: source.id,
          title: source.title,
          rate: rateOf(source, grant),
        })),
      ].filter(({ id }) => idsOf(grant).includes(id))
    : []
  const writes = details.some(({ id, writes }) => writes && grant?.full.includes(id))
  const days = new Set(calls.map(({ at }) => span - 1 - daysAgo(at)).filter((day) => day >= 0))
  return (
    <div className="relative flex items-center gap-4 px-4 py-3 transition hover:bg-fill">
      <span className="flex min-w-0 grow flex-col gap-1.5">
        <span className="flex items-baseline gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="flex items-center gap-0.5 font-medium after:absolute after:inset-0"
          >
            {name}
            <ChevronRight aria-hidden="true" className="arrow-4 text-dim" />
          </button>
          <span className="text-dim">{grant ? `Until ${until(grant.until)}` : 'No access'}</span>
        </span>
        {parts.length > 0 && (
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {parts.map(({ id, title, rate }) => (
              <span key={id} className="flex items-center gap-1.5">
                <Tile {...faceOf(id)} size="sm" />
                {title}
                {rate && <span className="text-dim">{rate}</span>}
              </span>
            ))}
          </span>
        )}
        {writes && <span className="text-caption">Makes changes without asking</span>}
      </span>
      {days.size > 0 && (
        <span className="flex w-40 shrink-0 flex-col text-caption text-dim">
          <Track label={`Days ${name} read`} hue="blue" length={span} marks={[...days]} />
          Read on {days.size} of {span} days
        </span>
      )}
      <span className="relative z-1 flex w-16 shrink-0 justify-end">
        <Button variant="secondary" size="sm" onClick={grant ? onStop : onEdit}>
          {grant ? 'Stop' : 'Share'}
        </Button>
      </span>
    </div>
  )
}

const columns: readonly Column<Call>[] = [
  {
    id: 'what',
    header: 'What',
    width: 'fill',
    cell: ({ part, what, sent }) => {
      const { hue, icon } = faceOf(part)
      return (
        <span className="flex items-center gap-2">
          <Tile hue={sent ? hue : 'gray'} icon={icon} size="sm" />
          {what}
          {!sent && <span className="text-dim">Not shared</span>}
        </span>
      )
    },
  },
  { id: 'app', header: 'App', cell: ({ app }) => app },
  {
    id: 'at',
    header: 'When',
    end: true,
    sort: ({ at }) => at,
    cell: ({ at }) => <span className="text-dim">{`${sentence(dayName(at))}, ${clock(at)}`}</span>,
  },
]

type PageProps = {
  apps: readonly App[]
  calls: readonly Call[]
  onEdit: (app: string) => void
  onStop: (app: string) => void
  onOpen: (call: Call) => void
}

export function Page({ apps, calls, onEdit, onStop, onOpen }: PageProps) {
  const recent = calls.filter(({ at, sent }) => sent && at > Date.now() - span * dayMs)
  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex flex-col divide-y divide-line overflow-clip rounded-surface border border-line bg-surface">
          {apps.map((app) => (
            <AppRow
              key={app.name}
              app={app}
              calls={recent.filter((call) => call.app === app.name)}
              onEdit={() => onEdit(app.name)}
              onStop={() => onStop(app.name)}
            />
          ))}
        </div>
        <p className="text-dim">
          What an app already read stays with it. Never sent: {listed(never).toLowerCase()}.
        </p>
      </section>
      <Section title="Activity">
        <DataTable
          columns={columns}
          rows={calls}
          rowKey={({ id }) => id}
          initial={{ id: 'at', desc: true }}
          batch={6}
          onOpen={onOpen}
        />
      </Section>
    </>
  )
}
