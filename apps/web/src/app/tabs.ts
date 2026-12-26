import type { IconName } from '../pixel/icons.tsx'

export type TabId = 'train' | 'discover' | 'friends' | 'settings'

export const TABS: { id: TabId; label: string; to: string; icon: IconName }[] = [
  // Train is where everyone lands; Friends is the map of your friends and places.
  { id: 'train', label: 'Train', to: '/train', icon: 'train' },
  // Discover: other dancers' public drills and collections, to save.
  { id: 'discover', label: 'Discover', to: '/discover', icon: 'search' },
  { id: 'friends', label: 'Friends', to: '/friends', icon: 'people' },
  { id: 'settings', label: 'Settings', to: '/settings', icon: 'settings' },
]
