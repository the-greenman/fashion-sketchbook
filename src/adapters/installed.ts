/** The sketchbook on a Home Screen: an app of its own, that opens without the internet. In a browser's tab none of this happens, and a reload always brings the newest version. */
export const installed = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches

/**
 * Before anything is opened: take the version that came in since last time, and look for the next. The one time a new version is taken, the page starts again,
 * and this never answers. Whatever goes wrong here, the sketchbook opens.
 */
export async function newest(): Promise<void> {
  if (!import.meta.env.PROD || !installed() || !('serviceWorker' in navigator)) return
  try {
    const sw = navigator.serviceWorker, next = (await sw.getRegistration())?.waiting
    if (next && sw.controller) {
      const changed = await new Promise<boolean>((ok) => { sw.addEventListener('controllerchange', () => ok(true), { once: true }); setTimeout(() => ok(false), 3000); next.postMessage({ type: 'SKIP_WAITING' }) })
      if (changed) { location.reload(); return new Promise(() => {}) }
    }
    void sw.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}) // no internet: what is here is good
  } catch { /* a browser that keeps no apps */ }
}

/** Resolves once every part of the app is on this device, and it opens without the internet. In a tab, never. */
export const offline = (): Promise<unknown> => (import.meta.env.PROD && installed() && 'serviceWorker' in navigator ? navigator.serviceWorker.ready : new Promise(() => {}))

/** Ask the browser not to clear notebooks away when it wants room. It may say no, and says so to nobody. */
export const keepSafe = async (): Promise<boolean> => { try { return (await navigator.storage.persisted()) || (await navigator.storage.persist()) } catch { return false } }
