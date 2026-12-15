import { type Draft, type Plan, plan, type Route } from '../data/imports.ts'

type Shown = { draft: Draft; plan: Plan }

export type ImportFlow =
  | { state: 'reading'; pick: number; shown: Shown | null }
  | { state: 'invalid'; error: string }
  | ({ state: 'preview' } & Shown)
  | ({ state: 'applying' } & Shown)
  | ({ state: 'failed'; error: string } & Shown)
  | ({ state: 'done'; at: number } & Shown)

type ImportEvent =
  | { type: 'pick'; pick: number }
  | { type: 'read'; pick: number; draft: Draft; route: Route }
  | { type: 'reject'; pick: number; error: string }
  | { type: 'route'; route: Route }
  | { type: 'apply' }
  | { type: 'fail'; error: string }
  | { type: 'done'; at: number }

export const shownBy = (flow: ImportFlow): Shown | null => {
  switch (flow.state) {
    case 'reading':
      return flow.shown
    case 'invalid':
      return null
    default:
      return { draft: flow.draft, plan: flow.plan }
  }
}

export function next(flow: ImportFlow, event: ImportEvent): ImportFlow {
  switch (event.type) {
    case 'pick':
      return flow.state === 'applying' || flow.state === 'done'
        ? flow
        : { state: 'reading', pick: event.pick, shown: shownBy(flow) }
    case 'read':
      return flow.state === 'reading' && flow.pick === event.pick
        ? { state: 'preview', draft: event.draft, plan: plan(event.draft, event.route) }
        : flow
    case 'reject':
      return flow.state === 'reading' && flow.pick === event.pick
        ? { state: 'invalid', error: event.error }
        : flow
    case 'route':
      return flow.state === 'preview' ? { ...flow, plan: plan(flow.draft, event.route) } : flow
    case 'apply':
      return (flow.state === 'preview' && flow.plan.blocked === null) || flow.state === 'failed'
        ? { state: 'applying', draft: flow.draft, plan: flow.plan }
        : flow
    case 'fail':
      return flow.state === 'applying' ? { ...flow, state: 'failed', error: event.error } : flow
    case 'done':
      return flow.state === 'applying'
        ? { state: 'done', at: event.at, draft: flow.draft, plan: flow.plan }
        : flow
  }
}
