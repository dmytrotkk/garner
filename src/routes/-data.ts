import { getRouteApi, useRouter } from '@tanstack/react-router'
import { cancel } from '../data/discovery.ts'
import { routescan } from '../data/explorers/routescan.ts'
import { fail, refresh } from '../data/refresh.ts'
import { type Currency, setCurrency, setSetting } from '../data/settings.ts'
import { watch } from '../data/updates.ts'

export const root = getRouteApi('__root__')

export function useSync() {
  const { db, fetch } = root.useRouteContext()
  const router = useRouter()
  return () => refresh(db, fetch, () => router.invalidate())
}

export function useSettings() {
  const { db, fetch, updates } = root.useRouteContext()
  const { currency } = root.useLoaderData()
  const router = useRouter()
  const sync = useSync()
  return {
    privacy: async (value: boolean) => {
      await db.write(setSetting('privacy', value))
      await router.invalidate()
    },
    explorer: async (on: boolean) => {
      if (!on) cancel()
      await db.write(setSetting('explorer', on ? routescan.id : null))
      await router.invalidate()
    },
    updateCheck: async (value: boolean) => {
      await db.write(setSetting('updateCheck', value))
      await router.invalidate()
      if (updates) await watch(db, updates)
    },
    currency: async (value: Currency) => {
      if (value === currency) return
      try {
        await setCurrency(db, fetch, value)
      } catch (error) {
        return fail(error, value)
      }
      await router.invalidate()
      if (value !== 'USD') sync()
    },
  }
}
