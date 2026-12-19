import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, KeyRound, ScrollText } from 'lucide-react'
import { api, message } from './catalog'

const labels = { generate: 'Generate key', rotate: 'Rotate key', revoke: 'Revoke key' }

export default function ApiKeyPanel({ item }) {
  const [state, setState] = useState(item)
  const [action, setAction] = useState('')
  const [raw, setRaw] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef(null)

  useEffect(() => {
    if (!action) return
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [action])

  function dismiss() {
    if (busy) return
    setRaw('')
    setAction('')
    setFeedback('')
  }

  async function confirm() {
    const path = '/' + item._id + '/api-key'
    setBusy(true)
    setFeedback('')
    try {
      const response = action === 'revoke' ? await api.delete(path)
        : await api.post(path + (action === 'rotate' ? '/rotate' : ''), {})
      setState(response.data.state)
      if (response.data.key) setRaw(response.data.key)
      else setAction('')
    } catch (error) {
      setFeedback(message(error))
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(raw)
      setFeedback('Key copied.')
    } catch {
      setFeedback('Select the key and copy it manually.')
    }
  }

  return <section className="panel mt-5 space-y-4 p-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound size={20} />Log ingestion key</h2>
      <Link className="flex items-center gap-2 text-emerald-300" to={'/logs?service=' + item._id}>
        <ScrollText size={16} />View logs
      </Link>
    </div>
    <p className="text-slate-400">Send events to <code>POST /api/ingest/logs</code> with the key in the <code>X-API-Key</code> header.</p>
    <p aria-live="polite">{state.keyActive ? 'Active' : state.keyRevokedAt ? 'Revoked' : 'No key generated'}
      {state.keyCreatedAt && ' | Created ' + new Date(state.keyCreatedAt).toLocaleString()}
      {state.keyRevokedAt && ' | Last revocation ' + new Date(state.keyRevokedAt).toLocaleString()}
    </p>
    <div className="flex flex-wrap gap-2">
      {(state.keyActive ? ['rotate', 'revoke'] : ['generate']).map(name =>
        <button className={name === 'revoke' ? 'secondary text-rose-300' : 'primary'} key={name}
          onClick={() => setAction(name)}>{labels[name]}</button>)}
    </div>
    <dialog ref={dialog} aria-labelledby="key-title" className="panel m-auto w-[min(94vw,30rem)] space-y-4 p-6 text-slate-100 backdrop:bg-black/70"
      onCancel={event => { event.preventDefault(); dismiss() }}>
      <h2 className="text-lg font-semibold" id="key-title">{raw ? 'Save your ingestion key' : labels[action]}</h2>
      {action !== 'generate' && !raw && <p className="text-amber-300">The current key will immediately stop working for {item.name}.</p>}
      {action !== 'revoke' && <p>Store the key in a secret manager. It will only be shown once. Never put it in frontend code.</p>}
      {raw && <code className="block rounded-lg bg-slate-950 p-3 break-all select-all">{raw}</code>}
      {feedback && <p role="status">{feedback}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="secondary" disabled={busy} onClick={dismiss}>{raw ? 'Done' : 'Cancel'}</button>
        {raw ? <button className="primary" onClick={copy}><Copy size={16} />Copy key</button> :
          <button className="primary" disabled={busy} onClick={confirm}>{busy ? 'Working...' : 'Confirm'}</button>}
      </div>
    </dialog>
  </section>
}
