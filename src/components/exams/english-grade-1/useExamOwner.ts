'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import { resolveOwnerId, STORAGE_ERROR } from '@/lib/exams/english-grade-1-unit-1-8/storage'

export function useExamOwner() {
  const { user, loading } = useAuth()
  const [identity, setIdentity] = useState<{ account: string; ownerId: string; error: string }>()
  const account = loading ? null : user?.id ?? 'guest'
  const refresh = useCallback(() => {
    if (account === null) return
    try { setIdentity({ account, ownerId: resolveOwnerId(user?.id), error: '' }) }
    catch { setIdentity({ account, ownerId: '', error: STORAGE_ERROR }) }
  }, [account, user?.id])
  useEffect(refresh, [refresh])
  const current = identity?.account === account ? identity : undefined
  return { ownerId: current?.ownerId ?? '', userId: user?.id, loading: loading || !current, error: current?.error ?? '', refresh }
}
