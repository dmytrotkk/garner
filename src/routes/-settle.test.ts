import { expect, test } from 'bun:test'
import type { Size } from '../ui/stat-card.tsx'
import { full, settle, sizeFor } from './-settle.ts'

const every: readonly Size[] = ['small', 'medium', 'large', 'wide']
const tile = (size: Size, sizes = every) => ({ size, sizes })
const fixed = (size: Size) => tile(size, [size])
const sizesOf = (tiles: readonly { size: Size }[]) => tiles.map(({ size }) => size)

test('a tile grid is full when no cell is left open', () => {
  expect(full([tile('large'), tile('small'), tile('small'), tile('medium')])).toBe(true)
  expect(full([tile('small'), tile('large'), tile('small')])).toBe(false)
  expect(full([tile('large'), tile('medium')])).toBe(false)
  expect(full([tile('wide'), tile('large'), tile('large')])).toBe(true)
  expect(full([tile('medium'), tile('wide'), tile('large'), tile('medium')])).toBe(false)
})

test('small tiles pair up, then the fewest tiles change, a step up before a step down', () => {
  const tiles = [fixed('small'), tile('large'), tile('small'), tile('medium')]
  expect(sizesOf(settle(tiles))).toEqual(['small', 'small', 'large', 'medium'])
  expect(sizesOf(settle([tile('medium'), tile('small')]))).toEqual(['medium', 'medium'])
  expect(sizesOf(settle([tile('medium'), tile('large')]))).toEqual(['large', 'large'])
  expect(sizesOf(settle([tile('small'), tile('large')]))).toEqual(['large', 'large'])
})

test('two tiles change when no single one can fill the last row', () => {
  const tiles = [tile('large'), fixed('small'), tile('large')]
  expect(sizesOf(settle(tiles))).toEqual(['medium', 'small', 'small'])
})

test('the grid ends on a full row whenever the sizes allow one', () => {
  const sets: readonly (readonly Size[])[] = [
    every,
    ['small'],
    ['medium'],
    ['large'],
    ['wide'],
    ['small', 'medium'],
    ['medium', 'large'],
    ['small', 'medium', 'large'],
  ]
  const kinds = sets.flatMap((sizes) => sizes.map((size) => tile(size, sizes)))
  let seed = 1
  const next = (length: number) => {
    seed = (seed * 16807) % 2147483647
    return seed % length
  }
  for (let round = 0; round < 3000; round++) {
    const tiles = Array.from(
      { length: 1 + next(7) },
      () => kinds[next(kinds.length)] ?? tile('small'),
    )
    const choices = tiles.reduce<readonly (readonly Size[])[]>(
      (all, { sizes }) => all.flatMap((chosen) => sizes.map((size) => [...chosen, size])),
      [[]],
    )
    const fits = choices.some((chosen) => full(settle(chosen.map(fixed))))
    expect(full(settle(tiles))).toBe(fits)
  }
})

test('tiles pinned to one size keep it and leave a row half open', () => {
  const wallets = (count: number) => Array.from({ length: count }, () => fixed('medium'))
  for (const count of [1, 3, 5])
    expect(sizesOf(settle([fixed('wide'), fixed('large'), ...wallets(count)]))).toEqual([
      'wide',
      'large',
      ...sizesOf(wallets(count)),
    ])
})

test('a list takes the smallest of its sizes that holds every row, else none', () => {
  const listed: readonly Size[] = ['medium', 'large']
  expect([1, 3, 4, 7, 8].map((rows) => sizeFor(listed, rows))).toEqual([
    'medium',
    'medium',
    'large',
    'large',
    undefined,
  ])
})
