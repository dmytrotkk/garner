import { units } from '../core/format.ts'
import { type Assignable, categories, feesId } from './categories.ts'
import type { Db } from './db.ts'
import { carry, prices } from './history.ts'
import { type Movement, paired } from './ledger.ts'
import {
  type AssetId,
  type CanonicalId,
  type CategoryType,
  dayOf,
  isCanonical,
  monthOf,
  type Price,
  scale,
} from './schema.ts'
import { type Currency, settings } from './settings.ts'

export type Valuation = {
  currency: Currency
  types: ReadonlyMap<string, CategoryType>
  prices: readonly Price[]
}

export async function valuation(db: Db, movements: readonly Movement[]): Promise<Valuation> {
  const [list, { currency }] = await Promise.all([categories(db), settings(db)])
  const fiat: CanonicalId = `fiat:${currency}`
  const rows = await db.read(
    prices([fiat, ...movements.map(({ assetId }) => assetId).filter(isCanonical)]),
  )
  return { currency, types: new Map(list.map(({ id, type }) => [id, type])), prices: rows }
}

export const valuer = ({ currency, prices: rows }: Valuation) => {
  const at = carry(rows)
  const fiat: CanonicalId = `fiat:${currency}`
  return (assetId: AssetId, time: number) => {
    const usd = at(dayOf(time))
    const rate = currency === 'USD' ? 1 : usd.get(fiat)
    const price = isCanonical(assetId) ? usd.get(assetId) : undefined
    return (amount: bigint): number | undefined =>
      assetId === fiat
        ? units(amount, scale)
        : rate && price
          ? (units(amount, scale) * price) / rate
          : undefined
  }
}

export const filed = (row: Movement) =>
  row.kind !== 'trade' && 'categoryId' in row.assignment ? row.assignment.categoryId : ''

export const internal = (row: Movement, type: CategoryType | undefined) =>
  paired(row) || type === 'transfer'

export const spends = (row: Movement, type: CategoryType | undefined) =>
  row.kind !== 'trade' &&
  !internal(row, type) &&
  (type === 'expense' || (type === undefined && row.quantity < 0n))

export type Deed = {
  row: Assignable
  kind: 'spent' | 'received' | 'fee'
  categoryId: string
  value: number
}

const costOf = (row: Deed['row']) => {
  if (row.kind !== 'transfer') return 0n
  const { transfer, quantity, fee } = row
  const hidden =
    transfer.state === 'paired' && quantity < 0n ? transfer.sent - transfer.received : 0n
  return hidden > fee ? hidden - fee : 0n
}

export function deeds(movements: readonly Movement[], context: Valuation): Deed[] {
  const worth = valuer(context)
  return movements
    .toSorted((a, b) => a.time - b.time)
    .flatMap((row): Deed[] => {
      if (row.kind === 'trade') return []
      const categoryId = filed(row)
      const type = context.types.get(categoryId)
      const inner = internal(row, type)
      const quantity = inner ? -costOf(row) : row.quantity
      const value = quantity && worth(row.assetId, row.time)(quantity)
      if (!value) return []
      if (inner) return [{ row, kind: 'fee', categoryId: '', value }]
      return [{ row, kind: spends(row, type) ? 'spent' : 'received', categoryId, value }]
    })
}

export type FeeKind = 'charge' | 'payment' | 'exchange' | 'transfer'

export function feeOf(
  row: Movement,
  type: CategoryType | undefined,
): { kind: FeeKind; quantity: bigint } | undefined {
  const of = (kind: FeeKind, quantity: bigint) => (quantity ? { kind, quantity } : undefined)
  if (row.kind === 'trade') return of('exchange', -row.fee)
  if (internal(row, type)) return of('transfer', costOf(row))
  if (row.kind === 'fee' || filed(row) === feesId) return of('charge', -row.quantity)
  return row.kind === 'transfer' ? of('payment', -row.fee) : undefined
}

export type Fee = { row: Movement; kind: FeeKind; value: number }

export function fees(movements: readonly Movement[], context: Valuation): Fee[] {
  const worth = valuer(context)
  return movements
    .toSorted((a, b) => a.time - b.time)
    .flatMap((row): Fee[] => {
      const fee = feeOf(row, context.types.get(filed(row)))
      const value = fee && worth(row.assetId, row.time)(fee.quantity)
      return value ? [{ row, kind: fee.kind, value }] : []
    })
}

export function monthlyFees(movements: readonly Movement[], context: Valuation) {
  const sums: Record<string, number> = {}
  for (const { row, value } of fees(movements, context)) {
    const key = monthOf(row.time)
    sums[key] = (sums[key] ?? 0) + value
  }
  return sums
}

type Month = { spent: number; in: number; out: number; categories: Record<string, number> }

export function totalsOf(movements: readonly Movement[], context: Valuation) {
  const totals: Record<string, Month> = {}
  for (const { row, kind, categoryId, value } of deeds(movements, context)) {
    const key = monthOf(row.time)
    const month = totals[key] ?? { spent: 0, in: 0, out: 0, categories: {} }
    totals[key] = month
    if (kind !== 'fee' && value > 0) month.in += value
    if (kind !== 'fee' && value < 0) month.out -= value
    if (kind === 'received') continue
    month.spent -= value
    month.categories[categoryId] = (month.categories[categoryId] ?? 0) - value
  }
  return totals
}

export async function months(db: Db, movements: readonly Movement[]) {
  const context = await valuation(db, movements)
  return { currency: context.currency, totals: totalsOf(movements, context) }
}
