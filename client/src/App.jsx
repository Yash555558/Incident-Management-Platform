import { useEffect, useRef } from 'react'
import { Link, NavLink, useMatch, useLocation, Navigate } from 'react-router-dom'
import { Activity, BellRing, ChevronRight, CircleAlert, ListChecks,
  LayoutDashboard, Menu, ScrollText, Waypoints, X } from 'lucide-react'
import Dashboard from './dashboard/Dashboard'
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

export default function App() {
  const { user, logout, resetDemo, busy } = useAuth()
  const drawer = useRef(null)
  const { pathname } = useLocation()
  const [health, refresh] = useHealth()
  const incident = useMatch('/incidents/:id')
  const services = useMatch('/services/:id?')
  const page = pages.find(([path]) => path === (incident ? '/incidents' : services ? '/services' : pathname))
  useEffect(() => { drawer.current?.open && drawer.current.close() }, [pathname])
  if (!page) return <Navigate to="/" replace />
  const [, name] = page
  return <>
    <aside className="fixed inset-y-0 hidden w-60 border-r border-slate-800 bg-[#0d1524] lg:block"><Sidebar /></aside>
    <dialog ref={drawer} className="m-0 h-dvh max-h-none w-64 bg-[#0d1524] text-white backdrop:bg-black/60" aria-label="Navigation">
      <Sidebar close={() => drawer.current.close()} />
    </dialog>
    <div className="lg:ml-60">
      <header className="flex h-16 items-center gap-3 border-b border-slate-800 px-5 text-sm sm:px-10">
        <button className="lg:hidden" aria-label="Open navigation" onClick={() => drawer.current.showModal()}><Menu /></button>
        <span className="text-slate-400">OpsPulse</span><ChevronRight size={15} /><span className="truncate">{name}</span>
        <div className="ml-auto flex min-w-fit items-center gap-3 sm:gap-4">
          {user.isDemo && <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-xs font-medium text-amber-200">
            Demo Workspace
          </span>}
          {user.isDemo && !user.isDemoTemplate && <button type="button" disabled={busy} onClick={resetDemo}
            className="text-xs text-slate-400 hover:text-slate-200 disabled:opacity-60">Reset demo</button>}
          <span className="hidden max-w-48 truncate text-slate-400 sm:block">{user.fullName}</span>
          <button disabled={busy} onClick={logout} className="text-emerald-300 disabled:opacity-60">{busy ? 'Signing out...' : 'Sign out'}</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:p-10">
        {incident ? <IncidentDetail key={incident.params.id} id={incident.params.id} /> :
          pathname === '/incidents' ? <Incidents /> : pathname === '/alert-rules' || pathname === '/alerts' ?
          <Alerts key={pathname} rules={pathname === '/alert-rules'} /> : pathname === '/logs' ? <LogExplorer /> :
          services ? <Services id={services.params.id} /> : <Dashboard health={health} onRefreshHealth={refresh} />}
      </main>
    </div>
  </>
}
