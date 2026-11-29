import { useEffect, useState } from 'react'

import { useAdapters } from '@/data-access'
import { getPartState, isRenderable } from '@/gates/registry'
import { useSession } from '@/session/context'

/**
 * Whether this outlet has gold members, from its loyalty rules
 * (a-regular-earns-points-and-gold, [owner, 2026-09-29]). Until those rules are
 * part of the live app, gold is as #57 left it: on.
 */
export function useGoldOffered(outletId: string | null): boolean {
  const { outlets } = useAdapters()
  const session = useSession()
  const loyaltyShown = isRenderable(getPartState('outlet-points'), session.mode)
  const [read, setRead] = useState<{ outletId: string; on: boolean } | null>(null)
  useEffect(() => {
    if (outletId === null || !loyaltyShown) return
    let active = true
    void outlets
      .getLoyaltySettings(outletId)
      .then((settings) => {
        if (active) setRead({ outletId, on: settings.goldEnabled })
      })
      .catch(() => {
        if (active) setRead({ outletId, on: true })
      })
    return () => {
      active = false
    }
  }, [outlets, outletId, loyaltyShown])
  if (!loyaltyShown) return true
  return read?.outletId === outletId ? read.on : true
}

/**
 * Whether this outlet keeps points, so the Customers list shows them or not
 * (the-customer-list-sorts-filters-and-picks, D6). A balance read while points
 * are off still shows where it is not nought; that is the row's own rule.
 */
export function usePointsShown(outletId: string | null): boolean {
  const { outlets } = useAdapters()
  const [read, setRead] = useState<{ outletId: string; on: boolean } | null>(null)
  useEffect(() => {
    if (outletId === null) return
    let active = true
    void outlets
      .getLoyaltySettings(outletId)
      .then((settings) => {
        if (active) setRead({ outletId, on: settings.pointsEnabled })
      })
      .catch(() => {
        if (active) setRead({ outletId, on: true })
      })
    return () => {
      active = false
    }
  }, [outlets, outletId])
  return read?.outletId === outletId ? read.on : true
}
