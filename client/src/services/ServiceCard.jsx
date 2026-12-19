import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { icons, tones } from './catalog'

function Actions({ item, open }) {
  const [expanded, setExpanded] = useState(false)
  const root = useRef(null)
  const button = useRef(null)
  useEffect(() => {
    if (!expanded) return
    function outside(event) {
      if (!root.current?.contains(event.target)) setExpanded(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [expanded])

  return <div className="relative" ref={root} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setExpanded(false)
  }} onKeyDown={event => {
    if (event.key === 'Escape') {
      setExpanded(false)
      button.current.focus()
    }
  }}>
    <button ref={button} className="rounded-lg p-2 hover:bg-slate-800" aria-label={'Actions for ' + item.name}
      aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><Ellipsis size={20} /></button>
    {expanded && <div className="absolute top-full right-0 z-10 w-40 rounded-xl border border-slate-700 bg-slate-900 p-1 text-sm shadow-xl">
      {['edit', 'delete'].map(action => <button key={action} onClick={() => {
        button.current.focus()
        setExpanded(false)
        open({ action, item })
      }} className="flex w-full items-center gap-2 rounded-lg p-3 hover:bg-slate-800">
        {action === 'edit' ? <><Pencil size={16} />Edit service</> :
          <span className="flex items-center gap-2 text-rose-300"><Trash2 size={16} />Delete service</span>}
      </button>)}
    </div>}
  </div>
}

function timestamp(date) {
  return new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export default function ServiceCard({ item, open, detail = false }) {
  const Icon = icons[item.category]
  const title = detail ? item.name : <Link className="hover:text-emerald-300" to={'/services/' + item._id}>{item.name}</Link>
  return <article className="panel flex min-w-0 flex-col gap-4 p-5 hover:border-slate-600">
    <div className="flex items-start gap-3">
      <span className="rounded-xl border border-emerald-400/15 bg-emerald-400/10 p-3 text-emerald-300"><Icon size={20} /></span>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold wrap-anywhere">{title}</h2>
        <p className="mt-1 text-xs text-slate-400">{item.category}</p>
      </div>
      <Actions item={item} open={open} />
    </div>
    <div className="flex flex-wrap gap-2 text-xs font-medium">
      <span className={'flex items-center gap-2 rounded-full px-3 py-1 ' + tones[item.status]}>
        <span className="size-1.5 rounded-full bg-current" />{item.status}
      </span>
      <span className="rounded-md border border-slate-700 px-2 py-1 text-slate-300">{item.environment}</span>
    </div>
    <p className={'text-sm leading-6 wrap-anywhere whitespace-pre-wrap text-slate-400 ' + (detail ? '' : 'line-clamp-3')}>
      {item.description || 'No description provided.'}
    </p>
    {detail && <dl className="grid gap-6 border-t border-slate-800 py-5 text-sm sm:grid-cols-2">
      {[
        ['Endpoint URL', item.endpoint || 'Not configured'],
        ['Tags', item.tags.join(', ') || 'No tags'],
        ['Created', timestamp(item.createdAt)],
        ['Last updated', timestamp(item.updatedAt)],
        ['Service ID', item._id],
        ['Status source', 'Manual only. No endpoint checks.'],
      ].map(([label, value]) => <div key={label}>
        <dt className="label mb-2">{label}</dt><dd className="wrap-anywhere">{value}</dd>
      </div>)}
    </dl>}
    {!detail && <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4 text-xs text-slate-400">
      <time dateTime={item.updatedAt}>Updated {timestamp(item.updatedAt)}</time>
      <Link className="text-emerald-300 hover:underline" aria-label={'View ' + item.name} to={'/services/' + item._id}>View details</Link>
    </footer>}
  </article>
}
