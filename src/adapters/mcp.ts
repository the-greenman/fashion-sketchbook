/**
 * The one outside thing here is MCP, the way an assistant talks to a tool: JSON-RPC messages, protocol 2025-06-18.
 * `mcp` answers them for a desk: one message in, the reply out, or nothing for a message that wants no reply.
 * It keeps nothing between messages, so a page that was closed and opened again answers as before.
 */
export interface Tool { name: string; description: string; inputSchema: object }
/** What a call comes back with: words, and maybe a picture as a data URL. `failed` says the thing asked for was not done; the words say why. */
export interface Answer { text: string; picture?: string; failed?: true }
/** What an assistant is shown and may ask for. `call` may throw: that is an answer too, and is told as one. */
export interface Desk { name: string; version: string; /** what an assistant is told first */ says: string; tools(): Tool[]; call(name: string, input: Record<string, unknown>): Answer }

const VERSION = '2025-06-18'
export function mcp(desk: Desk): { handle(text: string): string | undefined } {
  const reply = (id: unknown, more: object) => JSON.stringify({ jsonrpc: '2.0', id, ...more }), wrong = (id: unknown, code: number, message: string) => reply(id, { error: { code, message } })
  return { handle(text) {
    let m: { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: { name?: unknown; arguments?: unknown } }
    try { m = JSON.parse(text) } catch { return wrong(null, -32700, 'Parse error') }
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return wrong(null, -32600, 'Invalid Request')
    if (m.id === undefined) return undefined // a notification: nothing to answer
    const id = m.id
    if (m.method === 'initialize') return reply(id, { result: { protocolVersion: VERSION, capabilities: { tools: {} }, serverInfo: { name: desk.name, version: desk.version }, instructions: desk.says } })
    if (m.method === 'ping') return reply(id, { result: {} })
    if (m.method === 'tools/list') return reply(id, { result: { tools: desk.tools() } })
    if (m.method !== 'tools/call') return wrong(id, -32601, `Method not found: ${m.method}`)
    const name = m.params?.name, input = m.params?.arguments ?? {}
    if (typeof name !== 'string' || typeof input !== 'object' || input === null || Array.isArray(input)) return wrong(id, -32602, 'tools/call needs a name, and arguments as an object')
    if (!desk.tools().some((t) => t.name === name)) return wrong(id, -32602, `Unknown tool: ${name}`)
    let a: Answer; try { a = desk.call(name, input as Record<string, unknown>) } catch (e) { a = { text: e instanceof Error ? e.message : 'That did not work.', failed: true } }
    const [, mime, data] = a.picture?.match(/^data:(image\/[a-z]+);base64,(.+)$/) ?? []
    return reply(id, { result: { content: [{ type: 'text', text: a.text }, ...(data ? [{ type: 'image', data, mimeType: mime }] : [])], ...(a.failed && { isError: true }) } })
  } }
}
