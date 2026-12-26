import { color, type Hue, hues } from '../hues.ts'

export type Layer = { key: string; hue: Hue; pale?: boolean; values: readonly number[] }

export const named = 160

const level = (light: number, dark: number, share: number) => (hue: Hue) => {
  const at = (lightness: number) => `oklch(from ${color(hue)} ${lightness} calc(c * ${share}) h)`
  return `light-dark(${at(light)}, ${at(dark)})`
}

export const tint = level(0.91, 0.36, 0.34)
export const ink = level(0.44, 0.84, 0.55)

export const tone = (hue: Hue, share = 60) =>
  `color-mix(in oklab, ${color(hue)} ${share}%, ${tint(hue)})`

export const over = (hue: Hue) => `oklch(from ${tone(hue)} clamp(0.19, (0.57 - l) * 999, 0.9) 0 0)`

type Hued = Pick<Layer, 'hue'>

const rank = ({ hue }: Hued) => (hue === 'gray' ? -1 : hues.indexOf(hue))

export const byHue = (a: Hued, b: Hued) => rank(b) - rank(a)

export const slotAt = (along: number, length: number, count: number) =>
  Math.max(0, Math.min(count - 1, Math.floor((along / length) * count)))

export const sumOf = (list: readonly { value: number }[]) =>
  list.reduce((sum, { value }) => sum + value, 0)

export const netted = (layers: readonly Layer[]): readonly Layer[] => {
  const share = (index: number) => {
    const gross = grossAt(layers, index)
    return gross && Math.max(0, sumAt(layers, index)) / gross
  }
  return layers.map((layer) => ({
    ...layer,
    values: layer.values.map((value, index) => Math.max(0, value) * share(index)),
  }))
}

export const sumAt = (layers: readonly Layer[], index: number) =>
  layers.reduce((sum, { values }) => sum + (values[index] ?? 0), 0)

export const grossAt = (layers: readonly Layer[], index: number) =>
  layers.reduce((sum, { values }) => sum + Math.max(0, values[index] ?? 0), 0)

type Ends = { low: number; high: number }

const wall = 2.5
const flat = 0.15
const beyond = 0.4

const span = ({ low, high }: Ends) => high - low

const ends = (levels: readonly number[]): Ends => {
  const [least, high] = [Math.min(...levels), Math.max(...levels, 0)]
  const spread = high - least
  const lifted = spread > 0 && spread < high * flat
  return { low: lifted ? least - spread / 2 : Math.min(least, 0), high }
}

export function axisOf(levels: readonly number[]): Ends {
  const peak = levels.indexOf(Math.max(...levels.slice(1, -1)))
  const [all, rest] = [ends(levels), ends(levels.filter((_, index) => index !== peak))]
  return span(all) > span(rest) * wall
    ? { low: rest.low, high: rest.high + span(rest) * beyond }
    : all
}
