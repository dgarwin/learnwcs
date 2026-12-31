import type { IconName } from '../pixel/icons.tsx'

export type TabId = 'train' | 'library' | 'history' | 'discover' | 'friends' | 'settings'

interface Place { id: TabId; label: string; to: string; icon: IconName }

const TRAIN: Place = { id: 'train', label: 'Practice', to: '/train', icon: 'train' }
const LIBRARY: Place = { id: 'library', label: 'Library', to: '/library', icon: 'list' }
// Your practice by day; the leaderboards open from it.
const HISTORY: Place = { id: 'history', label: 'History', to: '/ranks', icon: 'ranks' }
// Discover: other dancers' public drills and collections, to save.
const DISCOVER: Place = { id: 'discover', label: 'Discover', to: '/discover', icon: 'search' }
// Friends is the map of your friends and places.
const FRIENDS: Place = { id: 'friends', label: 'Friends', to: '/friends', icon: 'people' }

/** The bottom tab bar, with Train (where everyone lands) big, in the middle. Settings is in the W menu only. */
export const TABS: Place[] = [LIBRARY, HISTORY, TRAIN, DISCOVER, FRIENDS]

/** The tab that stands out. */
export const MAIN_TAB: TabId = 'train'

/** The W menu: Train first, the other tabs, then Settings. */
export const MENU_PLACES: Place[] = [TRAIN, LIBRARY, HISTORY, DISCOVER, FRIENDS, { id: 'settings', label: 'Settings', to: '/settings', icon: 'settings' }]
