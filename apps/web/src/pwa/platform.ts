// Small browser checks shared by the install prompt and push.

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with touch). */
export function isIos(ua: string, maxTouchPoints = 0): boolean {
  return /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
}

/** Safari on iOS, the only iOS browser that can add a web app to the Home Screen with full PWA support. */
export function isIosSafari(ua: string, maxTouchPoints = 0): boolean {
  return isIos(ua, maxTouchPoints) && /Safari\//.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS|GSA|DuckDuckGo)\//.test(ua)
}

/** True when running as an installed app (home screen), not in a browser tab. */
export function isStandalone(w: Window = window): boolean {
  const nav = w.navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || (typeof w.matchMedia === 'function' && w.matchMedia('(display-mode: standalone)').matches)
}
