import type { LinkProps } from '@tanstack/react-router'
import type { Deed } from '../data/spending.ts'
import type { IconSvgElement } from '../ui/icon.tsx'
import type { Route } from './__root.tsx'
import { kindIcons } from './-categories.tsx'
import { kinds, linked } from './-movements.tsx'
import { find, quoted } from './-tile.tsx'

type Data = (typeof Route)['types']['loaderData']

export type Party = {
  key: string
  name: string
  words: string
  link: LinkProps
  glyph?: IconSvgElement
}

export type PartyOf = (row: Deed['row']) => Party

export function parties(merchants: Data['merchants']): PartyOf {
  const businesses = new Map(merchants.map((merchant) => [merchant.id, merchant]))
  const known = new Map<string, Party>()
  return (row) => {
    const { party, memo, kind } = row
    const merchant = businesses.get(linked(row))
    const key = merchant?.id ?? (party || kind)
    const words = merchant?.name ?? (party || kinds[kind])
    const found = known.get(key) ?? {
      key,
      name: merchant?.name ?? ((party && memo) || kinds[kind]),
      words,
      link: merchant
        ? { to: '/merchants/$merchantId', params: { merchantId: merchant.id } }
        : find(quoted(words)),
      ...(merchant && { glyph: kindIcons[merchant.kind] }),
    }
    known.set(key, found)
    return found
  }
}
