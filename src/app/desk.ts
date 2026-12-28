import type { Answer, Desk, Tool } from '../adapters/mcp.ts'
import { frontOf } from '../core/edge.ts'
import { forms } from '../core/command.ts'
import { garment, outline } from '../core/reading.ts'
import type { Table } from './table.svelte.ts'

/** What an assistant is told before anything else. */
const SAYS = `This is a fashion sketchbook, open in a person's browser. You work on their notebook while they watch.
Start with read_notebook. It lists the outfits and the garments by id. read_garment gives one garment in full: its pins, and the pieces its pattern is cut into.
An outfit is a sketch on paper. A garment is traced from it, and its pattern is cut from a tracing. Only a garment with a pattern can be worn, dyed piece by piece, or given sleeves.
Lengths are metres on the body: x from the middle (as seen from the side named), y up from the floor. The figure is about 1.75 tall.
Change only what you were asked to change. Every change you make is seen at once and the person can take it back with Undo. You cannot draw, and a sketch is never changed.
Nothing is told to you when the person changes something: call changes with the last revision you saw. A refusal says why in plain words: read it before trying again.`

const text = (v: unknown): Answer => ({ text: JSON.stringify(v) })
const form = (properties: Record<string, object>, required: string[] = []) => ({ type: 'object', additionalProperties: false, properties, required })
const READS: Tool[] = [
  { name: 'read_notebook', description: 'Everything in the notebook, briefly: outfits, garments, what is worn, the cloths and prints there are, and the revision. Start here.', inputSchema: form({}) },
  { name: 'read_garment', description: 'One garment in full: what it is made of, its tracings and its pattern with their pins, and each piece of the pattern with its key.', inputSchema: form({ garment: { type: 'string', description: 'the id of the garment' } }, ['garment']) },
  { name: 'changes', description: 'What has changed in the notebook, and who changed it: you or the person. Nothing is told to you unasked.', inputSchema: form({ since: { type: 'number', description: 'the last revision you saw; left out, the last twenty changes' } }) },
  { name: 'look', description: 'A small picture. outfit: a sketch, by the id of the outfit. tracing: a garment’s newest tracing. pieces: the flat pieces of its pattern. screen: what the person has in front of them now.', inputSchema: form({ at: { type: 'string', enum: ['outfit', 'tracing', 'pieces', 'screen'], description: 'what to look at' }, id: { type: 'string', description: 'the id of the outfit or garment; not needed for the screen' } }, ['at']) },
]

/** The notebook on the table, as an assistant may read it and change it. Every change goes the way the screen's own do. */
export function deskOf(t: Table): Desk {
  const no = (why: string): never => { throw new Error(why) }, one = (id: unknown) => t.garments.find((g) => g.id === id) ?? no(`There is no garment ${String(id)}. read_notebook lists them.`)
  return {
    name: 'Fashion sketchbook', version: '1', says: SAYS, tools: () => [...READS, ...forms()],
    call(name, x) {
      if (name === 'read_notebook') return text({ revision: t.revision, ...outline(t.book) })
      if (name === 'read_garment') return text({ revision: t.revision, ...garment(t.book, one(x.garment).id, t.world) })
      if (name === 'changes') return text({ revision: t.revision, changes: typeof x.since === 'number' ? t.log.filter((e) => e.revision > (x.since as number)) : t.log.slice(-20) })
      if (name === 'look') {
        if (x.at === 'screen') return { text: `What is in front of the person: ${t.here === 'f' ? 'the figure, dressed' : 'a sheet'}.`, picture: t.seen() }
        if (x.at === 'outfit') { const s = t.sheets.find((s) => s.id === x.id) ?? no(`There is no outfit ${String(x.id)}.`); return { text: `${s.name}, as sketched.`, picture: t.thumb({ ink: s.ink, pose: s.pose }) } }
        const g = one(x.id)
        if (x.at === 'tracing') { const tr = g.tries.at(-1)!; return { text: `${g.name}, its newest tracing, from the front.`, picture: t.thumb({ ink: tr.ink.front, edge: frontOf(tr.edge), dye: g.made.colour }) } }
        if (x.at === 'pieces') { const laid = (g.cut && t.cutUp(g)) || no(`${g.name} has no pattern. Cut one first.`); return { text: `${g.name}, the pieces of its pattern laid flat: ${laid.pieces.map((p) => p.name).join(', ')}.`, picture: t.thumb({ laid, dye: g.made.colour, paper: '#f4f3ee' }) } }
        return no('Look at one of outfit, tracing, pieces, screen.')
      }
      const before = t.revision; t.run({ do: name, ...x }, 'assistant')
      return text({ done: t.revision > before, revision: t.revision, ...(t.revision === before && { note: 'It was already so.' }) })
    },
  }
}
