import { expect, test } from 'vitest'
import { mcp } from '../src/adapters/mcp.ts'
import type { Desk } from '../src/core/desk.ts'

const asked: unknown[] = []
const DESK: Desk = { name: 'test desk', version: '1', says: 'Start by reading.', tools: () => [{ name: 'read', description: 'Read it.', inputSchema: { type: 'object' } }, { name: 'look', description: 'See it.', inputSchema: { type: 'object' } }, { name: 'burn', description: 'Burn it.', inputSchema: { type: 'object' } }],
  call: (name, input) => { asked.push([name, input]); if (name === 'burn') throw new Error('Nothing here burns.'); return name === 'look' ? { text: 'A picture.', picture: 'data:image/png;base64,AAAA' } : { text: 'Read.' } } }
const say = (m: object) => { const out = mcp(DESK).handle(JSON.stringify(m)); return out === undefined ? undefined : JSON.parse(out) }

test('an assistant is told who it talks to and what there is, and a message that wants no reply gets none', () => {
  const hello = say({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'c', version: '1' } } })
  expect(hello).toEqual({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'test desk', version: '1' }, instructions: 'Start by reading.' } })
  expect(say({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeUndefined(); expect(say({ jsonrpc: '2.0', id: 'p', method: 'ping' })).toEqual({ jsonrpc: '2.0', id: 'p', result: {} })
  expect(say({ jsonrpc: '2.0', id: 2, method: 'tools/list' }).result.tools.map((t: { name: string }) => t.name)).toEqual(['read', 'look', 'burn'])
})
test('a call comes back as words, with a picture if there is one, and a refusal is an answer the assistant can read', () => {
  const call = (name: unknown, args?: unknown) => say({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } })
  expect(call('read', { a: 1 }).result).toEqual({ content: [{ type: 'text', text: 'Read.' }] }); expect(asked.at(-1)).toEqual(['read', { a: 1 }]); expect(call('read').result.content[0].text).toBe('Read.') // with no page reload in between, and with none before it: nothing is kept
  expect(call('look').result.content).toEqual([{ type: 'text', text: 'A picture.' }, { type: 'image', data: 'AAAA', mimeType: 'image/png' }])
  expect(call('burn').result).toEqual({ content: [{ type: 'text', text: 'Nothing here burns.' }], isError: true })
  expect(call('melt').error).toEqual({ code: -32602, message: 'Unknown tool: melt' }); expect(call(3).error.code).toBe(-32602); expect(call('read', [1]).error.code).toBe(-32602)
})
test('what is not a message is refused as the protocol says', () => {
  const raw = (t: string) => JSON.parse(mcp(DESK).handle(t)!)
  expect(raw('{').error.code).toBe(-32700); expect(raw('[]').error.code).toBe(-32600); expect(raw('{"jsonrpc":"1.0","id":1,"method":"ping"}').error.code).toBe(-32600); expect(raw('{"jsonrpc":"2.0","id":1,"method":"resources/list"}').error).toEqual({ code: -32601, message: 'Method not found: resources/list' })
})
