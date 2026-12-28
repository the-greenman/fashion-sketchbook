import type { Eyes } from '../core/desk.ts'
import { frontOf } from '../core/edge.ts'
import type { Table } from './table.svelte.ts'

/** The pictures an assistant may ask for. They need the screen's canvases, so they are made here and handed to the core's desk. */
export function eyesOf(t: Table): Eyes {
  const no = (why: string): never => { throw new Error(why) }, one = (id: unknown) => t.garments.find((g) => g.id === id) ?? no(`There is no garment ${String(id)}. read_notebook lists them.`)
  return {
    tool: { name: 'look', description: 'A small picture. outfit: a sketch, by the id of the outfit. tracing: a garment’s newest tracing. pieces: the flat pieces of its pattern. screen: what the person has in front of them now.', inputSchema: { type: 'object', additionalProperties: false, properties: { at: { type: 'string', enum: ['outfit', 'tracing', 'pieces', 'screen'], description: 'what to look at' }, id: { type: 'string', description: 'the id of the outfit or garment; not needed for the screen' } }, required: ['at'] } },
    look(x) {
      if (x.at === 'screen') return { text: `What is in front of the person: ${t.place === 'figure' ? 'the figure, dressed' : 'a sheet'}.`, picture: t.seen() }
      if (x.at === 'outfit') { const o = t.book.outfits.find((o) => o.id === x.id) ?? no(`There is no outfit ${String(x.id)}.`), s = t.sheets.find((s) => s.id === o.sheets[0]) ?? no(`${o.name} has no sketch. It is dressed from garments of other outfits.`); return { text: `${o.name}, as sketched.`, picture: t.thumb({ ink: s.ink, pose: s.pose }) } }
      const g = one(x.id)
      if (x.at === 'tracing') { const tr = g.tries.at(-1)!; return { text: `${g.name}, its newest tracing, from the front.`, picture: t.thumb({ ink: tr.ink.front, edge: frontOf(tr.edge), dye: g.made.colour }) } }
      if (x.at === 'pieces') { const laid = (g.cut && t.cutUp(g)) || no(`${g.name} has no pattern. Cut one first.`); return { text: `${g.name}, the pieces of its pattern laid flat: ${laid.pieces.map((p) => p.name).join(', ')}.`, picture: t.thumb({ laid, dye: g.made.colour, paper: '#f4f3ee' }) } }
      return no('Look at one of outfit, tracing, pieces, screen.')
    },
  }
}
