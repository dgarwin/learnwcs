import type { IconName } from '../pixel/icons.tsx'

export type TabId = 'train' | 'friends' | 'settings'

export const TABS: { id: TabId; label: string; to: string; icon: IconName }[] = [
  // Train is where everyone lands; Friends is the map of your friends and places.
  { id: 'train', label: 'Train', to: '/train', icon: 'train' },
  { id: 'friends', label: 'Friends', to: '/friends', icon: 'people' },
  { id: 'settings', label: 'Settings', to: '/settings', icon: 'settings' },
]
