import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { date, levels, serviceLabel, severities } from './catalog'

function RuleForm({ item, services }) {
  const [form, setForm] = useState(item || {
    service: services[0]?._id || '', logSeverity: 'ERROR', threshold: 5, windowMinutes: 10,
    severity: 'CRITICAL', enabled: true,
  })
  const service = services.find(s => s._id === form.service)
  function field(name) {
    return { name, className: 'control', required: true, value: form[name],
      onChange: e => setForm({ ...form, [name]: e.target.value }) }
  }
  return <>
    <label>Rule name<input className="control" name="name" defaultValue={item?.name} required maxLength={100} pattern=".*\S.*" /></label>
    <label>Description<textarea className="control" name="description" rows={2} defaultValue={item?.description} maxLength={1000} /></label>
    <label>Service<select {...field('service')}>
      {services.map(s => <option key={s._id} value={s._id}>{serviceLabel(s)}</option>)}
    </select></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Log severity<select {...field('logSeverity')}>{levels.map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Alert severity<select {...field('severity')}>{severities.map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Threshold<input type="number" min="1" max="10000" {...field('threshold')} /></label>
      <label>Window (minutes)<input type="number" min="1" max="1440" list="windows" {...field('windowMinutes')} /></label>
      <datalist id="windows">{[1, 5, 10, 15, 30, 60, 120, 1440].map(v => <option key={v} value={v} />)}</datalist>
    </div>
    <label><input type="checkbox" name="enabled" defaultChecked={form.enabled} className="mr-2 accent-emerald-400" />Enabled</label>
    <p aria-live="polite" className="rounded-xl bg-emerald-500/10 p-4 leading-6 wrap-anywhere text-emerald-400">
      Generate a {form.severity.toLowerCase()} alert when {service?.name} receives at least {form.threshold} {form.logSeverity} {Number(form.threshold) === 1 ? 'log' : 'logs'} within {form.windowMinutes} {Number(form.windowMinutes) === 1 ? 'minute' : 'minutes'}.
    </p>
  </>
}

function Details({ item }) {
  return <>
    <p className="text-zinc-300">{item.serviceName} / {item.environment} &middot; {item.severity} &middot; {item.status}</p>
    <p>{item.description}</p>
    <p>{item.matchingCount} matching {item.logSeverity} events. Threshold {item.threshold} in {item.windowMinutes} min.</p>
    <dl className="grid gap-4 sm:grid-cols-2">
      {Object.entries({ 'First triggered': item.firstTriggeredAt, 'Last detected': item.lastDetectedAt,
        Acknowledged: item.acknowledgedAt, Resolved: item.resolvedAt }).map(([name, value]) =>
        <div key={name}><dt className="label mb-1">{name}</dt><dd>{value ? date(value) : 'Not recorded'}</dd></div>)}
    </dl>
    <h3 className="label">Latest matching log IDs</h3>
    <ul className="space-y-2 rounded-xl bg-zinc-950 p-4 font-mono text-xs text-emerald-400">
      {item.evidence.map(id => <li key={id}>{id}</li>)}
    </ul>
  </>
}

export default function AlertDialog({ action, item, services, close, submit, busy, error }) {
  const dialog = useRef(null)
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  const detail = action === 'details'
  const removing = action === 'delete'
  const title = detail ? item.title : removing ? 'Delete rule' : item ? 'Edit rule' : 'Create alert rule'
  function save(event) {
    event.preventDefault()
    if (removing) return submit('delete', item)
    const values = Object.fromEntries(new FormData(event.currentTarget))
    submit(action, item, { ...values, threshold: Number(values.threshold),
      windowMinutes: Number(values.windowMinutes), enabled: values.enabled === 'on' })
  }
  return <dialog ref={dialog} aria-labelledby="alert-title" onCancel={event => {
    event.preventDefault()
    if (!busy) close()
  }} className="panel m-auto max-h-[92dvh] w-[min(94vw,36rem)] text-zinc-100 backdrop:bg-black/70">
    <form onSubmit={save} className="space-y-4 p-5 text-sm wrap-anywhere sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <h2 id="alert-title" className="text-xl font-semibold">{title}</h2>
        <button type="button" aria-label="Close" disabled={busy} onClick={close}><X size={20} /></button>
      </div>
      {detail ? <Details item={item} /> : removing ?
        <p>Delete {item.name}? Existing alerts will remain in Alert Center.</p> :
        <RuleForm item={item} services={services} />}
      {error && <p role="alert" className="text-amber-300">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="secondary" disabled={busy} onClick={close}>{detail ? 'Done' : 'Cancel'}</button>
        {!detail && <button disabled={busy} className={removing ? 'primary bg-red-400! hover:bg-red-300!' : 'primary'}>
          {busy ? 'Saving...' : removing ? 'Confirm deletion' : item ? 'Save changes' : 'Create rule'}
        </button>}
      </div>
    </form>
  </dialog>
}
