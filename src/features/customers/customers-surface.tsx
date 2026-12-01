import { Suspense, lazy } from 'react'

import { LoadingList } from '@/components/ui/loading'

/**
 * The owner's and a manager's customers: one list they sort, filter and pick
 * from (the-customer-list-sorts-filters-and-picks, #86). Every decision is in
 * `CustomersList` and that change's design.
 */
export function CustomersSurface() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl">
          <LoadingList label="customers" rows={6} blockHeight="h-16" />
        </div>
      }
    >
      <CustomersList />
    </Suspense>
  )
}

/**
 * The list in a chunk of its own, fetched only by a page that runs it. The app
 * ships as one chunk that already sat just under the service worker's 2 MiB
 * precache limit, and this page alone would have tipped it over; splitting it
 * changes nothing the counter or kitchen loads, where raising the limit would
 * change the service worker every tablet runs. It is still precached, so it
 * opens offline like the rest.
 */
const CustomersList = lazy(() =>
  import('./customers-list').then((module) => ({ default: module.CustomersList })),
)
