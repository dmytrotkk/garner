import {
  Agreement01Icon,
  AirplaneTakeOff01Icon,
  Atm01Icon,
  BabyBottleIcon,
  BankIcon,
  BoneIcon,
  Briefcase01Icon,
  Bus01Icon,
  Car01Icon,
  CharityIcon,
  CloudIcon,
  CodeIcon,
  Coffee01Icon,
  CourtHouseIcon,
  CroissantIcon,
  CustomerService01Icon,
  DeliveryBox01Icon,
  DrinkIcon,
  Dumbbell01Icon,
  Film01Icon,
  FuelStationIcon,
  GameController01Icon,
  GiftIcon,
  Home01Icon,
  Hotel01Icon,
  Invoice01Icon,
  Key01Icon,
  LaptopIcon,
  Luggage01Icon,
  Medicine01Icon,
  MoneyBag01Icon,
  MoneyReceive01Icon,
  MortarboardIcon,
  News01Icon,
  ParkingAreaSquareIcon,
  PercentCircleIcon,
  PlugSocketIcon,
  Restaurant01Icon,
  Road01Icon,
  ScissorIcon,
  Shield01Icon,
  ShoppingBag01Icon,
  ShoppingBasket01Icon,
  SmartPhone01Icon,
  StethoscopeIcon,
  Store01Icon,
  Tag01Icon,
  TaxesIcon,
  TaxiIcon,
  Ticket01Icon,
  Train01Icon,
  Tv01Icon,
  UserGroupIcon,
  Wrench01Icon,
} from '@hugeicons/core-free-icons'
import { Link } from '@tanstack/react-router'
import { ArrowLeftRight, RefreshCw, Repeat } from 'lucide-react'
import { useState } from 'react'
import { dash, plural, sentence } from '../core/format.ts'
import type { CategoryIcon } from '../data/categories.ts'
import type { Assignment } from '../data/ledger.ts'
import type { MerchantKind } from '../data/merchants.ts'
import type { CategoryType } from '../data/schema.ts'
import { Copy } from '../ui/copy.tsx'
import type { Hue } from '../ui/hues.ts'
import type { IconSvgElement } from '../ui/icon.tsx'
import { Icon } from '../ui/icon.tsx'
import { Notice } from '../ui/notice.tsx'
import { Scan } from '../ui/scan.tsx'
import { handoffTo, OpenIn, type Target, useTargets } from './-connect.tsx'
import { root } from './-data.ts'
import { dismiss, useDismissal } from './-notice.ts'

export const icons: Record<CategoryIcon, IconSvgElement> = {
  basket: ShoppingBasket01Icon,
  restaurant: Restaurant01Icon,
  home: Home01Icon,
  plug: PlugSocketIcon,
  bus: Bus01Icon,
  plane: AirplaneTakeOff01Icon,
  bag: ShoppingBag01Icon,
  medicine: Medicine01Icon,
  scissor: ScissorIcon,
  ticket: Ticket01Icon,
  cloud: CloudIcon,
  cap: MortarboardIcon,
  shield: Shield01Icon,
  taxes: TaxesIcon,
  invoice: Invoice01Icon,
  gift: GiftIcon,
  atm: Atm01Icon,
  briefcase: Briefcase01Icon,
  receive: MoneyReceive01Icon,
  transfer: ArrowLeftRight,
  coffee: Coffee01Icon,
  car: Car01Icon,
  fuel: FuelStationIcon,
  phone: SmartPhone01Icon,
  pet: BoneIcon,
  baby: BabyBottleIcon,
  people: UserGroupIcon,
  bank: BankIcon,
  repeat: Repeat,
  tag: Tag01Icon,
  laptop: LaptopIcon,
  percent: PercentCircleIcon,
  key: Key01Icon,
  handshake: Agreement01Icon,
}

export const hues: Record<CategoryIcon, Hue> = {
  basket: 'lime',
  restaurant: 'orange',
  home: 'indigo',
  plug: 'amber',
  bus: 'blue',
  plane: 'teal',
  bag: 'yellow',
  medicine: 'red',
  scissor: 'mint',
  ticket: 'pink',
  cloud: 'purple',
  cap: 'brown',
  shield: 'gray',
  taxes: 'gray',
  invoice: 'gray',
  gift: 'rose',
  atm: 'green',
  briefcase: 'green',
  receive: 'green',
  transfer: 'brass',
  coffee: 'orange',
  car: 'cyan',
  fuel: 'cyan',
  phone: 'amber',
  pet: 'brown',
  baby: 'rose',
  people: 'pink',
  bank: 'gray',
  repeat: 'purple',
  tag: 'gray',
  laptop: 'mint',
  percent: 'teal',
  key: 'lime',
  handshake: 'brass',
}

const cool = ['cyan', 'blue', 'indigo', 'purple', 'teal'] as const

export const sourceHues = (
  categories: readonly { id: string; type: CategoryType }[],
): ReadonlyMap<string, Hue> =>
  new Map(
    categories
      .filter(({ type }) => type === 'income')
      .map(({ id }) => id)
      .toSorted()
      .map((id, index) => [id, cool[index % cool.length] ?? 'cyan']),
  )

export const typeGroups: Record<CategoryType, string> = {
  expense: 'Expenses',
  income: 'Income',
  transfer: 'Transfers',
}

export const typeLabels: Record<CategoryType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
}

export const kindIcons: Record<MerchantKind, IconSvgElement> = {
  supermarket: ShoppingBasket01Icon,
  bakery: CroissantIcon,
  restaurant: Restaurant01Icon,
  cafe: Coffee01Icon,
  bar: DrinkIcon,
  delivery: DeliveryBox01Icon,
  shop: ShoppingBag01Icon,
  marketplace: Store01Icon,
  pharmacy: Medicine01Icon,
  clinic: StethoscopeIcon,
  gym: Dumbbell01Icon,
  salon: ScissorIcon,
  fuel: FuelStationIcon,
  parking: ParkingAreaSquareIcon,
  toll: Road01Icon,
  transit: Train01Icon,
  taxi: TaxiIcon,
  airline: AirplaneTakeOff01Icon,
  hotel: Hotel01Icon,
  travel: Luggage01Icon,
  garage: Wrench01Icon,
  cinema: Film01Icon,
  streaming: Tv01Icon,
  games: GameController01Icon,
  venue: Ticket01Icon,
  media: News01Icon,
  software: CodeIcon,
  telecom: SmartPhone01Icon,
  utility: PlugSocketIcon,
  insurer: Shield01Icon,
  bank: BankIcon,
  exchange: RefreshCw,
  lender: MoneyBag01Icon,
  employer: Briefcase01Icon,
  government: CourtHouseIcon,
  school: MortarboardIcon,
  charity: CharityIcon,
  services: CustomerService01Icon,
}

export const kindLabel = (kind: MerchantKind) => sentence(kind)

const prompt = 'Categorize my movements in Garner until its categorize tool says done.'

type NoticeProps = {
  pending: number
  targets: readonly Target[]
  failed: Target | null
  onOpen: (target: Target) => void
  onClose: () => void
}

export function CategorizeNotice({ pending, targets, failed, onOpen, onClose }: NoticeProps) {
  const copy = <Copy text={prompt} label="Copy prompt" variant="secondary" />
  return (
    <Notice
      lead={<Scan />}
      title={`Let your AI app categorize ${plural(pending, 'movement')}`}
      text={
        failed
          ? `${failed.name} didn't open. Copy the prompt and paste it there.`
          : targets.length
            ? 'Open your AI app, press send, done.'
            : 'Copy the prompt, paste it into Claude or ChatGPT, done.'
      }
      action={
        targets.length ? (
          <span className="flex gap-2">
            <OpenIn targets={targets} onOpen={onOpen} />
            {copy}
          </span>
        ) : (
          copy
        )
      }
      onClose={onClose}
    />
  )
}

export function useCategorizeNotice() {
  const { pending } = root.useLoaderData()
  const { handoff } = root.useRouteContext()
  const dismissal = useDismissal('categorize')
  const shown = pending > 0 && dismissal.state !== 'closed'
  const targets = useTargets(shown)
  const [failed, fail] = useState<Target | null>(null)
  if (!shown) return undefined
  return (
    <CategorizeNotice
      pending={pending}
      targets={targets}
      failed={failed}
      onOpen={(target) => {
        fail(null)
        handoff(handoffTo(target, prompt)).catch(() => fail(target))
      }}
      onClose={() => dismiss('categorize', pending)}
    />
  )
}

type AssignedProps = { assignment: Assignment; plain?: boolean }

export function Assigned({ assignment, plain }: AssignedProps) {
  const { categories } = root.useLoaderData()
  if (assignment.state === 'open') return dash
  if (assignment.state === 'unsure') return <span className="text-dim">Unsure</span>
  const category = categories.find(({ id }) => id === assignment.categoryId)
  if (!category) return dash
  const ai = assignment.state === 'ruled' && assignment.source === 'ai'
  return (
    <Link
      to="/categories/$categoryId"
      params={{ categoryId: category.id }}
      className={`inline-flex items-center gap-1.5 align-top transition ${ai ? 'text-dim hover:text-ink' : 'hover:text-dim'}`}
    >
      {!plain && <Icon icon={icons[category.icon]} />}
      {category.name}
    </Link>
  )
}
