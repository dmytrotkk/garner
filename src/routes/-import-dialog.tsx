import { PlusSignCircleIcon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { messageOf } from '../core/format.ts'
import { applyImport, type Draft, read } from '../data/imports.ts'
import { open as decode } from '../data/statement.ts'
import { Button } from '../ui/button.tsx'
import { type Option, Radios } from '../ui/radios.tsx'
import { Sheet } from '../ui/sheet.tsx'
import { settle } from '../ui/stamp.tsx'
import { root } from './-data.ts'
import { next, shownBy } from './-import.ts'
import { glyphOf } from './-institutions.tsx'
import { Statement, Stationery, type Summary } from './-statement.tsx'

export type Choice = {
  question: string
  options: readonly Option[]
  value: number
  onChange: (index: number) => void
}

type Stage = 'reading' | 'ready' | 'applying' | 'done'

const stages = {
  reading: 'reading',
  invalid: 'ready',
  preview: 'ready',
  failed: 'ready',
  applying: 'applying',
  done: 'done',
} as const

export const fresh = (kind: string): Option => ({
  key: 'new',
  label: `New ${kind}`,
  glyph: PlusSignCircleIcon,
})

type SheetProps = {
  name: string
  place: string | null
  plan: Summary | null
  error: string | null
  choices: readonly Choice[]
  stage: Stage
  struck: number | null
  onCancel: () => void
  onImport: () => void
}

export function ImportSheet({
  name,
  place,
  plan,
  error,
  choices,
  stage,
  struck,
  onCancel,
  onImport,
}: SheetProps) {
  return (
    <div className="flex min-h-0 flex-col">
      <div className="scrollbar-none -mt-px flex min-h-0 flex-col gap-5 overflow-y-auto px-10 pb-10">
        {plan ? (
          <Statement plan={plan} struck={struck} />
        ) : (
          <Stationery>
            <p className={error ? 'debit' : 'engraved'}>{error ?? `Reading ${name}.`}</p>
          </Stationery>
        )}
        {plan &&
          choices.map((choice) => (
            <Radios key={choice.question} {...choice} readOnly={stage !== 'ready'} />
          ))}
        {plan && error && <p className="text-negative">{error}</p>}
      </div>
      <div className="flex items-center justify-between gap-4 px-10 pb-10">
        <span className="truncate text-caption text-dim">{place ? `${name}, ${place}` : name}</span>
        <div className="flex shrink-0 gap-2">
          <Button
            variant="ghost"
            shortcut="escape"
            disabled={stage === 'applying' || stage === 'done'}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            shortcut="return"
            disabled={stage !== 'ready' || !plan || plan.blocked !== null}
            onClick={onImport}
          >
            Import
          </Button>
        </div>
      </div>
    </div>
  )
}

type Props = {
  at: number
  of: number
  open: boolean
  onClose: () => void
  file: File
  institutionId: string | undefined
  accountId: string | undefined
  onDone: (institutionId: string) => Promise<unknown>
}

export function Import({ at, of, open, onClose, file, institutionId, accountId, onDone }: Props) {
  const { db } = root.useRouteContext()
  const [flow, send] = useReducer(next, { state: 'reading', pick: 0, shown: null })
  const [bank, setBank] = useState<{ name: string; homes: Draft['homes'] }>()
  const [into, setInto] = useState(institutionId)
  const picks = useRef(0)

  const load = useCallback(async () => {
    const pick = ++picks.current
    send({ type: 'pick', pick })
    try {
      const doc = decode(file.name, new Uint8Array(await file.arrayBuffer()))
      const { draft, route } = await read(db, [doc], into, accountId)
      if (draft.institution.fresh) setBank({ name: draft.institution.name, homes: draft.homes })
      send({ type: 'read', pick, draft, route })
    } catch (error) {
      send({ type: 'reject', pick, error: messageOf(error) })
    }
  }, [db, file, into, accountId])
  useEffect(() => {
    load()
  }, [load])

  const shown = shownBy(flow)
  const stage = stages[flow.state]
  const apply = async () => {
    if (flow.state !== 'preview' && flow.state !== 'failed') return
    const { plan } = flow
    if (plan.blocked) return
    send({ type: 'apply' })
    try {
      await applyImport(db, plan)
    } catch (error) {
      send({ type: 'fail', error: messageOf(error) })
      return
    }
    send({ type: 'done', at: Date.now() })
    await new Promise((resolve) => setTimeout(resolve, settle))
    try {
      await onDone(plan.institution.id)
    } finally {
      onClose()
    }
  }

  const homes = bank?.homes ?? []
  const institution: readonly Choice[] =
    bank && shown && homes.length > 0
      ? [
          {
            question: `Where should ${bank.name} go?`,
            options: [
              fresh('institution'),
              ...homes.map(({ id, name }) => ({
                key: id,
                label: name,
                glyph: glyphOf({ name, accounts: [] }),
              })),
            ],
            value: into === undefined ? 0 : homes.findIndex(({ id }) => id === into) + 1,
            onChange: (index) => setInto(homes[index - 1]?.id),
          },
        ]
      : []
  const accounts: readonly Choice[] = shown
    ? shown.draft.controls.flatMap((control) => {
        const { route } = shown.plan
        const taken = new Set(
          Object.entries(route).flatMap(([key, to]) =>
            key !== control.key && to.state === 'account' ? [to.accountId] : [],
          ),
        )
        const free = control.accounts.filter(({ id }) => !taken.has(id))
        if (free.length === 0) return []
        const glyph = glyphOf({ name: shown.plan.institution.name, accounts: [] })
        const options = [
          fresh('account'),
          ...free.map(({ id, name }) => ({ key: id, label: name, glyph })),
        ]
        const target = route[control.key]
        return [
          {
            question: `Where should ${control.fresh.name} go?`,
            options,
            value: options.findIndex(
              ({ key }) => key === (target?.state === 'account' ? target.accountId : 'new'),
            ),
            onChange: (index: number) => {
              const chosen = free[index - 1]
              send({
                type: 'route',
                route: {
                  ...route,
                  [control.key]: chosen
                    ? { state: 'account', accountId: chosen.id }
                    : control.fresh,
                },
              })
            },
          },
        ]
      })
    : []

  return (
    <Sheet
      title={of > 1 ? `Import ${at + 1} of ${of}` : 'Import'}
      width="fit"
      open={open}
      onClose={() => stage !== 'applying' && stage !== 'done' && onClose()}
    >
      <ImportSheet
        name={file.name}
        place={of > 1 ? `${at + 1} of ${of}` : null}
        plan={shown?.plan ?? null}
        error={flow.state === 'invalid' || flow.state === 'failed' ? flow.error : null}
        choices={[...institution, ...accounts]}
        stage={stage}
        struck={flow.state === 'done' ? flow.at : null}
        onCancel={onClose}
        onImport={apply}
      />
    </Sheet>
  )
}
