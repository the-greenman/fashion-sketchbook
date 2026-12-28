import type { SrsRepository } from '../../../vendor/srs-bindings/srs_bindings.js'

/** Another record, by the name on it. */
export interface Link { id: string; type: string; name: string }
/**
 * One record as it is written down, for a person to look at: nothing is worked out that SRS does not say.
 * It knows no type by name, so it shows any record of any repository.
 */
export interface Card {
  id: string; /** the sketchbook's own id for it, if it has one */ key?: string; type: string; name: string; /** what a record of this type is */ says: string; by: 'person' | 'assistant'; made: string; changed: string
  /** the containers it lies in */ lies: string[]
  /** what is written on it, in the order of its type: words, or other records */ fields: { name: string; says: string; text?: string; links?: Link[] }[]
  /** what it is joined to by a relation, and what is joined to it */ joined: { how: string; to: Link }[]; joins: { how: string; from: Link }[]
  /** the records that name it in one of their fields */ named: { field: string; by: Link }[]
}
type Repo = Pick<SrsRepository, 'list_records' | 'list_relations' | 'list_fields' | 'get_type' | 'containers_for_instance'>
type Any = any // what the engine gives is read as it comes

const plain = (x: unknown): Any => (x instanceof Map ? Object.fromEntries([...x].map(([k, v]) => [k, plain(v)])) : Array.isArray(x) ? x.map(plain) : x)
/** A value in words. A long list is only counted: a hundred points are not for reading. */
const words = (v: Any): string => typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : Array.isArray(v) ? (v.length > 6 || v.some((x) => x && typeof x === 'object') ? `${v.length}` : v.map(words).join(', ')) : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k.replaceAll('_', ' ')} ${words(x)}`).join(', ') : String(v)

/** The card of a record, or nothing if there is no such record. `file` says whether some words are the id of an attached picture. */
export function cardOf(repo: Repo, id: string, file: (text: string) => boolean = () => false): Card | undefined {
  const all = new Map<string, Any>(plain(repo.list_records('{}')).map((r: Any) => [r.instanceId, r])), me = all.get(id); if (!me) return undefined
  const link = (i: string): Link => { const r = all.get(i); return { id: i, type: r?.record.typeName ?? '', name: r?.displayLabel ?? i } }, r = me.record, type = plain(repo.get_type(r.typeId)), fields = new Map<string, Any>(plain(repo.list_fields('{}')).map((f: Any) => [f.id, f]))
  const points = new Set([...fields.values()].filter((f) => f.fieldType.datatype === 'ref' && f.fieldType.mode === 'reference').map((f) => f.name)), listed = (v: Any): string[] => (Array.isArray(v) ? v : [v])
  const relations = plain(repo.list_relations('{}')) as Any[]
  return {
    id, ...(typeof r.fieldValues.key === 'string' && { key: r.fieldValues.key }), type: r.typeName, name: me.displayLabel ?? r.typeName, says: type.description ?? '', by: r.createdBy?.kind === 'ai' ? 'assistant' : 'person', made: r.createdAt, changed: r.updatedAt, lies: plain(repo.containers_for_instance(id)).map((c: Any) => c.title),
    fields: type.fields.flatMap(({ fieldId }: Any) => { const f = fields.get(fieldId), v = f && r.fieldValues[f.name]; return v === undefined ? [] : [{ name: f.name, says: f.description ?? '', ...(points.has(f.name) ? { links: listed(v).map(link) } : { text: typeof v === 'string' && file(v) ? 'a picture' : words(v) }) }] }),
    joined: relations.filter((x) => x.sourceInstanceId === id).map((x) => ({ how: x.relationType, to: link(x.targetInstanceId) })), joins: relations.filter((x) => x.targetInstanceId === id).map((x) => ({ how: x.relationType, from: link(x.sourceInstanceId) })),
    named: [...all.values()].flatMap((o) => Object.entries(o.record.fieldValues).filter(([k, v]) => points.has(k) && listed(v).includes(id)).map(([field]) => ({ field, by: link(o.instanceId) }))),
  }
}
