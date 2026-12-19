import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { api, message } from './catalog'
import ApiKeyPanel from './ApiKeyPanel'
import ServiceCard from './ServiceCard'
import ServiceDialog from './ServiceDialog'
import ServiceList from './ServiceList'

export default function Services({ id }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState({})
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const url = id ? '/' + encodeURIComponent(id) : '?' + params.toString()
  const key = revision + ':' + url
  const { data, error } = result.key === key ? result : {}

  useEffect(() => {
    const controller = new AbortController()
    api.get(url, { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return
      const p = data.pagination
      if (p && p.page > Math.max(1, p.pages)) {
        const next = new URLSearchParams(params)
        next.set('page', Math.max(1, p.pages))
        setParams(next, { replace: true })
      } else setResult({ data, key })
    }).catch(err => {
      if (!controller.signal.aborted) setResult({ error: message(err), key })
    })
    return () => controller.abort()
  }, [key, url, params, setParams])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  function saved(action) {
    setDialog(null)
    setNotice({ create: 'Service added.', edit: 'Service updated.', delete: 'Service deleted.' }[action])
    if (action === 'delete' && id) navigate('/services', { replace: true })
    if (action === 'create') setParams({})
    setRevision(value => value + 1)
  }

  const feedback = error ? <section className="panel space-y-3 p-6">
    <p role="alert" className="text-amber-300">{error}</p>
    <button className="secondary" onClick={() => setRevision(value => value + 1)}>Retry</button>
  </section> : !data && <div role="status" className="grid gap-4 sm:grid-cols-2">
    <span className="sr-only">Loading services</span>
    {[1, 2].map(n => <div key={n} className="panel h-48 motion-safe:animate-pulse" />)}
  </div>

  return <>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{id ? 'Service details' : 'Services'}</h1>
      {id ? <Link className="secondary" to="/services"><ArrowLeft size={16} />All services</Link> :
        <button className="primary" onClick={() => setDialog({ action: 'create' })}><Plus size={18} />Add service</button>}
    </div>
    {id ? feedback || <>
      <ServiceCard item={data.service} detail open={setDialog} />
      <ApiKeyPanel key={id} item={data.service} />
    </> :
      <ServiceList data={data} params={params} setParams={setParams} open={setDialog}>{feedback}</ServiceList>}
    {dialog && <ServiceDialog {...dialog} close={() => setDialog(null)} saved={saved} />}
    {notice && <div role="status" className="panel fixed right-5 bottom-5 z-20 px-5 py-4 text-sm text-emerald-300 shadow-xl">{notice}</div>}
  </>
}
