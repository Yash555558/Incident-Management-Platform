import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Bot, RefreshCw, UserRound } from 'lucide-react'
import { api, date, severities } from '../alerts/catalog'
import { LogDetail } from '../logs/LogDetail'
import { Age, Badges, duration } from './shared'

function Timeline({ events }) {
  return <section className="panel p-5">
    <h2 className="mb-5 text-lg font-semibold">Activity timeline</h2>
    <ol className="ml-4 border-l border-slate-700">
      {events.map(event => {
        const system = event.actorType === 'SYSTEM'
        return <li key={event._id} className="relative pb-6 pl-7 last:pb-0">
          <span className={'absolute -left-4 rounded-full p-2 ' + (system ? 'bg-slate-800 text-sky-300' : 'bg-emerald-950 text-emerald-300')}>
            {system ? <Bot size={16} /> : <UserRound size={16} />}
          </span>
          <p className="mb-1 font-medium whitespace-pre-wrap">{event.description}</p>
          <p className="text-xs leading-5 text-slate-400">{system ? 'System' : event.actor?.fullName || 'Developer'} &middot; {date(event.timestamp)}</p>
        </li>
      })}
    </ol>
  </section>
}

function LinkedAlerts({ links }) {
  const [selected, setSelected] = useState(null)
  return <section className="panel space-y-4 p-5">
    <h2 className="text-lg font-semibold">Linked alerts ({links.length})</h2>
    {!links.length && <p className="text-slate-400">No alerts linked.</p>}
    {links.map(alert => <article key={alert._id || alert.alert} className="space-y-3 border-t border-slate-700 pt-4">
      <h3 className="font-semibold">{alert.title}</h3>
      <p className="text-xs text-slate-400">{alert.severity} &middot; {alert.status || 'Archived'} &middot; {alert.matchingCount} matching events</p>
      {alert.evidence?.length ? <details>
        <summary className="cursor-pointer text-emerald-300">Recent evidence ({alert.evidence.length})</summary>
        {alert.evidence.map(log => <button key={log._id} onClick={() => setSelected(log._id)}
          className="mt-2 block w-full rounded-lg bg-slate-950/60 p-3 text-left hover:text-emerald-300">
          <span className="block text-xs text-slate-400">{date(log.ingestedAt)} &middot; {log.severity}</span>
          <span className="line-clamp-2">{log.message}</span>
        </button>)}
      </details> : <p className="text-xs text-slate-400">Log evidence unavailable.</p>}
    </article>)}
    {selected && <LogDetail id={selected} close={() => setSelected(null)} />}
  </section>
}

export default function IncidentDetail({ id }) {
  const path = '/incidents/' + id
  const [result, setResult] = useState(null)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [comment, setComment] = useState('')
  const [summary, setSummary] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const config = { signal: controller.signal }
    Promise.all([api.get(path, config), api.get(path + '/timeline', config)])
      .then(([detail, events]) => {
        if (!controller.signal.aborted) setResult({ item: detail.data.incident, events: events.data.timeline })
      }).catch(err => {
        if (!controller.signal.aborted) setError(err.response?.data?.error || 'Unable to load this incident.')
      }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [path, revision])

  function refresh() {
    setBusy(true)
    setError('')
    setRevision(n => n + 1)
  }
  async function change(suffix, body) {
    setBusy(true)
    setError('')
    try {
      if (suffix === '/comments') {
        await api.post(path + suffix, body)
        setComment('')
      } else await api.patch(path + suffix, body)
      refresh()
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed. Refresh before retrying.')
      setBusy(false)
    }
  }
  const item = result?.item
  const investigating = item?.status === 'INVESTIGATING'
  return <div className="space-y-5 text-sm wrap-anywhere">
    <div className="flex items-center justify-between">
      <Link className="flex items-center gap-2 text-emerald-300" to="/incidents"><ArrowLeft size={16} />All incidents</Link>
      <button aria-label="Refresh" disabled={busy} className="secondary" onClick={refresh}><RefreshCw size={16} /></button>
    </div>
    {error && <p role="alert" className="panel p-4 text-amber-300">{error}</p>}
    {!item && !error && <div className="panel h-48 motion-safe:animate-pulse" role="status"><span className="sr-only">Loading incident</span></div>}
    {item && <>
      <section className="panel space-y-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-emerald-300">{item.reference}</span><Badges item={item} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{item.title}</h1>
        <p className="text-slate-400">{item.serviceName} &middot; {item.environment} &middot; {item.source}{item.serviceArchived && ' / Service removed'}</p>
        <p className="whitespace-pre-wrap">{item.description || 'No description provided.'}</p>
        <dl className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-5 md:grid-cols-4">
          {[[item.resolvedAt ? 'Duration' : 'Age', <Age item={item} />], ['Time to acknowledge', duration(item.metrics.acknowledgeMs)],
            ['Time to resolve', duration(item.metrics.resolveMs)], ['Linked alerts', item.links.length]].map(([name, value]) =>
            <div key={name}><dt className="text-xs text-slate-400">{name}</dt><dd className="mt-1 text-lg font-semibold">{value}</dd></div>)}
        </dl>
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <section className="panel space-y-4 p-5">
            <h2 className="text-lg font-semibold">Response</h2>
            {Object.entries({ Created: item.createdAt, Acknowledged: item.acknowledgedAt, Investigating: item.investigationStartedAt,
              Resolved: item.resolvedAt }).map(([label, value]) => value && <p key={label} className="flex flex-wrap justify-between gap-1 text-xs">
                <span className="text-slate-400">{label}</span>{date(value)}</p>)}
            {!item.resolvedAt && <label className="block text-xs text-slate-400">Severity
              <select className="control mt-2" value={item.severity} disabled={busy} onChange={e => change('', { severity: e.target.value })}>
                {severities.map(v => <option key={v}>{v}</option>)}
              </select></label>}
            {item.status === 'OPEN' && <button disabled={busy} className="primary" onClick={() => change('/status', { status: 'ACKNOWLEDGED' })}>Acknowledge</button>}
            {item.status === 'ACKNOWLEDGED' && <button disabled={busy} className="primary" onClick={() => change('/status', { status: 'INVESTIGATING' })}>Start investigation</button>}
            {investigating && <>
              <form className="space-y-2" onSubmit={e => { e.preventDefault(); change('/comments', { comment }) }}>
                <label>Investigation note<textarea className="control mt-2" value={comment} onChange={e => setComment(e.target.value)} maxLength={2000} required /></label>
                <button className="secondary" disabled={busy || !comment.trim()}>Add note</button>
              </form>
              <form className="space-y-3 border-t border-slate-800 pt-4" onSubmit={e => {
                e.preventDefault()
                change('/status', { status: 'RESOLVED', resolutionSummary: summary })
              }}>
                <label>Resolution summary<textarea className="control mt-2" value={summary} onChange={e => setSummary(e.target.value)}
                  minLength={12} maxLength={2000} required placeholder="Describe the fix and how you verified it." /></label>
                <p className="text-xs text-slate-400">Use at least two words and 12 characters. Resolution closes linked alerts and is final.</p>
                <button className="primary" disabled={busy || summary.trim().length < 12 || !/\S\s+\S/.test(summary)}>Resolve incident</button>
              </form>
            </>}
            {item.resolvedAt && <div className="rounded-xl bg-emerald-400/10 p-4">
              <h3 className="mb-2 font-semibold text-emerald-300">Resolution summary</h3>
              <p className="whitespace-pre-wrap">{item.resolutionSummary}</p>
            </div>}
          </section>
          <LinkedAlerts links={item.links} />
        </div>
        <Timeline events={result.events} />
      </div>
    </>}
  </div>
}
