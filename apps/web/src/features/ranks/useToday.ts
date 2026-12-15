import { useState } from 'react'
import { today } from './progress.ts'

/** Today's local day on this device, read once when the screen opens. */
export function useToday(): string {
  const [day] = useState(() => today(new Date()))
  return day
}
