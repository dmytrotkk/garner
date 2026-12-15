import { dash, type MoneyFormat, money, quantity, tick, units } from '../core/format.ts'
import { type AssetId, scale } from '../data/schema.ts'
import type { Currency } from '../data/settings.ts'
import { Mask } from '../ui/mask.tsx'
import { Morph } from '../ui/morph.tsx'
import { root } from './-data.ts'

type Sum = { amount: number; currency: Currency }

type MoneyProps = { value: number | Sum | null; format?: MoneyFormat; live?: boolean }

export function Money({ value, format, live }: MoneyProps) {
  const { display, privacy } = root.useLoaderData()
  if (value === null) return dash
  if (privacy && format !== 'price') return <Mask />
  const { amount, currency } =
    typeof value === 'number' ? { amount: value, currency: 'USD' } : value
  const shown = currency === 'USD' ? amount * display.rate : amount
  const text = money(shown, display.currency, format)
  return live ? <Morph text={text} /> : text
}

export const Gain = ({ amount, currency }: Sum) => (
  <>
    {amount > 0 && '+'}
    <Money value={{ amount, currency }} />
  </>
)

export function useScale(currency: Currency) {
  const { display, privacy } = root.useLoaderData()
  if (privacy) return undefined
  const rate = currency === 'USD' ? display.rate : 1
  return (amount: number, step: number) => tick(amount * rate, step * rate, display.currency)
}

export function useTell(currency: Currency) {
  const { display, privacy } = root.useLoaderData()
  if (privacy) return undefined
  const rate = currency === 'USD' ? display.rate : 1
  return (amount: number, format?: MoneyFormat) => money(amount * rate, display.currency, format)
}

export function useCompact(currency: Currency) {
  const tell = useTell(currency)
  return tell && ((amount: number) => tell(amount, 'compact'))
}

export const code = (id: AssetId) => id.slice('fiat:'.length)

export const sum = (id: AssetId, quantity: bigint) => (
  <Amount value={units(quantity, scale)} id={id} />
)

type AmountProps = { value: number; id?: AssetId; symbol?: string; live?: boolean }

export function Amount({ value, id, symbol, live }: AmountProps) {
  const { privacy } = root.useLoaderData()
  if (privacy) return <Mask />
  const text = id?.startsWith('fiat:')
    ? money(value, code(id))
    : symbol
      ? `${quantity(value)} ${symbol}`
      : quantity(value)
  return live ? <Morph text={text} /> : text
}
