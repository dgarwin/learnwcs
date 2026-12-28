import type { IconName } from '../pixel/icons.tsx'

export type TabId = 'train' | 'discover' | 'friends' | 'settings'

interface Place { id: TabId; label: string; to: string; icon: IconName }

/** The bottom tab bar. Settings is in the W menu only. */
export const TABS: Place[] = [
  // Train is where everyone lands; Friends is the map of your friends and places.
  { id: 'train', label: 'Train', to: '/train', icon: 'train' },
  // Discover: other dancers' public drills and collections, to save.
  { id: 'discover', label: 'Discover', to: '/discover', icon: 'search' },
  { id: 'friends', label: 'Friends', to: '/friends', icon: 'people' },
]

/** The W menu: the tabs, then Settings. */
export const MENU_PLACES: Place[] = [...TABS, { id: 'settings', label: 'Settings', to: '/settings', icon: 'settings' }]
