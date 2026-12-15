import { type ReactNode, useState } from 'react'
import { date, sentence } from '../core/format.ts'
import { Button } from '../ui/button.tsx'
import { Glyph } from '../ui/glyph.tsx'
import { Mask } from '../ui/mask.tsx'
import { Section } from '../ui/page.tsx'
import { paired, Stamp } from '../ui/stamp.tsx'
import { root } from './-data.ts'
import { exact, long, type Slip, short } from './-kit-receipt.tsx'
import { Amount, code } from './-money.tsx'

const ones = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
]
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const scales = ['', ' thousand', ' million', ' billion']

const below = (n: number): string => {
  if (n < 20) return ones[n] ?? ''
  if (n < 100) return `${tens[Math.floor(n / 10)]}${n % 10 ? `-${ones[n % 10]}` : ''}`
  return `${ones[Math.floor(n / 100)]} hundred${n % 100 ? ` ${below(n % 100)}` : ''}`
}

export const spell = (n: number) => {
  const groups: string[] = []
  for (let scale = 0, rest = n; rest > 0; scale++, rest = Math.floor(rest / 1000))
    if (rest % 1000) groups.unshift(`${below(rest % 1000)}${scales[scale]}`)
  return groups.join(' ') || 'zero'
}

const spoken = (value: number, currency: string) => {
  const whole = Math.floor(value)
  const cents = Math.round((value - whole) * 100)
  const name = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'name' })
    .formatToParts(whole)
    .find((part) => part.type === 'currency')?.value
  return sentence(`${spell(whole)} ${name} ${cents ? `and ${cents}/100` : 'only'}`)
}

type Side = Slip['from']

function Party({ side }: { side: Side }) {
  return (
    <span className="flex items-start gap-2">
      <Glyph glyph={side.glyph} />
      {side.name}
    </span>
  )
}

function Serial({ serial }: { serial: number }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="engraved paper-serif italic">No.</span>
      <span className="serial">{String(serial).padStart(6, '0')}</span>
    </span>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <span className="engraved paper-serif shrink-0 italic">{children}</span>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="engraved paper-caps">{label}</span>
      {children}
    </div>
  )
}

function Cheque({ slip, state }: { slip: Slip; state: 'unmatched' | 'paired' }) {
  const { serial, to, from, time, arrived, assetId, sent } = slip
  const { privacy } = root.useLoaderData()
  const paid = state === 'paired'
  return (
    <div className="paper-lift" data-hue="green">
      <div className="cheque paper w-190 max-w-full text-body">
        <div className="paper-ink flex flex-col gap-3 p-6 pr-7 text-caption">
          <Serial serial={serial} />
          <span className="engraved paper-caps">Counterfoil</span>
          <Field label="To">{paid ? <Party side={to} /> : '-'}</Field>
          <Field label="Date">{date(time)}</Field>
          <Field label="Amount">
            <Amount value={sent} id={assetId} />
          </Field>
        </div>
        <div className="ground paper-ink flex flex-col justify-between gap-5 p-6 pl-7">
          <div className="flex items-center justify-between gap-4">
            <span className="engraved paper-serif flex items-center gap-2 text-heading **:data-icon:size-5">
              <Glyph glyph={from.glyph} />
              {from.bank}
            </span>
            {date(time)}
          </div>
          <div className="flex items-end gap-3">
            <Label>Pay</Label>
            <span className="engraved-border flex-1 border-b pb-1">
              {paid && <Party side={to} />}
            </span>
            <span className="engraved-border flex shrink-0 border px-3 py-1">
              <span aria-hidden="true">**</span>
              <Amount value={sent} id={assetId} />
            </span>
          </div>
          <div className="flex items-end gap-3">
            <Label>the sum of</Label>
            <div className="engraved-border flex flex-1 flex-wrap gap-x-2 border-b pb-1">
              {privacy ? (
                <Mask />
              ) : (
                [...spoken(sent, code(assetId)).matchAll(/\S+/g)].map(({ 0: word, index }) => (
                  <span key={index}>{word}</span>
                ))
              )}
            </div>
          </div>
          <div className="flex items-end justify-between gap-4 text-caption">
            <Serial serial={serial} />
            <div className="relative flex w-56 flex-col items-center gap-1">
              <span className="engraved-border h-10 self-stretch border-b" />
              <Party side={from} />
              {paid && (
                <div className="stamp-strike absolute bottom-5 left-1/2 -translate-x-1/2 -rotate-6">
                  <Stamp mark={paired} time={arrived} shape="box" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function KitCheque() {
  const [strikes, setStrikes] = useState(1)
  return (
    <>
      <p className="max-w-176 text-dim">
        An outgoing transfer as a cheque drawn on the sending account's bank, its counterfoil left
        behind in that account. Where garner has only the sending side, a leg sent to no account it
        can match, the cheque is written with the payee blank: choosing the account it went to fills
        the Pay line and the Paired stamp clears it. A pair garner found with both sides goes to the
        receipt instead. The form is printed in one engraved ink over a faint GARNER microtext; what
        fills it is in black, the amount in figures and in words, which privacy mode hides with the
        figures. The serial is in red on both parts.
      </p>
      <Section title="Not matched yet">
        <Cheque slip={short} state="unmatched" />
      </Section>
      <Section
        title="Paired"
        action={
          <Button variant="secondary" size="sm" onClick={() => setStrikes((count) => count + 1)}>
            Strike again
          </Button>
        }
      >
        <Cheque key={strikes} slip={exact} state="paired" />
      </Section>
      <Section title="Long names and a large amount">
        <Cheque slip={long} state="paired" />
      </Section>
    </>
  )
}
