import { describe, expect, it, vi } from 'vitest'
import { watchAccountSwitch } from '../src/app/accountSwitch.ts'

describe('watchAccountSwitch', () => {
  it('fires only when one account replaces another', () => {
    let emit: (uid: string | null) => void = () => {}
    const onSwitch = vi.fn()
    watchAccountSwitch((cb) => { emit = cb; return () => {} }, onSwitch)
    emit(null) // signed out at start
    emit('a') // signed in
    emit('a') // same account (a guest saving theirs keeps the uid)
    expect(onSwitch).not.toHaveBeenCalled()
    emit('b') // another account, no log out in between
    expect(onSwitch).toHaveBeenCalledTimes(1)
    emit(null)
    emit('c') // logged out, then someone else: logging out already cleared
    expect(onSwitch).toHaveBeenCalledTimes(2)
  })
})
