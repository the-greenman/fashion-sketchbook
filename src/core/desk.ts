import { forms } from './command.ts'
import { told, type Focus } from './focus.ts'
import type { Garment } from './book.ts'
import type { Fitting } from './hang.ts'
import { fitting, garment, outline, print } from './reading.ts'
import type { Session } from './session.ts'

/**
 * What an assistant is shown and may ask for: the notebook's own tools, as plain data. This list is the notebook's outward promise;
 * `docs/assistant-tools.json` is a copy of it that a test keeps true, so a change to it is always seen.
 */
export interface Tool { name: string; description: string; inputSchema: object }
/** What a call comes back with: words, and maybe a picture as a data URL. `failed` says the thing asked for was not done; the words say why. */
export interface Answer { text: string; picture?: string; failed?: true }
/** `call` may throw: that is an answer too, and is told as one. */
export interface Desk { name: string; version: string; /** what an assistant is told first */ says: string; tools(): Tool[]; call(name: string, input: Record<string, unknown>): Answer }
/** Pictures need a screen, so whoever has one hands them in. */
export interface Eyes { tool: Tool; look(input: Record<string, unknown>): Answer }

export const SAYS = `This is a fashion sketchbook, open in a person's browser. You work on their notebook while they watch.
Start with read_notebook. It lists the outfits and the garments by id. read_garment gives one garment in full: its pins, and the pieces its pattern is cut into.
An outfit is a sketch on paper. A garment is traced from it, and its pattern is cut from a tracing. Only a garment with a pattern can be worn, dyed piece by piece, or given sleeves.
Lengths are metres on the body: x from the middle (as seen from the side named), y up from the floor. The figure is about 1.75 tall.
Change only what you were asked to change. Every change you make is seen at once and the person can take it back with Undo. You cannot draw, and a sketch is never changed.
Nothing is told to you when the person changes something: call changes with the last revision you saw. A refusal says why in plain words: read it before trying again.
People lay notes on things: what they are after (aim), a question, something decided. Before you say or do anything about an outfit or a garment, read the notes on it and on its outfit, and say which of their words you went by. Your own words go in a note, with write_note or answer_note, and carry your name. When you have designed something and not only carried out a word, lay one short note on it: what was wanted, and why you made it so. To point at a pin or a piece, lay a note on it.`

const text = (v: unknown): Answer => ({ text: JSON.stringify(v) })
const form = (properties: Record<string, object>, required: string[] = []) => ({ type: 'object', additionalProperties: false, properties, required })
const READS: Tool[] = [
  { name: 'read_notebook', description: 'Everything in the notebook, briefly: outfits with the notes on them, garments, what is worn, the cloths and prints there are, and the revision. Start here.', inputSchema: form({}) },
  { name: 'read_garment', description: 'One garment in full: the notes on it, what it is made of, its tracings and its pattern with their pins, and each piece of the pattern with its key.', inputSchema: form({ garment: { type: 'string', description: 'the id of the garment' } }, ['garment']) },
  { name: 'read_print', description: 'How one print is drawn: its size and its marks, in the form new_print takes. Read one or two before you make one.', inputSchema: form({ print: { type: 'string', description: 'the id of the print' } }, ['print']) },
  { name: 'changes', description: 'What has changed in the notebook, and who changed it: you or the person. Nothing is told to you unasked.', inputSchema: form({ since: { type: 'number', description: 'the last revision you saw; left out, the last twenty changes' } }) },
]

/** Offered where there is a figure to hang cloth on. */
const FITTING: Tool = { name: 'try_on', description: 'How a garment hangs on the figure, measured with a tape: what stands out in words, then at each height the body, the cloth as cut and the cloth as hung; where each piece is pulled; how the hem hangs; and seams whose two edges differ. Call it before you say whether something will work, and after you changed a pattern. It changes nothing and takes a second or two.', inputSchema: form({ garment: { type: 'string', description: 'the id of the garment. It must have a pattern' } }, ['garment']) }
const TRIES = '\nBefore you say whether a garment will work, call try_on, and say which of its numbers you went by. What it notices is not always a fault: read what the person is after first. It cannot tell how a garment looks.'

/** Offered where there is a screen, since only a screen knows what is in front of a person. */
const LOOKING: Tool = { name: 'looking_at', description: 'What the person has in front of them: which sheet, which side of it, and the pin, piece, seam or placed print they have chosen, under the names a command takes. Call this first when they say this, here or it. Nothing chosen: ask, or take them to mean the whole sheet.', inputSchema: form({}) }
const POINTS = '\nWhen the person says this, here or it, call looking_at: it tells which sheet is in front of them and what they have chosen on it. When they ask what you think, answer in words, or with a note on the pin or piece you mean, and change nothing else.'

/** A session's desk: the reads, every command, what is in front of the person if there is a screen, and a look if there are eyes. `run` is how a command is done: the session's own way, or the screen's, which also redraws. */
export function deskOf(s: Session<unknown>, { eyes, focus, tryOn, run = (c, by) => s.run(c, by) }: { eyes?: Eyes; /** hang a garment that has a pattern, and measure it */ tryOn?: (g: Garment<unknown>) => Fitting; /** what the person is at now */ focus?: () => Focus; run?: Session<unknown>['run'] } = {}): Desk {
  return {
    name: 'Fashion sketchbook', version: '1', says: SAYS + (focus ? POINTS : '') + (tryOn ? TRIES : ''), tools: () => [...READS, ...(focus ? [LOOKING] : []), ...(tryOn ? [FITTING] : []), ...(eyes ? [eyes.tool] : []), ...forms()],
    call(name, x) {
      if (name === 'read_notebook') return text({ revision: s.revision, ...outline(s.book) })
      if (name === 'read_garment') { const g = garment(s.book, String(x.garment), s.world); if (!g) throw new Error(`There is no garment ${String(x.garment)}. read_notebook lists them.`); return text({ revision: s.revision, ...g }) }
      if (name === 'read_print') { const p = print(s.book, String(x.print)); if (!p) throw new Error(`There is no print ${String(x.print)}. read_notebook lists them.`); return text({ revision: s.revision, ...p }) }
      if (name === 'changes') return text({ revision: s.revision, changes: s.since(typeof x.since === 'number' ? x.since : undefined) })
      if (focus && name === LOOKING.name) return text({ revision: s.revision, ...told(s.book, focus(), s.world) })
      if (tryOn && name === FITTING.name) { const g = s.book.garments.find((q) => q.id === x.garment); if (!g) throw new Error(`There is no garment ${String(x.garment)}. read_notebook lists them.`); if (!g.cut) throw new Error(`${g.name} has no pattern. Cut one first.`); return text({ revision: s.revision, garment: g.id, name: g.name, ...fitting(tryOn(g)) }) }
      if (eyes && name === eyes.tool.name) return eyes.look(x)
      const done = run({ do: name, ...x }, 'assistant'); return text({ done, revision: s.revision, ...(!done && { note: 'It was already so.' }) })
    },
  }
}
