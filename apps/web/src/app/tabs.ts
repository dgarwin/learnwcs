import type { IconName } from '../pixel/icons.tsx'

export type TabId = 'map' | 'train' | 'settings'

export const TABS: { id: TabId; label: string; to: string; icon: IconName }[] = [
  { id: 'map', label: 'Map', to: '/map', icon: 'map' },
  { id: 'train', label: 'Train', to: '/train', icon: 'train' },
  { id: 'settings', label: 'Settings', to: '/settings', icon: 'settings' },
]
