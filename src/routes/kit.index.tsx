import { createFileRoute, redirect } from '@tanstack/react-router'
import { sections } from './-kit.tsx'

export const Route = createFileRoute('/kit/')({
  beforeLoad: () => {
    throw redirect({ to: '/kit/$entry', params: { entry: sections[0].entries[0].id } })
  },
})
