// WS-LAUNCH: App Check for the web app. With VITE_RECAPTCHA_ENTERPRISE_SITE_KEY
// set, the Firebase app is attested with reCAPTCHA Enterprise and every api
// call carries the token in X-Firebase-AppCheck (the api refuses calls without
// it when REQUIRE_APP_CHECK=true). Without the key (dev, emulator, tests) it
// is off and no header is sent. Lives in the lazy Firebase chunk.
import type { FirebaseApp } from 'firebase/app'
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check'

type Env = Record<string, string | boolean | undefined>

export const APP_CHECK_HEADER = 'X-Firebase-AppCheck'

export function appCheckSiteKey(env: Env = import.meta.env): string | undefined {
  const k = env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY
  return typeof k === 'string' && k.trim() ? k.trim() : undefined
}

let instance: AppCheck | undefined

/** Starts App Check once, if a site key is configured. Returns undefined when off. */
export function startAppCheck(app: FirebaseApp, env: Env = import.meta.env): AppCheck | undefined {
  const key = appCheckSiteKey(env)
  if (!key) return undefined
  instance ??= initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(key), isTokenAutoRefreshEnabled: true })
  return instance
}

/**
 * The header to add to api calls: empty when App Check is off, or when the
 * browser can't get a token (reCAPTCHA blocked by a privacy setting or an
 * extension). Then the api decides: it lets the call through unless it
 * enforces App Check. Never fail the call here.
 */
export async function appCheckHeaders(
  check: AppCheck | undefined,
  get: typeof getToken = getToken,
): Promise<Record<string, string>> {
  if (!check) return {}
  try {
    const { token } = await get(check, false)
    return { [APP_CHECK_HEADER]: token }
  } catch {
    return {}
  }
}
