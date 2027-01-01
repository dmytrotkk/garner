import { ChevronLeft } from 'lucide-react'
import { useEffect } from 'react'
import { SidebarAction, SidebarLink, SidebarSection } from '../ui/sidebar.tsx'
import { settingsPages } from './-commands.tsx'
import { showSidebar } from './-window.tsx'

export function SettingsNav({ onBack }: { onBack: () => void }) {
  useEffect(() => {
    showSidebar()
  }, [])
  return (
    <>
      <SidebarAction icon={ChevronLeft} label="Back" onSelect={onBack} />
      <SidebarSection label="Settings">
        {settingsPages.map(([to, label, icon]) => (
          <SidebarLink
            key={to}
            link={{ to, activeOptions: { exact: true } }}
            icon={icon}
            label={label}
          />
        ))}
      </SidebarSection>
    </>
  )
}
