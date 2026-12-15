import { type ReactNode, useId } from 'react'
import type { Holding, Position } from '../data/portfolio.ts'
import type { CanonicalId } from '../data/schema.ts'
import { Section } from '../ui/page.tsx'
import { TokenIcon } from '../ui/token.tsx'
import { spell } from './-kit-cheque.tsx'
import { Amount, Money } from './-money.tsx'

type Held = [account: string, institution: string, amount: number, chain: string | null]

const holding = (
  id: CanonicalId,
  symbol: string,
  name: string,
  price: number | null,
  held: readonly Held[],
): Holding => {
  const positions = held.map(
    ([account, institution, amount, chain]): Position => ({
      accountId: `${institution} ${account}`,
      account,
      kind: chain ? 'evm' : 'manual',
      institutionId: institution,
      institution,
      assetId: id,
      chain,
      id,
      symbol,
      name,
      quantity: 0n,
      decimals: 18,
      amount,
      price,
      value: price === null ? null : amount * price,
    }),
  )
  const amount = held.reduce((total, [, , each]) => total + each, 0)
  const base = { id, symbol, name, amount, positions }
  return price === null
    ? { ...base, price: null, value: null, share: null }
    : { ...base, price, value: amount * price, share: null }
}

const ether = holding('coingecko:ethereum', 'ETH', 'Ethereum', 3120.45, [
  ['Cold storage', 'Ledger', 1.2, 'Ethereum'],
  ['Daily', 'MetaMask', 0.0345, 'Base'],
  ['Daily', 'MetaMask', 0.2, 'Ethereum'],
  ['Exchange', 'Coinbase', 0.3, null],
])

const tether = holding('coingecko:tether', 'USDT', 'Tether', 1.0002, [
  ['Savings', 'Kraken', 2500, null],
])

const euro = holding('fiat:EUR', 'EUR', 'Euro', 1.08, [
  ['Current', 'Revolut', 2140.55, null],
  ['Conta', 'Santander', 8250, null],
  ['Ordem', 'ActivoBank', 1500, null],
  ['Savings', 'Revolut', 500, null],
])

const unpriced = holding(
  'coingecko:garner-sample',
  'RSTETH',
  'Restaked Liquid Staking Ether Receipt',
  null,
  [
    ['Cold storage', 'Ledger', 123_456_789.123456, 'Ethereum'],
    ['Daily', 'MetaMask', 0.5, 'Arbitrum'],
  ],
)

const samples = [
  { title: 'Three accounts at three wallets', holding: ether },
  { title: 'One account', holding: tether },
  { title: 'A currency at three banks', holding: euro },
  { title: 'No price, a long name and a large amount', holding: unpriced },
]

const places = new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' })

function Fill({ children }: { children: ReactNode }) {
  return (
    <span className="paper-ink paper-mono engraved-border border-b border-dotted px-1 font-medium whitespace-nowrap text-heading not-italic">
      {children}
    </span>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex w-52 flex-col items-center gap-1.5">
      <span className="paper-ink paper-mono engraved-border self-stretch border-b pb-1 font-medium text-heading">
        {children}
      </span>
      <span className="engraved paper-caps">{label}</span>
    </div>
  )
}

const polar = (r: number, turn: number) =>
  `${(r * Math.cos(turn)).toFixed(2)} ${(r * Math.sin(turn)).toFixed(2)}`

const cord = Array.from({ length: 84 }, (_, i) => {
  const turn = (i * Math.PI) / 42
  return `M${polar(50, turn)}L${polar(55, turn + 0.08)}`
}).join('')

const star = `M${Array.from({ length: 10 }, (_, i) =>
  polar(i % 2 ? 1.4 : 3.5, ((2 * i - 5) * Math.PI) / 10),
).join('L')}Z`

const legends = [
  { text: 'GARNER', arc: 'M-37 0A37 37 0 0 1 37 0' },
  { text: 'CERTIFIED', arc: 'M-45 0A45 45 0 0 0 45 0' },
]

function Seal({ symbol }: { symbol: string }) {
  const id = useId()
  return (
    <svg viewBox="-56 -56 112 112" aria-hidden="true" className="engraved size-28 shrink-0">
      <g className="fill-none stroke-current">
        <circle r={55.5} />
        <path d={cord} strokeWidth={2} />
        <circle r={49.5} />
        <circle r={32} strokeWidth={1.4} strokeDasharray="0 3" strokeLinecap="round" />
      </g>
      <g className="fill-current">
        {legends.map(({ text, arc }) => (
          <g key={text}>
            <path id={id + text} d={arc} className="fill-none" />
            <text fontSize={11} fontWeight={600} letterSpacing={2}>
              <textPath href={`#${id}${text}`} startOffset="50%" textAnchor="middle">
                {text}
              </textPath>
            </text>
          </g>
        ))}
        <path d={star} transform="translate(-41 0)" />
        <path d={star} transform="translate(41 0)" />
        <text
          dy="0.33em"
          fontSize={Math.min(20, 72 / symbol.length)}
          textAnchor="middle"
          className="paper-serif"
        >
          {symbol}
        </text>
      </g>
    </svg>
  )
}

function Certificate({ holding }: { holding: Holding }) {
  const { id, symbol, name, amount, price, value, positions } = holding
  const count = new Set(positions.map(({ accountId }) => accountId)).size
  return (
    <div className="paper-lift" data-hue="green">
      <div className="paper w-176 max-w-full p-3 text-body">
        <div className="engraved-border border-2 p-1">
          <div className="paper-ink engraved-border flex flex-col items-center gap-6 border px-10 py-8 text-center">
            <span className="engraved paper-caps">Certificate of holding</span>
            <div className="flex flex-col items-center gap-2">
              <span className="engraved paper-serif text-balance text-heading leading-6">
                <span className="paper-double">{name}</span>
              </span>
              <span className="engraved paper-caps">
                Held at {places.format(new Set(positions.map(({ institution }) => institution)))}
              </span>
            </div>
            <p className="engraved paper-serif text-balance text-heading italic">
              This certifies that you hold{' '}
              <Fill>
                <Amount value={amount} id={id} symbol={symbol} />
              </Fill>{' '}
              in {spell(count)} {count === 1 ? 'account' : 'accounts'}.
            </p>
            <div className="flex items-end justify-between gap-6 self-stretch">
              <Line label="Value">
                <Money value={value} />
              </Line>
              <Seal symbol={symbol} />
              <Line label={`Price per ${symbol}`}>
                <Money value={price} format="price" />
              </Line>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function KitCertificate() {
  return (
    <>
      <p className="max-w-176 text-dim">
        The head of an asset's page as a certificate of holding, in place of its Value, Amount and
        Price figures, after the stock certificates and the bond in the research (the Mergenthaler
        Linotype share, the Tucker temporary certificate, the War Finance bond). One engraved ink
        frames a black face: the asset's name as the title, the places that hold it under it, one
        sentence with the amount on a dotted line, and the value and the price on two officer's
        lines at the foot, a - on each when there is no price. Its one ornament is the printed seal
        between the two lines. No date, serial, amount in words or coupons.
      </p>
      {samples.map(({ title, holding }) => (
        <Section key={holding.id} title={title}>
          <Certificate holding={holding} />
        </Section>
      ))}
      <Section title="On the asset page, under its title">
        <div className="flex flex-col gap-8">
          <span className="flex items-center gap-3">
            <TokenIcon id={ether.id} symbol={ether.symbol} size="lg" />
            <span className="text-heading">{ether.name}</span>
          </span>
          <Certificate holding={ether} />
        </div>
      </Section>
    </>
  )
}
