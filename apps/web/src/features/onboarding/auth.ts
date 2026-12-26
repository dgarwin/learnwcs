// Sign-in for onboarding (S5). A new player is signed in anonymously as soon
// as onboarding starts, so the api and the rules know them; saving the dancer
// links that same account to Google or to an email sign-in link, so the uid
// (and anything written under it) never changes. Apple is on the backlog.
//
// The Firestore build uses Firebase Auth, loaded on demand (authFirebase.ts).
// The fake build has no accounts: every call succeeds straight away.
import { fakeSession } from '../../data/fakeSession.ts'
import { dataKind } from '../../data/select.ts'

export interface AuthState {
  signedIn: boolean
  anonymous: boolean
  displayName?: string | null
}

export interface OnboardAuth {
  readonly kind: 'fake' | 'firebase'
  /** Signs in anonymously when nobody is signed in yet. Never throws. */
  ensureAnonymous(): Promise<void>
  state(): Promise<AuthState>
  /** Links the anonymous account to Google (or signs in, for a returning player). */
  google(): Promise<AuthState>
  /** Emails a sign-in link that comes back to `continueUrl`. 'done' when no email is needed (fake). */
  sendEmailLink(email: string, continueUrl: string): Promise<'sent' | 'done'>
  isEmailLink(href: string): Promise<boolean>
  /** Finishes an email link: links the anonymous account to it, or signs in. */
  completeEmailLink(email: string, href: string): Promise<AuthState>
}

export function fakeAuth(): OnboardAuth {
  let s: AuthState = { signedIn: false, anonymous: false }
  return {
    kind: 'fake',
    async ensureAnonymous() {
      if (!s.signedIn) {
        // No sign-in yet: a guest, with no email, until they save their progress.
        s = { signedIn: true, anonymous: true }
        fakeSession.signedOut = false
        fakeSession.email = null
      }
    },
    async state() {
      return s
    },
    async google() {
      fakeSession.signedOut = false
      fakeSession.email ??= 'you@example.com'
      s = { signedIn: true, anonymous: false, displayName: null }
      return s
    },
    async sendEmailLink(email) {
      fakeSession.signedOut = false
      fakeSession.email = email
      s = { signedIn: true, anonymous: false }
      return 'done'
    },
    async isEmailLink() {
      return false
    },
    async completeEmailLink(email) {
      fakeSession.signedOut = false
      fakeSession.email = email
      s = { signedIn: true, anonymous: false }
      return s
    },
  }
}

let instance: OnboardAuth | undefined

/** The app's sign-in, matching the data client (VITE_DATA). */
export function onboardAuth(): OnboardAuth {
  if (instance) return instance
  if (dataKind() !== 'firestore') {
    instance = fakeAuth()
    return instance
  }
  let real: Promise<OnboardAuth> | undefined
  const load = () => (real ??= import('./authFirebase.ts').then((m) => m.firebaseAuth()))
  instance = {
    kind: 'firebase',
    ensureAnonymous: async () => (await load()).ensureAnonymous(),
    state: async () => (await load()).state(),
    google: async () => (await load()).google(),
    sendEmailLink: async (e, u) => (await load()).sendEmailLink(e, u),
    isEmailLink: async (h) => (await load()).isEmailLink(h),
    completeEmailLink: async (e, h) => (await load()).completeEmailLink(e, h),
  }
  return instance
}

/** For tests. */
export function setOnboardAuth(a: OnboardAuth | undefined) {
  instance = a
}

/** A short, kind sentence for a sign-in failure. */
export function authErrorText(e: unknown): string {
  const code = (e as { code?: string } | null)?.code ?? ''
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'The sign-in window closed. Try again whenever you like.'
  if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in window. Allow pop-ups, or use an email link.'
  if (code === 'auth/invalid-email') return 'That email address doesn’t look right.'
  if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') return 'That sign-in link has been used or is too old. Send a new one.'
  if (code === 'auth/invalid-credential' || code === 'auth/operation-not-allowed') return 'Google sign-in isn’t working right now. Use an email link instead.'
  if (code === 'auth/network-request-failed') return 'We couldn’t reach the server. Check your connection and try again.'
  return 'Something went wrong signing in. Please try again.'
}
