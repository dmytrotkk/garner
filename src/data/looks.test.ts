import { expect, test } from 'bun:test'
import { type Look, look, palettes } from './looks.ts'

test('a new look avoids the palettes and emblems its institution shows until each is taken', () => {
  const taken: Look[] = []
  for (const _ of palettes) taken.push(look(taken, Math.random))
  expect(new Set(taken.map(({ palette }) => palette)).size).toBe(palettes.length)
  expect(new Set(taken.map(({ emblem }) => emblem)).size).toBe(palettes.length)
  expect(look(taken, () => 0).palette).toBe(palettes[0])
})
