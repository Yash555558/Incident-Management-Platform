import axios from 'axios'
import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

export const api = axios.create({ baseURL: '/api/logs', withCredentials: true, timeout: 12000 })
export const levels = {
  DEBUG: 'bg-zinc-800/80 text-zinc-200',
  INFO: 'bg-blue-500/10 text-blue-300',
  WARN: 'bg-amber-400/10 text-amber-300',
  ERROR: 'bg-red-500/10 text-red-400',
  FATAL: 'bg-fuchsia-400/10 text-fuchsia-300',
}
export const timestamp = value => new Date(value).toLocaleString()

export function Badge({ level }) {
  return <span className={'rounded-md px-2 py-1 font-mono text-xs font-semibold ' + levels[level]}>{level}</span>
}

export function LogDetail({ id, close }) {
  const dialog = useRef(null)
  const [log, setLog] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    const controller = new AbortController()
    api.get('/' + id, { signal: controller.signal })
      .then(({ data }) => setLog(data.log))
      .catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => {
      controller.abort()
      element.close()
    }
  }, [id])

  return <dialog ref={dialog} aria-labelledby="event-title" onCancel={close}
    className="panel m-auto max-h-[90dvh] w-[min(94vw,42rem)] space-y-5 p-6 text-sm wrap-anywhere text-zinc-100 backdrop:bg-black/70">
    <div className="flex justify-between">
      <h2 id="event-title" className="text-xl font-semibold">Event details</h2>
      <button aria-label="Close details" onClick={close}><X size={20} /></button>
    </div>
    {error ? <p role="alert">Unable to retrieve this event.</p> : !log ? 'Loading...' : <>
      <Badge level={log.severity} />
      <p className="mt-4 whitespace-pre-wrap">{log.message}</p>
      <dl className="grid gap-4 sm:grid-cols-2">
        {[
          ['Service', log.service.name], ['Environment', log.service.environment],
          ['Event time', timestamp(log.timestamp)], ['Ingested', timestamp(log.ingestedAt)],
          ['Source', log.source], ['Request ID', log.requestId],
        ].map(([label, value]) => <div key={label}><dt className="label mb-1">{label}</dt><dd>{value || 'Not supplied'}</dd></div>)}
      </dl>
      <h3 className="label">Metadata</h3>
      <pre className="rounded-xl bg-zinc-950 p-4 text-xs leading-5 whitespace-pre-wrap text-emerald-400">{JSON.stringify(log.metadata ?? {}, null, 2)}</pre>
    </>}
  </dialog>
}
