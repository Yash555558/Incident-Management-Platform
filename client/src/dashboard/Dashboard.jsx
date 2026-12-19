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
import { api, date as formatDate } from '../alerts/catalog'
import { useAuth } from '../useAuth'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NumberTicker } from '@/components/ui/number-ticker'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const RANGES = [
  ['24h', 'Last 24h'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['custom', 'Custom'],
]

const SERVICE_BADGE = {
  Operational: 'healthy',
  Degraded: 'warning',
  Down: 'critical',
  Maintenance: 'info',
  Unknown: 'secondary',
}

const ALERT_BADGE = {
  LOW: 'info',
  MEDIUM: 'warning',
  HIGH: 'warning',
  CRITICAL: 'critical',
}

const INCIDENT_STATUS_BADGE = {
  OPEN: 'critical',
  INVESTIGATING: 'info',
  MITIGATED: 'warning',
  RESOLVED: 'healthy',
}

const SEVERITY_COLORS = {
  LOW: '#60a5fa',
  MEDIUM: '#fbbf24',
  HIGH: '#f97316',
  CRITICAL: '#f87171',
}

const LOG_COLORS = {
  DEBUG: 'bg-zinc-600',
  INFO: 'bg-blue-400',
  WARN: 'bg-amber-400',
  ERROR: 'bg-orange-400',
  FATAL: 'bg-red-400',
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
  return (
    <div className="rounded-md border border-border bg-zinc-950 px-3 py-2 text-xs shadow-lg">
      {label && <p className="mb-1.5 font-mono text-[11px] text-zinc-400">{label}</p>}
      <div className="space-y-1">
        {payload.map(entry => (
          <p key={entry.name} className="flex items-center justify-between gap-4 text-zinc-300">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: entry.color }} />
              {entry.name}
            </span>
            <span className="font-mono font-medium text-foreground">{entry.value}</span>
          </p>
        ))}
      </div>
    </div>
  )
}

function KpiSkeleton() {
  return (
    <Card className="p-5">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="mt-3 h-7 w-16" />
      <Skeleton className="mt-2.5 h-3 w-28" />
    </Card>
  )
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Overview</h1>
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-zinc-400"
            >
              <span className={cn('size-1.5 rounded-full', health.db ? 'bg-emerald-400' : 'bg-amber-400')} />
              <Server className="size-3" />
              <span>{!health.time ? 'Checking' : health.api ? 'API' : 'Offline'}</span>
              <span className="text-zinc-700">/</span>
              <Database className="size-3" />
              <span>{!health.time ? 'Checking' : health.db ? 'MongoDB' : 'Disconnected'}</span>
            </div>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor service health, incident velocity, and alert volume across your workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Date range"
            className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs"
          >
            {RANGES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setRange(value)
                  if (value !== 'custom') setAppliedCustom(null)
                }}
                aria-pressed={range === value}
                className={cn(
                  'rounded-sm px-2.5 py-1.5 font-medium transition-colors',
                  range === value
                    ? 'bg-zinc-800 text-foreground'
                    : 'text-muted-foreground hover:text-zinc-200'
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={refreshAll} disabled={state.loading}>
            <RefreshCw className={cn('size-3.5', state.loading && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Custom range picker */}
      {range === 'custom' && (
        <form onSubmit={applyCustomRange} className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4 text-xs">
          <label className="space-y-1.5 text-zinc-300">
            <span className="block text-[11px] font-medium text-muted-foreground">From (UTC)</span>
            <Input type="date" className="h-8 w-auto text-xs" value={customFrom} onChange={e => setCustomFrom(e.target.value)} required />
          </label>
          <label className="space-y-1.5 text-zinc-300">
            <span className="block text-[11px] font-medium text-muted-foreground">To (UTC)</span>
            <Input type="date" className="h-8 w-auto text-xs" value={customTo} onChange={e => setCustomTo(e.target.value)} required />
          </label>
          <Button type="submit" size="sm">Apply range</Button>
          <span className="pb-1.5 text-[11px] text-muted-foreground">Maximum 90 days</span>
        </form>
      )}

      {/* Quick actions bar */}
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link to="/services"><Plus className="size-3.5 text-emerald-400" />Register service</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/alert-rules"><ListChecks className="size-3.5 text-amber-400" />Create alert rule</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/incidents"><CircleAlert className="size-3.5 text-red-400" />Report incident</Link>
        </Button>
        {isDemo && (
          <Button type="button" size="sm" disabled={simulating} onClick={simulateIncident}>
            <Activity className="size-3.5" />
            {simulating ? 'Simulating...' : 'Simulate Incident'}
          </Button>
        )}
        {simNotice && <span role="status" className="text-xs text-emerald-400">{simNotice}</span>}
      </div>

      {/* Error state */}
      {state.error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-red-400" />
            <span>{state.error}</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={refreshAll}>Retry</Button>
        </div>
      )}

      {/* Onboarding empty state */}
      {isBrandNew && (
        <Card className="p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">Getting started</p>
              <h2 className="mt-1.5 text-lg font-semibold text-foreground">No services registered yet</h2>
              <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                Register your first service to generate an ingestion API key, configure alert thresholds, and start tracking incidents.
              </p>
            </div>
            <Button asChild className="shrink-0">
              <Link to="/services"><Waypoints className="size-4" />Register your first service</Link>
            </Button>
          </div>
        </Card>
      )}

      {/* Primary KPIs */}
      <section aria-label="Key operational metrics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {state.loading && !ov ? Array.from({ length: 4 }).map((_, i) => <KpiSkeleton key={i} />) : (
          <>
            <Link to="/services" className="group rounded-lg border border-border bg-card p-5 transition-colors hover:border-zinc-700">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Services</span>
                <Waypoints className="size-4 text-zinc-500 transition-colors group-hover:text-emerald-400" />
              </div>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                <NumberTicker value={current.totalServices} />
              </p>
              <p className="mt-1.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                <span className="text-emerald-400">{current.operationalServices ?? 0} operational</span>
                {(current.degradedServices ?? 0) > 0 && <span className="text-amber-400">{current.degradedServices} degraded</span>}
                {(current.downServices ?? 0) > 0 && <span className="text-red-400">{current.downServices} down</span>}
              </p>
            </Link>

            <Link to="/incidents" className="group rounded-lg border border-border bg-card p-5 transition-colors hover:border-zinc-700">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Active incidents</span>
                <CircleAlert className="size-4 text-zinc-500 transition-colors group-hover:text-amber-400" />
              </div>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                <NumberTicker value={current.activeIncidents} />
              </p>
              <p className="mt-1.5 text-xs text-muted-foreground">
                <span className={(current.criticalIncidents ?? 0) > 0 ? 'text-red-400' : 'text-muted-foreground'}>
                  {current.criticalIncidents ?? 0} critical open
                </span>
                <span> · Current state</span>
              </p>
            </Link>

            <div className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>MTTA</span>
                <Clock className="size-4 text-zinc-500" />
              </div>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                {formatDurationMetric(perf.mttaMs)}
              </p>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {perf.mttaSampleCount
                  ? `${perf.mttaSampleCount} acknowledged in range`
                  : 'Average time to acknowledge'}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>MTTR</span>
                <CheckCircle2 className="size-4 text-zinc-500" />
              </div>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                {formatDurationMetric(perf.mttrMs)}
              </p>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {perf.mttrSampleCount
                  ? `${perf.mttrSampleCount} resolved in range`
                  : 'Average time to resolve'}
              </p>
            </div>
          </>
        )}
      </section>

      {/* Secondary metrics strip (compact, lower visual weight) */}
      <section
        aria-label="Volume and alert indicators"
        className="grid grid-cols-2 divide-y divide-border rounded-lg border border-border bg-zinc-950 sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <Link to="/alerts?severity=CRITICAL" className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-zinc-900/60">
          <div>
            <p className="text-[11px] text-muted-foreground">Critical alerts</p>
            <p className={cn('mt-0.5 font-mono text-lg font-semibold', (current.criticalAlerts ?? 0) > 0 ? 'text-red-400' : 'text-foreground')}>
              {formatCount(current.criticalAlerts)}
            </p>
            <p className="text-[11px] text-zinc-500">{current.activeAlerts ?? 0} active total</p>
          </div>
          <BellRing className="size-4 text-zinc-600" />
        </Link>

        <Link to="/incidents?status=RESOLVED" className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-zinc-900/60">
          <div>
            <p className="text-[11px] text-muted-foreground">Resolved (range)</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-foreground">{formatCount(rangeMetrics.incidentsResolved)}</p>
            <p className="text-[11px] text-zinc-500">{current.resolvedIncidents ?? 0} all-time</p>
          </div>
          <CheckCircle2 className="size-4 text-zinc-600" />
        </Link>

        <Link to="/logs" className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-zinc-900/60">
          <div>
            <p className="text-[11px] text-muted-foreground">Ingested logs</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-foreground">{formatCount(rangeMetrics.totalLogs)}</p>
            <p className={cn('text-[11px]', (rangeMetrics.errorLogs ?? 0) > 0 ? 'text-red-400' : 'text-zinc-500')}>
              {formatCount(rangeMetrics.errorLogs)} error / fatal
            </p>
          </div>
          <ScrollText className="size-4 text-zinc-600" />
        </Link>

        <div className="flex items-center justify-between px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">Incidents created</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-foreground">{formatCount(rangeMetrics.incidentsCreated)}</p>
            <p className="truncate text-[11px] text-zinc-500">
              {bySource.map(s => `${s.count} ${s.source.toLowerCase()}`).join(' · ') || 'None in range'}
            </p>
          </div>
          <ShieldAlert className="size-4 shrink-0 text-zinc-600" />
        </div>
      </section>

      {/* Charts Row 1 */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Incident activity</CardTitle>
              <CardDescription>Created vs resolved incidents in selected window (UTC)</CardDescription>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-blue-400" />Created</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-emerald-400" />Resolved</span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={200}>
                <BarChart data={trends} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                  <Bar dataKey="created" name="Created" fill="#60a5fa" radius={[3, 3, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="resolved" name="Resolved" fill="#34d399" radius={[3, 3, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Alert severity</CardTitle>
              <CardDescription>{totalAlertsInRange} alerts in range</CardDescription>
            </div>
            <Link to="/alerts" className="text-xs text-emerald-400 hover:underline">View all</Link>
          </CardHeader>
          <CardContent>
            {totalAlertsInRange === 0 ? (
              <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">
                No alerts detected in this range.
              </div>
            ) : (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={170}>
                  <PieChart>
                    <Pie
                      data={(alertDist.bySeverity || []).filter(d => d.count > 0)}
                      dataKey="count"
                      nameKey="severity"
                      innerRadius={46}
                      outerRadius={70}
                      paddingAngle={2}
                      strokeWidth={0}
                    >
                      {(alertDist.bySeverity || []).filter(d => d.count > 0).map(entry => (
                        <Cell key={entry.severity} fill={SEVERITY_COLORS[entry.severity]} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              {(alertDist.bySeverity || []).map(item => (
                <div key={item.severity} className="flex items-center justify-between rounded-md border border-border bg-zinc-950 px-2.5 py-1.5">
                  <span className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <span className="size-2 rounded-full" style={{ background: SEVERITY_COLORS[item.severity] }} />
                    {item.severity}
                  </span>
                  <span className="font-mono font-medium text-foreground">{item.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Log volume</CardTitle>
              <CardDescription>Total ingested events vs ERROR/FATAL logs (UTC)</CardDescription>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-blue-400" />Total</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-red-400" />Errors</span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={180}>
                <AreaChart data={logDist.trends || []} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="total" name="Total logs" stroke="#60a5fa" fill="#60a5fa" fillOpacity={0.08} strokeWidth={1.75} />
                  <Area type="monotone" dataKey="errors" name="Errors" stroke="#f87171" fill="#f87171" fillOpacity={0.14} strokeWidth={1.75} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Log distribution</CardTitle>
              <CardDescription>{formatCount(totalLogsInRange)} events in range</CardDescription>
            </div>
            <Link to="/logs" className="text-xs text-emerald-400 hover:underline">Explore</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(logDist.bySeverity || []).map(item => {
              const pct = totalLogsInRange ? Math.round((item.count / totalLogsInRange) * 100) : 0
              return (
                <Link key={item.severity} to={`/logs?severity=${item.severity}`} className="group block">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-mono text-[11px] font-medium text-zinc-300 group-hover:text-foreground">
                      {item.severity}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {formatCount(item.count)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <div className={cn('h-full rounded-full transition-all', LOG_COLORS[item.severity])} style={{ width: `${pct}%` }} />
                  </div>
                </Link>
              )
            })}
          </CardContent>
        </Card>
      </div>

      {/* Service Health Table */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Service health</CardTitle>
            <CardDescription>Manually assigned status paired with live incident, alert, and log counts.</CardDescription>
          </div>
          <Link to="/services" className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline">
            Manage services <ArrowUpRight className="size-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No services registered yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Service</TableHead>
                  <TableHead>Environment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Incidents</TableHead>
                  <TableHead>Alerts</TableHead>
                  <TableHead>Last log activity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.map(svc => (
                  <TableRow key={svc._id}>
                    <TableCell className="font-medium">
                      <Link to={`/services/${svc._id}`} className="text-foreground hover:text-emerald-400">
                        {svc.name}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{svc.environment}</TableCell>
                    <TableCell>
                      <Badge variant={SERVICE_BADGE[svc.status] || 'secondary'}>{svc.status}</Badge>
                    </TableCell>
                    <TableCell className={cn('font-mono text-xs', svc.activeIncidents > 0 ? 'font-medium text-amber-400' : 'text-muted-foreground')}>
                      {svc.activeIncidents}
                    </TableCell>
                    <TableCell className={cn('font-mono text-xs', svc.activeAlerts > 0 ? 'font-medium text-red-400' : 'text-muted-foreground')}>
                      {svc.activeAlerts}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {svc.lastActivityAt ? formatDate(svc.lastActivityAt) : 'No logs received'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Bottom Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent incident activity</CardTitle>
              <CardDescription>Latest system detections and developer actions</CardDescription>
            </div>
            <Link to="/incidents" className="text-xs text-emerald-400 hover:underline">All incidents</Link>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No incident activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {activities.map(item => (
                  <li key={item._id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span className={cn(
                      'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-zinc-950',
                      item.actorType === 'SYSTEM' ? 'text-amber-400' : 'text-emerald-400'
                    )}>
                      {item.actorType === 'SYSTEM' ? <Bot className="size-3.5" /> : <User className="size-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/incidents/${item.incidentId}`} className="font-mono font-medium text-emerald-400 hover:underline">
                          {item.incidentReference}
                        </Link>
                        <Badge variant={INCIDENT_STATUS_BADGE[item.incidentStatus] || 'secondary'} className="px-1.5 py-0 text-[10px]">
                          {item.incidentStatus}
                        </Badge>
                        <span className="text-muted-foreground">{item.actorName}</span>
                      </div>
                      <p className="mt-1 truncate text-zinc-200">{item.description}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        {item.serviceName} · {formatDate(item.timestamp)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Critical &amp; high alerts</CardTitle>
              <CardDescription>Open detections requiring attention</CardDescription>
            </div>
            <Link to="/alerts" className="text-xs text-emerald-400 hover:underline">Alert Center</Link>
          </CardHeader>
          <CardContent>
            {!(alertDist.recentCriticalAlerts || []).length ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No open high or critical alerts.</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {alertDist.recentCriticalAlerts.map(alert => (
                  <li key={alert._id} className="py-3 text-xs first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge variant={ALERT_BADGE[alert.severity] || 'secondary'}>{alert.severity}</Badge>
                        <Link to="/alerts" className="truncate font-medium text-foreground hover:text-emerald-400">
                          {alert.title}
                        </Link>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {alert.matchingCount} matches
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-zinc-500">
                      {alert.serviceName} ({alert.environment}) · {alert.status} · {formatDate(alert.lastDetectedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
