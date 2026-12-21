import { MoneySend01Icon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'
import type { Effect, Party } from '../data/classify.ts'
import { routescan } from '../data/explorers/routescan.ts'
import { known, type Pool } from '../data/known.ts'
import type { Evidence, Exchange } from '../data/roles.ts'
import type { Address } from '../data/schema.ts'
import type { Valued } from '../data/values.ts'
import type { Hue } from '../ui/hues.ts'
import type { IconSvgElement } from '../ui/icon.tsx'
import { icons } from './-categories.tsx'
import { Amount } from './-money.tsx'

export const readable = (address: Address) =>
  !routescan.chains.some((chain) => known.at(chain, address))

export type Step = Effect<Address, Valued>

export const marks: Record<Step['kind'], { icon: IconSvgElement; hue: Hue }> = {
  swap: { icon: icons.repeat, hue: 'blue' },
  move: { icon: icons.transfer, hue: 'brass' },
  reward: { icon: icons.percent, hue: 'green' },
  deposit: { icon: icons.bank, hue: 'brass' },
  withdrawal: { icon: icons.bank, hue: 'brass' },
  received: { icon: icons.receive, hue: 'gray' },
  sent: { icon: MoneySend01Icon, hue: 'gray' },
  fee: { icon: icons.fuel, hue: 'gray' },
}

const pools: Record<Pool, string> = {
  v2: 'a V2 style pool',
  v3: 'a V3 style pool',
  curve: 'a Curve style pool',
}

export const venue = (exchange: Exchange) => (exchange === 'Other' ? 'another exchange' : exchange)

export const sum = (
  { amount, symbol }: Pick<Valued, 'amount' | 'symbol'>,
  start = false,
): ReactNode =>
  amount === null ? (
    `${start ? 'An' : 'an'} unlisted token`
  ) : symbol ? (
    <Amount value={amount} symbol={symbol} />
  ) : (
    <>
      <Amount value={amount} /> of an unlisted token
    </>
  )

export const sums = (amounts: readonly Valued[], start = false): ReactNode =>
  amounts.map((amount, index) => (
    <span key={`${amount.wallet} ${amount.assetId}`}>
      {index > 0 && ', '}
      {sum(amount, start && index === 0)}
    </span>
  ))

export const lead = (effect: Step) => (effect.kind === 'swap' ? effect.sold[0] : effect.amount)

export const worth = (effect: Step) => {
  if (effect.kind !== 'swap') return effect.amount.value
  const total = (side: readonly Valued[]) =>
    side.reduce<number | null>(
      (all, { value }) => (all === null || value === null ? null : all + value),
      0,
    )
  return total(effect.bought) ?? total(effect.sold)
}

export const faint = (effect: Step) =>
  effect.kind === 'fee' ||
  ((effect.kind === 'received' || effect.kind === 'sent') && effect.unsought)

export const linked = (evidence: readonly Evidence[]) =>
  evidence.flatMap((found) => ('by' in found ? [found.by] : 'to' in found ? [found.to] : []))[0]

export function said(effect: Step, name: (address: Address) => string) {
  const party = (found: Party<Address>) =>
    found.kind === 'known' ? found.name : found.kind === 'wallet' ? name(found.id) : null
  switch (effect.kind) {
    case 'swap':
      return !effect.venue
        ? 'Swap'
        : effect.venue.by === 'event'
          ? `Swap in ${pools[effect.venue.pool]}`
          : effect.venue.role === 'wrapped'
            ? effect.venue.name
            : `Swap on ${effect.venue.name}`
    case 'move':
      return `Move to ${name(effect.to)}`
    case 'reward':
      return `Reward, ${effect.source}`
    case 'deposit':
      return `Deposit at ${venue(effect.exchange)}`
    case 'withdrawal':
      return `Withdrawal from ${venue(effect.exchange)}`
    case 'received': {
      const from = party(effect.from)
      return from ? `Received from ${from}` : 'Minted'
    }
    case 'sent': {
      const to = party(effect.to)
      return to ? `Sent to ${to}` : 'Burned'
    }
    case 'fee':
      return 'Gas'
  }
}
