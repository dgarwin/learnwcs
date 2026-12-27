// openapi.json, generated from the shared zod schemas so it can't drift.
import { z } from 'zod'
import { API_ROUTES, ApiError } from '@8bit/shared'

export function openapi() {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const r of API_ROUTES) {
    const path = r.path.replace(/:(\w+)/g, '{$1}')
    const params = [...r.path.matchAll(/:(\w+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }))
    paths[path] ??= {}
    paths[path][r.method.toLowerCase()] = {
      operationId: `${r.method.toLowerCase()}${r.path.replace(/[/:](\w)/g, (_, ch: string) => ch.toUpperCase()).replace(/[^A-Za-z]/g, '')}`,
      ...(params.length ? { parameters: params } : {}),
      ...(r.auth ? { security: [{ firebase: [] }] } : {}),
      ...('req' in r ? { requestBody: { required: true, content: { 'application/json': { schema: z.toJSONSchema(r.req, { io: 'input', unrepresentable: 'any' }) } } } } : {}),
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: z.toJSONSchema(r.res, { unrepresentable: 'any' }) } } },
        default: { description: 'Error', content: { 'application/json': { schema: z.toJSONSchema(ApiError) } } },
      },
    }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'WCS Trainer api', version: '0.1.0' },
    components: { securitySchemes: { firebase: { type: 'http', scheme: 'bearer', bearerFormat: 'Firebase ID token' } } },
    paths,
  }
}
