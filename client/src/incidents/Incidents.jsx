import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CircleAlert, Plus, RefreshCw, Search } from 'lucide-react'
import { api, date, serviceLabel, severities } from '../alerts/catalog'
import { Age, Badges, statuses } from './shared'

function ManualForm({ services, close }) {
  const dialog = useRef(null)
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const { data } = await api.post('/incidents', Object.fromEntries(new FormData(event.currentTarget)))
      navigate('/incidents/' + data.incident._id)
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to create incident. Refresh before retrying.')
      setBusy(false)
    }
  }
  return <dialog ref={dialog} aria-labelledby="new-title" onCancel={event => {
    event.preventDefault()
    if (!busy) close()
  }} className="panel m-auto max-h-[90dvh] w-[min(94vw,32rem)] text-slate-100 backdrop:bg-black/70">
    <form className="space-y-4 p-6 text-sm" onSubmit={submit}>
      <h2 id="new-title" className="text-xl font-semibold">New incident</h2>
      <label>Incident title<input name="title" className="control" maxLength={160} required pattern=".*\S.*" /></label>
      <label>Service<select name="service" className="control" required>
        {services.map(s => <option key={s._id} value={s._id}>{serviceLabel(s)}</option>)}
      </select></label>
      <label>Severity<select name="severity" className="control" defaultValue="MEDIUM">
        {severities.map(v => <option key={v}>{v}</option>)}
      </select></label>
      <label>Description<textarea name="description" className="control" rows={4} maxLength={4000} /></label>
      {error && <p role="alert" className="text-amber-300">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="primary" disabled={busy}>{busy ? 'Saving...' : 'Create incident'}</button>
      </div>
    </form>
  </dialog>
}

export default function Incidents() {
  const [params, setParams] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState({})
  const [creating, setCreating] = useState(false)
  const key = revision + ':' + params
  const { data, error } = result.key === key ? result : {}
  const services = result.services || []
  const page = data?.pagination
  useEffect(() => {
    const controller = new AbortController()
    api.get('/incidents?' + params, { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return
      if (data.pagination.page > Math.max(1, data.pagination.pages)) {
        const next = new URLSearchParams(params)
        next.delete('page')
        setParams(next, { replace: true })
      } else setResult({ key, data, services: data.services })
    }).catch(err => {
      if (!controller.signal.aborted) setResult(prev => ({ key, services: prev.services,
        error: err.response?.data?.error || 'Could not load incidents. Try refreshing.' }))
    })
    return () => controller.abort()
  }, [params, key, setParams])

  function change(field, value) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (value) next.set(field, value)
    else next.delete(field)
    setParams(next)
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-semibold tracking-tight">Incidents</h1>
      <div className="flex gap-2">
        <button className="secondary" aria-label="Refresh" onClick={() => setRevision(n => n + 1)}><RefreshCw size={17} /></button>
        <button className="primary" disabled={!services.length} onClick={() => setCreating(true)}><Plus size={16} />New incident</button>
      </div>
    </div>
    <section aria-label="Workspace totals" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Object.entries({ OPEN: 'Open', INVESTIGATING: 'Investigating', CRITICAL: 'Unresolved critical', RESOLVED: 'Resolved' })
        .map(([field, label]) => <div className="panel p-4" key={field}>
          <p className="text-xs text-slate-400">{label}</p>
          <p className={'mt-2 text-2xl font-semibold ' + (field === 'CRITICAL' ? 'text-rose-300' : '')}>{data?.counts[field] ?? '-'}</p>
        </div>)}
    </section>
    <form role="search" className="flex gap-2" onSubmit={e => {
      e.preventDefault()
      change('search', new FormData(e.currentTarget).get('search').trim())
    }}>
      <input key={params.get('search') || ''} defaultValue={params.get('search') || ''} className="control flex-1"
        aria-label="Search incidents" type="search" name="search" maxLength={100} placeholder="Search reference or title" />
      <button className="secondary" aria-label="Run search"><Search size={16} /></button>
    </form>
    <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
      <select className="control" value={params.get('service') || ''} aria-label="Filter by service" onChange={e => change('service', e.target.value)}>
        <option value="">All services</option>
        {services.map(s => <option key={s._id} value={s._id}>{serviceLabel(s)}</option>)}
      </select>
      {Object.entries({ status: Object.keys(statuses), severity: severities, source: ['AUTOMATIC', 'MANUAL'] })
        .map(([field, options]) => <select key={field} className="control" value={params.get(field) || ''}
          aria-label={'Filter by ' + field} onChange={e => change(field, e.target.value)}>
          <option value="">{field === 'status' ? 'All statuses' : field === 'severity' ? 'All severities' : 'All sources'}</option>
          {options.map(v => <option key={v}>{v}</option>)}
        </select>)}
      <select className="control" value={params.get('order') || 'desc'} aria-label="Sort by creation time" onChange={e => change('order', e.target.value)}>
        <option value="desc">Newest first</option><option value="asc">Oldest first</option>
      </select>
    </div>
    {params.size > 0 && <button className="text-sm text-emerald-300" onClick={() => setParams({})}>Reset filters</button>}
    {error ? <p role="alert" className="text-amber-300">{error}</p> : !data ?
      <div className="panel h-48 motion-safe:animate-pulse" role="status"><span className="sr-only">Loading incidents</span></div>
      : !data.incidents.length ? <section className="panel space-y-3 p-10 text-center">
        <CircleAlert className="mx-auto text-emerald-300" /><h2>No matching incidents</h2>
        {!services.length ? <Link className="text-emerald-300" to="/services">Register a service first</Link> :
          <p className="text-sm text-slate-400">Create an incident manually or configure a threshold in Alert Rules.</p>}
      </section> : <div className="panel overflow-hidden">
        <table className="block w-full table-fixed text-left text-sm xl:table">
          <thead className="hidden bg-slate-800/50 text-xs text-slate-400 xl:table-header-group"><tr>
            {['Incident', 'Service', 'Severity / status', 'Created', 'Age / duration'].map(label =>
              <th className="p-4 first:w-[28%] last:w-[14%]" key={label}>{label}</th>)}
          </tr></thead>
          <tbody className="block divide-y divide-slate-800 xl:table-row-group">
            {data.incidents.map(item => <tr key={item._id} className="grid gap-3 p-4 wrap-anywhere hover:bg-slate-800/40 xl:table-row">
              <td className="xl:p-4"><Link to={'/incidents/' + item._id} className="hover:underline">
                <span className="mb-1 block font-mono text-xs text-emerald-300">{item.reference}</span>{item.title}</Link></td>
              <td className="xl:p-4">{item.serviceName}<span className="block text-xs text-slate-400">{item.environment}</span></td>
              <td className="xl:p-4"><Badges item={item} /></td>
              <td className="text-xs text-slate-400 xl:p-4">{date(item.createdAt)}</td>
              <td className="xl:p-4"><span className="xl:hidden">{item.resolvedAt ? 'Duration' : 'Age'} </span><Age item={item} /></td>
            </tr>)}
          </tbody>
        </table>
      </div>}
    {page?.pages > 1 && <nav className="flex items-center justify-between text-sm">
      <button className="secondary" disabled={page.page === 1} onClick={() => change('page', page.page - 1)}>Previous</button>
      Page {page.page} of {page.pages}
      <button className="secondary" disabled={page.page >= page.pages} onClick={() => change('page', page.page + 1)}>Next</button>
    </nav>}
    {creating && <ManualForm services={services} close={() => setCreating(false)} />}
  </div>
}
