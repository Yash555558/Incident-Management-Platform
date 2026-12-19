import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity, ArrowRight, BellRing, Check, CircleAlert, Copy, Eye, EyeOff,
  LoaderCircle, Play, ScrollText, ShieldCheck, Waypoints,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { GridPattern } from '@/components/ui/grid-pattern'
import { useAuth } from './useAuth'

const PIPELINE_STEPS = [
  { icon: Waypoints, label: 'Ingest', detail: 'Services push structured logs via API keys' },
  { icon: BellRing, label: 'Detect', detail: 'Threshold rules evaluate severity spikes' },
  { icon: CircleAlert, label: 'Respond', detail: 'Track lifecycle, notes and resolution timeline' },
]

export default function AuthPage({ action }) {
  const register = action === 'register'
  const { authenticate, launchDemo, busy } = useAuth()
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const title = register ? 'Create account' : 'Sign in'

  async function copy(label, value) {
    try {
      await navigator.clipboard?.writeText(value)
      setCopied(label)
      setTimeout(() => setCopied(''), 1800)
    } catch {
      setCopied('')
    }
  }

  async function startDemo() {
    setError('')
    try {
      await launchDemo()
    } catch (err) {
      setError(err.message)
    }
  }

  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (register && !fields.fullName.trim()) return setError('Enter your full name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) return setError('Enter a valid email address.')
    if (!fields.password.trim() || fields.password.length < 8 || new TextEncoder().encode(fields.password).length > 72)
      return setError('Use at least 8 characters and no more than 72 bytes for your password.')
    setError('')
    try {
      await authenticate(action, fields)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Left: Auth form column */}
      <div className="flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-foreground">
            <span className="flex size-7 items-center justify-center rounded-md bg-emerald-400 text-zinc-950">
              <Activity className="size-4" />
            </span>
            OpsPulse
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">operations console</span>
        </header>

        <section className="mx-auto my-10 w-full max-w-sm">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {register ? 'Create your account' : 'Welcome back'}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {register
                ? 'Set up a workspace to monitor services and manage incidents.'
                : 'Sign in to access your operational workspace.'}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {register && (
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full name</Label>
                <Input
                  id="fullName"
                  name="fullName"
                  required
                  maxLength={100}
                  autoComplete="name"
                  placeholder="Alex Morgan"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                placeholder="you@company.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={visible ? 'text' : 'password'}
                  required
                  autoComplete={register ? 'new-password' : 'current-password'}
                  placeholder={register ? 'At least 8 characters' : 'Enter your password'}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                >
                  {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}

            <Button type="submit" disabled={busy} className="w-full">
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" aria-label="Submitting" />
              ) : (
                <>
                  {title}
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-muted-foreground">
            {register ? 'Already registered?' : 'New to OpsPulse?'}{' '}
            <Link
              className="font-medium text-emerald-400 underline-offset-4 hover:underline"
              to={register ? '/login' : '/register'}
            >
              {register ? 'Sign in' : 'Create account'}
            </Link>
          </p>

          {!register && (
            <div className="mt-6">
              <div className="relative my-5 flex items-center">
                <Separator className="flex-1" />
                <span className="px-3 text-[11px] uppercase tracking-wider text-muted-foreground">or</span>
                <Separator className="flex-1" />
              </div>

              <div className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">Interactive demo</span>
                  <Badge variant="healthy">Isolated workspace</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Launch a private copy pre-loaded with services, logs, alert rules, and incidents.
                </p>

                <div className="mt-3 space-y-1.5 rounded-md border border-border bg-zinc-950 p-2.5 font-mono text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-zinc-300">
                      <span className="text-zinc-500">Email: </span>demo@opspulse.com
                    </span>
                    <button
                      type="button"
                      onClick={() => copy('email', 'demo@opspulse.com')}
                      aria-label="Copy demo email"
                      className="shrink-0 text-zinc-500 transition-colors hover:text-zinc-200"
                    >
                      {copied === 'email' ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-zinc-300">
                      <span className="text-zinc-500">Password: </span>OpsPulseDemo2026!
                    </span>
                    <button
                      type="button"
                      onClick={() => copy('password', 'OpsPulseDemo2026!')}
                      aria-label="Copy demo password"
                      className="shrink-0 text-zinc-500 transition-colors hover:text-zinc-200"
                    >
                      {copied === 'password' ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={startDemo}
                  className="mt-3 w-full border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200"
                >
                  <Play className="size-3.5" />
                  Launch Interactive Demo
                </Button>
              </div>
            </div>
          )}
        </section>

        <footer className="flex items-center justify-between text-[11px] text-zinc-500">
          <span>OpsPulse Incident Management</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" />
            Session-scoped authentication
          </span>
        </footer>
      </div>

      {/* Right: Restrained architectural showcase (desktop only) */}
      <aside className="relative hidden overflow-hidden border-l border-border bg-zinc-950 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <GridPattern
          width={32}
          height={32}
          className="[mask-image:radial-gradient(ellipse_at_center,white_25%,transparent_80%)] opacity-60"
        />

        <div className="relative z-10 flex items-center gap-2 text-xs text-muted-foreground">
          <ScrollText className="size-3.5 text-emerald-400" />
          <span className="font-mono">incident-pipeline · real-time ingestion</span>
        </div>

        <div className="relative z-10 mx-auto w-full max-w-md space-y-6">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Clarity when services degrade.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Centralize structured log ingestion, threshold alerting, and incident investigation in one focused engineering workspace.
            </p>
          </div>

          {/* Schematic workflow card — purely conceptual, no fabricated stats */}
          <div className="rounded-lg border border-border bg-card/90 p-4">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
              <span className="font-mono text-[11px] text-muted-foreground">workflow / lifecycle</span>
              <span className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                Active
              </span>
            </div>

            <div className="space-y-3">
              {PIPELINE_STEPS.map((step, i) => (
                <div key={step.label} className="flex items-start gap-3">
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-zinc-950 text-zinc-300">
                    <step.icon className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-foreground">{step.label}</span>
                      <span className="font-mono text-[10px] text-zinc-500">0{i + 1}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <Separator className="my-3.5" />

            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400">
              <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">Operational</span>
              <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-amber-300">Degraded</span>
              <span className="rounded border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-blue-300">Investigating</span>
              <span className="rounded border border-red-500/25 bg-red-500/10 px-1.5 py-0.5 text-red-300">Critical</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-border/70 pt-4 font-mono text-[11px] text-zinc-500">
          <span>Services · Logs · Alerts · Incidents</span>
          <span>MERN + Recharts</span>
        </div>
      </aside>
    </main>
  )
}
