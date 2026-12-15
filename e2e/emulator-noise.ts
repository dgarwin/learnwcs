import type { ConsoleMessage } from '@playwright/test'

/**
 * The Firestore web SDK talks to the emulator over WebChannel long-polls.
 * When a stream is torn down (a page navigates or reloads, a listener
 * closes) the emulator may answer that stream's "terminate" request, or its
 * still-pending long-poll (TYPE=xmlhttp, same session), with 400, and the
 * browser logs it as a failed resource load. Which request gets it depends
 * on timing, so the console check fails at random. It is transport noise,
 * not the app failing: a read or write the app needed shows up in each
 * spec's Firestore and screen assertions, and SDK errors still count.
 */
const STREAM = /\/google\.firestore\.v1\.Firestore\/(Write|Listen)\/channel\?.*TYPE=(terminate|xmlhttp)/

export function isEmulatorStreamNoise(m: ConsoleMessage): boolean {
  return /status of 400/.test(m.text()) && STREAM.test(m.location().url)
}
