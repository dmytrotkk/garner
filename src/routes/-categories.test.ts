import { expect, test } from 'bun:test'
import { migrated } from '../../host/fresh.ts'
import { categories } from '../data/categories.ts'
import { sourceHues } from './-categories.tsx'

test('every seeded income takes a cool hue of its own and no other category takes one', async () => {
  const seeds = await categories(await migrated())
  const names = new Map(seeds.map(({ id, name }) => [id, name]))
  const taken = [...sourceHues(seeds)].map(([id, hue]) => [names.get(id), hue])
  expect(taken).toEqual([
    ['Salary', 'cyan'],
    ['Other income', 'blue'],
    ['Freelance', 'indigo'],
    ['Interest', 'purple'],
    ['Rental income', 'teal'],
  ])
})
