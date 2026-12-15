import { Field } from '@base-ui/react/field'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { Glyph } from './glyph.tsx'

export type Option = { key: string; label: string; glyph: Glyph }

type Props = {
  question: string
  options: readonly Option[]
  value: number
  readOnly: boolean
  onChange: (index: number) => void
}

function Dot() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0">
      <circle cx="8" cy="8" r="6.5" className="fill-none stroke-ink/30" />
      <circle cx="8" cy="8" r="3.5" className="fill-ink opacity-0 in-data-checked:opacity-100" />
    </svg>
  )
}

export function Radios({ question, options, value, readOnly, onChange }: Props) {
  return (
    <Field.Root>
      <RadioGroup
        value={value}
        onValueChange={onChange}
        readOnly={readOnly}
        aria-label={question}
        className="flex flex-col gap-2.5"
      >
        <span className="font-medium">{question}</span>
        {options.map(({ key, label, glyph }, index) => (
          <Field.Item key={key}>
            <Field.Label className="flex select-none items-center gap-2.5">
              <Radio.Root value={index} className="flex">
                <Dot />
              </Radio.Root>
              <span className="flex items-center gap-1 **:data-icon:size-3.5">
                <Glyph glyph={glyph} />
                {label}
              </span>
            </Field.Label>
          </Field.Item>
        ))}
      </RadioGroup>
    </Field.Root>
  )
}
