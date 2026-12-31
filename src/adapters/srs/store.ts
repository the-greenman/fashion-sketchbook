import type { SrsRepository } from '../../../vendor/srs-bindings/srs_bindings.js'
import type { SavedBook } from '../../core/book.ts'
import type { BookStore } from '../../core/store.ts'
import { cardOf, type Card } from './card.ts'
import type { Handed } from '../../core/finished.ts'
import { along, book, contents, HANDED, records, type Rec, type Type, type Values } from './shape.ts'

/** The SRS engine, already started. Whoever has it hands it in: a page fetches it, a test reads it from the disk. */
export type Engine = Pick<typeof SrsRepository, 'create' | 'load_tree' | 'load_archive'>
/** Where a repository's files lie. `write` does all of it or nothing. */
export interface Files {
  /** every file but the pictures, by its path, and the paths of the pictures */
  open(): Promise<{ files: Record<string, Uint8Array>; pictures: string[] }>
  read(path: string): Promise<Uint8Array | undefined>
  write(put: Record<string, Uint8Array>, drop: string[]): Promise<void>
}
/** A picture's file: the engine is not given these when a notebook is opened, or it would hold every drawing in memory. */
export const isPicture = (path: string) => /^source-documents\/.*\.(png|jpg)$/.test(path)
/** What the engine makes again by itself. */
const passing = (path: string) => path.startsWith('.srs/cache/')

export interface SrsStore extends BookStore { /** `handed` comes along when a notebook is to be given to others */ save(book: SavedBook, handed?: Handed): Promise<void>; /** what the notebook is called in the repository */ readonly title: string; /** the whole notebook as one `.srs` file, drawings and all, and with what a reader without the sketchbook needs: the finished pieces and what is used of the library */ archive(handed?: Handed, /** the pictures it names */ pictures?: ReadonlyMap<string, Blob>): Promise<Uint8Array>; /** what SRS finds wrong with it: nothing, if all is well */ faults(): string[]; /** how many records there are */ readonly count: number; /** a record to look at, by its id, or by its type and the notebook’s own id for it */ card(id: string): Card | undefined; card(type: string, key: string): Card | undefined }

const plain = (x: unknown): any => (x instanceof Map ? Object.fromEntries([...x].map(([k, v]) => [k, plain(v)])) : Array.isArray(x) ? x.map(plain) : x)
const same = (a?: Uint8Array, b?: Uint8Array) => !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i])
const newer = (a: string, b: string) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > (y[i] ?? 0) }
const J = JSON.stringify, OURS = 'org.greenman.sketchbook'
/** values as text, the same whatever order their names come in */
const textOf = (v: unknown) => J(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))
/** told to any assistant that opens the repository, whatever tool it comes with */
const GUIDE = 'A fashion sketchbook. The notebook record lists what there is, in order. Each outfit is a container: its sketches, the garments traced from them with their tracings and patterns, and what else its figure wears. A garment is one record, however many outfits wear it. Notes lie under what they are about: read those of the kind aim before saying anything about the work. Lengths are metres on the body. Drawings are attached pictures. Cloths, prints, kinds and sleeves are named by their id in the sketchbook’s own library, and a print may also be a print record here, by its key. Those a notebook uses are also here as library-part records. A piece-picture is what is drawn on one of them. A cut-piece is a finished piece of a pattern, with its outline, its edges and what each is sewn to: with those a pattern can be drawn at full size and sewn without the sketchbook.'
/** the fields that name a picture’s file */
const PICTURES = ['ink', 'lines', 'front', 'back', 'piece_picture', 'figure_lines', 'photo']
const filesOf = (v: Values) => [...PICTURES.flatMap((k) => (typeof v[k] === 'string' ? [v[k] as string] : [])), ...((v.paint as { ink: string }[] | undefined) ?? []).map((p) => p.ink)]

/** A notebook kept as an SRS repository: one record for each sketch, tracing, pattern, garment and outfit, and a container for each outfit. Only what changed is written. */
export async function srsStore(engine: Engine, types: string, files: Files, /** what the notebook is called now */ called?: () => string): Promise<SrsStore> {
  const kept = await files.open(), pictures = new Set(kept.pictures), fresh = !Object.keys(kept.files).length, you = J({ kind: 'human', id: 'you' }), assistant = J({ kind: 'ai', id: 'assistant' })
  let repo = fresh ? engine.create(J({ namespace: 'org.greenman.sketchbook.notebook', title: 'Notebook' })) : engine.load_tree(kept.files)
  if (fresh) { repo.install_package_bundle(types, '{}'); repo.set_ai_guidance(J({ summary: GUIDE })) }
  // a notebook kept before the types it has now: the newer ones are put in. One from a newer sketchbook is left as it is
  if (!fresh) { const mine = JSON.parse(types) as { packageId: string; packageVersion: string }, has = plain(repo.list_packages()).find((p: { id: string }) => p.id === mine.packageId); if (has && newer(mine.packageVersion, has.version)) { repo.upgrade_package_bundle(types, '{}'); repo.set_ai_guidance(J({ summary: GUIDE })) } }
  repo.set_actor(you)
  const typeId = new Map<string, string>(plain(repo.list_types('{}')).filter((t: { namespace: string }) => t.namespace === OURS).map((t: { name: string; id: string }) => [t.name, t.id]))
  /** what is on the disk now, so that only what differs is written */
  let disk = kept.files
  /** each record as it was last written: its id, and its values as text */
  const known = new Map<string, { id: string; text: string }>(), name = (type: Type, key: string) => `${type} ${key}`
  /** a picture's own name, which is what the book calls it, to the id and the path of its file, and back */
  const inks = new Map<string, { id: string; path: string }>(), inkOf = new Map<string, string>()
  const ink = (id: string, x: { id: string; path: string }) => { inks.set(id, x); inkOf.set(x.id, id) }
  /** the container of each outfit, by the outfit’s key, with what lies in it as text */
  const cut = (pattern: string) => [...known.keys()].flatMap((n) => (n.startsWith(`cut-piece ${pattern}/`) && (staying?.has(n) ?? true) ? [n.slice('cut-piece '.length)] : [])).sort(), lying = (b: SavedBook, o: SavedBook['outfits'][number]) => J(contents(b, o, cut))
  /** the book as it was last read or saved */
  let last: SavedBook | undefined, staying: Set<string> | undefined
  const boxes = new Map<string, { id: string; title: string; lies: string }>()

  // read from the notes beside the pictures: the engine lists only the pictures it holds
  for (const [p, bytes] of Object.entries(kept.files)) if (/^source-documents\/.*\.(png|jpg)\.meta\.json$/.test(p)) { const e = JSON.parse(new TextDecoder().decode(bytes)); ink(e.title, { id: e.documentId, path: p.replace('.meta.json', '') }) }
  // only records of our own types are ours to change or delete: whatever another SRS tool has put here stays as it is
  const found = new Map<string, { type: Type; values: Values; ai: boolean }>(plain(repo.list_records('{}')).filter((r: any) => r.record.typeNamespace === OURS).map(({ instanceId, record }: any) => [instanceId, { type: record.typeName, values: record.fieldValues, ai: record.createdBy?.kind === 'ai' }]))

  const top = [...found.values()].find((r) => r.type === 'notebook'), ais = new WeakSet([...found.values()].filter((r) => r.ai).map((r) => r.values))
  /** what came from what: the relation between two of our records, by their names */
  const ties = new Map<string, string>()

  const write = async () => {
    const now: Record<string, Uint8Array> = Object.fromEntries(Object.entries(plain(repo.export_tree()) as Record<string, Uint8Array>).filter(([p]) => !passing(p))), put: Record<string, Uint8Array> = {}
    for (const [p, b] of Object.entries(now)) if (isPicture(p) ? !pictures.has(p) : !same(disk[p], b)) put[p] = b
    const live = new Set([...inks.values()].map((x) => x.path)), drop = [...Object.keys(disk).filter((p) => !(p in now)), ...[...pictures].filter((p) => !live.has(p))]
    if (Object.keys(put).length || drop.length) await files.write(put, drop)
    for (const p of Object.keys(put)) if (isPicture(p)) pictures.add(p); for (const p of drop) pictures.delete(p); disk = Object.fromEntries(Object.entries(now).filter(([p]) => !isPicture(p)))
    if (Object.keys(now).some(isPicture)) { const light = engine.load_tree(disk); repo.free(); repo = light; repo.set_actor(you) } // the pictures are on the disk now, and the engine lets go of them
  }

  const store: SrsStore = {
    get title() { return called?.() ?? String(top?.values.name ?? 'Notebook') },
    async load() {
      if (!top) return undefined
      const b = book(top.values, (id) => { const r = found.get(id); if (!r) throw new Error('This notebook is damaged: something in it is missing.'); return r.values }, (f) => inkOf.get(f) ?? '', (v) => ais.has(v), (type) => [...found.values()].filter((r) => r.type === type).map((r) => r.values))
      // what is there already is known by its values, so the next save writes only what changes
      for (const [id, r] of found) known.set(name(r.type, String(r.values.key ?? 'notebook')), { id, text: textOf(r.values) })
      const names = new Map([...known].map(([n, r]) => [r.id, n])); for (const r of plain(repo.list_relations('{}'))) { const a = names.get(r.sourceInstanceId), z = names.get(r.targetInstanceId); if (r.relationType === 'derived-from' && a && z) ties.set(`${a} < ${z}`, r.relationId) }
      const outfits = new Map([...found].filter(([, r]) => r.type === 'outfit').map(([id, r]) => [id, String(r.values.key)])); for (const c of plain(repo.list_containers('{}'))) { const key = outfits.get(plain(repo.get_container(c.containerId)).anchorInstanceId); if (key) boxes.set(key, { id: c.containerId, title: c.title, lies: '' }) }
      for (const o of b.outfits) { const c = boxes.get(o.id); if (c) c.lies = lying(b, o) }
      last = b; return b
    },
    async save(saved, h) {
      const b = JSON.parse(J(saved)) as SavedBook, own = records(b, store.title), all = h ? [...own, ...along(h)] : own, stay = new Set(all.map((r) => name(r.type, r.key)))
      // what was handed over before is left as it was then, for as long as its pattern is there: the same piece is the same record in the next file
      if (!h) for (const n of known.keys()) if (HANDED.some((t) => n.startsWith(`${t} `)) && (n.startsWith('library-part ') || stay.has(name('pattern', n.split(' ')[1].split('/').slice(0, 2).join('/'))))) stay.add(n)
      last = b; staying = stay
      const id = (type: Type, key: string) => { const r = known.get(name(type, key)); if (!r) throw new Error(`The ${type} ${key} is not in the notebook.`); return r.id }
      const links = { to: id, file: (i: string) => { const f = inks.get(i); if (!f) throw new Error('A drawing has not been kept yet.'); return f.id } }
      for (const r of all) {
        const n = name(r.type, r.key), values = r.values(links), text = textOf(values), was = known.get(n); if (was?.text === text) continue
        if (!was && r.ai) repo.set_actor(assistant)
        const at = was ? was.id : (plain(repo.create_record(typeId.get(r.type)!, 1, J({ fieldValues: values }))).instanceId as string); if (was) repo.update_record(at, J({ fieldValues: values })); known.set(n, { id: at, text }); if (!was && r.ai) repo.set_actor(you)
        const had = was ? filesOf(JSON.parse(was.text)) : [], has = filesOf(values); for (const d of has) if (!had.includes(d)) repo.link_attachment(J({ instanceId: at, documentId: d })); for (const d of had) if (!has.includes(d)) repo.unlink_attachment(J({ instanceId: at, documentId: d }))
      }
      const outfits = new Set(b.outfits.map((o) => o.id)); for (const [key, c] of boxes) if (!outfits.has(key)) { repo.delete_container(c.id); boxes.delete(key) }
      for (const o of b.outfits) {
        const lie = contents(b, o, cut).map((m) => ({ id: id(m.type, m.key), depth: m.depth })), lies = lying(b, o); let c = boxes.get(o.id)
        if (!c) { const made = plain(repo.create_container(J({ title: o.name, anchorInstanceId: lie[0].id, memberInstanceIds: [{ instanceId: lie[0].id }] }))); boxes.set(o.id, (c = { id: (made.container ?? made).containerId, title: o.name, lies: '' })) }
        if (c.title !== o.name) { repo.update_container(c.id, J({ title: o.name })); c.title = o.name }
        if (c.lies !== lies) {
          const ours = new Set([...known.values()].map((r) => r.id)), others = plain(repo.get_container_outline(c.id)).entries.map((e: { instanceId: string }) => e.instanceId).filter((i: string) => !ours.has(i)) // a note someone left here comes after what is ours
          repo.update_container(c.id, J({ memberInstanceIds: [{ instanceId: lie[0].id }] })); for (const [i, m] of lie.entries()) if (i) repo.add_container_member(c.id, m.id, i, m.depth); others.forEach((o: string, i: number) => repo.add_container_member(c.id, o, lie.length + i, 0)); c.lies = lies
        }
      }
      const come = new Map<string, Rec>(all.flatMap((r) => (r.from && stay.has(name(r.from.type, r.from.key)) ? [[`${name(r.type, r.key)} < ${name(r.from.type, r.from.key)}`, r] as const] : [])))
      for (const [t, relation] of ties) if (!come.has(t)) { repo.delete_relation(relation); ties.delete(t) }
      for (const [t, r] of come) if (!ties.has(t)) ties.set(t, plain(repo.create_relation(J({ relationType: 'derived-from', sourceInstanceId: id(r.type, r.key), targetInstanceId: id(r.from!.type, r.from!.key) }))).relationId)
      for (const n of [...known.keys()].reverse()) if (!stay.has(n)) { repo.delete_record(known.get(n)!.id, true); known.delete(n) }
      const used = new Set([...known.values()].flatMap((r) => filesOf(JSON.parse(r.text))))
      for (const [i, f] of inks) if (!used.has(f.id)) { repo.remove_attachment(J({ documentId: f.id })); inks.delete(i); inkOf.delete(f.id) }
      await write()
    },
    async getInk(i) { const f = inks.get(i), b = f && (await files.read(f.path)); return b && new Blob([b as Uint8Array<ArrayBuffer>], { type: f.path.endsWith('.jpg') ? 'image/jpeg' : 'image/png' }) },
    async putInk(i, png) {
      if (inks.has(i)) return
      const a = plain(repo.add_attachment(J(png.type === 'image/jpeg' ? { fileName: `${i}.jpg`, title: i, contentType: 'image/jpeg' } : { fileName: `${i}.png`, title: i, contentType: 'image/png' }), new Uint8Array(await png.arrayBuffer())))
      ink(i, { id: a.documentId, path: `source-documents/${a.contentPath}` }); await write()
    },
    async archive(h, drawn) {
      for (const [i, png] of drawn ?? []) await store.putInk(i, png)
      if (h && last) await store.save(last, h)
      const whole = { ...disk }; for (const p of pictures) { const b = await files.read(p); if (b) whole[p] = b }
      const r = engine.load_tree(whole); try { return r.export_archive() } finally { r.free() }
    },
    get count() { return plain(repo.list_records('{}')).length },
    card(a: string, key?: string) { const id = key === undefined ? a : known.get(name(a as Type, key))?.id; return id ? cardOf(repo, id, (t) => inkOf.has(t)) : undefined },
    faults: () => plain(repo.validate()).diagnostics.filter((d: { severity: string }) => d.severity === 'error').map((d: { path: string; message: string }) => `${d.path}: ${d.message}`),
  }
  return store
}

/** The files of a `.srs` file, as a notebook's repository lies on a disk. Refused in words if it is not one. Nothing in it has been believed yet: `opened` in the core reads what `load` gives. */
export function unpack(engine: Engine, bytes: Uint8Array): Record<string, Uint8Array> {
  let repo: SrsRepository; try { repo = engine.load_archive(bytes) } catch { throw new Error('This file could not be read. It has to be a .srs file.') }
  try {
    if (!plain(repo.list_records('{}')).some((r: any) => r.record.typeNamespace === OURS && r.record.typeName === 'notebook')) throw new Error('There is no sketchbook in this file. It belongs to something else that uses SRS.')
    return Object.fromEntries(Object.entries(plain(repo.export_tree()) as Record<string, Uint8Array>).filter(([p]) => !passing(p)))
  } finally { repo.free() }
}
