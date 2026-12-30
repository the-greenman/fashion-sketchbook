// Runs export.ts with the app's own code, which only Vite can load as it is (its library is plain JSON).
import { runnerImport } from 'vite'
process.env.SHOW_ARGS = process.argv.slice(2).join('\n'); await runnerImport('./show/export.ts', { configFile: false, logLevel: 'error' })
