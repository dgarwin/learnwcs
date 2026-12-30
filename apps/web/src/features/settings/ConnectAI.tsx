// /settings/ai: personal keys for AI assistants. With a key, Claude (or any
// app that speaks MCP) can read your library and practice history, add drills
// and collections, log practice and search Discover, as you. The key is shown
// once, with how to add it to Claude; after that only its name and last 4.
import { useId, useState } from 'react'
import type { ApiKeyInfo, MakeApiKeyRes } from '@8bit/shared'
import { useApiKeys, useMakeApiKey, useRevokeApiKey } from '../../data/hooks.ts'
import { Confirm } from '../../ui/Confirm.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import './connectai.css'

/** The MCP server, on this site. */
const mcpUrl = (origin = location.origin) => `${origin}/api/mcp`

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function ConnectAI() {
  const keys = useApiKeys()
  const [made, setMade] = useState<MakeApiKeyRes | null>(null)
  return (
    <Screen name="settings-ai" title="Connect an AI" back="/settings">
      <p className="muted" style={{ margin: 0 }} data-testid="ai-about">
        Give an assistant like Claude a key, and it can read your drills and practice history, add drills and collections, log practice
        and find drills in Discover, as you. You can revoke a key at any time.
      </p>
      {made ? <NewKey made={made} onDone={() => setMade(null)} /> : <MakeKey onMade={setMade} />}
      <Status loading={keys.isPending} error={keys.error} />
      {keys.data && keys.data.length > 0 && (
        <section className="stack" style={{ gap: 8 }} aria-labelledby="ai-keys-title">
          <h2 id="ai-keys-title" className="ai-h">Your keys</h2>
          <ul className="list" data-testid="ai-keys">
            {keys.data.map((k) => <KeyRow key={k.id} k={k} />)}
          </ul>
        </section>
      )}
    </Screen>
  )
}

function MakeKey({ onMade }: { onMade: (m: MakeApiKeyRes) => void }) {
  const make = useMakeApiKey()
  const [name, setName] = useState('Claude')
  const id = useId()
  return (
    <form
      className="card stack"
      style={{ gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) make.mutate(name.trim(), { onSuccess: onMade })
      }}
    >
      <label htmlFor={id} className="ai-h">Name it</label>
      <input id={id} className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} data-testid="ai-key-name" />
      <button type="submit" className="btn btn-primary btn-block" disabled={make.isPending || !name.trim()} data-testid="ai-make-key">
        {make.isPending ? 'Making…' : 'Make a key'}
      </button>
      {make.isError && <p className="field-error" role="alert">{make.error.message.includes('revoke') ? make.error.message : 'That didn’t work. Please try again.'}</p>}
    </form>
  )
}

/** The key, this once, and how to add it to Claude. */
function NewKey({ made, onDone }: { made: MakeApiKeyRes; onDone: () => void }) {
  const url = mcpUrl()
  return (
    <section className="card stack ai-new" style={{ gap: 14 }} aria-labelledby="ai-new-title" data-testid="ai-new-key">
      <h2 id="ai-new-title" className="ai-h">Your key for {made.info.name}</h2>
      <p className="muted" style={{ margin: 0 }}>Copy it now: it won’t be shown again. Keep it secret, like a password.</p>
      <CopyField label="Key" value={made.key} testid="ai-key" />
      <h3 className="ai-h">Add it to Claude</h3>
      <ol className="ai-steps">
        <li>In Claude (the app or claude.ai), open Settings › Connectors and choose Add custom connector.</li>
        <li>Name it WCS Trainer and paste this URL:</li>
      </ol>
      <CopyField label="Connector URL" value={`${url}?key=${made.key}`} testid="ai-url-key" />
      <h3 className="ai-h">Claude Code</h3>
      <CopyField label="Command" value={`claude mcp add --transport http wcs-trainer ${url} --header "Authorization: Bearer ${made.key}"`} testid="ai-cli" />
      <h3 className="ai-h">Another app</h3>
      <p className="muted" style={{ margin: 0 }}>Any MCP app: the server is <code>{url}</code>, with the header <code>Authorization: Bearer</code> and your key.</p>
      <button type="button" className="btn btn-block" onClick={onDone} data-testid="ai-done">Done</button>
    </section>
  )
}

function CopyField({ label, value, testid }: { label: string; value: string; testid: string }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  return (
    <div className="ai-copy">
      <code className="ai-code" aria-label={label} data-testid={testid}>{value}</code>
      <button
        type="button"
        className="btn"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(() => setCopied('yes'), () => setCopied('no'))
        }}
        aria-label={`Copy ${label.toLowerCase()}`}
      >
        {copied === 'yes' ? 'Copied' : 'Copy'}
      </button>
      {copied === 'no' && <span className="muted" role="status">Couldn’t copy: select it and copy instead.</span>}
    </div>
  )
}

function KeyRow({ k }: { k: ApiKeyInfo }) {
  const revoke = useRevokeApiKey()
  const [ask, setAsk] = useState(false)
  return (
    <li className="list-row" data-testid={`ai-key-${k.hint}`}>
      <span className="grow stack" style={{ gap: 2, minWidth: 0 }}>
        <b>{k.name} <span className="muted" style={{ fontWeight: 400 }}>…{k.hint}</span></b>
        <small className="muted">Made {day(k.createdAt)} · {k.usedAt ? `last used ${day(k.usedAt)}` : 'not used yet'}</small>
        {revoke.isError && <small className="field-error" role="alert">That didn’t work. Please try again.</small>}
      </span>
      <button type="button" className="btn" disabled={revoke.isPending} onClick={() => setAsk(true)} aria-label={`Revoke ${k.name} …${k.hint}`} data-testid="ai-revoke">
        Revoke
      </button>
      {ask && (
        <Confirm
          title={`Revoke ${k.name}?`}
          body="Anything using this key stops working straight away."
          action="Revoke"
          onCancel={() => setAsk(false)}
          onConfirm={() => {
            setAsk(false)
            revoke.mutate(k.id)
          }}
        />
      )}
    </li>
  )
}
