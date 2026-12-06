import { createFileRoute, notFound } from '@tanstack/react-router'
import { entries } from './-kit.tsx'

export const Route = createFileRoute('/kit/$entry')({
  loader: ({ params }) => {
    const entry = entries.find(({ id }) => id === params.entry)
    if (!entry) throw notFound()
    return entry
  },
})
