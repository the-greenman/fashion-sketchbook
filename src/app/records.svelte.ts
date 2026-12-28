import type { Card } from '../adapters/srs/card.ts'
import type { SrsStore } from '../adapters/srs/store.ts'

const date = (t: string) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), said = (s: string) => s.replaceAll('_', ' ').replaceAll('-', ' ')
/** The card of a record in the drawer: the one behind the sheet in front of you, until you tap a name on it. Only looks. */
export class Records {
  card = $state.raw<Card>(); /** how many records there are, and what SRS finds wrong */ tally = $state.raw({ records: 0, faults: 0 }); busy = $state(false); wrong = $state('')
  private store?: SrsStore; private turn = 0; private at = ''; private past = $state.raw<string[]>([])
  /** `level` hands over the notebook as SRS has it, with every change in it. */
  constructor(private level: () => Promise<SrsStore>) {}
  /** Show the card of a thing. If it is the thing shown last, the card you had gone on to stays, as it is written now. */
  async show(type: string, key: string) {
    const mine = ++this.turn, at = `${type} ${key}`; this.busy = true
    try {
      const s = await this.level(); if (mine !== this.turn) return; this.store = s; this.wrong = ''; this.tally = { records: s.count, faults: s.faults().length }
      const same = at === this.at && this.card && s.card(this.card.id); if (!same) this.past = []; this.at = at; this.card = same || s.card(type, key)
    } catch (e) { if (mine === this.turn) { this.card = undefined; this.wrong = `The records could not be read. The notebook itself is safe. (${e instanceof Error ? e.message : e})` } } finally { if (mine === this.turn) this.busy = false }
  }
  /** Go on to a record that is named on this one. */
  pick(id: string) { const c = this.store?.card(id); if (!c || !this.card) return; this.past = [...this.past, this.card.id]; this.card = c }
  get before() { return this.past.length > 0 }
  back() { const id = this.past.at(-1); if (!id) return; this.past = this.past.slice(0, -1); this.card = this.store?.card(id) ?? this.card }
  /** the lines of the card, in words */
  get rows(): { name: string; says?: string; text?: string; links?: { id: string; name: string }[] }[] {
    const c = this.card; if (!c) return []; const by = new Map<string, { id: string; name: string }[]>(), add = (k: string, l: { id: string; name: string }) => by.set(k, [...(by.get(k) ?? []), l])
    for (const j of c.joined) add(said(j.how), j.to); const out = [...by].map(([name, links]) => ({ name, links })); by.clear()
    for (const j of c.joins) add(`${said(j.how)} this`, j.from); for (const n of c.named) add(`${said(n.field)} of`, n.by)
    return [{ name: 'made', text: `${c.by === 'assistant' ? 'Assistant' : 'You'}, ${date(c.made)}` }, ...(date(c.changed) !== date(c.made) ? [{ name: 'changed', text: date(c.changed) }] : []), ...(c.lies.length ? [{ name: 'lies in', text: c.lies.join(', ') }] : []), ...out, ...c.fields.filter((f) => f.name !== 'name' && f.name !== 'key').map((f) => ({ ...f, name: said(f.name) })), ...[...by].map(([name, links]) => ({ name, links }))]
  }
}
