import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity, AlertTriangle, ArrowUpRight, BellRing, Bot, CheckCircle2, CircleAlert,
  Clock, Database, ListChecks, Plus, RefreshCw, ScrollText, Server, ShieldAlert, User, Waypoints,
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api, date as formatDate, tones } from '../alerts/catalog'
import { statuses as incidentStatuses } from '../incidents/shared'
import { useAuth } from '../useAuth'

const RANGES = [
  ['24h', 'Last 24h'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['custom', 'Custom'],
]

const SERVICE_TONES = {
  Operational: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/20',
  Degraded: 'bg-amber-400/10 text-amber-300 border-amber-400/20',
  Down: 'bg-rose-400/10 text-rose-300 border-rose-400/20',
  Maintenance: 'bg-sky-400/10 text-sky-300 border-sky-400/20',
  Unknown: 'bg-slate-400/10 text-slate-300 border-slate-500/20',
}

const SEVERITY_COLORS = {
  LOW: '#38bdf8',
  MEDIUM: '#facc15',
  HIGH: '#fb923c',
  CRITICAL: '#fb7185',
}

const LOG_COLORS = {
  DEBUG: 'bg-slate-500',
  INFO: 'bg-sky-400',
  WARN: 'bg-amber-400',
  ERROR: 'bg-orange-400',
  FATAL: 'bg-rose-500',
}

export function formatDurationMetric(ms) {
  if (ms == null) return 'N/A'
  const seconds = ms / 1000
  if (seconds < 60) return `${Math.round(seconds)}s`
  const minutes = seconds / 60
  if (minutes < 60) return `${minutes.toFixed(1)} min`
  const hours = minutes / 60
  return `${hours.toFixed(1)} hr`
}

function formatCount(n) {
  return typeof n === 'number' ? n.toLocaleString() : '—'
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="rounded-xl border border-slate-700 bg-[#0b1423] px-3 py-2 text-xs shadow-lg">
    <p className="mb-1 font-medium text-slate-200">{label}</p>
    {payload.map(entry => <p key={entry.name} className="flex items-center gap-2 text-slate-300">
      <span className="size-2 rounded-full" style={{ background: entry.color }} />
      <span>{entry.name}:</span>
      <span className="font-semibold text-white">{entry.value}</span>
    </p>)}
  </div>
}

function SkeletonCard() {
  return <div className="panel animate-pulse p-5">
    <div className="h-3 w-24 rounded bg-slate-800" />
    <div className="mt-4 h-7 w-16 rounded bg-slate-800" />
    <div className="mt-3 h-3 w-32 rounded bg-slate-800" />
  </div>
}

export default function Dashboard({ health = {}, onRefreshHealth }) {
  const auth = useAuth()
  const isDemo = Boolean(auth?.user?.isDemo)
  const [range, setRange] = useState('7d')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [appliedCustom, setAppliedCustom] = useState(null)
  const [revision, setRevision] = useState(0)
  const [simulating, setSimulating] = useState(false)
  const [simNotice, setSimNotice] = useState('')
  const [state, setState] = useState({ loading: true, error: '', data: null })

  const queryString = range === 'custom' && appliedCustom
    ? `?range=custom&from=${encodeURIComponent(appliedCustom.from)}&to=${encodeURIComponent(appliedCustom.to)}`
    : `?range=${range === 'custom' ? '7d' : range}`

  useEffect(() => {
    if (range === 'custom' && !appliedCustom) return
    const controller = new AbortController()
    setState(prev => ({ ...prev, loading: true, error: '' }))

    const opts = { signal: controller.signal }
    Promise.all([
      api.get('/dashboard/overview' + queryString, opts),
      api.get('/dashboard/incident-trends' + queryString, opts),
      api.get('/dashboard/service-health', opts),
      api.get('/dashboard/alert-distribution' + queryString, opts),
      api.get('/dashboard/log-distribution' + queryString, opts),
      api.get('/dashboard/recent-activity', opts),
    ]).then(([ov, inc, svc, alrt, log, act]) => {
      if (controller.signal.aborted) return
      setState({
        loading: false,
        error: '',
        data: {
          overview: ov.data,
          incidentTrends: inc.data,
          serviceHealth: svc.data,
          alertDistribution: alrt.data,
          logDistribution: log.data,
          recentActivity: act.data,
        },
      })
    }).catch(err => {
      if (controller.signal.aborted) return
      setState(prev => ({
        ...prev,
        loading: false,
        error: err.response?.data?.error || 'Could not load analytics data. Try refreshing.',
      }))
    })

    return () => controller.abort()
  }, [queryString, revision, range, appliedCustom])

  function applyCustomRange(event) {
    event.preventDefault()
    if (!customFrom || !customTo) return
    setAppliedCustom({
      from: new Date(customFrom + 'T00:00:00.000Z').toISOString(),
      to: new Date(customTo + 'T23:59:59.999Z').toISOString(),
    })
  }

  function refreshAll() {
    setRevision(n => n + 1)
    onRefreshHealth?.()
  }

  async function simulateIncident() {
    setSimulating(true)
    setSimNotice('')
    try {
      const { data } = await api.post('/dashboard/simulate-incident', {})
      setSimNotice(`Simulated ${data.logsIngested} ERROR logs for ${data.serviceName} (${data.ruleName}).`)
      refreshAll()
    } catch (err) {
      setSimNotice(err.response?.data?.error || 'Could not simulate incident.')
    } finally {
      setSimulating(false)
    }
  }

  const ov = state.data?.overview
  const current = ov?.current || {}
  const rangeMetrics = ov?.range || {}
  const perf = ov?.performance || {}
  const trends = state.data?.incidentTrends?.trends || []
  const bySource = state.data?.incidentTrends?.bySource || []
  const alertDist = state.data?.alertDistribution || {}
  const logDist = state.data?.logDistribution || {}
  const services = state.data?.serviceHealth?.services || []
  const activities = state.data?.recentActivity?.activities || []

  const totalAlertsInRange = (alertDist.bySeverity || []).reduce((s, r) => s + r.count, 0)
  const totalLogsInRange = (logDist.bySeverity || []).reduce((s, r) => s + r.count, 0)
  const isBrandNew = !state.loading && ov && current.totalServices === 0 &&
    rangeMetrics.incidentsCreated === 0 && rangeMetrics.totalLogs === 0

  return <div className="space-y-6">
    {/* Header */}
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Overview</h1>
          <div role="status" className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-[#101a2b] px-3 py-1 text-xs text-slate-300">
            <span className={'size-2 rounded-full ' + (health.db ? 'bg-emerald-400' : 'bg-amber-400')} />
            <Server size={12} className="text-slate-400" />
            <span>{!health.time ? 'Checking' : health.api ? 'API' : 'Offline'}</span>
            <span className="text-slate-600">·</span>
            <Database size={12} className="text-slate-400" />
            <span>{!health.time ? 'Checking' : health.db ? 'MongoDB' : 'Disconnected'}</span>
          </div>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Operations overview across your registered services, logs, alerts and incidents.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Date range" className="flex rounded-xl border border-slate-800 bg-[#101a2b] p-1 text-xs">
          {RANGES.map(([value, label]) => <button key={value} type="button"
            onClick={() => {
              setRange(value)
              if (value !== 'custom') setAppliedCustom(null)
            }}
            aria-pressed={range === value}
            className={'rounded-lg px-3 py-1.5 font-medium transition-colors ' +
              (range === value ? 'bg-emerald-400 text-slate-950' : 'text-slate-400 hover:text-slate-200')}>
            {label}
          </button>)}
        </div>
        <button type="button" onClick={refreshAll} disabled={state.loading}
          className="panel flex items-center gap-2 px-3 py-2 text-xs font-medium hover:bg-slate-800 disabled:opacity-60">
          <RefreshCw size={14} className={state.loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>
    </div>

    {/* Custom range picker */}
    {range === 'custom' && <form onSubmit={applyCustomRange} className="panel flex flex-wrap items-end gap-3 p-4 text-xs">
      <label className="space-y-1 text-slate-300">
        <span className="block">From (UTC)</span>
        <input type="date" className="control py-1.5 text-xs" value={customFrom}
          onChange={e => setCustomFrom(e.target.value)} required />
      </label>
      <label className="space-y-1 text-slate-300">
        <span className="block">To (UTC)</span>
        <input type="date" className="control py-1.5 text-xs" value={customTo}
          onChange={e => setCustomTo(e.target.value)} required />
      </label>
      <button type="submit" className="primary py-2 text-xs">Apply range</button>
      <span className="text-slate-400">Maximum 90 days</span>
    </form>}

    {/* Quick Actions */}
    <div className="flex flex-wrap items-center gap-2">
      <Link to="/services" className="secondary py-2 text-xs">
        <Plus size={14} className="text-emerald-300" /> Register service
      </Link>
      <Link to="/alert-rules" className="secondary py-2 text-xs">
        <ListChecks size={14} className="text-amber-300" /> Create alert rule
      </Link>
      <Link to="/incidents" className="secondary py-2 text-xs">
        <CircleAlert size={14} className="text-rose-300" /> Report incident
      </Link>
      {isDemo && <button type="button" disabled={simulating} onClick={simulateIncident}
        className="primary py-2 text-xs">
        <Activity size={14} /> {simulating ? 'Simulating...' : 'Simulate Incident'}
      </button>}
      {simNotice && <span role="status" className="text-xs text-emerald-300">{simNotice}</span>}
    </div>

    {/* Error state */}
    {state.error && <div role="alert" className="panel flex flex-wrap items-center justify-between gap-3 border-rose-500/40 bg-rose-950/20 p-4 text-sm text-rose-200">
      <div className="flex items-center gap-2">
        <AlertTriangle size={18} className="text-rose-400" />
        <span>{state.error}</span>
      </div>
      <button type="button" onClick={refreshAll} className="secondary py-1.5 text-xs">Retry</button>
    </div>}

    {/* Onboarding empty state for newly registered users */}
    {isBrandNew && <section className="panel p-6 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="label text-emerald-300">Getting started</p>
          <h2 className="mt-2 text-xl font-semibold">No services registered yet</h2>
          <p className="mt-1 max-w-xl text-sm text-slate-400">
            Register your first service to generate an ingestion API key, configure alert thresholds, and start tracking incidents.
          </p>
        </div>
        <Link to="/services" className="primary shrink-0">
          <Waypoints size={16} /> Register your first service
        </Link>
      </div>
    </section>}

    {/* KPI Cards */}
    <section aria-label="Key operational metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {state.loading && !ov ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />) : <>
        <Link to="/services" className="panel group p-5 hover:border-emerald-400/50">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total services</span>
            <Waypoints size={16} className="text-emerald-300" />
          </div>
          <p className="mt-3 text-3xl font-semibold">{formatCount(current.totalServices)}</p>
          <p className="mt-2 flex flex-wrap gap-x-2 text-xs text-slate-400">
            <span className="text-emerald-300">{current.operationalServices ?? 0} operational</span>
            {(current.degradedServices ?? 0) > 0 && <span className="text-amber-300">{current.degradedServices} degraded</span>}
            {(current.downServices ?? 0) > 0 && <span className="text-rose-300">{current.downServices} down</span>}
          </p>
        </Link>

        <Link to="/incidents" className="panel group p-5 hover:border-amber-400/50">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active incidents</span>
            <CircleAlert size={16} className="text-amber-300" />
          </div>
          <p className="mt-3 text-3xl font-semibold">{formatCount(current.activeIncidents)}</p>
          <p className="mt-2 text-xs text-slate-400">
            <span className={(current.criticalIncidents ?? 0) > 0 ? 'text-rose-300' : 'text-slate-400'}>
              {current.criticalIncidents ?? 0} critical open
            </span>
            <span> · Current state</span>
          </p>
        </Link>

        <Link to="/alerts?severity=CRITICAL" className="panel group p-5 hover:border-rose-400/50">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Critical alerts</span>
            <BellRing size={16} className="text-rose-300" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-rose-300">{formatCount(current.criticalAlerts)}</p>
          <p className="mt-2 text-xs text-slate-400">
            <span>{current.activeAlerts ?? 0} active alerts total</span>
          </p>
        </Link>

        <Link to="/incidents?status=RESOLVED" className="panel group p-5 hover:border-emerald-400/50">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Resolved incidents</span>
            <CheckCircle2 size={16} className="text-emerald-300" />
          </div>
          <p className="mt-3 text-3xl font-semibold">{formatCount(rangeMetrics.incidentsResolved)}</p>
          <p className="mt-2 text-xs text-slate-400">
            <span>In selected range · {current.resolvedIncidents ?? 0} all-time</span>
          </p>
        </Link>
      </>}
    </section>

    {/* MTTA / MTTR / Range Log & Incident Summary */}
    <section aria-label="Performance and volume indicators" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="panel p-5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Mean time to acknowledge (MTTA)</span>
          <Clock size={15} className="text-sky-300" />
        </div>
        <p className="mt-3 text-2xl font-semibold">{formatDurationMetric(perf.mttaMs)}</p>
        <p className="mt-1 text-xs text-slate-400">
          {perf.mttaSampleCount ? `Based on ${perf.mttaSampleCount} acknowledged incident${perf.mttaSampleCount === 1 ? '' : 's'}` : 'No acknowledged incidents in range'}
        </p>
      </div>

      <div className="panel p-5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Mean time to resolve (MTTR)</span>
          <CheckCircle2 size={15} className="text-emerald-300" />
        </div>
        <p className="mt-3 text-2xl font-semibold">{formatDurationMetric(perf.mttrMs)}</p>
        <p className="mt-1 text-xs text-slate-400">
          {perf.mttrSampleCount ? `Based on ${perf.mttrSampleCount} resolved incident${perf.mttrSampleCount === 1 ? '' : 's'}` : 'No resolved incidents in range'}
        </p>
      </div>

      <Link to="/logs" className="panel p-5 hover:border-sky-400/40">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Ingested logs (range)</span>
          <ScrollText size={15} className="text-sky-300" />
        </div>
        <p className="mt-3 text-2xl font-semibold">{formatCount(rangeMetrics.totalLogs)}</p>
        <p className="mt-1 text-xs text-slate-400">
          <span className={(rangeMetrics.errorLogs ?? 0) > 0 ? 'text-rose-300' : 'text-slate-400'}>
            {formatCount(rangeMetrics.errorLogs)} error / fatal
          </span>
        </p>
      </Link>

      <div className="panel p-5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Incidents created (range)</span>
          <ShieldAlert size={15} className="text-amber-300" />
        </div>
        <p className="mt-3 text-2xl font-semibold">{formatCount(rangeMetrics.incidentsCreated)}</p>
        <p className="mt-1 text-xs text-slate-400">
          {bySource.map(s => `${s.count} ${s.source.toLowerCase()}`).join(' · ') || 'No incidents in range'}
        </p>
      </div>
    </section>

    {/* Charts Row 1: Incident Trends + Alert Severity Distribution */}
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="panel p-5 lg:col-span-2">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Incident trends</h2>
            <p className="text-xs text-slate-400">Created vs resolved incidents in selected window (UTC)</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-300">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-sky-400" />Created</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emerald-400" />Resolved</span>
          </div>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={200}>
            <BarChart data={trends} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="created" name="Created" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="resolved" name="Resolved" fill="#34d399" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Alert severity</h2>
            <p className="text-xs text-slate-400">{totalAlertsInRange} alerts in range</p>
          </div>
          <Link to="/alerts" className="text-xs text-emerald-300 hover:underline">View all</Link>
        </div>
        {totalAlertsInRange === 0 ? <div className="flex h-48 items-center justify-center text-sm text-slate-400">
          No alerts detected in this range.
        </div> : <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={180}>
            <PieChart>
              <Pie data={(alertDist.bySeverity || []).filter(d => d.count > 0)} dataKey="count" nameKey="severity"
                innerRadius={48} outerRadius={74} paddingAngle={3}>
                {(alertDist.bySeverity || []).filter(d => d.count > 0).map(entry =>
                  <Cell key={entry.severity} fill={SEVERITY_COLORS[entry.severity]} />)}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>}
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
          {(alertDist.bySeverity || []).map(item => <div key={item.severity} className="flex items-center justify-between rounded-lg bg-[#0b1423] px-2.5 py-1.5">
            <span className="flex items-center gap-2 text-slate-300">
              <span className="size-2 rounded-full" style={{ background: SEVERITY_COLORS[item.severity] }} />
              {item.severity}
            </span>
            <span className="font-semibold">{item.count}</span>
          </div>)}
        </div>
      </section>
    </div>

    {/* Charts Row 2: Log Volume & Error Trends + Log Severity Breakdown */}
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="panel p-5 lg:col-span-2">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Log volume &amp; error trends</h2>
            <p className="text-xs text-slate-400">Ingested events vs ERROR/FATAL logs (UTC)</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-300">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-sky-400" />Total logs</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-rose-400" />Errors</span>
          </div>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={180}>
            <AreaChart data={logDist.trends || []} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="monotone" dataKey="total" name="Total logs" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.12} strokeWidth={2} />
              <Area type="monotone" dataKey="errors" name="Errors" stroke="#fb7185" fill="#fb7185" fillOpacity={0.18} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Log severity</h2>
            <p className="text-xs text-slate-400">{formatCount(totalLogsInRange)} events in range</p>
          </div>
          <Link to="/logs" className="text-xs text-emerald-300 hover:underline">Explore logs</Link>
        </div>
        <div className="space-y-3">
          {(logDist.bySeverity || []).map(item => {
            const pct = totalLogsInRange ? Math.round((item.count / totalLogsInRange) * 100) : 0
            return <Link key={item.severity} to={`/logs?severity=${item.severity}`} className="block group">
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-300 group-hover:text-white">{item.severity}</span>
                <span className="text-slate-400">{formatCount(item.count)} ({pct}%)</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div className={'h-full rounded-full ' + LOG_COLORS[item.severity]} style={{ width: `${pct}%` }} />
              </div>
            </Link>
          })}
        </div>
      </section>
    </div>

    {/* Service Health Overview Table */}
    <section className="panel p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Service health overview</h2>
          <p className="text-xs text-slate-400">
            Status values are manually assigned in Service Details and paired with live incident, alert and log counts.
          </p>
        </div>
        <Link to="/services" className="flex items-center gap-1 text-xs text-emerald-300 hover:underline">
          Manage services <ArrowUpRight size={14} />
        </Link>
      </div>
      {services.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No services registered yet.</p> :
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-xs text-slate-400">
            <tr>
              <th className="py-2.5 pr-4 font-medium">Service</th>
              <th className="py-2.5 pr-4 font-medium">Environment</th>
              <th className="py-2.5 pr-4 font-medium">Manual status</th>
              <th className="py-2.5 pr-4 font-medium">Active incidents</th>
              <th className="py-2.5 pr-4 font-medium">Active alerts</th>
              <th className="py-2.5 font-medium">Last log activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {services.map(svc => <tr key={svc._id} className="hover:bg-slate-800/30">
              <td className="py-3 pr-4 font-medium">
                <Link to={`/services/${svc._id}`} className="text-slate-100 hover:text-emerald-300">{svc.name}</Link>
              </td>
              <td className="py-3 pr-4 text-xs text-slate-400">{svc.environment}</td>
              <td className="py-3 pr-4">
                <span className={'inline-block rounded-md border px-2 py-0.5 text-xs font-medium ' + (SERVICE_TONES[svc.status] || SERVICE_TONES.Unknown)}>
                  {svc.status}
                </span>
              </td>
              <td className="py-3 pr-4">
                <span className={svc.activeIncidents > 0 ? 'font-semibold text-amber-300' : 'text-slate-400'}>
                  {svc.activeIncidents}
                </span>
              </td>
              <td className="py-3 pr-4">
                <span className={svc.activeAlerts > 0 ? 'font-semibold text-rose-300' : 'text-slate-400'}>
                  {svc.activeAlerts}
                </span>
              </td>
              <td className="py-3 text-xs text-slate-400">
                {svc.lastActivityAt ? formatDate(svc.lastActivityAt) : 'No logs received'}
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>}
    </section>

    {/* Bottom Row: Recent Incident Activity + Recent Critical Alerts */}
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Recent incident activity</h2>
            <p className="text-xs text-slate-400">Latest system detections and developer actions</p>
          </div>
          <Link to="/incidents" className="text-xs text-emerald-300 hover:underline">All incidents</Link>
        </div>
        {activities.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No incident activity recorded yet.</p> :
        <ul className="space-y-3">
          {activities.map(item => <li key={item._id} className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-[#0b1423] p-3 text-xs">
            <span className={'mt-0.5 rounded-lg p-1.5 ' + (item.actorType === 'SYSTEM' ? 'bg-amber-400/10 text-amber-300' : 'bg-emerald-400/10 text-emerald-300')}>
              {item.actorType === 'SYSTEM' ? <Bot size={14} /> : <User size={14} />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/incidents/${item.incidentId}`} className="font-semibold text-emerald-300 hover:underline">
                  {item.incidentReference}
                </Link>
                <span className={'rounded px-1.5 py-0.5 text-[10px] font-semibold ' + (incidentStatuses[item.incidentStatus] || '')}>
                  {item.incidentStatus}
                </span>
                <span className="text-slate-400">{item.actorName}</span>
              </div>
              <p className="mt-1 truncate text-slate-200">{item.description}</p>
              <p className="mt-1 text-slate-500">{item.serviceName} · {formatDate(item.timestamp)}</p>
            </div>
          </li>)}
        </ul>}
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Recent critical &amp; high alerts</h2>
            <p className="text-xs text-slate-400">Open detections requiring attention</p>
          </div>
          <Link to="/alerts" className="text-xs text-emerald-300 hover:underline">Alert Center</Link>
        </div>
        {!(alertDist.recentCriticalAlerts || []).length ?
          <p className="py-6 text-center text-sm text-slate-400">No open high or critical alerts.</p> :
        <ul className="space-y-3">
          {alertDist.recentCriticalAlerts.map(alert => <li key={alert._id} className="rounded-xl border border-slate-800/80 bg-[#0b1423] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={'rounded px-1.5 py-0.5 font-semibold ' + (tones[alert.severity] || '')}>{alert.severity}</span>
                <Link to="/alerts" className="font-semibold text-slate-100 hover:text-emerald-300">{alert.title}</Link>
              </div>
              <span className="text-slate-400">{alert.matchingCount} matches</span>
            </div>
            <p className="mt-1.5 text-slate-400">
              {alert.serviceName} ({alert.environment}) · {alert.status} · {formatDate(alert.lastDetectedAt)}
            </p>
          </li>)}
        </ul>}
      </section>
    </div>
  </div>
}
