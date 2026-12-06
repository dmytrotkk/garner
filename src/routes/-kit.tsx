import {
  AiScanIcon,
  ArrowLeft01Icon,
  BrowserIcon,
  ChartHistogramIcon,
  CreditCardIcon,
  CursorPointer01Icon,
  DiscoverCircleIcon,
  Download04Icon,
  FileImportIcon,
  Notification01Icon,
  PaintBoardIcon,
  Store01Icon,
  Table01Icon,
  TextFontIcon,
  TextNumberSignIcon,
} from '@hugeicons/core-free-icons'
import { SidebarLink, SidebarSection } from '../ui/sidebar.tsx'

export const sections = [
  {
    label: 'Foundations',
    entries: [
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
      { id: 'scanner', label: 'Scanner', icon: AiScanIcon },
      { id: 'update', label: 'Update card', icon: Download04Icon },
      { id: 'drop', label: 'Drop', icon: FileImportIcon },
    ],
  },
  {
    label: 'Data',
    entries: [
      { id: 'tables', label: 'Tables', icon: Table01Icon },
      { id: 'charts', label: 'Charts', icon: ChartHistogramIcon },
      { id: 'cards', label: 'Cards', icon: CreditCardIcon },
    ],
  },
  {
    label: 'Prototypes',
    entries: [
      { id: 'discovery', label: 'Discovery', icon: DiscoverCircleIcon },
      { id: 'merchants', label: 'Merchants', icon: Store01Icon },
    ],
  },
] as const

export type Entry = (typeof sections)[number]['entries'][number]

export const entries = sections.flatMap<Entry>((section) => section.entries)

export function KitNav() {
  return (
    <>
      <SidebarLink link={{ to: '/' }} icon={ArrowLeft01Icon} label="Garner" />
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
