import type { IconName } from '../pixel/icons.tsx'

export type TabId = 'train' | 'library' | 'history' | 'discover' | 'friends' | 'settings'

interface Place { id: TabId; label: string; to: string; icon: IconName }

/** The bottom tab bar. Settings is in the W menu only. */
export const TABS: Place[] = [
  // Train is where everyone lands; Friends is the map of your friends and places.
  { id: 'train', label: 'Train', to: '/train', icon: 'train' },
  // Your drills and collections.
  { id: 'library', label: 'Library', to: '/library', icon: 'list' },
  // Your practice by day; the leaderboards open from it.
  { id: 'history', label: 'History', to: '/ranks', icon: 'ranks' },
  // Discover: other dancers' public drills and collections, to save.
  { id: 'discover', label: 'Discover', to: '/discover', icon: 'search' },
  { id: 'friends', label: 'Friends', to: '/friends', icon: 'people' },
]

/** The W menu: the tabs, then Settings. */
export const MENU_PLACES: Place[] = [...TABS, { id: 'settings', label: 'Settings', to: '/settings', icon: 'settings' }]
