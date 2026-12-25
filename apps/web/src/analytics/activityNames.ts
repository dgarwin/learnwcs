// The activity events and screens the api takes (services/api/src/routes/activityEvents.ts).
// Kept apart from activity.ts, which needs a browser, so the api's tests can check the two lists match.
export const ACTIVITY_NAMES = [
  'app_open',
  'screen',
  'practice_start',
  'session_done',
  'drill_rated',
  'drill_saved',
  'circuit_saved',
  'friend_added',
  'share',
] as const
export type ActivityName = (typeof ACTIVITY_NAMES)[number]

export const SCREENS = [
  'train', 'practice', 'play', 'library', 'library_add', 'circuit', 'circuit_new', 'drill',
  'friends', 'friends_search', 'studio', 'event', 'ranks', 'settings', 'scan', 'find', 'start', 'other',
] as const
export type ScreenName = (typeof SCREENS)[number]
