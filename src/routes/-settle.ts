import type { Size } from '../ui/stat-card.tsx'

type Sized = { size: Size; sizes: readonly Size[] }
type Rows = readonly number[]

const order: readonly Size[] = ['small', 'medium', 'large', 'wide']
const steps = [0, 1, -1, 2, -2, 3, -3]
const spans: Record<Size, readonly [across: number, down: number]> = {
  small: [1, 1],
  medium: [2, 1],
  large: [2, 2],
  wide: [4, 2],
}
export const fit = (size: Size) => (size === 'large' ? 7 : 3)

export const sizeFor = (sizes: readonly Size[], rows: number) =>
  sizes.find((size) => fit(size) >= rows)

const across = 4
const whole = 2 ** across - 1

function paired<T extends Sized>([first, ...rest]: readonly T[]): readonly T[] {
  if (!first) return []
  const mate = first.size === 'small' ? rest.findIndex(({ size }) => size === 'small') : -1
  return mate < 0
    ? [first, ...paired(rest)]
    : [first, ...rest.slice(mate, mate + 1), ...paired(rest.toSpliced(mate, 1))]
}

function place(rows: Rows, size: Size): Rows {
  const [wide, tall] = spans[size]
  for (let top = 0; ; top++)
    for (let left = 0; left + wide <= across; left++) {
      const mask = (2 ** wide - 1) << left
      const under = (row: number) => row >= top && row < top + tall
      if (rows.some((taken, row) => under(row) && taken & mask)) continue
      const next = Array.from(
        { length: Math.max(rows.length, top + tall) },
        (_, row) => (rows[row] ?? 0) | (under(row) ? mask : 0),
      )
      return next.filter((taken, row) => taken !== whole || (row > 0 && next[row - 1] !== whole))
    }
}

export const full = (tiles: readonly Pick<Sized, 'size'>[]) =>
  tiles.reduce<Rows>((rows, { size }) => place(rows, size), []).length === 0

export function settle<T extends Sized>(tiles: readonly T[]): readonly T[] {
  const dead = new Set<string>()
  const fill = (
    index: number,
    rows: Rows,
    owed: boolean,
    changes: number,
    reach: number,
  ): readonly T[] | undefined => {
    const tile = tiles[index]
    if (!tile) return rows.length || owed ? undefined : []
    const key = `${index} ${owed} ${changes} ${reach} ${rows}`
    if (dead.has(key)) return
    for (const step of steps.slice(0, reach + 1)) {
      const size = order[order.indexOf(tile.size) + step]
      if (!size || !tile.sizes.includes(size) || (step && !changes)) continue
      const small = size === 'small'
      const next = !small ? place(rows, size) : owed ? rows : place(place(rows, size), size)
      const rest = fill(index + 1, next, small ? !owed : owed, step ? changes - 1 : changes, reach)
      if (rest) return [{ ...tile, size }, ...rest]
    }
    dead.add(key)
  }
  if (!fill(0, [], false, tiles.length, steps.length)) return paired(tiles)
  for (let changes = 0; ; changes++)
    for (let reach = 0; reach < steps.length; reach++) {
      const settled = fill(0, [], false, changes, reach)
      if (settled) return paired(settled)
    }
}
