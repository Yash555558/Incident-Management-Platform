import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BellRing, Plus, RefreshCw, Search } from 'lucide-react'
import { api, date, levels, serviceLabel, severities, tones } from './catalog'
import AlertDialog from './AlertDialog'

function Filters({ rules, params, services, change }) {
  const options = rules ? { severity: severities, logSeverity: levels, enabled: ['true', 'false'] }
    : { severity: severities, status: ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'] }
  const labels = { severity: 'Alert severity', logSeverity: 'Log severity', status: 'Status', enabled: 'Rule state' }
  return <div className="space-y-3">
    <form role="search" className="flex gap-2" onSubmit={event => {
      event.preventDefault()
      change({ search: new FormData(event.currentTarget).get('search').trim() })
    }}>
      <input key={params.get('search') || ''} className="control flex-1" name="search" type="search" maxLength={100}
        aria-label="Search" placeholder={rules ? 'Search rules' : 'Search alerts or services'} defaultValue={params.get('search') || ''} />
      <button className="secondary" aria-label="Run search"><Search size={16} /></button>
    </form>
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <select className="control" aria-label="Filter by service" value={params.get('service') || ''}
        onChange={e => change({ service: e.target.value })}>
        <option value="">All services</option>
        {services.map(s => <option key={s._id} value={s._id}>{serviceLabel(s)}</option>)}
      </select>
      {Object.entries(options).map(([field, values]) =>
        <select className="control" key={field} aria-label={'Filter by ' + labels[field]} value={params.get(field) || ''}
          onChange={e => change({ [field]: e.target.value })}>
          <option value="">{labels[field]}</option>
          {values.map(v => <option key={v} value={v}>{field === 'enabled' ? v === 'true' ? 'Enabled' : 'Disabled' : v}</option>)}
        </select>)}
      {!rules && <select aria-label="Sort alerts" className="control" value={params.get('order') || 'desc'}
        onChange={e => change({ order: e.target.value })}>
        <option value="desc">Latest detection</option><option value="asc">Oldest detection</option>
      </select>}
    </div>
    {params.size > 0 && <button className="text-sm text-emerald-300" onClick={() => change(null)}>Reset filters</button>}
  </div>
}

function Card({ rules, item, service, open, submit, busy }) {
  return <article className="panel min-w-0 space-y-4 p-5 text-sm wrap-anywhere">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className={'rounded-lg px-2 py-1 text-xs font-semibold ' + tones[item.severity]}>{item.severity}</span>
      {rules ? <button role="switch" aria-label={'Enable ' + item.name} aria-checked={item.enabled} disabled={busy}
        className={'flex items-center gap-2 ' + (item.enabled ? 'text-emerald-300' : 'text-slate-400')}
        onClick={() => submit('toggle', item, { enabled: !item.enabled })}>
        <span className="rounded-full border border-current p-1"><span className={'block size-2 rounded-full bg-current ' + (item.enabled ? 'ml-3' : 'mr-3')} /></span>
        {item.enabled ? 'Enabled' : 'Disabled'}
      </button> : <span className={'text-xs font-semibold ' + (item.status === 'ACTIVE' ? 'text-rose-300' :
        item.status === 'RESOLVED' ? 'text-emerald-300' : 'text-amber-300')}>{item.status}</span>}
    </div>
    <div>
      <h2 className="text-lg font-semibold">{rules ? item.name : item.title}</h2>
      <p className="mt-1 text-slate-400">{rules ? service : item.serviceName + ' / ' + item.environment}</p>
    </div>
    {rules && item.description && <p className="line-clamp-2 text-slate-300">{item.description}</p>}
    <div className="rounded-xl bg-slate-950/50 p-3 font-mono text-xs leading-5 text-slate-200">
      {rules ? 'At least ' : item.matchingCount + ' / '}{item.threshold} {item.logSeverity} events in {item.windowMinutes} min
    </div>
    {!rules && <div className="space-y-1 text-xs text-slate-400">
      <p>Triggered {date(item.firstTriggeredAt)}</p><p>Last detected {date(item.lastDetectedAt)}</p>
    </div>}
    <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4">
      {rules ? <>
        <button className="secondary" onClick={() => open('edit', item)}>Edit rule</button>
        <button className="text-rose-300" onClick={() => open('delete', item)}>Delete</button>
      </> : <>
        <button className="text-emerald-300" onClick={() => open('details', item)}>Details</button>
        {item.status === 'ACTIVE' && <button className="secondary" disabled={busy} onClick={() => submit('acknowledge', item)}>Acknowledge</button>}
        {item.status !== 'RESOLVED' && <button className="primary" disabled={busy} onClick={() => submit('resolve', item)}>Resolve</button>}
      </>}
    </div>
  </article>
}

export default function Alerts({ rules = false }) {
  const [params, setParams] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState({})
  const [dialog, setDialog] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const path = rules ? '/alert-rules' : '/alerts'
  const url = path + '?' + params
  const key = url + ':' + revision
  const { data, failed } = result.key === key ? result : {}
  const services = result.services || []
  const page = data?.pagination
  const items = rules ? data?.rules : data?.alerts
  const names = new Map(services.map(s => [s._id, serviceLabel(s)]))

  useEffect(() => {
    const controller = new AbortController()
    api.get(url, { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return
      const { page, pages } = data.pagination
      if (page > Math.max(1, pages)) {
        const next = new URLSearchParams(params)
        next.set('page', Math.max(1, pages))
        setParams(next, { replace: true })
      } else setResult({ key, data, services: data.services })
    }).catch(err => {
      if (!controller.signal.aborted) setResult(prev => ({ key, services: prev.services,
        failed: err.response?.data?.error || 'Unable to load data. Please refresh.' }))
    })
    return () => controller.abort()
  }, [url, key, params, setParams])

  function change(values) {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [name, value] of Object.entries(values || {})) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    setParams(values ? next : {})
  }
  function open(action, item) {
    setError('')
    setDialog(action ? { action, item } : null)
  }
  async function submit(action, item, fields) {
    setBusy(true)
    setError('')
    try {
      if (action === 'create') await api.post(path, fields)
      else if (action === 'delete') await api.delete(path + '/' + item._id)
      else await api.patch(path + '/' + item._id + (rules ? '' : '/' + action), fields || {})
      open(null)
      if (action === 'create') setParams({})
      setRevision(n => n + 1)
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save changes. Please try again.')
    } finally { setBusy(false) }
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{rules ? 'Alert Rules' : 'Alert Center'}</h1>
      <div className="flex gap-2">
        <button className="secondary" aria-label="Refresh" onClick={() => { setError(''); setRevision(n => n + 1) }}><RefreshCw size={17} /></button>
        {rules ? <button className="primary" disabled={!services.length} onClick={() => open('create')}><Plus size={16} />New rule</button>
          : <Link className="secondary" to="/alert-rules">Manage rules</Link>}
      </div>
    </div>
    {!rules && <section aria-label="Workspace alert totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {Object.entries({ ACTIVE: 'Active', CRITICAL: 'Open critical', ACKNOWLEDGED: 'Acknowledged', RESOLVED: 'Resolved' })
        .map(([name, label]) => <div className="panel p-4" key={name}>
          <p className="text-xs text-slate-400">{label}</p>
          <p className={'mt-2 text-2xl font-semibold ' + (name === 'CRITICAL' ? 'text-rose-300' : '')}>{data?.counts[name] ?? '-'}</p>
        </div>)}
    </section>}
    <Filters {...{ rules, params, change, services }} />
    {(failed || (error && !dialog)) && <p role="alert" className="text-amber-300">{failed || error}</p>}
    {!failed && !data && <div className="panel h-48 motion-safe:animate-pulse" role="status"><span className="sr-only">Loading</span></div>}
    {items?.length === 0 && <section className="panel space-y-3 p-10 text-center">
      <BellRing className="mx-auto text-emerald-300" />
      <h2>{rules ? 'No matching rules' : 'No matching alerts'}</h2>
      {rules && !services.length ? <Link className="text-emerald-300" to="/services">Register a service first</Link>
        : <p className="text-sm text-slate-400">{rules ? 'Create a rule or adjust your filters.' : 'Alerts appear here when a rule reaches its threshold.'}</p>}
    </section>}
    <div className="grid gap-4 md:grid-cols-2">
      {items?.map(item => <Card key={item._id} service={names.get(item.service)} {...{ rules, item, open, submit, busy }} />)}
    </div>
    {page?.pages > 1 && <nav className="flex items-center justify-between text-sm" aria-label="Pages">
      <button className="secondary" disabled={page.page === 1} onClick={() => change({ page: page.page - 1 })}>Previous</button>
      Page {page.page} of {page.pages}
      <button className="secondary" disabled={page.page === page.pages} onClick={() => change({ page: page.page + 1 })}>Next</button>
    </nav>}
    {dialog && <AlertDialog {...dialog} {...{ services, submit, busy, error }} close={() => open(null)} />}
  </div>
}
