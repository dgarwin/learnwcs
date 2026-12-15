// users/{uid}/private/presence: the "app opened" signal. The client writes it
// (at most once an hour, with a server timestamp the rules check), and the
// onPresenceWritten trigger turns it into a fresh reminder schedule.
// reminderState itself stays jobs-only.
export const PRESENCE_DOC = 'presence'
export const PRESENCE_PATH = 'users/{uid}/private/presence'
export const SETTINGS_PATH = 'users/{uid}/private/settings'
