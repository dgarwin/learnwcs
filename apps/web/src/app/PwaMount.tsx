import { useSyncExternalStore } from 'react'
import { InstallCard } from '../pwa/InstallCard.tsx'
import { UpdateToast } from '../pwa/UpdateToast.tsx'
import '../pwa/pwa.css'
import type { createAppRouter } from './routes.tsx'

/** The PWA's own UI, beside the router: the "Update available" toast and the install card. */
export function PwaMount({ router }: { router: ReturnType<typeof createAppRouter> }) {
  const pathname = useSyncExternalStore(router.subscribe, () => router.state.location.pathname)
  return (
    <>
      <UpdateToast />
      <InstallCard pathname={pathname} />
    </>
  )
}
