import {
  Analytics01Icon,
  BankIcon,
  BanknoteIcon,
  BrowserIcon,
  Calendar03Icon,
  CalendarCheckIn01Icon,
  Certificate01Icon,
  Certificate02Icon,
  ChartHistogramIcon,
  ColorsIcon,
  CreditCardIcon,
  CursorPointer01Icon,
  DashboardSquare01Icon,
  DiscoverCircleIcon,
  FileImportIcon,
  Files02Icon,
  GridTableIcon,
  Invoice01Icon,
  Key01Icon,
  Notification01Icon,
  PaintBoardIcon,
  Radar01Icon,
  ReceiptTextIcon,
  RulerIcon,
  ShapesIcon,
  Stamp01Icon,
  Store01Icon,
  TextFontIcon,
  TextNumberSignIcon,
} from '@hugeicons/core-free-icons'
import { ArrowDownToLine, ChevronLeft, RotateCw } from 'lucide-react'
import { SidebarLink, SidebarSection } from '../ui/sidebar.tsx'

export const sections = [
  {
    label: 'Foundations',
    entries: [
      { id: 'brand', label: 'Brand', icon: ColorsIcon },
      { id: 'hues', label: 'Hues', icon: PaintBoardIcon },
      { id: 'numbers', label: 'Numbers', icon: TextNumberSignIcon },
      { id: 'type', label: 'Type', icon: TextFontIcon },
    ],
  },
  {
    label: 'Controls',
    entries: [
      { id: 'buttons', label: 'Buttons', icon: CursorPointer01Icon },
      { id: 'glass', label: 'Glass buttons', icon: BrowserIcon },
    ],
  },
  {
    label: 'Feedback',
    entries: [
      { id: 'notices', label: 'Notices', icon: Notification01Icon },
      { id: 'visuals', label: 'Visuals', icon: ShapesIcon },
      { id: 'update', label: 'Update card', icon: ArrowDownToLine },
      { id: 'sync', label: 'Sync status', icon: RotateCw },
      { id: 'drop', label: 'Drop', icon: FileImportIcon },
    ],
  },
  {
    label: 'Data',
    entries: [
      { id: 'tables', label: 'Tables', icon: GridTableIcon },
      { id: 'charts', label: 'Charts', icon: ChartHistogramIcon },
      { id: 'cards', label: 'Cards', icon: CreditCardIcon },
    ],
  },
  {
    label: 'Prototypes',
    entries: [
      { id: 'home', label: 'Home tiles', icon: DashboardSquare01Icon },
      { id: 'sizes', label: 'Card sizes', icon: RulerIcon },
      { id: 'chart-style', label: 'Chart style', icon: Analytics01Icon },
      { id: 'discovery', label: 'Discovery', icon: DiscoverCircleIcon },
      { id: 'run', label: 'Discovery run', icon: Radar01Icon },
      { id: 'merchants', label: 'Merchants', icon: Store01Icon },
      { id: 'access', label: 'AI access', icon: Key01Icon },
    ],
  },
  {
    label: 'Paper research',
    entries: [
      { id: 'paper-objects', label: 'Objects', icon: Certificate01Icon },
      { id: 'paper-materials', label: 'Materials', icon: ColorsIcon },
      { id: 'paper-movements', label: 'Movements', icon: Invoice01Icon },
      { id: 'paper-account', label: 'Account', icon: BankIcon },
      { id: 'paper-coverage', label: 'Coverage', icon: Calendar03Icon },
    ],
  },
  {
    label: 'Paper components',
    entries: [
      { id: 'paper-receipt', label: 'Receipt', icon: ReceiptTextIcon },
      { id: 'paper-stack', label: 'Receipt stack', icon: Files02Icon },
      { id: 'paper-stamp', label: 'Stamp', icon: Stamp01Icon },
      { id: 'paper-cheque', label: 'Cheque', icon: BanknoteIcon },
      { id: 'paper-stamp-card', label: 'Stamp card', icon: CalendarCheckIn01Icon },
      { id: 'paper-import', label: 'Import', icon: FileImportIcon },
      { id: 'paper-certificate', label: 'Certificate', icon: Certificate02Icon },
    ],
  },
] as const

export type Entry = (typeof sections)[number]['entries'][number]

export const entries = sections.flatMap<Entry>((section) => section.entries)

export function KitNav() {
  return (
    <>
      <SidebarLink link={{ to: '/' }} icon={ChevronLeft} label="Exit Design Kit" />
      {sections.map((section) => (
        <SidebarSection key={section.label} label={section.label}>
          {section.entries.map(({ id, label, icon }) => (
            <SidebarLink
              key={id}
              link={{ to: '/kit/$entry', params: { entry: id } }}
              icon={icon}
              label={label}
            />
          ))}
        </SidebarSection>
      ))}
    </>
  )
}
