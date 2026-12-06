import { Tabs } from '@base-ui/react/tabs'

type Option<Value extends string> = { value: Value; label: string }

type Props<Value extends string> = {
  label: string
  value: Value | null
  options: readonly Option<Value>[]
  onChange: (value: Value) => void
}

export function Segmented<Value extends string>({ label, value, options, onChange }: Props<Value>) {
  return (
    <Tabs.Root
      value={value}
      onValueChange={(next) => {
        const found = options.find((option) => option.value === next)
        if (found) onChange(found.value)
      }}
      className="shrink-0"
    >
      <Tabs.List
        activateOnFocus={value !== null}
        aria-label={label}
        className="relative flex h-7 gap-0.5 rounded-glass bg-fill p-0.5 text-caption"
      >
        <Tabs.Indicator className="slide absolute inset-y-0.5 left-0 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-surface bg-fill" />
        {options.map((option) => (
          <Tabs.Tab
            key={option.value}
            value={option.value}
            className="relative inline-flex items-center rounded-surface px-3 font-medium text-dim transition hover:text-ink data-active:text-ink"
          >
            {option.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
    </Tabs.Root>
  )
}
