import { useEffect, useRef, useState } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { api, categories, environments, message, statuses } from './catalog'

function Fields({ item }) {
  return <>
    <label>Service name
      <input className="control" name="name" defaultValue={item?.name} required maxLength={100} placeholder="e.g. Payments API" />
    </label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Category
        <select className="control" name="category" defaultValue={item?.category || ''} required>
          <option value="" disabled>Select category</option>
          {categories.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label>Environment
        <select className="control" name="environment" defaultValue={item?.environment || ''} required>
          <option value="" disabled>Select environment</option>
          {environments.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
    </div>
    <label>Description
      <textarea className="control" name="description" defaultValue={item?.description} rows={3}
        maxLength={1000} placeholder="What does this service do?" />
    </label>
    <label>Endpoint URL (optional)
      <input className="control" type="url" name="endpoint" defaultValue={item?.endpoint}
        maxLength={2048} placeholder="https://api.example.com" />
    </label>
    <label>Tags
      <input className="control" name="tags" defaultValue={item?.tags.join(', ')} placeholder="payments, core, internal" />
    </label>
    <p className="text-xs text-slate-400">Separate up to 12 tags with commas. Keep credentials out of URLs.</p>
    {item && <label>Status
      <select className="control" name="status" defaultValue={item.status}>
        {statuses.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>}
    <p className="rounded-lg bg-slate-800/70 p-3 text-xs leading-relaxed text-slate-300">
      {item ? 'Status is maintained manually.' : 'New services start with Unknown status.'} OpsPulse does not probe endpoints.
    </p>
  </>
}

export default function ServiceDialog({ action, item, close, saved }) {
  const dialog = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const deleting = action === 'delete'
  const title = deleting ? 'Delete service' : item ? 'Edit service' : 'Add service'
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (!deleting) {
      fields.name = fields.name.trim()
      if (!fields.name) return setError('Enter a service name.')
      fields.tags = [...new Set(fields.tags.split(',').map(tag => tag.trim()).filter(Boolean))]
      if (fields.tags.length > 12 || fields.tags.some(tag => tag.length > 32))
        return setError('Use up to 12 tags with at most 32 characters each.')
      if (fields.endpoint) {
        try {
          const url = new URL(fields.endpoint)
          if (!/^https?:\/\//i.test(fields.endpoint) || url.username || url.password) throw new Error()
        } catch {
          return setError('Use an HTTP or HTTPS URL without credentials.')
        }
      }
    }
    if (action === 'edit') {
      for (const field of Object.keys(fields)) {
        if (JSON.stringify(fields[field]) === JSON.stringify(item[field])) delete fields[field]
      }
      if (!Object.keys(fields).length) return setError('Make a change before saving.')
    }
    setBusy(true)
    setError('')
    try {
      if (deleting) await api.delete('/' + item._id)
      else if (item) await api.patch('/' + item._id, fields)
      else await api.post('', fields)
      saved(action)
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={event => {
    event.preventDefault()
    if (!busy) close()
  }} className="panel m-auto max-h-[90dvh] w-[min(94vw,34rem)] text-slate-100 shadow-2xl backdrop:bg-black/70">
    <form onSubmit={submit} className="space-y-4 p-5 text-sm sm:p-7">
      <div className="flex items-center justify-between">
        <h2 id="dialog-title" className="text-xl font-semibold">{title}</h2>
        <button type="button" aria-label="Close" disabled={busy} onClick={close}><X size={20} /></button>
      </div>
      {deleting ? <div className="space-y-3 break-words">
        <TriangleAlert className="text-rose-300" />
        <p>Delete <strong>{item.name}</strong> from {item.environment}? This also deletes its logs, rules and ingestion key. Incident and alert history will remain. This cannot be undone.</p>
      </div> : <Fields item={item} />}
      {error && <p role="alert" className="text-amber-300">{error}</p>}
      <div className="flex justify-end gap-3 border-t border-slate-700 pt-4">
        <button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button>
        <button disabled={busy} className={deleting ? 'primary bg-rose-400! hover:bg-rose-300!' : 'primary'}>
          {busy ? 'Working...' : action === 'edit' ? 'Save changes' : title}
        </button>
      </div>
    </form>
  </dialog>
}
