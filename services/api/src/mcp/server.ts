// POST /mcp: a Model Context Protocol server (Streamable HTTP, stateless,
// JSON responses), so an AI assistant (Claude, or any MCP client) can read and
// add to your library, see your practice history and log practice.
//
// Sign-in is a personal key from Settings, sent as "Authorization: Bearer wcs_…"
// or, for clients that only take a URL, as ?key=wcs_… . Only the key's hash is
// stored. Each call acts as the key's owner, through the checks in tools.ts.
import { Hono } from 'hono'
import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import type { ApiKeyDoc } from '@8bit/shared'
import type { Env } from '../http.ts'
import type { Deps } from '../deps.ts'
import { hashKey, KEY_PREFIX } from '../routes/keys.ts'
import { TOOLS, ToolError, type ToolCtx } from './tools.ts'

export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']
const INSTRUCTIONS = `WCS Trainer is a West Coast Swing practice app. These tools act as one dancer: read their library (drills and collections), their practice history and how drills felt, add drills and collections, log practice, and find drills other dancers shared in Discover. Ids come from get_library and search_discover. When planning practice, favour drills that felt hard or haven't been done in a while, and keep sessions short (10 to 20 minutes).`

/** How often a key's "last used" is written: at most once an hour. */
const USED_EVERY_MS = 3_600_000

function unauthorized(c: Context<Env>, message: string) {
  c.header('WWW-Authenticate', 'Bearer realm="WCS Trainer", error="invalid_token"')
  return c.json({ jsonrpc: '2.0', id: null, error: { code: -32001, message } }, 401)
}

/** Finds the key's owner; the key is in the Authorization header or ?key=. */
export const requireKey = createMiddleware<Env>(async (c, next) => {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '')
  const key = m?.[1] ?? c.req.query('key') ?? ''
  if (!key.startsWith(KEY_PREFIX)) return unauthorized(c, 'send your WCS Trainer key (Settings › Connect an AI) as "Authorization: Bearer wcs_…"')
  const { db, now } = c.var.deps
  const ref = db.doc(`apiKeys/${hashKey(key)}`)
  const snap = await ref.get()
  if (!snap.exists) return unauthorized(c, 'that key is not valid, or was revoked')
  const k = snap.data() as ApiKeyDoc
  // The dancer is gone (deleted, or a guest whose data expired): the key goes too.
  if (!(await db.doc(`users/${k.uid}`).get()).exists) {
    await ref.delete().catch(() => {})
    return unauthorized(c, 'that key is not valid, or was revoked')
  }
  const at = now()
  if (!k.usedAt || at.getTime() - Date.parse(k.usedAt) > USED_EVERY_MS) await ref.update({ usedAt: at.toISOString() }).catch(() => {})
  c.set('uid', k.uid)
  await next()
})

interface RpcReq { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown }
type RpcRes = { jsonrpc: '2.0'; id: unknown; result?: unknown; error?: { code: number; message: string; data?: unknown } }

const ok = (id: unknown, result: unknown): RpcRes => ({ jsonrpc: '2.0', id, result })
const err = (id: unknown, code: number, message: string): RpcRes => ({ jsonrpc: '2.0', id, error: { code, message } })

function toolList() {
  return TOOLS.map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    inputSchema: t.inputSchema,
    annotations: { title: t.title, readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: t.readOnly, openWorldHint: false },
  }))
}

async function callTool(ctx: ToolCtx, params: unknown, log: Deps['log']) {
  const p = (params ?? {}) as { name?: unknown; arguments?: unknown }
  const tool = TOOLS.find((t) => t.name === p.name)
  if (!tool) return { error: err(null, -32602, `unknown tool: ${String(p.name)}`) }
  const text = (s: string, isError = false) => ({ content: [{ type: 'text', text: s }], ...(isError ? { isError: true } : {}) })
  const args = tool.args.safeParse(p.arguments ?? {})
  if (!args.success) return { result: text(`Invalid arguments: ${args.error.issues.map((i) => `${i.path.join('.') || 'arguments'}: ${i.message}`).join('; ')}`, true) }
  try {
    const out = await tool.run(ctx, args.data as never)
    return { result: { ...text(JSON.stringify(out, null, 2)), structuredContent: out } }
  } catch (e) {
    if (e instanceof ToolError) return { result: text(e.message, true) }
    log({ severity: 'ERROR', message: `mcp: ${tool.name} failed: ${e instanceof Error ? e.message : String(e)}`, stack: e instanceof Error ? e.stack : undefined })
    return { result: text('Something went wrong on our side. Please try again.', true) }
  }
}

async function handle(c: Context<Env>, msg: RpcReq): Promise<RpcRes | null> {
  const isRequest = msg.id !== undefined && msg.id !== null
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return isRequest ? err(msg.id, -32600, 'not a JSON-RPC 2.0 request') : null
  // Notifications (initialized, cancelled…) need no answer.
  if (!isRequest) return null
  const { db, now, log } = c.var.deps
  const ctx: ToolCtx = { db, uid: c.get('uid'), now }
  switch (msg.method) {
    case 'initialize': {
      const asked = (msg.params as { protocolVersion?: unknown } | undefined)?.protocolVersion
      const version = typeof asked === 'string' && PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0]
      return ok(msg.id, {
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'wcs-trainer', title: 'WCS Trainer', version: c.var.deps.version },
        instructions: INSTRUCTIONS,
      })
    }
    case 'ping':
      return ok(msg.id, {})
    case 'tools/list':
      return ok(msg.id, { tools: toolList() })
    case 'tools/call': {
      const r = await callTool(ctx, msg.params, log)
      return r.error ? { ...r.error, id: msg.id } : ok(msg.id, r.result)
    }
    case 'resources/list':
      return ok(msg.id, { resources: [] })
    case 'prompts/list':
      return ok(msg.id, { prompts: [] })
    default:
      return err(msg.id, -32601, `no method ${msg.method}`)
  }
}

export const mcpRoutes = new Hono<Env>()
  .post('/mcp', async (c) => {
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      return c.json(err(null, -32700, 'the body must be JSON'), 400)
    }
    const batch = Array.isArray(raw)
    const msgs = (batch ? raw : [raw]) as RpcReq[]
    if (msgs.length === 0 || msgs.length > 20) return c.json(err(null, -32600, 'send 1 to 20 messages'), 400)
    const out: RpcRes[] = []
    for (const m of msgs) {
      const r = await handle(c, m && typeof m === 'object' ? m : {})
      if (r) out.push(r)
    }
    if (out.length === 0) return c.body(null, 202)
    return c.json(batch ? out : out[0])
  })
  // No server-to-client stream, and no sessions to end.
  .on(['GET', 'DELETE'], '/mcp', (c) => {
    c.header('Allow', 'POST')
    return c.json(err(null, -32000, 'POST JSON-RPC messages to this URL'), 405)
  })
