import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, UserRound } from 'lucide-react'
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
  const { authenticate, busy } = useAuth()
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const title = register ? 'Create account' : 'Sign in'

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
      </section>
    </div>
  </main>
}
