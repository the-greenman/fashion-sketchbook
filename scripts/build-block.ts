// Drafts src/library/blocks/bodice.json for the figure in public/body.glb, with the app's own drafting (src/core/tape.ts measures, src/adapters/draft-freesewing.ts drafts). Run again when the figure changes.
// usage: node scripts/draft.mjs scripts/build-block.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { draft } from '../src/adapters/draft-freesewing.ts'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { Mould } from '../src/core/mould.ts'
import { bodiceTape } from '../src/core/tape.ts'

const file = readFileSync('public/body.glb'), body = await parseBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer); pagePose(body)
const block = draft.bodice(bodiceTape(new Mould(snapshot(body)))); writeFileSync('src/library/blocks/bodice.json', JSON.stringify(block) + '\n'); console.log(block.measurements)
