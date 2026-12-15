import { Section } from '../ui/page.tsx'
import { marks, type Shape, Stamp } from '../ui/stamp.tsx'

const names: Record<Shape, string> = {
  box: 'Box: the word over a date band',
  ring: 'Ring: a datestamp with its bridge',
  line: 'Line: word and date',
}

const on = Date.UTC(2026, 10, 14, 12)

export function KitStamp() {
  return (
    <>
      <p className="max-w-176 text-dim">
        A status mark struck onto whatever just changed state, one word over a date band, one ink
        per act: Paired on a transfer, Imported on an applied file, Proven where a file's printed
        balance meets the closing, Categorized on a movement the AI answered. Condensed capitals and
        uneven ink, multiplied over the print so it reads as a layer of its own.
      </p>
      {(['box', 'ring', 'line'] as const).map((shape) => (
        <Section key={shape} title={names[shape]}>
          <div className="flex flex-wrap items-center gap-10 rounded-surface border border-line bg-paper p-8">
            {marks.map((mark) => (
              <Stamp key={mark.word} mark={mark} time={on} shape={shape} />
            ))}
          </div>
        </Section>
      ))}
    </>
  )
}
