import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, ArrowRight, Check, Copy, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, Play, UserRound } from 'lucide-react'
import { useAuth } from './useAuth'

function Field({ label, icon: Icon, children, ...props }) {
  return <div>
    <label htmlFor={props.name} className="mb-2 block text-sm font-medium">{label}</label>
    <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950/55 px-4 focus-within:border-emerald-400">
      <Icon size={18} className="shrink-0 text-slate-500" />
      <input id={props.name} required className="min-w-0 flex-1 py-3 text-base outline-none! placeholder:text-slate-600" {...props} />
      {children}
    </div>
  </div>
}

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

  return <main className="auth-bg grid min-h-dvh place-items-center px-4 py-10">
    <div className="w-full max-w-md">
      <div className="mb-8 flex items-center justify-center gap-3 text-2xl font-bold tracking-tight">
        <span className="rounded-xl bg-emerald-400 p-2 text-slate-950"><Activity /></span>OpsPulse
      </div>
      <section className="panel relative overflow-hidden p-6 shadow-2xl sm:p-9">
        <div aria-hidden="true" className="gridlines pointer-events-none h-20 opacity-40" />
        <p className="label relative mb-4 text-emerald-300">Operations console</p>
        <h1 className="relative text-3xl font-semibold tracking-tight">{register ? 'Create your account' : 'Welcome back'}</h1>
        <p className="mt-2 text-sm text-slate-400">{register ? 'Get started with your OpsPulse workspace.' : 'Sign in to monitor services and manage incidents.'}</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          {register && <Field name="fullName" label="Full name" icon={UserRound} maxLength={100} autoComplete="name" placeholder="Alex Morgan" />}
          <Field name="email" label="Email address" icon={Mail} type="email" maxLength={254} autoComplete="email" placeholder="you@company.com" />
          <Field name="password" label="Password" icon={LockKeyhole} type={visible ? 'text' : 'password'}
            autoComplete={register ? 'new-password' : 'current-password'} placeholder={register ? 'At least 8 characters' : 'Enter your password'}>
            <button type="button" className="py-3 text-slate-400 hover:text-white" aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
          </Field>
          {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
          <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 py-3 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60">
            {busy ? <LoaderCircle className="animate-spin" aria-label="Submitting" /> : <>{title}<ArrowRight size={18} /></>}
          </button>
        </form>
        <p className="mt-7 text-center text-sm text-slate-400">
          {register ? 'Already registered?' : 'New to OpsPulse?'}{' '}
          <Link className="font-medium text-emerald-300 hover:underline" to={register ? '/login' : '/register'}>
            {register ? 'Sign in' : 'Create account'}
          </Link>
        </p>
        {!register && <div className="mt-7 rounded-2xl border border-emerald-400/25 bg-[#0b1423] p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="label text-emerald-300">Interactive demo</p>
            <span className="text-[11px] text-slate-400">Isolated workspace</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Explore pre-populated services, 360+ logs, alert rules, incidents, and analytics immediately.
          </p>
          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-[#090f1b] p-3 font-mono text-xs text-slate-300">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate"><span className="text-slate-500">Email:</span> demo@opspulse.com</span>
              <button type="button" onClick={() => copy('email', 'demo@opspulse.com')}
                aria-label="Copy demo email" className="shrink-0 text-slate-400 hover:text-emerald-300">
                {copied === 'email' ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate"><span className="text-slate-500">Password:</span> OpsPulseDemo2026!</span>
              <button type="button" onClick={() => copy('password', 'OpsPulseDemo2026!')}
                aria-label="Copy demo password" className="shrink-0 text-slate-400 hover:text-emerald-300">
                {copied === 'password' ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
              </button>
            </div>
          </div>
          <button type="button" disabled={busy} onClick={startDemo}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/15 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-400/25 disabled:opacity-60">
            <Play size={15} /> Launch Interactive Demo
          </button>
        </div>}
      </section>
    </div>
  </main>
}
