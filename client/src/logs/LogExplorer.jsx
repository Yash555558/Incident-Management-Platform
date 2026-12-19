import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RefreshCw, Search, ScrollText } from 'lucide-react'
import { api, levels, Badge, LogDetail, timestamp } from './LogDetail'

function Filters({ params, change }) {
  return <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="search"
    onSubmit={event => {
      event.preventDefault()
      change({ search: new FormData(event.currentTarget).get('search').trim() })
    }}>
    <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
      <input type="search" name="search" aria-label="Search logs" placeholder="Search messages, sources or request IDs"
        className="control flex-1" defaultValue={params.get('search') || ''} maxLength={100} />
      <button className="secondary"><Search size={16} /><span className="hidden sm:inline">Search</span><span className="sr-only sm:hidden">Search</span></button>
    </div>
    {['from', 'to'].map(name => <label className="min-w-0 text-xs text-slate-400" key={name}>
      {name === 'from' ? 'From' : 'Through'} (local date)
      <input className="control mt-2" type="date" value={params.get(name) || ''}
        onChange={event => change({ [name]: event.target.value })} />
    </label>)}
    <label className="text-xs text-slate-400">Severity
      <select className="control mt-2" value={params.get('severity') || ''} onChange={event => change({ severity: event.target.value })}>
        <option value="">All levels</option>
        {Object.keys(levels).map(level => <option key={level}>{level}</option>)}
      </select>
    </label>
    <label className="text-xs text-slate-400">Event time
      <select className="control mt-2" value={params.get('order') || 'desc'} onChange={event => change({ order: event.target.value })}>
        <option value="desc">Newest first</option><option value="asc">Oldest first</option>
      </select>
    </label>
  </form>
}

function LogTable({ data, select }) {
  const names = new Map(data.services.map(s => [s._id, s.name + ' / ' + s.environment]))
  if (!data.logs.length) return <div className="panel space-y-3 px-4 py-12 text-center">
    <ScrollText className="mx-auto text-emerald-300" />
    <h2 className="text-lg font-semibold">No matching events</h2>
    <p className="text-sm text-slate-400">Adjust the filters or send a log with a service ingestion key.</p>
    <Link className="inline-block text-sm text-emerald-300" to="/services">Manage services</Link>
  </div>
  return <div className="panel overflow-hidden">
    <table aria-label="Application events" className="block w-full table-fixed text-left text-sm xl:table">
      <thead className="hidden bg-slate-800/50 text-xs text-slate-400 xl:table-header-group">
        <tr>{['Timestamp', 'Service', 'Severity', 'Message', 'Source'].map(name =>
          <th key={name} className={'p-4 font-medium ' + (name === 'Message' ? 'w-[32%]' : 'w-[17%]')}>{name}</th>)}</tr>
      </thead>
      <tbody className="block divide-y divide-slate-800 xl:table-row-group">
        {data.logs.map(log => <tr key={log._id} className="grid grid-cols-2 items-center gap-3 p-4 wrap-anywhere hover:bg-slate-800/40 xl:table-row">
          <td className="text-xs text-slate-400 xl:p-4">{timestamp(log.timestamp)}</td>
          <td className="text-xs text-slate-300 xl:p-4">{names.get(log.service)}</td>
          <td className="xl:p-4"><Badge level={log.severity} /></td>
          <td className="order-last col-span-2 xl:p-4">
            <button className="line-clamp-3 text-left text-emerald-200 hover:underline" onClick={() => select(log._id)}>{log.message}</button>
          </td>
          <td className="font-mono text-xs text-slate-400 xl:p-4">{log.source || 'No source'}</td>
        </tr>)}
      </tbody>
    </table>
  </div>
}

export default function LogExplorer() {
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState(null)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState({})
  const key = params.toString() + ':' + revision
  const { data, error } = result.key === key ? result : {}
  const page = data?.pagination

  function change(values) {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    setParams(next)
  }

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const query = new URLSearchParams(params)
        for (const name of ['from', 'to']) {
          if (!query.has(name)) continue
          const suffix = name === 'from' ? 'T00:00:00' : 'T23:59:59.999'
          query.set(name, new Date(query.get(name) + suffix).toISOString())
        }
        if (query.get('from') && query.get('to') && query.get('from') > query.get('to'))
          throw new RangeError()
        const { data } = await api.get('?' + query, { signal: controller.signal })
        if (controller.signal.aborted) return
        const { page, pages } = data.pagination
        if (page > Math.max(1, pages)) {
          const next = new URLSearchParams(params)
          next.set('page', Math.max(1, pages))
          setParams(next, { replace: true })
        } else setResult({ key, data, services: data.services })
      } catch (err) {
        const error = err instanceof RangeError ? 'Choose a valid date range.' :
          err.response?.data?.error || 'Could not load logs. Try refreshing.'
        if (!controller.signal.aborted) setResult(previous => ({ key, error, services: previous.services }))
      }
    }
    load()
    return () => controller.abort()
  }, [key, params, setParams])

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Log Explorer</h1>
      <button className="secondary" disabled={!data && !error} onClick={() => setRevision(n => n + 1)}>
        <RefreshCw size={16} />Refresh
      </button>
    </div>
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Severity counts for matching events">
      {Object.keys(levels).map(level => <div key={level} className="panel p-4">
        <Badge level={level} /><p className="mt-3 text-2xl font-semibold tabular-nums">{data?.counts[level] ?? '-'}</p>
      </div>)}
    </section>
    <div className="panel space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <select aria-label="Filter by service" className="control max-w-sm" value={params.get('service') || ''}
          onChange={event => change({ service: event.target.value })}>
          <option value="">All services</option>
          {result.services?.map(s => <option key={s._id} value={s._id}>{s.name} / {s.environment}</option>)}
        </select>
        <button className="shrink-0 text-sm text-emerald-300" onClick={() => setParams({})}>Reset filters</button>
      </div>
      <Filters key={params.get('search') || ''} params={params} change={change} />
    </div>
    {error ? <p className="panel p-5 text-amber-300" role="alert">{error}</p> : !data ?
      <div role="status" className="panel h-48 motion-safe:animate-pulse"><span className="sr-only">Loading logs</span></div> : <>
        <p className="text-sm text-slate-400">{page.total} matching {page.total === 1 ? 'event' : 'events'}. Select a message to inspect its details.</p>
        <LogTable data={data} select={setSelected} />
        {(page.pages > 1 || page.page > 1) && <nav className="flex items-center justify-between gap-2 text-sm" aria-label="Log pages">
          <button className="secondary" disabled={page.page <= 1} onClick={() => change({ page: page.page - 1 })}>Previous</button>
          Page {page.page} of {page.pages}
          <button className="secondary" disabled={page.page >= page.pages} onClick={() => change({ page: page.page + 1 })}>Next</button>
        </nav>}
      </>}
    {selected && <LogDetail id={selected} close={() => setSelected(null)} />}
  </div>
}
