import { useEffect, useRef } from 'react'
import { Link, NavLink, useMatch, useLocation, Navigate } from 'react-router-dom'
import { Activity, ArrowUpRight, BellRing, ChevronRight, CircleAlert, Database,
  ListChecks, LayoutDashboard, Menu, RefreshCw, ScrollText, Server, Waypoints, X } from 'lucide-react'
import Incidents from './incidents/Incidents'
import IncidentDetail from './incidents/IncidentDetail'
import Alerts from './alerts/Alerts'
import LogExplorer from './logs/LogExplorer'
import Services from './services/Services'
import { useAuth } from './useAuth'
import { useHealth } from './useHealth'

const pages = [
  ['/', 'Overview', LayoutDashboard],
  ['/services', 'Services', Waypoints, 'Track the applications your team operates.'],
  ['/incidents', 'Incidents', CircleAlert, 'Investigate disruptions and follow their resolution.'],
  ['/logs', 'Log Explorer', ScrollText, 'Search application events across your services.'],
  ['/alert-rules', 'Alert Rules', ListChecks, 'Set thresholds for incoming service logs.'],
  ['/alerts', 'Alert Center', BellRing, 'Review, acknowledge and resolve detections.'],
]

function Sidebar({ close }) {
  return <div className="flex h-full flex-col p-5">
    <div className="flex items-center gap-3 px-2 text-xl font-bold tracking-tight">
      <span className="rounded-xl bg-emerald-400 p-2 text-slate-950"><Activity /></span>OpsPulse
      {close && <button className="ml-auto" aria-label="Close navigation" onClick={close}><X /></button>}
    </div>
    <p className="label mt-12 mb-3 px-3">Workspace</p>
    <nav className="space-y-1">
      {pages.map(([path, name, Icon]) => <NavLink key={path} to={path} onClick={close}
        className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-slate-400 hover:bg-slate-800 aria-[current=page]:bg-emerald-400/10 aria-[current=page]:text-emerald-300">
        <Icon size={19} />{name}
      </NavLink>)}
    </nav>
    <div className="mt-auto border-t border-slate-800 px-3 pt-5 text-xs text-slate-400">OpsPulse &nbsp; / &nbsp; v0.1</div>
  </div>
}

function Overview({ health: { api, db, time } }) {
  const message = !time ? 'Checking connections' : !api ? 'API unreachable' :
    db ? 'Platform connected' : 'Database disconnected'
  return <>
    <section className="panel relative overflow-hidden p-6 sm:p-8">
      <div className="gridlines" aria-hidden="true">
        <svg viewBox="0 0 400 130" className="h-full w-full" fill="none">
          <path d="M0 72H96L117 53L142 89L176 15L209 115L232 72H290L304 57L319 72H400"
            stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="319" cy="72" r="6" fill="currentColor" />
        </svg>
      </div>
      <div className="relative">
        <p className="label">Platform health</p>
        <h2 role="status" className="my-3 flex items-center gap-3 text-xl font-semibold sm:text-2xl">
          <span className={'size-2.5 shrink-0 rounded-full ' + (db ? 'bg-emerald-400' : 'bg-amber-400')} />
          {message}
        </h2>
        <p className="text-sm text-slate-400">{time ? 'Last checked at ' + time.toLocaleTimeString() : 'Waiting for response'} · Every 30s</p>
      </div>
      <div className="relative mt-8 grid gap-4 border-t border-slate-700/60 pt-5 sm:grid-cols-2">
        {[[Server, 'Express API', api, 'Reachable', 'Offline'],
          [Database, 'MongoDB', db, 'Connected', api ? 'Disconnected' : 'Unknown']]
          .map(([Icon, name, ok, good, bad]) => <div key={name} className="flex items-center gap-3 text-sm">
            <Icon size={18} className="text-slate-400" />{name}
            <span className={ok ? 'text-emerald-300' : 'text-amber-300'}>{time ? ok ? good : bad : 'Checking'}</span>
          </div>)}
      </div>
    </section>
    <h2 className="mt-9 mb-4 text-lg font-semibold">Workspace</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      {pages.slice(1).map(([path, name, Icon, description]) =>
        <Link key={path} to={path} className="panel group p-5 hover:border-emerald-400/50">
          <ArrowUpRight size={18} className="float-right text-slate-500 group-hover:text-emerald-300" />
          <Icon className={path === '/incidents' ? 'text-amber-300' : 'text-emerald-300'} />
          <h3 className="mt-4 font-semibold">{name}</h3>
          <p className="mt-1 text-sm text-slate-400">{description}</p>
        </Link>)}
    </div>
  </>
}

export default function App() {
  const { user, logout, busy } = useAuth()
  const drawer = useRef(null)
  const { pathname } = useLocation()
  const [health, refresh] = useHealth()
  const incident = useMatch('/incidents/:id')
  const services = useMatch('/services/:id?')
  const page = pages.find(([path]) => path === (incident ? '/incidents' : services ? '/services' : pathname))
  useEffect(() => { drawer.current?.open && drawer.current.close() }, [pathname])
  if (!page) return <Navigate to="/" replace />
  const [, name, Icon, description] = page
  return <>
    <aside className="fixed inset-y-0 hidden w-60 border-r border-slate-800 bg-[#0d1524] lg:block"><Sidebar /></aside>
    <dialog ref={drawer} className="m-0 h-dvh max-h-none w-64 bg-[#0d1524] text-white backdrop:bg-black/60" aria-label="Navigation">
      <Sidebar close={() => drawer.current.close()} />
    </dialog>
    <div className="lg:ml-60">
      <header className="flex h-16 items-center gap-3 border-b border-slate-800 px-5 text-sm sm:px-10">
        <button className="lg:hidden" aria-label="Open navigation" onClick={() => drawer.current.showModal()}><Menu /></button>
        <span className="text-slate-400">OpsPulse</span><ChevronRight size={15} /><span className="truncate">{name}</span>
        <div className="ml-auto flex min-w-fit items-center gap-4">
          <span className="hidden max-w-48 truncate text-slate-400 sm:block">{user.fullName}</span>
          <button disabled={busy} onClick={logout} className="text-emerald-300 disabled:opacity-60">{busy ? 'Signing out...' : 'Sign out'}</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:p-10">
        {incident ? <IncidentDetail key={incident.params.id} id={incident.params.id} /> :
          pathname === '/incidents' ? <Incidents /> : pathname === '/alert-rules' || pathname === '/alerts' ?
          <Alerts key={pathname} rules={pathname === '/alert-rules'} /> : pathname === '/logs' ? <LogExplorer /> : services ? <Services id={services.params.id} /> : <>
        <div className="mb-7 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{name}</h1>
          {!description && <button onClick={refresh} disabled={health.checking}
            className="panel flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-800">
            <RefreshCw size={15} className={health.checking ? 'animate-spin' : ''} /> Refresh
          </button>}
        </div>
        {description ? <section className="panel px-5 py-16 text-center">
          <Icon className="mx-auto mb-4 text-emerald-300" />
          <h2>{description}</h2>
          <p className="mt-2 text-sm text-slate-400">This module is planned for a later milestone.</p>
          <Link to="/" className="mt-6 inline-block text-sm text-emerald-300">Back to overview</Link>
        </section> : <Overview health={health} />}
        </>}
      </main>
    </div>
  </>
}
