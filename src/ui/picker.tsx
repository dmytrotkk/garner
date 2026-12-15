import { Button } from './button.tsx'
import { type Item, Menu } from './menu.tsx'

type Props = { label: string; items: readonly Item[]; aria?: string }

export function Picker({ label, items, aria }: Props) {
  return (
    <Menu
      items={items}
      trigger={
        <Button variant="secondary" size="sm" menu aria-label={aria}>
          {label}
        </Button>
      }
    />
  )
}
