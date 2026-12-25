// Firebase Auth for onboarding (VITE_DATA=firestore). Loaded on demand by
// auth.ts, so the first page load never pays for Firebase.
import {
  browserPopupRedirectResolver, EmailAuthProvider, GoogleAuthProvider, isSignInWithEmailLink, linkWithCredential, linkWithPopup,
  sendSignInLinkToEmail, signInAnonymously, signInWithCredential, signInWithEmailLink, signInWithPopup,
  type Auth, type User,
} from 'firebase/auth'
import { getFirebase } from '../../data/firebase.ts'
import type { AuthState, OnboardAuth } from './auth.ts'

const ALREADY = new Set(['auth/credential-already-in-use', 'auth/email-already-in-use', 'auth/provider-already-linked'])
const sameEmail = (a: string | null | undefined, b: string) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase()
const code = (e: unknown) => (e as { code?: string } | null)?.code ?? ''

function stateOf(u: User | null): AuthState {
  return u ? { signedIn: true, anonymous: u.isAnonymous, displayName: u.displayName } : { signedIn: false, anonymous: false }
}

export function firebaseAuth(auth: Auth = getFirebase().auth): OnboardAuth {
  const ready = async () => {
    await auth.authStateReady()
    return auth.currentUser
  }
  // WS-ANALYTICS fix: steps call this on every change, so share one sign-in in
  // flight. Without it, quick taps made a second anonymous user, and the
  // journey's first steps were counted for someone else.
  let signingIn: Promise<void> | null = null
  return {
    kind: 'firebase',
    ensureAnonymous() {
      signingIn ??= (async () => {
        try {
          if (!(await ready())) await signInAnonymously(auth)
        } catch {
          // Offline or blocked: the save step signs in for real anyway.
        } finally {
          signingIn = null
        }
      })()
      return signingIn
    },
    async state() {
      return stateOf(await ready())
    },
    async google() {
      const provider = new GoogleAuthProvider()
      const u = await ready()
      if (u?.isAnonymous) {
        try {
          return stateOf((await linkWithPopup(u, provider, browserPopupRedirectResolver)).user)
        } catch (e) {
          // A returning player: their Google account already has a dancer. Sign in to it.
          if (!ALREADY.has(code(e))) throw e
          const cred = GoogleAuthProvider.credentialFromError(e as never)
          if (!cred) throw e
          return stateOf((await signInWithCredential(auth, cred)).user)
        }
      }
      return stateOf((await signInWithPopup(auth, provider, browserPopupRedirectResolver)).user)
    },
    async sendEmailLink(email, continueUrl) {
      await sendSignInLinkToEmail(auth, email, { url: continueUrl, handleCodeInApp: true })
      return 'sent'
    },
    async isEmailLink(href) {
      return isSignInWithEmailLink(auth, href)
    },
    async completeEmailLink(email, href) {
      const u = await ready()
      if (u?.isAnonymous) {
        try {
          return stateOf((await linkWithCredential(u, EmailAuthProvider.credentialWithLink(email, href))).user)
        } catch (e) {
          if (!ALREADY.has(code(e))) throw e
        }
      }
      // Already signed in as this email: nothing to do. Signed in as someone
      // else (another email, or Google): the link is for a different account,
      // so sign in to that one. Never keep the old account, or the new
      // dancer would be saved over it.
      if (u && !u.isAnonymous && sameEmail(u.email, email)) return stateOf(u)
      return stateOf((await signInWithEmailLink(auth, email, href)).user)
    },
  }
}
