import { expect, test } from 'bun:test'
import { balancesOf, huesOf, institutionsOf, placeHues } from './-balance-card.tsx'
import { purses, samples } from './-kit-home-data.ts'

test('every account has a color of its own, and none is the gray of Other or the red of debt', () => {
  const found = [...huesOf(purses).values()]
  expect(found).toHaveLength(purses.accounts.length)
  expect(new Set(found).size).toBe(found.length)
  expect(found).not.toContain('gray')
  expect(found).not.toContain('red')
})

test('an institution has the color of the first account it was given, so no two share one', () => {
  const hues = huesOf(purses)
  const each = purses.places.map(({ key }) => placeHues(purses)(key))
  expect(new Set(each).size).toBe(each.length)
  for (const { key } of purses.places) {
    const own = purses.accounts.filter(({ place }) => place === key).map((account) => account.key)
    expect(placeHues(purses)(key)).toBe(hues.get(own.toSorted()[0] ?? '') ?? 'gray')
  }
  expect(placeHues(purses)('elsewhere')).toBe('gray')
})

test('an account has a card of its own only beside others at its institution', () => {
  expect(balancesOf(samples.full)).toEqual([])
  expect(new Set(balancesOf(purses).map(({ place }) => place))).toEqual(new Set(['Revolut']))
  expect(institutionsOf(purses).map(({ name }) => name)).toEqual([
    'Main wallet',
    'Santander',
    'Travel wallet',
    'Revolut',
  ])
})
