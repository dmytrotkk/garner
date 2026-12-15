import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { Notice } from '../ui/notice.tsx'
import { Section } from '../ui/page.tsx'
import { type Print, ReceiptStack, sizes } from './-piles.tsx'

const exact: Print = {
  items: [
    ['From', '## Revolut EUR'],
    ['To', '## Santander Conta'],
    ['Date', 'Nov 12, 2026'],
    '',
    '-',
    '',
  ],
  total: ['Sent', '€1,250.00'],
}

const short: Print = {
  items: [
    ['From', '## Revolut EUR'],
    ['To', '## ActivoBank Conta'],
    ['Date', 'Nov 12 to Nov 14, 2026'],
    '',
    '-',
    '',
    ['Sent', '€500.00'],
    ['Fee', '€2.50'],
    '=',
    '',
  ],
  total: ['Received', '€497.50'],
}

const long: Print = {
  items: [
    ['From', '## Santander Conta Ordenado'],
    ['', 'Principal'],
    ['To', '## ActivoBank Conta Poupança'],
    ['', 'Habitação'],
    ['Date', 'Nov 3 to Nov 5, 2026'],
    '',
    '-',
    '',
    ['Sent', '€1,234,567.89'],
    ['Fee', '€6.00'],
    '=',
    '',
  ],
  total: ['Received', '€1,234,561.89'],
}

const slips = [long, exact, short]

function ConfirmCard() {
  return (
    <div className="group">
      <Card>
        <div className="flex justify-center py-4">
          <ReceiptStack size={160} slips={slips} />
        </div>
        <div className="flex flex-col items-center text-center">
          <span className="font-medium">3 transfers to confirm</span>
          <span className="text-dim">Found in your latest imports</span>
        </div>
        <div className="grid">
          <Button data-fan>Review</Button>
        </div>
      </Card>
    </div>
  )
}

export function KitStack() {
  return (
    <>
      <p className="max-w-176 text-dim">
        A pile of the receipt, drawn as one scalable picture so it stays sharp from an icon up: the
        exact, short and long slips at their real proportions, with the same paper, torn edges,
        banner and 42-column layout. Below 64px each row is one line, from 64px each word is a bar,
        from 160px the slips print their own logo, name and data.
      </p>
      <Section title="Sizes">
        <div className="flex flex-wrap items-end gap-10">
          {sizes.map((size) => (
            <figure key={size} className="flex flex-col items-center gap-3">
              <ReceiptStack size={size} slips={slips} />
              <figcaption className="text-caption text-dim">{size}px</figcaption>
            </figure>
          ))}
        </div>
      </Section>
      <Section title="In a card">
        <div className="grid grid-cols-2 gap-4">
          <ConfirmCard />
        </div>
      </Section>
      <Section title="In a notice">
        <div className="max-w-110">
          <Notice
            lead={<ReceiptStack size={44} slips={slips} />}
            title="3 transfers to confirm"
            text="Found in your latest imports"
          />
        </div>
      </Section>
    </>
  )
}
