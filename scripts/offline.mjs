// After a build: writes dist/sw.js, which keeps the sketchbook on a device that has it on its Home Screen, so that it opens without the internet.
// Only the installed app starts it (src/adapters/installed.ts). The guide and the trials are left out: nobody needs them on the way.
import { generateSW } from 'workbox-build'

const { count, size, warnings } = await generateSW({
  globDirectory: 'dist', swDest: 'dist/sw.js', sourcemap: false, inlineWorkboxRuntime: true,
  globPatterns: ['index.html', 'manifest.webmanifest', 'body.glb', 'icon/*.png', 'assets/*'], globIgnores: ['assets/{styleguide,trials}-*'],
  maximumFileSizeToCacheInBytes: 32 * 2 ** 20, // the SRS engine alone is 11 MB
  dontCacheBustURLsMatching: /^assets\//, // their names already change with what is in them
  navigateFallback: 'index.html', navigateFallbackDenylist: [/\/(styleguide|trials)(\.html)?(\?|$)/],
  cleanupOutdatedCaches: true, skipWaiting: false, // a new version waits until the app is opened again, and never comes under somebody's hands
})
if (warnings.length) throw new Error(warnings.join('\n')) // a file left out would only be missed on a train
console.log(`offline: ${count} files, ${(size / 2 ** 20).toFixed(1)} MB`)
