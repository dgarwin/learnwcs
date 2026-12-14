// Starts what e2e/social.spec.ts needs for its two-phone tests: the Auth and
// Firestore emulators on their own ports (unless FIRESTORE_EMULATOR_HOST and
// FIREBASE_AUTH_EMULATOR_HOST already point at running ones), the web app
// built with VITE_DATA=firestore, and e2e/social/server.ts serving it with the
// real api. Ports come from PW_SOCIAL_PORT (default 4392) so parallel runs
// elsewhere on the machine don't collide.
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const PROJECT = 'demo-8bitwcs'

export interface Stack {
  web: string
  firestoreHost: string
  authHost: string
  stop(): Promise<void>
}

async function waitFor(url: string, ms: number, proc?: ChildProcess, log?: () => string) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    if (proc && proc.exitCode !== null) throw new Error(`process for ${url} exited (${proc.exitCode}):\n${log?.() ?? ''}`)
    try {
      await fetch(url)
      return
    } catch {
      await new Promise((r) => setTimeout(r, 300))
    }
  }
  throw new Error(`timed out waiting for ${url}:\n${log?.() ?? ''}`)
}

function run(cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv }) {
  const p = spawn(cmd, args, { cwd: opts.cwd ?? ROOT, env: { ...process.env, ...opts.env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  p.stdout?.on('data', (d) => { out = (out + d).slice(-8000) })
  p.stderr?.on('data', (d) => { out = (out + d).slice(-8000) })
  return { p, log: () => out }
}

function kill(p: ChildProcess) {
  if (p.exitCode !== null || p.pid === undefined) return Promise.resolve()
  return new Promise<void>((resolve) => {
    p.once('exit', () => resolve())
    try {
      process.kill(-p.pid!, 'SIGTERM')
    } catch {
      resolve()
    }
    setTimeout(() => {
      try { process.kill(-p.pid!, 'SIGKILL') } catch { /* gone */ }
      resolve()
    }, 10_000)
  })
}

export async function startStack(): Promise<Stack> {
  const base = Number(process.env.PW_SOCIAL_PORT ?? 4392)
  const dir = mkdtempSync(join(tmpdir(), 'social-e2e-'))
  const procs: ChildProcess[] = []

  let firestoreHost = process.env.FIRESTORE_EMULATOR_HOST
  let authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST
  let emu: ReturnType<typeof run> | undefined
  if (!firestoreHost || !authHost) {
    firestoreHost = `127.0.0.1:${base + 4000}`
    authHost = `127.0.0.1:${base + 5000}`
    const cfg = join(dir, 'firebase.json')
    writeFileSync(cfg, JSON.stringify({
      firestore: { rules: join(ROOT, 'firebase/firestore.rules'), indexes: join(ROOT, 'firebase/firestore.indexes.json') },
      emulators: {
        singleProjectMode: true,
        auth: { host: '127.0.0.1', port: base + 5000 },
        firestore: { host: '127.0.0.1', port: base + 4000, websocketPort: base + 5200 },
        hub: { host: '127.0.0.1', port: base + 100 },
        logging: { host: '127.0.0.1', port: base + 200 },
        ui: { enabled: false },
      },
    }))
    emu = run('npx', ['firebase', 'emulators:start', '--config', cfg, '--only', 'auth,firestore', '--project', PROJECT], {})
    procs.push(emu.p)
  }

  const dist = join(dir, 'dist')
  const build = run('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], {
    cwd: join(ROOT, 'apps/web'),
    env: {
      VITE_DATA: 'firestore', VITE_USE_EMULATORS: '1', VITE_FIREBASE_PROJECT_ID: PROJECT,
      VITE_FIRESTORE_EMULATOR_HOST: firestoreHost, VITE_AUTH_EMULATOR_URL: `http://${authHost}`,
      VITE_BUILD_ID: 'social-e2e',
    },
  })
  const built = new Promise<void>((resolve, reject) => build.p.once('exit', (code) =>
    code === 0 ? resolve() : reject(new Error(`web build failed (${code}):\n${build.log()}`))))

  try {
    await Promise.all([
      built,
      waitFor(`http://${firestoreHost}/`, 120_000, emu?.p, emu?.log),
      waitFor(`http://${authHost}/`, 120_000, emu?.p, emu?.log),
    ])
    const server = run('node', [join(ROOT, 'e2e/social/server.ts')], {
      env: {
        PORT: String(base), DIST: dist, FIRESTORE_EMULATOR_HOST: firestoreHost, FIREBASE_AUTH_EMULATOR_HOST: authHost,
        GCLOUD_PROJECT: PROJECT, GOOGLE_CLOUD_PROJECT: PROJECT,
      },
    })
    procs.push(server.p)
    await waitFor(`http://127.0.0.1:${base}/__pushes`, 30_000, server.p, server.log)
  } catch (e) {
    await Promise.all(procs.map(kill))
    throw e
  }
  return {
    web: `http://127.0.0.1:${base}`,
    firestoreHost,
    authHost,
    stop: async () => { await Promise.all(procs.reverse().map(kill)) },
  }
}
