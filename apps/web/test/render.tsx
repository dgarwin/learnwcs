import { render } from '@testing-library/react'
import { RouterProvider } from 'react-router'
import { Providers } from '../src/app/Providers.tsx'
import { makeQueryClient } from '../src/app/queryClient.ts'
import { createTestRouter } from '../src/app/routes.tsx'
import { createFakeClient } from '../src/data/fake.ts'

/** Renders the whole app at `path`, in memory, over a fresh fake client. */
export function renderApp(path = '/') {
  const router = createTestRouter(path)
  const client = createFakeClient()
  const queryClient = makeQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  const view = render(
    <Providers client={client} queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>,
  )
  return { ...view, router, client }
}
