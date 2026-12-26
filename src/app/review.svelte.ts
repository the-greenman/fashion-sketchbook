export type Say = 'agree' | 'change'
/** What somebody made of the guide. Kept in this browser until they copy it out. */
export class Review {
  marks = $state<Record<string, { say: Say; note: string }>>({})
  top = $state('mat')
  constructor() { try { const v = JSON.parse(localStorage.getItem('guide-review') ?? '{}'); this.marks = v.marks ?? {}; this.top = v.top ?? 'mat' } catch { /* nothing kept, or nowhere to keep it */ } }
  set(id: string, say: Say) { if (this.marks[id]?.say === say) delete this.marks[id]; else this.marks[id] = { say, note: this.marks[id]?.note ?? '' }; this.keep() }
  note(id: string, note: string) { this.marks[id].note = note; this.keep() }
  rest(ids: string[]) { for (const id of ids) this.marks[id] ??= { say: 'agree', note: '' }; this.keep() }
  keep() { try { localStorage.setItem('guide-review', JSON.stringify({ marks: this.marks, top: this.top })) } catch { /* private window */ } }
  /** The review as a message, ready to send. */
  text(ids: string[], top: string) {
    const of = (say?: Say) => ids.filter((id) => this.marks[id]?.say === say)
    return [`Style guide review`, `Worktop: ${top}`, `Agree: ${of('agree').join(', ') || 'none'}`, ...of('change').map((id) => `Change ${id}: ${this.marks[id].note || '(no note)'}`), `Not looked at: ${of().join(', ') || 'none'}`].join('\n')
  }
}
