import { useEffect, useState } from 'react'
import { NavLink, Navigate, useLocation, useMatch, useNavigate } from 'react-router-dom'
import {
  Activity, BellRing, CircleAlert, LayoutDashboard, ListChecks,
  LogOut, Menu, PanelLeftClose, PanelLeftOpen, RotateCcw,
  ScrollText, Search, Waypoints,
} from 'lucide-react'
import Dashboard from './dashboard/Dashboard'
import Incidents from './incidents/Incidents'
import IncidentDetail from './incidents/IncidentDetail'
import Alerts from './alerts/Alerts'
import LogExplorer from './logs/LogExplorer'
import Services from './services/Services'
import { useAuth } from './useAuth'
import { useHealth } from './useHealth'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from '@/components/ui/command'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

const navGroups = [
  {
    label: 'Monitor',
    items: [
      { path: '/', name: 'Overview', icon: LayoutDashboard },
      { path: '/services', name: 'Services', icon: Waypoints },
      { path: '/logs', name: 'Log Explorer', icon: ScrollText },
    ],
  },
  {
    label: 'Respond',
    items: [
      { path: '/incidents', name: 'Incidents', icon: CircleAlert },
      { path: '/alerts', name: 'Alert Center', icon: BellRing },
      { path: '/alert-rules', name: 'Alert Rules', icon: ListChecks },
    ],
  },
]

const allPages = navGroups.flatMap(g => g.items)

function SidebarContent({ collapsed = false, onNavigate, onToggleCollapse }) {
  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-14 items-center border-b border-sidebar-border px-3', collapsed ? 'justify-center' : 'justify-between')}>
        <NavLink to="/" onClick={onNavigate} className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-emerald-400 text-zinc-950">
            <Activity className="size-4" />
          </span>
          {!collapsed && <span>OpsPulse</span>}
        </NavLink>
        {onToggleCollapse && !collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
        {navGroups.map(group => (
          <div key={group.label} className="space-y-1">
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                {group.label}
              </p>
            )}
            {group.items.map(({ path, name, icon: Icon }) => {
              const link = (
                <NavLink
                  key={path}
                  to={path}
                  end={path === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                      collapsed && 'justify-center px-0',
                      isActive
                        ? 'bg-zinc-800/80 text-foreground'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" />
                  {!collapsed && <span className="truncate">{name}</span>}
                </NavLink>
              )
              if (!collapsed) return link
              return (
                <Tooltip key={path}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right">{name}</TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        ))}
      </nav>

      <div className={cn('border-t border-sidebar-border p-3', collapsed && 'flex justify-center p-2')}>
        {onToggleCollapse && collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
                className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
              >
                <PanelLeftOpen className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand sidebar</TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-zinc-500">
            <span className="font-mono">OpsPulse</span>
            <span className="font-mono">v0.2</span>
          </div>
        )}
      </div>
    </div>
  )
}

export default function App() {
  const { user, logout, resetDemo, busy } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [health, refresh] = useHealth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)

  const incident = useMatch('/incidents/:id')
  const services = useMatch('/services/:id?')
  const activePath = incident ? '/incidents' : services ? '/services' : pathname
  const page = allPages.find(p => p.path === activePath)

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen(open => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!page) return <Navigate to="/" replace />

  return (
    <TooltipProvider>
      <div className="min-h-dvh bg-background text-foreground">
        {/* Desktop collapsible sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-30 hidden border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:block',
            collapsed ? 'w-14' : 'w-56'
          )}
        >
          <SidebarContent collapsed={collapsed} onToggleCollapse={() => setCollapsed(c => !c)} />
        </aside>

        {/* Mobile drawer */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-64 bg-sidebar p-0" showCloseButton={false}>
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        {/* Main column */}
        <div className={cn('flex min-h-dvh flex-col transition-[margin] duration-200', collapsed ? 'lg:ml-14' : 'lg:ml-56')}>
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-sm sm:px-6">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4" />
            </Button>

            <Breadcrumb className="min-w-0">
              <BreadcrumbList>
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <span className="text-xs text-muted-foreground">Workspace</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:inline-flex" />
                <BreadcrumbItem>
                  <BreadcrumbPage className="truncate text-sm">{page.name}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            <div className="ml-auto flex min-w-fit items-center gap-2 sm:gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCommandOpen(true)}
                className="hidden h-8 gap-2 px-2.5 text-xs font-normal text-muted-foreground md:inline-flex"
              >
                <Search className="size-3.5" />
                <span>Jump to...</span>
                <kbd className="ml-2 rounded border border-border bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  Ctrl K
                </kbd>
              </Button>

              {user.isDemo && (
                <Badge variant="warning" className="hidden sm:inline-flex">
                  Demo Workspace
                </Badge>
              )}

              {user.isDemo && !user.isDemoTemplate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={resetDemo}
                  className="hidden h-8 px-2 text-xs text-muted-foreground hover:text-foreground sm:inline-flex"
                >
                  <RotateCcw className="size-3.5" />
                  Reset demo
                </Button>
              )}

              <Separator orientation="vertical" className="hidden h-5 sm:block" />

              <span className="hidden max-w-36 truncate text-xs text-muted-foreground sm:inline">
                {user.fullName}
              </span>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={logout}
                className="h-8 px-2.5 text-xs text-zinc-300 hover:text-foreground"
              >
                <LogOut className="size-3.5" />
                <span>{busy ? 'Signing out...' : 'Sign out'}</span>
              </Button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {incident ? (
              <IncidentDetail key={incident.params.id} id={incident.params.id} />
            ) : pathname === '/incidents' ? (
              <Incidents />
            ) : pathname === '/alert-rules' || pathname === '/alerts' ? (
              <Alerts key={pathname} rules={pathname === '/alert-rules'} />
            ) : pathname === '/logs' ? (
              <LogExplorer />
            ) : services ? (
              <Services id={services.params.id} />
            ) : (
              <Dashboard health={health} onRefreshHealth={refresh} />
            )}
          </main>
        </div>

        {/* Keyboard Command Dialog */}
        <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
          <CommandInput placeholder="Navigate to page..." />
          <CommandList>
            <CommandEmpty>No matching pages.</CommandEmpty>
            {navGroups.map(group => (
              <CommandGroup key={group.label} heading={group.label}>
                {group.items.map(({ path, name, icon: Icon }) => (
                  <CommandItem
                    key={path}
                    onSelect={() => {
                      navigate(path)
                      setCommandOpen(false)
                    }}
                  >
                    <Icon />
                    <span>{name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </CommandDialog>
      </div>
    </TooltipProvider>
  )
}
