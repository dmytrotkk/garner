import { useState } from 'react'
import { dayMs, monthShort } from '../core/format.ts'
import type { Coverage } from '../data/ledger.ts'
import { Button } from '../ui/button.tsx'
import { Section } from '../ui/page.tsx'
import { imported, Stamp } from '../ui/stamp.tsx'

type Ledger = Extract<Coverage, { state: 'ledger' }>
type Cell = 'stamped' | 'missing' | 'blank'

const month = (index: number) => Date.UTC(Math.floor(index / 12), index % 12, 1)
const indexOf = (time: number) => {
  const at = new Date(time)
  return at.getUTCFullYear() * 12 + at.getUTCMonth()
}

const cell = (index: number, { from, to, holes }: Ledger, last: number): Cell => {
  if (index < indexOf(from) || index > last) return 'blank'
  const start = month(index)
  const end = month(index + 1)
  const covered = to >= end - dayMs && !holes.some((hole) => hole.from < end && hole.to > start)
  return covered ? 'stamped' : 'missing'
}

const tilts = [
  '-rotate-12',
  'rotate-6',
  '-rotate-3',
  'rotate-9',
  '-rotate-6',
  'rotate-3',
  '-rotate-9',
]

function Month({ index, at }: { index: number; at: (index: number) => Cell }) {
  const kind = at(index)
  if (kind === 'blank') return <div className="size-13" />
  const top = at(index - 12) === 'blank' ? 'border-t' : ''
  const left = index % 12 === 0 || at(index - 1) === 'blank' ? 'border-l' : ''
  return (
    <div className={`relative size-13 border-r border-b ruling ${top} ${left}`}>
      {kind === 'stamped' ? (
        <div
          className={`absolute top-1/2 left-1/2 -translate-1/2 scale-40 ${tilts[index % tilts.length]}`}
        >
          <div className="stamp-strike">
            <Stamp
              mark={{ ...imported, seed: imported.seed + index }}
              time={month(index + 1) - dayMs}
              shape="ring"
            />
          </div>
        </div>
      ) : (
        <svg viewBox="0 0 40 40" aria-hidden="true" className="absolute inset-2 stroke-(--rule)">
          <circle cx={20} cy={20} r={19} strokeDasharray="2 3" className="fill-none" />
        </svg>
      )}
    </div>
  )
}

function StampCard({
  name,
  code,
  coverage,
  now,
}: {
  name: string
  code: string
  coverage: Ledger
  now: number
}) {
  const first = indexOf(coverage.from)
  const last = indexOf(now) - 1
  const at = (index: number) => cell(index, coverage, last)
  const range = Array.from({ length: last - first + 1 }, (_, offset) => at(first + offset))
  const years = Array.from(
    { length: Math.floor(last / 12) - Math.floor(first / 12) + 1 },
    (_, offset) => Math.floor(first / 12) + offset,
  )
  return (
    <div data-hue="green" className="paper paper-lift w-fit rounded-surface p-3">
      <div className="paper-ink border-2 engraved-border p-0.75">
        <div className="flex flex-col gap-5 border engraved-border px-6 py-5">
          <div className="flex items-end justify-between gap-6">
            <div className="flex flex-col gap-1">
              <span className="paper-serif text-heading">{name}</span>
              <span className="paper-caps engraved">{code} statements</span>
            </div>
            <div className="flex flex-col items-end text-heading">
              <span className="paper-serif paper-double">
                {range.filter((kind) => kind === 'stamped').length}
              </span>
              <span className="paper-caps engraved">of {range.length} months</span>
            </div>
          </div>
          <div className="flex flex-col">
            <div className="flex pb-1.5">
              <span className="w-14" />
              {Array.from({ length: 12 }, (_, index) => (
                <span
                  key={monthShort(month(index))}
                  className="w-13 text-center paper-caps engraved"
                >
                  {monthShort(month(index))}
                </span>
              ))}
            </div>
            {years.map((year) => (
              <div key={year} className="flex">
                <span className="w-14 self-center paper-serif engraved">{year}</span>
                {Array.from({ length: 12 }, (_, index) => (
                  <Month key={monthShort(month(index))} index={year * 12 + index} at={at} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const now = Date.UTC(2026, 11, 11)
const at = (year: number, index: number, date: number) => Date.UTC(year, index, date, 12)

const ledger = (from: number, to: number, holes: Ledger['holes'] = []): Ledger => ({
  state: 'ledger',
  from,
  to,
  opening: 0n,
  holes,
})

const complete = ledger(at(2025, 2, 4), at(2026, 10, 30))
const gap = ledger(at(2025, 0, 2), at(2026, 9, 3), [
  { from: at(2025, 5, 3), to: at(2025, 6, 28), quantity: 4200n },
])
const fresh = ledger(at(2026, 8, 12), at(2026, 10, 30))

export function KitStampCard() {
  const [extra, setExtra] = useState(0)
  const most = indexOf(now) - indexOf(gap.to)
  return (
    <>
      <p className="max-w-176 text-dim">
        Coverage as a card ruled into months, one row a year: every month an imported file explains
        to its last day gets the Imported datestamp, struck at its own angle, and a month without
        one keeps its dashed circle, so a hole or a file not imported yet shows at a glance. The
        count of stamped months is printed large over the months the card runs, from the line's
        first fact to last month. On the account page it would stand in for the covered from line
        under the movements.
      </p>
      <Section title="Complete">
        <StampCard name="Revolut EUR" code="EUR" coverage={complete} now={now} />
      </Section>
      <Section
        title="A hole and the latest months missing"
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setExtra((count) => (count < most ? count + 1 : 0))}
          >
            {extra < most ? 'Import next month' : 'Start over'}
          </Button>
        }
      >
        <StampCard
          name="Santander Conta"
          code="EUR"
          coverage={extra ? { ...gap, to: month(indexOf(gap.to) + extra) - 1 } : gap}
          now={now}
        />
      </Section>
      <Section title="Just started">
        <StampCard name="ActivoBank Conta" code="EUR" coverage={fresh} now={now} />
      </Section>
    </>
  )
}
