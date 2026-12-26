import { expect, test } from 'bun:test'
import { axisOf, type Layer, netted, sumAt } from './layer.ts'

const layer = (key: string, ...values: number[]): Layer => ({ key, hue: 'blue', values })

test('a refund lowers its column to the net, a column at or below zero is gone', () => {
  const plain = [layer('a', 10, 5), layer('b', 0, 20)]
  expect(netted(plain)).toEqual(plain)
  const drawn = netted([layer('a', 600, 10, 0), layer('b', 200, 5, 0), layer('c', -600, -40, 0)])
  expect([0, 1, 2].map((index) => sumAt(drawn, index))).toEqual([200, 0, 0])
  expect(drawn.map(({ values }) => values[0])).toEqual([150, 50, 0])
})

test('one level far above the rest is left off the axis, every other stays on it', () => {
  expect(axisOf([7, 100, 10, 9, 9])).toEqual({ low: 0, high: 14 })
  expect(axisOf([3, 43, -1, -1])).toEqual({ low: -1, high: 4.6 })
  expect(axisOf([7, 14, 9, 9])).toEqual({ low: 0, high: 14 })
  expect(axisOf([5, 50, 95, 5, 5])).toEqual({ low: 0, high: 95 })
  expect(axisOf([100, 2, 2])).toEqual({ low: 0, high: 100 })
  expect(axisOf([0, 0])).toEqual({ low: 0, high: 0 })
})

test('levels close together start their axis above zero', () => {
  expect(axisOf([100, 101, 104, 104])).toEqual({ low: 98, high: 104 })
  expect(axisOf([100, 300, 105, 105])).toEqual({ low: 97.5, high: 108 })
})
