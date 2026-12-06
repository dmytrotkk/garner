import { useState } from 'react'
import { quantity } from '../core/format.ts'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { Morph } from '../ui/morph.tsx'
import { Stat } from '../ui/page.tsx'
import { Money } from './-money.tsx'

export function KitNumbers() {
  const [total, setTotal] = useState(12_345.67)
  const [loaded, setLoaded] = useState(340)
  return (
    <Card
      title="Numbers"
      description="Values that change in place roll by place value: totals, counts, the Money flow period, the Discovery progress line. A compact value morphs by character, since torph does not read its K or M as a number. Nudge changes the last digits, Jump changes them all."
    >
      <div className="flex flex-wrap gap-x-12 gap-y-4">
        <Stat label="Total" value={<Money value={total} live />} />
        <Stat label="Compact" value={<Money value={total} format="compact" live />} />
        <Stat label="Movements" value={<Morph text={quantity(loaded)} />} />
      </div>
      <p className="text-dim">
        <Morph text={`Loading ${quantity(loaded)} of 12,400 transactions`} />
      </p>
      <span className="flex gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            setTotal(total + 53.27)
            setLoaded(loaded + 17)
          }}
        >
          Nudge
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setTotal((total * 7.3) % 150_000)
            setLoaded((loaded * 7) % 12_400)
          }}
        >
          Jump
        </Button>
      </span>
    </Card>
  )
}
