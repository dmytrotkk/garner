import { useEffect, useEffectEvent, useState } from 'react'
import { messageOf } from '../core/format.ts'
import type { Handoff, handoffs, Link } from '../data/host.ts'
import { Button } from '../ui/button.tsx'
import type { Action } from '../ui/command.ts'
import { Menu, menuUnder } from '../ui/menu.tsx'
import { symbols } from '../ui/symbols.ts'
import { root } from './-data.ts'

export type Target = { app: Link['app']; name: string; link: (typeof handoffs)[number] }

export const targets: readonly Target[] = [
  { app: 'Claude Desktop', name: 'Claude', link: 'claude://claude.ai/new?q=' },
  { app: 'Codex', name: 'ChatGPT', link: 'codex://new?prompt=' },
  { app: 'Claude Code', name: 'Claude Code', link: 'claude-cli://open?q=' },
]

export const handoffTo = ({ link }: Target, prompt: string): Handoff =>
  `${link}${encodeURIComponent(prompt)}`

let linked: Promise<readonly Link[]> | undefined

const connected = (links: readonly Link[]) =>
  targets.filter(({ app }) => links.some((link) => link.app === app && link.state === 'connected'))

export function useTargets(wanted: boolean) {
  const { links } = root.useRouteContext()
  const [found, setFound] = useState<readonly Target[]>([])
  useEffect(() => {
    if (!wanted) return
    let live = true
    linked ??= links(false).catch(() => [])
    linked.then((all) => {
      if (live) setFound(connected(all))
    })
    return () => {
      live = false
    }
  }, [links, wanted])
  return found
}

type OpenProps = { targets: readonly Target[]; onOpen: (target: Target) => void }

export function OpenIn({ targets: shown, onOpen }: OpenProps) {
  const [only] = shown
  if (only && shown.length === 1)
    return (
      <Button variant="secondary" size="sm" onClick={() => onOpen(only)}>
        Open in {only.name}
      </Button>
    )
  const items = shown.map(
    (target): Action => ({
      id: `open in ${target.app}`,
      group: 'Open in',
      label: target.name,
      icon: symbols['arrow.up.forward.app'],
      symbol: 'arrow.up.forward.app',
      run: () => onOpen(target),
    }),
  )
  const native = menuUnder(items)
  const trigger = (
    <Button variant="secondary" size="sm" menu {...(native && { onClick: native })}>
      Open in
    </Button>
  )
  return native ? trigger : <Menu items={items} trigger={trigger} />
}

type Apps =
  | { status: 'checking' | 'installing' | 'none' | 'connected' | 'missing' | 'confirm' }
  | { status: 'failed'; reason: string }

export function fromLinks(links: readonly Link[]): Apps {
  const failed = links.filter(({ state }) => state === 'failed').map(({ app }) => app)
  const confirm = links.some(({ state }) => state === 'confirm')
  if (failed.length) {
    const parts = [`${failed.join(', ')} failed`, confirm && 'confirm in Claude Desktop']
    return { status: 'failed', reason: parts.filter(Boolean).join(', ') }
  }
  if (!links.length) return { status: 'none' }
  if (confirm) return { status: 'confirm' }
  if (links.some(({ state }) => state === 'missing')) return { status: 'missing' }
  return { status: 'connected' }
}

const labels = {
  checking: 'Checking',
  installing: 'Connecting',
  none: 'Nothing to connect',
  connected: 'Connected',
  missing: 'Not connected',
  confirm: 'Connected, confirm in Claude Desktop',
} as const

export function Connect() {
  const { links } = root.useRouteContext()
  const [apps, setApps] = useState<Apps>({ status: 'checking' })

  const run = async (connect: boolean) => {
    setApps({ status: connect ? 'installing' : 'checking' })
    try {
      const found = await links(connect)
      linked = Promise.resolve(found)
      setApps(fromLinks(found))
    } catch (error) {
      setApps({ status: 'failed', reason: messageOf(error) })
    }
  }

  const check = useEffectEvent(() => run(false))
  useEffect(() => {
    check()
  }, [])

  return (
    <span className="flex items-center gap-3">
      <span className={apps.status === 'failed' ? 'text-negative' : 'text-dim'}>
        {apps.status === 'failed' ? apps.reason : labels[apps.status]}
      </span>
      {(apps.status === 'missing' || apps.status === 'failed') && (
        <Button variant="secondary" size="sm" onClick={() => run(true)}>
          Connect
        </Button>
      )}
    </span>
  )
}
