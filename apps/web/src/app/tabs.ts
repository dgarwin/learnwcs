import type { IconName } from '../pixel/icons.tsx'

export type TabId = 'home' | 'map' | 'train' | 'ranks'

export const TABS: { id: TabId; label: string; to: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', to: '/', icon: 'home' },
  { id: 'map', label: 'Map', to: '/map', icon: 'map' },
  { id: 'train', label: 'Train', to: '/train', icon: 'train' },
  { id: 'ranks', label: 'Ranks', to: '/ranks', icon: 'ranks' },
]
