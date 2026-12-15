import { Card } from '../ui/card.tsx'
import type { Hue } from '../ui/hues.ts'
import { Months } from '../ui/months.tsx'
import { Scan } from '../ui/scan.tsx'
import { CategorizeNotice } from './-categories.tsx'
import { targets } from './-connect.tsx'

const phases: readonly Hue[] = ['gray', 'blue', 'indigo', 'amber', 'green', 'red']

export function KitVisuals() {
  return (
    <>
      <Card
        title="Scanner"
        description="A sheet of five rows: the beam sweeps down in the colours of the row it is on and each row gets its category as it passes, then the sheet clears and it starts over. Still under reduced motion."
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-end gap-4">
            <Scan size="lg" />
            <Scan />
          </div>
          {[[], targets.slice(0, 1), targets].map((shown) => (
            <CategorizeNotice
              key={shown.length}
              pending={120}
              targets={shown}
              failed={null}
              onOpen={() => {}}
              onClose={() => {}}
            />
          ))}
          <CategorizeNotice
            pending={120}
            targets={targets}
            failed={targets[1] ?? null}
            onOpen={() => {}}
            onClose={() => {}}
          />
        </div>
      </Card>
      <Card
        title="Months"
        description="Twenty months as a heatmap in the colour of the Discovery run's phase: gray at rest, blue listing, indigo loading, amber pricing, green done, red failed. While a read runs the cells pop in a diagonal wave and fade behind it. Still otherwise and under reduced motion."
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-end gap-4">
            <Months hue="blue" live size="lg" />
            <Months hue="blue" live />
          </div>
          <div className="flex gap-4">
            {phases.map((hue) => (
              <Months key={hue} hue={hue} live={false} />
            ))}
          </div>
        </div>
      </Card>
    </>
  )
}
