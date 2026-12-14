import { useCallback } from 'react'
import { useRegisterPush } from '../data/hooks.ts'
import { enablePush, type PushResult } from './push.ts'

/** enablePush wired to DataClient.registerPush through the data hooks. Call it from a tap. */
export function useEnablePush(): () => Promise<PushResult> {
  const { mutateAsync } = useRegisterPush()
  return useCallback(() => enablePush(mutateAsync), [mutateAsync])
}
