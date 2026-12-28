// Runs a drafting script. They read the app's own code, which imports its library as plain JSON: Vite can load that, and Node alone cannot.
// usage: node scripts/draft.mjs scripts/build-block.ts
import { runnerImport } from 'vite'
const [file] = process.argv.splice(2, 1); await runnerImport(`./${file.replace(/^\.\//, '')}`, { configFile: false, logLevel: 'error' })
