import { Wallet01Icon } from '@hugeicons/core-free-icons'
import type { Emblem } from '../data/looks.ts'
import type { AccountView } from '../data/portfolio.ts'
import type { Glyph } from '../ui/glyph.tsx'
import { emblemIcons } from '../ui/looks.ts'
import { markOf } from '../ui/marks.ts'

type Named = { name: string; accounts: readonly Pick<AccountView, 'kind'>[] }

export function glyphOf({ name, accounts }: Named): Glyph {
  const mark = markOf(name)
  if (mark) return { mark }
  if (accounts.length && accounts.every(({ kind }) => kind === 'evm')) return Wallet01Icon
  return { letter: ([...name.trim()][0] ?? '').toUpperCase() }
}

export function faceOf(name: string, emblem: Emblem): Glyph {
  const mark = markOf(name)
  return mark ? { mark } : emblemIcons[emblem]
}
