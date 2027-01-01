import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
} from '@hugeicons/core-free-icons'
import { createLazyFileRoute } from '@tanstack/react-router'
import { RotateCw } from 'lucide-react'
import { type ComponentType, type ReactNode, useState } from 'react'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { Drop } from '../ui/drop.tsx'
import { Field } from '../ui/field.tsx'
import { type Column, Label } from '../ui/grid.tsx'
import { Icon } from '../ui/icon.tsx'
import { Input } from '../ui/input.tsx'
import { Notice } from '../ui/notice.tsx'
import { Page, Section } from '../ui/page.tsx'
import { Table } from '../ui/table.tsx'
import { Tooltip } from '../ui/tooltip.tsx'
import type { Entry } from './-kit.tsx'
import { KitAccess } from './-kit-access.tsx'
import { KitBrand } from './-kit-brand.tsx'
import { KitCertificate } from './-kit-certificate.tsx'
import { KitChartStyle } from './-kit-charts.tsx'
import { KitCheque } from './-kit-cheque.tsx'
import { KitDiscovery } from './-kit-discovery.tsx'
import { KitHome } from './-kit-home.tsx'
import { KitCards, KitCharts, KitHues } from './-kit-hues.tsx'
import { KitImport } from './-kit-import.tsx'
import { KitMerchants } from './-kit-merchants.tsx'
import { KitNumbers } from './-kit-numbers.tsx'
import { KitPaper, KitPaperMaterials, KitPaperObjects } from './-kit-paper.tsx'
import { KitReceipt } from './-kit-receipt.tsx'
import { KitRun } from './-kit-run.tsx'
import { KitSizes } from './-kit-sizes.tsx'
import { KitStack } from './-kit-stack.tsx'
import { KitStamp } from './-kit-stamp.tsx'
import { KitStampCard } from './-kit-stamp-card.tsx'
import { KitSync } from './-kit-sync.tsx'
import { KitTables } from './-kit-tables.tsx'
import { KitUpdate } from './-kit-update.tsx'
import { KitVisuals } from './-kit-visuals.tsx'
import { KitWindow } from './-kit-window.tsx'
import { Amount, Money } from './-money.tsx'
import { useNotices } from './-notices.tsx'

export const Route = createLazyFileRoute('/kit/$entry')({ component: Kit })

type Row = { symbol: string; name: string; usd: number; amount: number }

const rows: readonly Row[] = [
  { symbol: 'ETH', name: 'Ethereum', usd: 2_500, amount: 4 },
  { symbol: 'LINK', name: 'Chainlink', usd: 15, amount: 400 },
  { symbol: 'USDC', name: 'USD Coin', usd: 1, amount: 3_000 },
  { symbol: 'BTC', name: 'Bitcoin', usd: 60_000, amount: 0.05 },
]

const columns: readonly Column<Row>[] = [
  { header: 'Asset', cell: ({ symbol, name }) => <Label text={symbol} note={name} /> },
  { header: 'Price', cell: ({ usd }) => <Money value={usd} format="price" /> },
  { header: 'Amount', cell: ({ amount }) => <Amount value={amount} /> },
  { header: 'Value', cell: ({ usd, amount }) => <Money value={usd * amount} /> },
]

function Type() {
  return (
    <Card title="Net worth" description="Type scale and the positive tone">
      <p className="text-title">$123,456.79</p>
      <p className="text-positive">+2.4%</p>
    </Card>
  )
}

function Shortcuts() {
  const [ask, setAsk] = useState<'rename' | 'delete'>()
  const close = () => setAsk(undefined)
  const foot = (action: ReactNode) => (
    <div className="ml-auto flex gap-2">
      <Button variant="ghost" shortcut="escape" onClick={close}>
        Cancel
      </Button>
      {action}
    </div>
  )
  return (
    <>
      <div className="flex items-center gap-3">
        <Button variant="ghost" shortcut="escape">
          Cancel
        </Button>
        <Button variant="secondary" shortcut="escape">
          Cancel
        </Button>
        <Button shortcut="return">Save</Button>
        <Button variant="secondary" shortcut="delete">
          Delete
        </Button>
        <Button size="sm" shortcut="return">
          Small
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <Button variant="secondary" onClick={() => setAsk('rename')}>
          Rename
        </Button>
        <Button variant="secondary" onClick={() => setAsk('delete')}>
          Delete
        </Button>
      </div>
      <Dialog
        title="Rename account"
        open={ask === 'rename'}
        onClose={close}
        foot={foot(
          <Button shortcut="return" onClick={close}>
            Rename
          </Button>,
        )}
      >
        <Field label="Name">
          <Input defaultValue="Revolut EUR" autoComplete="off" />
        </Field>
      </Dialog>
      <Dialog
        title="Delete account"
        open={ask === 'delete'}
        onClose={close}
        foot={foot(
          <Button shortcut="delete" onClick={close}>
            Delete
          </Button>,
        )}
      >
        <p className="text-dim">
          Its movements and balances leave Garner. The bank files stay on disk.
        </p>
      </Dialog>
    </>
  )
}

function Buttons() {
  return (
    <>
      {(['md', 'sm'] as const).map((size) => (
        <div key={size} className="flex items-center gap-3">
          <Button size={size}>Primary</Button>
          <Button size={size} variant="secondary">
            Secondary
          </Button>
          <Button size={size} variant="ghost">
            Ghost
          </Button>
          <Button size={size} disabled>
            Disabled
          </Button>
          <Tooltip label="Add institution">
            <Button size={size} variant="secondary">
              <Icon icon={Add01Icon} />
              With icon
            </Button>
          </Tooltip>
        </div>
      ))}
      <Shortcuts />
    </>
  )
}

function Notices() {
  return (
    <div className="flex flex-col gap-3">
      <Notice
        icon={InformationCircleIcon}
        title="Neutral"
        text="Icon, title, text, action."
        action={
          <Button size="sm" variant="secondary">
            Review
          </Button>
        }
      />
      <Notice tone="positive" icon={CheckmarkCircle02Icon} title="Positive, title only" />
      <Notice tone="warning" icon={Alert02Icon} title="Warning" text="Tone colors the icon." />
      <Notice
        tone="negative"
        icon={Alert02Icon}
        title="Negative"
        text="Sync failed."
        action={
          <Button size="sm" variant="secondary">
            <Icon icon={RotateCw} />
            Retry
          </Button>
        }
      />
    </div>
  )
}

function Drops() {
  const [dropped, setDropped] = useState(false)
  return (
    <>
      <Card
        title="Drop"
        description="The overlay shown while files are dragged over the window. It takes no clicks, so the same button hides it."
      >
        <span>
          <Button variant="secondary" onClick={() => setDropped(!dropped)}>
            {dropped ? 'Hide drop' : 'Show drop'}
          </Button>
        </span>
      </Card>
      <Drop open={dropped} into={undefined} />
    </>
  )
}

function Tables() {
  return (
    <>
      <KitTables />
      <Section title="Holdings">
        <Table
          columns={columns}
          rows={rows}
          rowKey={({ symbol }) => symbol}
          link={() => ({ to: '/kit/$entry', params: { entry: 'tables' } })}
        />
      </Section>
    </>
  )
}

const pages: Record<Entry['id'], ComponentType> = {
  brand: KitBrand,
  hues: KitHues,
  numbers: KitNumbers,
  type: Type,
  buttons: Buttons,
  glass: KitWindow,
  notices: Notices,
  visuals: KitVisuals,
  update: KitUpdate,
  sync: KitSync,
  drop: Drops,
  tables: Tables,
  charts: KitCharts,
  cards: KitCards,
  home: KitHome,
  sizes: KitSizes,
  'chart-style': KitChartStyle,
  discovery: KitDiscovery,
  run: KitRun,
  merchants: KitMerchants,
  access: KitAccess,
  'paper-objects': KitPaperObjects,
  'paper-materials': KitPaperMaterials,
  'paper-receipt': KitReceipt,
  'paper-stack': KitStack,
  'paper-stamp': KitStamp,
  'paper-cheque': KitCheque,
  'paper-stamp-card': KitStampCard,
  'paper-import': KitImport,
  'paper-certificate': KitCertificate,
  'paper-movements': () => <KitPaper id="movements" />,
  'paper-account': () => <KitPaper id="account" />,
  'paper-coverage': () => <KitPaper id="coverage" />,
}

function Kit() {
  const { id, label } = Route.useLoaderData()
  const Content = pages[id]
  return (
    <Page key={id} title={label} notices={useNotices()}>
      <Content />
    </Page>
  )
}
