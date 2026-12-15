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

const rank = ({ hue }: Layer) => (hue === 'gray' ? -1 : hues.indexOf(hue))

export const byHue = (a: Layer, b: Layer) => rank(b) - rank(a)

export const sumOf = (list: readonly { value: number }[]) =>
  list.reduce((sum, { value }) => sum + value, 0)

export const sumAt = (layers: readonly Layer[], index: number) =>
  layers.reduce((sum, { values }) => sum + (values[index] ?? 0), 0)
