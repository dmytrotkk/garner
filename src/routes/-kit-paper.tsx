import { Section } from '../ui/page.tsx'
import {
  type Borrowing,
  type Fit,
  type Look,
  looks,
  type PaperId,
  paper,
  patterns,
  type Status,
} from './-kit-paper-data.ts'

const fits: Readonly<Record<Fit, { label: string; tone: string }>> = {
  has: { label: 'Already does', tone: 'text-positive' },
  adopt: { label: 'Could adopt', tone: 'text-ink' },
  conflict: { label: 'Conflicts', tone: 'text-warning' },
  none: { label: 'No fit', tone: 'text-dim' },
}

const statuses: Readonly<Record<Status, string>> = {
  built: 'Built',
  progress: 'In progress',
  designed: 'Designed',
  roadmap: 'Roadmap',
}

const sizes = {
  thumb: 'h-24 w-18 object-cover',
  scan: 'h-80 w-auto',
  detail: 'h-40 w-auto',
} as const

function Scan({ path, size = 'thumb' }: { path: string; size?: keyof typeof sizes }) {
  const label = path.split('/').at(-1)
  if (!import.meta.env.DEV) return <span className="text-caption text-dim">{label}</span>
  return (
    <a href={`/paper/${path}.jpg`} target="_blank" rel="noreferrer" title={label}>
      <img
        src={`/paper/${path}.jpg`}
        alt={label}
        loading="lazy"
        className={`${sizes[size]} rounded-chip border border-line bg-fill`}
      />
    </a>
  )
}

function Gallery({ look }: { look: Look }) {
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        {look.scans.map((id) => (
          <Scan key={id} path={id} size="scan" />
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {look.details.map((path) => (
          <Scan key={path} path={`crops/${path}`} size="detail" />
        ))}
      </div>
    </>
  )
}

function Tag({ text, tone }: { text: string; tone: string }) {
  return (
    <span className={`rounded-chip border border-line px-1.5 text-caption ${tone}`}>{text}</span>
  )
}

function Row({ borrowing }: { borrowing: Borrowing }) {
  const { pattern, fit, meaning, rule, scans, analogy, question } = borrowing
  const source = patterns[pattern]
  return (
    <div className="flex gap-4 px-5 py-4">
      <div className="flex shrink-0 gap-1.5">
        {scans.map((id) => (
          <Scan key={id} path={id} />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{source?.name ?? pattern}</span>
          <Tag text={fits[fit].label} tone={fits[fit].tone} />
          {analogy && <Tag text="Analogy" tone="text-dim" />}
        </span>
        <p>{meaning}</p>
        {source && <p className="text-dim">Paper: {source.what}</p>}
        {source && (
          <p className="text-dim">
            Why: {source.why}
            {source.knowledge && ' Unconfirmed by the sources.'}
          </p>
        )}
        {rule && <p className="text-warning">Rule: {rule}</p>}
        {question && <p className="text-dim">Question: {question}</p>}
      </div>
    </div>
  )
}

function List({ rows }: { rows: readonly { key: string; title: string; note: string }[] }) {
  return (
    <div className="flex flex-col divide-y divide-line rounded-surface border border-line bg-surface">
      {rows.map(({ key, title, note }) => (
        <div key={key} className="flex flex-col px-5 py-3">
          <span className="font-medium">{title}</span>
          <span className="text-dim">{note}</span>
        </div>
      ))}
    </div>
  )
}

export function KitPaper({ id }: { id: PaperId }) {
  const page = paper.find((p) => p.id === id)
  if (!page) return null
  const names = new Map(page.places.map((place) => [place.id, place.name]))
  const name = (pattern: string) => patterns[pattern]?.name ?? pattern
  return (
    <>
      <p className="max-w-176 text-dim">{page.summary}</p>
      <Section title="Strongest">
        <List
          rows={page.top.map(({ pattern, place, line }) => ({
            key: `${pattern} ${place}`,
            title: `${name(pattern)}, ${names.get(place) ?? place}`,
            note: line,
          }))}
        />
      </Section>
      {page.places.map((place) => (
        <Section
          key={place.id}
          title={place.name}
          action={<span className="text-dim">{statuses[place.status]}</span>}
        >
          <p className="text-dim">{place.today}</p>
          <p className="text-caption text-dim">{place.refs.join(', ')}</p>
          {place.borrowings.length > 0 && (
            <div className="flex flex-col divide-y divide-line rounded-surface border border-line bg-surface">
              {place.borrowings.map((borrowing) => (
                <Row key={borrowing.pattern} borrowing={borrowing} />
              ))}
            </div>
          )}
        </Section>
      ))}
      <Section title="No home in garner yet" empty={page.homeless.length === 0 && 'None.'}>
        <List
          rows={page.homeless.map(({ pattern, note }) => ({
            key: pattern,
            title: name(pattern),
            note,
          }))}
        />
      </Section>
      <Section title="No paper precedent" empty={page.unprecedented.length === 0 && 'None.'}>
        <List
          rows={page.unprecedented.map(({ place, note }) => ({
            key: `${place} ${note}`,
            title: names.get(place) ?? place,
            note,
          }))}
        />
      </Section>
    </>
  )
}

export function KitPaperObjects() {
  return (
    <>
      <p className="max-w-176 text-dim">{looks.summary}</p>
      {looks.objects.map((object) => (
        <Section
          key={object.id}
          title={object.name}
          action={
            <Tag
              text={object.first ? 'First set' : 'Later'}
              tone={object.first ? 'text-ink' : 'text-dim'}
            />
          }
        >
          <p className="max-w-176">{object.beauty}</p>
          <p className="max-w-176 text-dim">In garner: {object.garner}</p>
          <span className="flex flex-wrap gap-1.5">
            {object.homes.map((home) => (
              <Tag key={home.id} text={`${home.name} · ${statuses[home.status]}`} tone="text-dim" />
            ))}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {object.traits.map((trait) => (
              <span key={trait} title={patterns[trait]?.what}>
                <Tag text={patterns[trait]?.name ?? trait} tone="text-dim" />
              </span>
            ))}
          </span>
          <Gallery look={object} />
        </Section>
      ))}
    </>
  )
}

export function KitPaperMaterials() {
  return looks.materials.map((material) => (
    <Section key={material.id} title={material.name}>
      <p className="max-w-176">{material.beauty}</p>
      <Gallery look={material} />
    </Section>
  ))
}
