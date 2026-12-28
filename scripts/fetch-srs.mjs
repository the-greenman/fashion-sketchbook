// Fetches the SRS engine (WebAssembly) this sketchbook is built with into vendor/srs-bindings, which git ignores.
// The build and its checksum are pinned here: to move to another build, change both. Does nothing if that build is there.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const BUILD = 'v0.1.0-build.729', SHA256 = 'd576a4757d264dc7a1771541e12f97808e486697a6b39d82ca7d5a3a6c76a25c'
const url = `https://github.com/the-greenman/srs-rust/releases/download/${BUILD}/srs-bindings-web.tar.gz`, dir = fileURLToPath(new URL('../vendor/srs-bindings/', import.meta.url)), stamp = dir + 'BUILD'
if (existsSync(stamp) && readFileSync(stamp, 'utf8') === SHA256) process.exit()
const answer = await fetch(url); if (!answer.ok) throw new Error(`The SRS engine could not be fetched: ${answer.status} from ${url}`)
const file = Buffer.from(await answer.arrayBuffer()), sum = createHash('sha256').update(file).digest('hex')
if (sum !== SHA256) throw new Error(`The SRS engine that came is not the one expected. Its sha256 is ${sum}.`)
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); execFileSync('tar', ['xzf', '-', '-C', dir], { input: file }); writeFileSync(stamp, SHA256)
console.log(`SRS engine ${BUILD} is in vendor/srs-bindings`)
