// Drafts src/library/blocks/trousers.json for the figure in public/body.glb, with the app's own drafting (src/core/tape.ts measures, src/adapters/draft-freesewing.ts drafts). Run it after build-block.ts, and whenever the figure, LEG_PADDING or LEG_GAP change.
// usage: node scripts/draft.mjs scripts/build-trouser-block.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { draft } from '../src/adapters/draft-freesewing.ts'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { Legs } from '../src/core/leg.ts'
import { Mould } from '../src/core/mould.ts'
import { LEG_PADDING } from '../src/core/sim.ts'
import { trouserTape } from '../src/core/tape.ts'

const file = readFileSync('public/body.glb'), body = await parseBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer); pagePose(body)
const fig = snapshot(body)
const block = draft.trousers(trouserTape(new Mould(fig), new Legs(fig), new Legs(fig, LEG_PADDING), JSON.parse(readFileSync('src/library/blocks/bodice.json', 'utf8')).waistY)); writeFileSync('src/library/blocks/trousers.json', JSON.stringify(block) + '\n'); console.log(block.measurements)
