import type { ComponentType } from 'react'
import type { Size } from '../ui/stat-card.tsx'
import { Account } from './-account-card.tsx'
import { AccountBalance, balancesOf, InstitutionBalance, institutionsOf } from './-balance-card.tsx'
import { Between, crossed } from './-between-card.tsx'
import {
  Biggest,
  Coin,
  categoriesOf,
  Days,
  foreign,
  Holdings,
  heldIn,
  Kept,
  Late,
  Latest,
  Merchants,
  Mix,
  Months,
  merchantsOf,
  moving,
  OneCategory,
  Places,
  Rate,
  Spent,
  standing,
  Transfers,
  Unsorted,
  type View,
  varied,
  Where,
  Worth,
  wholeMonths,
} from './-blocks.tsx'
import { type Board, counted, dueOf, renewalsOf } from './-board.ts'
import { Changed, lasting, Runway, shifted } from './-cash-cards.tsx'
import { compared, Payments, Share, shared, Yearly } from './-category-cards.tsx'
import { Activity, Asked, activityOf, Discover, OnChain, readOf } from './-chain-cards.tsx'
import { Coming, Renewals } from './-coming-card.tsx'
import { Fees, tolled } from './-fee-card.tsx'
import { MoneyFlow } from './-flow-card.tsx'
import { Amounts, amountsOf, Each, Names, namesOf, regular, steady } from './-merchant-cards.tsx'
import { billed, Receipt, Split } from './-receipt-card.tsx'
import { settle, sizeFor } from './-settle.ts'
import { Accounts } from './-stack-card.tsx'
import {
  Checked,
  committed,
  Estimated,
  estimating,
  Fixed,
  Load,
  Paid,
  Prices,
  pricesOf,
  several,
  subscribed,
} from './-subscription-cards.tsx'

const every = ['small', 'medium', 'large', 'wide'] as const
const listed = ['medium', 'large'] as const
const small = ['small'] as const

type Widget = {
  view: ComponentType<View>
  sizes: readonly Size[]
  list?: true
  rows?: (board: Board) => number
  filled: (board: Board, nth: number) => boolean
}

const moved = ({ entries }: Board) => entries.length > 0
const spent = (board: Board) => counted(board).some(({ kind }) => kind !== 'fee')
const others = ({ focus }: Board) => (focus ? 1 : 0)
const settled = (board: Board) => wholeMonths(board).length > 0

export const tiles = {
  worth: { view: Worth, sizes: every, filled: () => true },
  spent: { view: Spent, sizes: every, filled: (board) => spent(board) && steady(board) },
  kept: { view: Kept, sizes: every, filled: settled },
  where: {
    view: Where,
    sizes: listed,
    list: true,
    filled: (board) => categoriesOf(board).length > others(board),
  },
  transfers: { view: Transfers, sizes: small, filled: ({ transfers }) => transfers.count > 0 },
  unsorted: { view: Unsorted, sizes: small, filled: ({ movements }) => movements.count > 0 },
  coming: { view: Coming, sizes: every, filled: (board) => dueOf(board).length > 0 },
  renewals: { view: Renewals, sizes: every, filled: (board) => renewalsOf(board).length > 0 },
  load: { view: Load, sizes: every, filled: subscribed },
  estimate: { view: Estimated, sizes: every, filled: ({ estimate }) => estimating(estimate) },
  fixed: { view: Fixed, sizes: every, filled: committed },
  paid: { view: Paid, sizes: ['large', 'wide'], filled: several },
  check: {
    view: Checked,
    sizes: ['small', 'medium'],
    filled: ({ checks }, nth) => nth < checks.length,
  },
  prices: {
    view: Prices,
    sizes: ['small', 'medium'],
    list: true,
    filled: (board) => pricesOf(board).length > 0,
  },
  fees: { view: Fees, sizes: every, filled: tolled },
  late: { view: Late, sizes: small, filled: ({ late }, nth) => nth < late.length },
  changed: { view: Changed, sizes: ['large', 'wide'], filled: shifted },
  runway: { view: Runway, sizes: every, filled: lasting },
  mix: { view: Mix, sizes: every, filled: ({ holdings }) => holdings.length > 1 },
  places: { view: Places, sizes: every, filled: ({ places }) => places.length > 1 },
  holdings: {
    view: Holdings,
    sizes: listed,
    list: true,
    rows: (board) => heldIn(board).length,
    filled: (board) => heldIn(board).length > 0,
  },
  latest: { view: Latest, sizes: listed, list: true, filled: moved },
  flow: { view: MoneyFlow, sizes: every, filled: settled },
  between: { view: Between, sizes: listed, list: true, filled: crossed },
  days: { view: Days, sizes: ['small', 'medium', 'large'], filled: spent },
  merchants: {
    view: Merchants,
    sizes: listed,
    list: true,
    rows: (board) => (board.focus?.on === 'category' ? merchantsOf(board).length : 0),
    filled: (board) => merchantsOf(board).length > others(board),
  },
  receipt: { view: Receipt, sizes: every, filled: billed },
  split: { view: Split, sizes: ['small', 'medium', 'large'], list: true, filled: billed },
  accounts: { view: Accounts, sizes: every, filled: ({ accounts }) => accounts.length > 1 },
  account: { view: Account, sizes: every, filled: ({ accounts }, nth) => nth < accounts.length },
  institution: {
    view: InstitutionBalance,
    sizes: every,
    filled: (board, nth) => nth < institutionsOf(board).length,
  },
  balance: {
    view: AccountBalance,
    sizes: every,
    filled: (board, nth) => nth < balancesOf(board).length,
  },
  coin: { view: Coin, sizes: every, filled: (board, nth) => nth < moving(board).length },
  rate: { view: Rate, sizes: every, filled: (board, nth) => nth < foreign(board).length },
  category: {
    view: OneCategory,
    sizes: every,
    filled: (board, nth) => nth < varied(board).length,
  },
  months: { view: Months, sizes: every, filled: spent },
  yearly: { view: Yearly, sizes: every, filled: compared },
  payments: { view: Payments, sizes: every, filled: (board) => spent(board) && regular(board) },
  share: { view: Share, sizes: every, filled: shared },
  each: { view: Each, sizes: every, filled: ({ focus }) => focus?.on === 'merchant' },
  names: {
    view: Names,
    sizes: listed,
    list: true,
    rows: (board) => namesOf(board).length,
    filled: (board) => namesOf(board).length > 1,
  },
  amounts: {
    view: Amounts,
    sizes: listed,
    list: true,
    rows: (board) => amountsOf(board).length,
    filled: (board) => amountsOf(board).length > 1,
  },
  biggest: { view: Biggest, sizes: listed, list: true, filled: standing },
  onchain: {
    view: OnChain,
    sizes: listed,
    list: true,
    filled: (board) => (readOf(board)?.latest.length ?? 0) > 0,
  },
  asked: { view: Asked, sizes: small, filled: (board) => (readOf(board)?.asked.length ?? 0) > 0 },
  activity: {
    view: Activity,
    sizes: ['small', 'medium', 'large'],
    filled: (board) => activityOf(board).length > 0,
  },
  discover: { view: Discover, sizes: small, filled: ({ chain }) => chain.state === 'unread' },
} as const satisfies Record<string, Widget>

type TileId = keyof typeof tiles

type Placed = {
  [Id in TileId]: { id: Id; size: (typeof tiles)[Id]['sizes'][number]; pinned?: true }
}[TileId]

export const home: readonly Placed[] = [
  { id: 'worth', size: 'large' },
  { id: 'spent', size: 'small' },
  { id: 'kept', size: 'small' },
  { id: 'where', size: 'medium' },
  { id: 'transfers', size: 'small' },
  { id: 'unsorted', size: 'small' },
  { id: 'late', size: 'small' },
  { id: 'mix', size: 'medium' },
  { id: 'coming', size: 'large' },
  { id: 'flow', size: 'wide' },
  ...Array<Placed>(12).fill({ id: 'account', size: 'small' }),
  { id: 'latest', size: 'medium' },
]

export const all: readonly Placed[] = [
  { id: 'worth', size: 'large' },
  { id: 'spent', size: 'small' },
  { id: 'kept', size: 'small' },
  { id: 'where', size: 'medium' },
  { id: 'transfers', size: 'small' },
  { id: 'unsorted', size: 'small' },
  { id: 'late', size: 'small' },
  { id: 'mix', size: 'medium' },
  { id: 'account', size: 'small' },
  { id: 'institution', size: 'large' },
  { id: 'balance', size: 'medium' },
  { id: 'coming', size: 'large' },
  { id: 'load', size: 'medium' },
  { id: 'check', size: 'small' },
  { id: 'estimate', size: 'medium' },
  { id: 'prices', size: 'medium' },
  { id: 'places', size: 'medium' },
  { id: 'fixed', size: 'large' },
  { id: 'holdings', size: 'medium' },
  { id: 'renewals', size: 'large' },
  { id: 'fees', size: 'medium' },
  { id: 'flow', size: 'wide' },
  { id: 'paid', size: 'wide' },
  { id: 'accounts', size: 'large' },
  { id: 'receipt', size: 'large' },
  { id: 'split', size: 'large' },
  { id: 'between', size: 'large' },
  { id: 'latest', size: 'medium' },
  { id: 'days', size: 'medium' },
  { id: 'months', size: 'large' },
  { id: 'merchants', size: 'medium' },
  { id: 'biggest', size: 'medium' },
  { id: 'coin', size: 'medium' },
  { id: 'category', size: 'small' },
  { id: 'rate', size: 'small' },
  { id: 'changed', size: 'large' },
  { id: 'runway', size: 'medium' },
  { id: 'yearly', size: 'small' },
  { id: 'payments', size: 'small' },
  { id: 'discover', size: 'small' },
  { id: 'asked', size: 'small' },
  { id: 'onchain', size: 'medium' },
  { id: 'activity', size: 'medium' },
]

export const crypto: readonly Placed[] = [
  { id: 'worth', size: 'wide', pinned: true },
  { id: 'holdings', size: 'large' },
  ...Array<Placed>(8).fill({ id: 'coin', size: 'small' }),
  { id: 'discover', size: 'small' },
  { id: 'asked', size: 'small' },
  { id: 'onchain', size: 'medium' },
  { id: 'activity', size: 'medium' },
  ...Array<Placed>(12).fill({ id: 'account', size: 'medium', pinned: true }),
]

export const fiat: readonly Placed[] = [
  { id: 'worth', size: 'large', pinned: true },
  { id: 'changed', size: 'large' },
  { id: 'flow', size: 'wide', pinned: true },
  { id: 'runway', size: 'medium' },
  { id: 'kept', size: 'medium' },
  ...Array<Placed>(4).fill({ id: 'late', size: 'small' }),
  { id: 'between', size: 'large' },
  { id: 'coming', size: 'medium' },
  { id: 'fees', size: 'medium' },
  { id: 'holdings', size: 'large' },
  ...Array<Placed>(12).fill({ id: 'account', size: 'medium', pinned: true }),
]

export const recurring: readonly Placed[] = [
  { id: 'estimate', size: 'medium' },
  ...Array<Placed>(4).fill({ id: 'check', size: 'small' }),
  { id: 'paid', size: 'wide' },
  { id: 'coming', size: 'medium' },
  { id: 'renewals', size: 'large' },
  { id: 'prices', size: 'medium' },
]

const everything: readonly Placed[] = [
  { id: 'kept', size: 'large' },
  { id: 'days', size: 'medium' },
  { id: 'unsorted', size: 'small' },
  { id: 'transfers', size: 'small' },
]

const oneMonth: readonly Placed[] = [
  { id: 'spent', size: 'large' },
  { id: 'where', size: 'medium' },
  { id: 'merchants', size: 'medium' },
]

const longer: readonly Placed[] = [
  { id: 'months', size: 'large' },
  { id: 'days', size: 'medium' },
  { id: 'merchants', size: 'medium' },
]

export const resultsOf = ({ focus, through }: Board) =>
  !focus ? everything : focus.from.slice(0, 7) === through.slice(0, 7) ? oneMonth : longer

export const category: readonly Placed[] = [
  { id: 'months', size: 'large' },
  { id: 'spent', size: 'medium' },
  { id: 'yearly', size: 'small' },
  { id: 'payments', size: 'small' },
  { id: 'merchants', size: 'large' },
  { id: 'share', size: 'medium' },
  { id: 'biggest', size: 'medium' },
  { id: 'days', size: 'medium' },
  { id: 'coming', size: 'medium' },
]

export const merchant: readonly Placed[] = [
  { id: 'months', size: 'large' },
  { id: 'each', size: 'large' },
  { id: 'spent', size: 'medium' },
  { id: 'yearly', size: 'small' },
  { id: 'payments', size: 'small' },
  { id: 'names', size: 'large' },
  { id: 'amounts', size: 'large' },
  { id: 'share', size: 'medium' },
  { id: 'coming', size: 'medium' },
  { id: 'prices', size: 'medium' },
]

type Shown = { id: TileId; size: Size; nth?: number }

export const tilesOf = (board: Board, layout: readonly Placed[]): readonly Shown[] =>
  settle(
    layout
      .map(({ id, size, pinned }, index) => {
        const nth = layout.slice(0, index).filter((tile) => tile.id === id).length
        const tile = tiles[id]
        const own = ('rows' in tile && sizeFor(tile.sizes, tile.rows(board))) || size
        return { id, size: own, sizes: 'list' in tile || pinned ? [own] : tile.sizes, nth }
      })
      .filter(({ id, nth }) => tiles[id].filled(board, nth)),
  )

export function Tiles({ layout, board }: { layout: readonly Shown[]; board: Board }) {
  if (!layout.length) return null
  return (
    <div className="@container">
      <div className="tiles">
        {layout.map(({ id, size, nth = 0 }) => {
          const { view: Tile } = tiles[id]
          return <Tile key={`${id} ${nth}`} size={size} board={board} nth={nth} />
        })}
      </div>
    </div>
  )
}
