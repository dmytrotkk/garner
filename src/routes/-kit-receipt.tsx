import { type ReactNode, useEffect, useEffectEvent, useState } from 'react'
import { date, day } from '../core/format.ts'
import type { AssetId } from '../data/schema.ts'
import { Button } from '../ui/button.tsx'
import { Glyph } from '../ui/glyph.tsx'
import { Section } from '../ui/page.tsx'
import { Banner, Feed, Line, Name, Rule } from '../ui/receipt.tsx'
import { Frame, Sheet } from '../ui/sheet.tsx'
import { paired, Stamp, settle } from '../ui/stamp.tsx'
import { Switch } from '../ui/switch.tsx'
import { glyphOf } from './-institutions.tsx'
import { Amount } from './-money.tsx'

type Side = { name: string; bank: string; glyph: Glyph }
export type Slip = {
  serial: number
  from: Side
  to: Side
  time: number
  arrived: number
  assetId: AssetId
  sent: number
  received: number
}

const cuts = { torn: 'cut-torn', perforated: 'cut-perforated' }

type Look = { top: 'banner' | 'form'; cut: keyof typeof cuts }

function Account({ side }: { side: Side }) {
  return (
    <span className="flex items-start justify-end gap-2">
      <Glyph glyph={side.glyph} />
      {side.name}
    </span>
  )
}

function Head({ top, serial }: { top: Look['top']; serial: number }) {
  const title = <span>Transfer between own accounts</span>
  if (top === 'form')
    return (
      <header className="flex flex-col">
        <div className="flex items-end justify-between gap-4">
          <Name />
          <span className="text-negative">No {String(serial).padStart(6, '0')}</span>
        </div>
        <Rule char="=" />
        {title}
      </header>
    )
  return (
    <header className="flex flex-col items-center gap-4 pb-2 text-center">
      <Banner />
      {title}
    </header>
  )
}

function Receipt({
  slip,
  look,
  hanging = false,
  children,
}: {
  slip: Slip
  look: Look
  hanging?: boolean
  children?: ReactNode
}) {
  const { from, to, time, arrived, assetId, sent, received } = slip
  const short = received !== sent
  return (
    <div className={hanging ? 'paper-lift paper-hang' : 'paper-lift'}>
      <div className={`receipt paper text-body ${cuts[look.cut]}`}>
        <div className="paper-ink flex flex-col">
          <Head top={look.top} serial={slip.serial} />
          <Feed />
          <Line label="From">
            <Account side={from} />
          </Line>
          <Line label="To">
            <Account side={to} />
          </Line>
          <Line label="Date">
            {day(time) === day(arrived) ? date(time) : `${day(time)} to ${date(arrived)}`}
          </Line>
          <Feed />
          <Rule char="-" />
          <Feed />
          <div className="relative flex flex-col">
            {short && (
              <>
                <Line label="Sent">
                  <Amount value={sent} id={assetId} />
                </Line>
                <Line label="Fee">
                  <Amount value={sent - received} id={assetId} />
                </Line>
                <Rule char="=" width={12} />
                <Feed />
              </>
            )}
            <div className="paper-tall flex flex-wrap justify-between gap-x-4">
              <span>{short ? 'Received' : 'Sent'}</span>
              <span>
                <Amount value={short ? received : sent} id={assetId} />
              </span>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}

function Struck({ time }: { time: number }) {
  return (
    <div className="absolute top-1/2 left-1/2 -translate-1/2 -rotate-14 scale-150">
      <div className="stamp-strike">
        <Stamp mark={paired} time={time} shape="box" />
      </div>
    </div>
  )
}

function PairSheet({ slip, look, onClose }: { slip: Slip; look: Look; onClose: () => void }) {
  const [always, setAlways] = useState(false)
  const [struck, setStruck] = useState(false)
  const close = useEffectEvent(onClose)
  useEffect(() => {
    if (!struck) return
    const timer = setTimeout(close, settle)
    return () => clearTimeout(timer)
  }, [struck])
  const pair = () => setStruck(true)
  return (
    <div className="-mt-px flex flex-col gap-5 self-center pb-10">
      <Receipt slip={slip} look={look} hanging>
        {struck && <Struck time={slip.arrived} />}
      </Receipt>
      <div className="flex items-center justify-between gap-4">
        <span>Always pair similar transfers</span>
        <Switch label="Always pair similar transfers" checked={always} onChange={setAlways} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" shortcut="escape" disabled={struck} onClick={onClose}>
          Cancel
        </Button>
        <Button shortcut="return" onClick={pair}>
          Pair
        </Button>
      </div>
    </div>
  )
}

const side = (institution: string, name: string): Side => ({
  name,
  bank: institution,
  glyph: glyphOf({ name: institution, accounts: [] }),
})

const on = (day: number) => Date.UTC(2026, 10, day, 12)

export const exact: Slip = {
  serial: 142,
  from: side('Revolut', 'Revolut EUR'),
  to: side('Santander', 'Santander Conta'),
  time: on(12),
  arrived: on(12),
  assetId: 'fiat:EUR',
  sent: 1250,
  received: 1250,
}

export const short: Slip = {
  serial: 143,
  from: side('Revolut', 'Revolut EUR'),
  to: side('ActivoBank', 'ActivoBank Conta'),
  time: on(12),
  arrived: on(14),
  assetId: 'fiat:EUR',
  sent: 500,
  received: 497.5,
}

export const long: Slip = {
  serial: 144,
  from: side('Santander', 'Santander Conta Ordenado Principal'),
  to: side('ActivoBank', 'ActivoBank Conta Poupança Habitação'),
  time: on(3),
  arrived: on(5),
  assetId: 'fiat:EUR',
  sent: 1234567.89,
  received: 1234561.89,
}

const chosen: Look = { top: 'banner', cut: 'torn' }

type Option = { title: string; look: Look; slip: Slip }

const loose: readonly Option[] = [
  { title: 'Banner, torn', look: chosen, slip: exact },
  { title: 'Form with serial', look: { ...chosen, top: 'form' }, slip: short },
  { title: 'Perforated', look: { ...chosen, cut: 'perforated' }, slip: long },
]

function Figures({ options, sheet }: { options: readonly Option[]; sheet: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-12">
      {options.map(({ title, look, slip }) => (
        <figure key={title} className="flex flex-col items-center gap-4">
          {sheet ? (
            <Frame width="narrow">
              <PairSheet slip={slip} look={look} onClose={() => undefined} />
            </Frame>
          ) : (
            <Receipt slip={slip} look={look} />
          )}
          <figcaption className="text-caption text-dim">{title}</figcaption>
        </figure>
      ))}
    </div>
  )
}

export function KitReceipt() {
  const [open, setOpen] = useState(false)
  const [strikes, setStrikes] = useState(1)
  return (
    <>
      <p className="max-w-176 text-dim">
        The pair sheet printed as a slip, the first object of the paper lane, laid out like an 80 mm
        till roll: 42 columns of a fixed-width face at the printer's line pitch, blank lines and a
        dashed rule between blocks, a short double rule under the money column, and the total
        printed double height. Thermal paper under a banner, torn at both ends on its own; the form
        top and the perforated cut stay as alternatives. In a sheet the slip hangs flat from the
        sheet's top edge, a hairline carrying the sheet's border across it.
      </p>
      <Section title="On its own">
        <Figures options={loose} sheet={false} />
      </Section>
      <Section title="In a sheet">
        <Figures options={loose} sheet />
      </Section>
      <Section
        title="Stamped"
        action={
          <Button variant="secondary" size="sm" onClick={() => setStrikes((count) => count + 1)}>
            Strike again
          </Button>
        }
      >
        <Receipt slip={short} look={chosen}>
          <Struck key={strikes} time={short.arrived} />
        </Receipt>
      </Section>
      <Section
        title="As a dialog"
        action={
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            Open
          </Button>
        }
      >
        <p className="text-dim">
          The slip in a sheet over the page, as it opens in the app. Pair strikes the Paired stamp
          across the slip, and the sheet closes once it has landed.
        </p>
      </Section>
      <Sheet title="Pair two movements" width="narrow" open={open} onClose={() => setOpen(false)}>
        <PairSheet slip={exact} look={chosen} onClose={() => setOpen(false)} />
      </Sheet>
    </>
  )
}
